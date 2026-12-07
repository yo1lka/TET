import { esc, ccBadge } from '../lib/util.js';
import { groupColor } from '../lib/palette.js';
import { cameBack } from '../core/pageMemory.js';

const n0 = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 });
const n1 = (n) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const kmf = (n) => (Math.abs(n) < 10 && n !== 0 ? n1(n) : n0(n));
const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
const sgn = (x) => (x > 0 ? '+' : x < 0 ? '−' : '±');

const GROUPS = [
  { id: 'details', label: 'Dates & status' }, { id: 'route', label: 'Route' }, { id: 'offroad', label: 'Offroad' },
  { id: 'changes', label: 'Changes' }, { id: 'closures', label: 'Closures' },
];
const DEFAULT_GROUPS = ['route', 'offroad', 'closures'];
const STATUS = [['all', 'All'], ['active', 'With history'], ['one', 'One download'], ['withdrawn', 'Withdrawn']];
const STATUS_LABEL = { active: 'Active', one: 'One download', withdrawn: 'Withdrawn' };

const sum = (rows, f) => rows.reduce((a, r) => a + (f(r) ?? 0), 0);
const ratio = (a, b) => (b ? a / b : null);

const COLS = [
  { k: 'status', g: 'details', label: 'Status', type: 'text', get: (r) => r.statusOrder, fmt: (v, r) => STATUS_LABEL[r.status] + (r.withdrawn ? ` ${r.withdrawn.slice(0, 4)}` : ''),
    title: 'Active: a route with a download history. One download: a single download so far, no history yet. Withdrawn: TET removed the whole route.' },
  { k: 'history', g: 'details', label: 'Downloads', type: 'text', get: (r) => r.first, fmt: (v, r) => (r.first === r.last ? r.first : `${r.first} → ${r.last}`),
    title: 'First and last download of the track' },
  { k: 'versions', g: 'route', label: 'Route changes', get: (r) => r.route_versions, fmt: n0, unit: '', total: (rs) => sum(rs, (r) => r.route_versions),
    title: 'Downloads that changed the route' },
  { k: 'km_then', g: 'route', label: 'Km then', get: (r) => r.first_km, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.first_km),
    title: 'Route length at the first download' },
  { k: 'km_now', g: 'route', label: 'Km now', get: (r) => r.current_km, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.current_km),
    title: 'Route length now (0 for a withdrawn route)' },
  { k: 'growth', g: 'route', label: 'Growth', get: (r) => r.growth, fmt: (v) => `${sgn(v)}${pct(Math.abs(v))}`, unit: '%',
    total: (rs) => { const h = rs.filter((r) => r.growth != null); const t = ratio(sum(h, (r) => r.current_km), sum(h, (r) => r.first_km)); return t == null ? null : t - 1; },
    title: 'Km now ÷ km then − 1 (countries with a download history)' },

  { k: 'off_then', g: 'offroad', label: 'Offroad then', get: (r) => r.offroad_share_first, fmt: (v) => pct(v), unit: '%',
    total: (rs) => ratio(sum(rs, (r) => r.offroad_km_first), sum(rs, (r) => r.known_km_first)),
    title: 'Share of the route on loose surface or trail at the first download (of km with a known surface)' },
  { k: 'off_now', g: 'offroad', label: 'Offroad now', get: (r) => r.off_now, fmt: (v) => pct(v), unit: '%', bar: true,
    total: (rs) => ratio(sum(rs, (r) => (r.withdrawn ? 0 : r.offroad_km_now)), sum(rs, (r) => (r.withdrawn ? 0 : r.known_km_now))),
    title: 'Share of the route on loose surface or trail now' },
  { k: 'off_change', g: 'offroad', label: 'Offroad change', get: (r) => r.off_change, fmt: (v) => { const p = Math.round(v * 100); return `${sgn(p)}${Math.abs(p)} pts`; }, unit: 'pts',
    total: (rs) => { const h = rs.filter((r) => r.off_change != null); const a = ratio(sum(h, (r) => r.offroad_km_now), sum(h, (r) => r.known_km_now)); const b = ratio(sum(h, (r) => r.offroad_km_first), sum(h, (r) => r.known_km_first)); return a == null || b == null ? null : a - b; },
    title: 'Offroad share now minus then, in percentage points' },
  { k: 'off_km', g: 'offroad', label: 'Offroad km now', get: (r) => r.off_km_now, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.off_km_now),
    title: 'km of the route on loose surface or trail now' },
  { k: 'trail_now', g: 'offroad', label: 'Trail now', get: (r) => r.trail_now, fmt: (v) => pct(v, 1), unit: '%',
    total: (rs) => ratio(sum(rs, (r) => (r.trail_now ?? 0) * (r.known_km_now ?? 0)), sum(rs, (r) => (r.trail_now == null ? 0 : r.known_km_now))),
    title: 'Share on trail or field (singletrack, grade 4-5 tracks) now' },

  { k: 'added', g: 'changes', label: 'Added km', get: (r) => r.new_km, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.new_km),
    title: 'New route that did not replace anything' },
  { k: 'dropped', g: 'changes', label: 'Dropped km', get: (r) => r.dropped_km, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.dropped_km),
    title: 'Route taken off without a replacement' },
  { k: 'rerouted', g: 'changes', label: 'Rerouted km', get: (r) => r.rerouted_old_km, fmt: (v, r) => `${kmf(v)} → ${kmf(r.rerouted_new_km ?? 0)}`, unit: 'km',
    total: (rs) => sum(rs, (r) => r.rerouted_old_km), totalFmt: (v, rs) => `${kmf(v)} → ${kmf(sum(rs, (r) => r.rerouted_new_km))}`,
    title: 'km of old route replaced → km of new route' },
  { k: 'o2r', g: 'changes', label: 'Offroad → road', get: (r) => r.offroad_to_road_km, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.offroad_to_road_km),
    title: 'Rerouted km: offroad replaced by road' },
  { k: 'r2o', g: 'changes', label: 'Road → offroad', get: (r) => r.road_to_offroad_km, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.road_to_offroad_km),
    title: 'Rerouted km: road replaced by offroad' },
  { k: 'net', g: 'changes', label: 'Net to offroad', get: (r) => r.net, fmt: (v) => `${sgn(v)}${kmf(Math.abs(v))}`, unit: 'km', total: (rs) => sum(rs, (r) => r.net),
    title: 'Road → offroad minus offroad → road, km' },

  { k: 'closed', g: 'closures', label: 'TET tracks closed', get: (r) => r.oe?.o, fmt: n0, unit: '', total: (rs) => sum(rs, (r) => r.oe?.o),
    title: 'Offroad tracks closed to motorcycles (OpenStreetMap access tags) while on the TET, since the first download' },
  { k: 'expected', g: 'closures', label: 'Expected', get: (r) => r.oe?.e, fmt: n1, unit: '', total: (rs) => sum(rs, (r) => r.oe?.e),
    title: 'Closures expected at the rate of comparable tracks next to the TET' },
  { k: 'oe', g: 'closures', label: 'Closed ÷ expected', get: (r) => r.oe?.ratio, fmt: (v) => `${v.toFixed(2)}×`, unit: '×',
    cellTitle: (r) => (r.oe?.lo != null ? `95% interval ${r.oe.lo.toFixed(2)}–${r.oe.hi.toFixed(2)}` : ''),
    total: (rs) => { const h = rs.filter((r) => r.oe?.ratio != null); return ratio(sum(h, (r) => r.oe.o), sum(h, (r) => r.oe.e)); },
    title: 'Below 1: fewer TET tracks closed than on comparable tracks next to it. Hover a value for its 95% interval.' },
  { k: 'closed_off', g: 'closures', label: 'Offroad km closed while used', get: (r) => r.closed_off, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.closed_off),
    title: 'Offroad km the TET dropped from roads closed to motorcycles while it used them' },
  { k: 'still_open', g: 'closures', label: 'Dropped offroad still open', get: (r) => r.still_open, fmt: (v) => pct(v), unit: '%',
    total: (rs) => ratio(sum(rs, (r) => r.drop_open), sum(rs, (r) => r.drop_all)),
    title: 'Share of the offroad km the TET dropped that is still open to motorcycles in OpenStreetMap' },
  { k: 'today_km', g: 'closures', label: 'Today on closed roads', get: (r) => r.today_km, fmt: kmf, unit: 'km', total: (rs) => sum(rs, (r) => r.today_km),
    title: 'km of the current route on roads OpenStreetMap marks closed to motorcycles' },
  { k: 'today_share', g: 'closures', label: 'Share on closed roads', get: (r) => r.today_share, fmt: (v) => pct(v, 1), unit: '%',
    total: (rs) => ratio(sum(rs, (r) => r.today_km), sum(rs, (r) => r.matched_km)),
    title: 'Share of the current route on roads OpenStreetMap marks closed to motorcycles' },
];
const COL = Object.fromEntries(COLS.map((c) => [c.k, c]));
COL.name = { k: 'name', type: 'text', get: (r) => r.name, g: null };   // sortable, not one of the columns above
const toRaw = (c, v) => (c.unit === '%' || c.unit === 'pts' ? v / 100 : v);
const toShown = (c, v) => (c.unit === '%' || c.unit === 'pts' ? +(v * 100).toFixed(2) : v);

const TIMING = ['open', 'before', 'during', 'after_left', 'closed_now'];

function buildRows(o, study) {
  const st = new Map((study?.countries || []).map((c) => [c.code, c]));
  return o.countries.map((r) => {
    const s = st.get(r.code);
    const status = r.withdrawn ? 'withdrawn' : r.first === r.last ? 'one' : 'active';
    const hist = status !== 'one';
    const live = status !== 'withdrawn';
    const rem = s?.removal || {};
    const dropAll = TIMING.reduce((a, k) => a + (rem[k]?.[1] || 0), 0);
    const tested = s?.history && hist;
    const why = !s ? 'Not in the closure test' : status === 'one' ? 'One download: no history to test'
      : !s.history ? 'No full OpenStreetMap history for this country' : '';
    return {
      ...r, status, statusOrder: { active: 0, one: 1, withdrawn: 2 }[status], why,
      growth: hist && r.first_km ? r.current_km / r.first_km - 1 : null,
      off_now: live ? r.offroad_share_now : null,
      off_change: hist && live && r.offroad_share_now != null && r.offroad_share_first != null ? r.offroad_share_now - r.offroad_share_first : null,
      off_km_now: live ? r.offroad_km_now : null,
      trail_now: live ? r.trail_share_now : null,
      net: r.road_to_offroad_km == null ? null : r.road_to_offroad_km - r.offroad_to_road_km,
      oe: tested && s.oe && s.oe.e > 0 ? s.oe : tested && s.oe ? { ...s.oe, ratio: null } : null,
      closed_off: tested && !r.withdrawn ? (rem.during?.[1] || 0) : null,
      drop_open: rem.open?.[1] || 0, drop_all: dropAll,
      still_open: tested && dropAll > 0.5 ? (rem.open?.[1] || 0) / dropAll : null,
      today_km: s && live ? s.current.closed_km : null,
      matched_km: s && live ? s.current.km : 0,
      today_share: s && live && s.current.km ? s.current.closed_km / s.current.km : null,
    };
  });
}

function defaults() {
  return { q: '', status: 'all', sort: { k: 'km_now', dir: -1 }, filters: [], groups: new Set(DEFAULT_GROUPS) };
}

function fromHash() {
  const h = location.hash.slice(1);
  if (h !== 'table' && !h.startsWith('table&')) return null;
  const p = new URLSearchParams(h.slice(5));
  const s = defaults();
  const sort = p.get('sort');
  if (sort && COL[sort.replace(/^-/, '')]) s.sort = { k: sort.replace(/^-/, ''), dir: sort.startsWith('-') ? -1 : 1 };
  if (STATUS.some(([v]) => v === p.get('status'))) s.status = p.get('status');
  s.q = p.get('q') || '';
  for (const f of (p.get('f') || '').split(',').filter(Boolean)) {
    const m = f.match(/^(\w+)(>=|<=)(-?[\d.]+)$/);
    if (m && COL[m[1]]) s.filters.push({ k: m[1], op: m[2], v: toRaw(COL[m[1]], +m[3]) });
  }
  if (p.get('cols')) {
    const g = p.get('cols').split(',').filter((x) => GROUPS.some((y) => y.id === x));
    if (g.length) s.groups = new Set(g);
  }
  for (const k of [s.sort.k, ...s.filters.map((f) => f.k)]) if (COL[k].g) s.groups.add(COL[k].g);
  return s;
}

function toHash(s) {
  const p = new URLSearchParams();
  p.set('sort', `${s.sort.dir < 0 ? '-' : ''}${s.sort.k}`);
  if (s.status !== 'all') p.set('status', s.status);
  if (s.q) p.set('q', s.q);
  if (s.filters.length) p.set('f', s.filters.map((f) => `${f.k}${f.op}${toShown(COL[f.k], f.v)}`).join(','));
  const g = GROUPS.map((x) => x.id).filter((x) => s.groups.has(x));
  if (g.join() !== DEFAULT_GROUPS.join()) p.set('cols', g.join(','));
  history.replaceState(history.state, '', `#table&${p.toString()}`);   // keeps the page's place (core/pageMemory.js)
}

const fold = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function visibleRows(rows, s) {
  const q = fold(s.q.trim());
  const out = rows.filter((r) => (s.status === 'all' || r.status === s.status) &&
    (!q || fold(r.name).includes(q) || fold(r.code).includes(q)) &&
    s.filters.every((f) => {
      const v = COL[f.k].get(r);
      return v != null && (f.op === '>=' ? v >= f.v - 1e-9 : v <= f.v + 1e-9);
    }));
  const c = COL[s.sort.k];
  return out.sort((a, b) => {
    const va = c.get(a), vb = c.get(b);
    if (va == null || vb == null) return va == null && vb == null ? a.name.localeCompare(b.name) : va == null ? 1 : -1;
    const d = typeof va === 'string' ? va.localeCompare(vb) : va - vb;
    return d * s.sort.dir || a.name.localeCompare(b.name);
  });
}

function cell(c, r) {
  const v = c.get(r);
  if (v == null) {
    const t = c.g === 'closures' && r.why ? r.why : '';
    return `<td class="na"${t ? ` title="${esc(t)}"` : ''}>–</td>`;
  }
  const t = c.cellTitle ? c.cellTitle(r) : '';
  const bar = c.bar ? `<span class="tv-bar"><span style="width:${Math.max(0, Math.min(1, v)) * 100}%;background:${groupColor('loose')}"></span></span>` : '';
  return `<td${c.type === 'text' ? ' class="tx"' : ''}${t ? ` title="${esc(t)}"` : ''}>${esc(c.fmt(v, r))}${bar}</td>`;
}

function totalCell(c, rows) {
  if (!c.total) return '<td></td>';
  const v = c.total(rows);
  if (v == null || Number.isNaN(v)) return '<td>–</td>';
  return `<td>${esc(c.totalFmt ? c.totalFmt(v, rows) : c.fmt(v, {}))}</td>`;
}

function csv(rows) {
  const q = (x) => (/[",\n]/.test(x) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
  const head = ['Code', 'Country', ...COLS.map((c) => `${c.label}${c.unit && !c.label.includes(c.unit) ? ` (${c.unit})` : ''}`)];
  const val = (c, r) => {
    const v = c.get(r);
    if (v == null) return '';
    if (c.k === 'status') return STATUS_LABEL[r.status];
    if (c.k === 'history') return c.fmt(v, r);
    return c.unit === '%' || c.unit === 'pts' ? (v * 100).toFixed(1) : typeof v === 'number' ? +v.toFixed(2) : v;
  };
  return [head, ...rows.map((r) => [r.code, r.name, ...COLS.map((c) => val(c, r))])].map((l) => l.map(q).join(',')).join('\n');
}

export function renderCountryTable(o, study) {
  const el = document.getElementById('ctable');
  if (!el || !o) return;
  const rows = buildRows(o, study);
  const numeric = COLS.filter((c) => c.type !== 'text' && (study || c.g !== 'closures'));
  if (!study) GROUPS.splice(GROUPS.findIndex((g) => g.id === 'closures'), 1);
  let s = fromHash() || defaults();
  if (!study) s.groups.delete('closures');

  el.innerHTML = `
    <div class="tv-tools">
      <input type="search" class="tv-q" placeholder="Search country" aria-label="Search country by name or code">
      <div class="seg tv-status" role="group" aria-label="Status">${STATUS.map(([v, l]) => `<button type="button" data-s="${v}">${l}</button>`).join('')}</div>
      <div class="tv-groups" role="group" aria-label="Column groups"><span>Columns:</span>${GROUPS.map((g) =>
        `<label><input type="checkbox" data-g="${g.id}"> ${g.label}</label>`).join('')}</div>
    </div>
    <div class="tv-tools">
      <span class="tv-addf"><span>Filter:</span>
        <select class="tv-fk" aria-label="Filter column">${numeric.map((c) => `<option value="${c.k}">${esc(c.label)}</option>`).join('')}</select>
        <select class="tv-fo" aria-label="Comparison"><option value=">=">at least</option><option value="<=">at most</option></select>
        <input type="number" class="tv-fv" step="any" aria-label="Value"><span class="tv-fu"></span>
        <button type="button" class="tv-btn tv-add">Add</button></span>
      <span class="tv-chips"></span>
      <span class="tv-right"><span class="tv-count" aria-live="polite"></span>
        <button type="button" class="tv-btn tv-reset">Reset</button>
        <button type="button" class="tv-btn tv-csv">Download CSV</button></span>
    </div>
    <div class="tbl tv-wrap"><table class="tv"><caption class="sr">Every country's TET track; click a column header to sort</caption>
      <thead></thead><tbody></tbody><tfoot></tfoot></table></div>`;

  const $ = (sel) => el.querySelector(sel);
  const fk = $('.tv-fk'), fu = $('.tv-fu');
  const unitText = () => { const u = COL[fk.value].unit; fu.textContent = u === 'pts' ? 'pts' : u; };
  fk.onchange = unitText;
  unitText();

  const draw = (write = true) => {
    const cols = COLS.filter((c) => s.groups.has(c.g));
    const shown = visibleRows(rows, s);
    const spans = GROUPS.filter((g) => s.groups.has(g.id)).map((g) => [g, cols.filter((c) => c.g === g.id).length]);
    const th = (c) => {
      const on = s.sort.k === c.k, dir = on ? (s.sort.dir < 0 ? 'descending' : 'ascending') : 'none';
      return `<th aria-sort="${dir}" class="${c.type === 'text' ? 'tx' : ''}${on ? ' on' : ''}"><button type="button" data-k="${c.k}" title="${esc(c.title || '')}">${esc(c.label)}<span class="ar">${on ? (s.sort.dir < 0 ? '▼' : '▲') : ''}</span></button></th>`;
    };
    $('thead').innerHTML = `<tr class="grp"><th></th>${spans.map(([g, n]) => `<th colspan="${n}">${g.label}</th>`).join('')}</tr>` +
      `<tr><th aria-sort="${s.sort.k === 'name' ? (s.sort.dir < 0 ? 'descending' : 'ascending') : 'none'}" class="tx"><button type="button" data-k="name">Country<span class="ar">${s.sort.k === 'name' ? (s.sort.dir < 0 ? '▼' : '▲') : ''}</span></button></th>${cols.map(th).join('')}</tr>`;
    const tag = (r) => (r.status === 'active' ? '' : ` <span class="tv-tag${r.status === 'withdrawn' ? ' gone' : ''}" title="${esc(r.status === 'one' ? `One download (${r.first}): no history yet` : `TET withdrew the route; first download without it ${r.withdrawn}`)}">${r.status === 'one' ? 'one download' : `withdrawn ${esc(r.withdrawn.slice(0, 4))}`}</span>`);
    $('tbody').innerHTML = shown.length ? shown.map((r) => `<tr><td class="tx"><a href="track.html?c=${encodeURIComponent(r.code)}">${ccBadge(r.code, r.withdrawn)} <span class="nm">${esc(r.name)}</span></a>${tag(r)}</td>${cols.map((c) => cell(c, r)).join('')}</tr>`).join('')
      : `<tr><td class="tx" colspan="${cols.length + 1}">No country matches these filters.</td></tr>`;
    $('tfoot').innerHTML = shown.length > 1 ? `<tr class="tot"><td class="tx">${shown.length === rows.length ? 'All' : 'Total of'} ${shown.length} countries</td>${cols.map((c) => totalCell(c, shown)).join('')}</tr>` : '';
    $('.tv-count').textContent = `${shown.length} of ${rows.length} countries`;
    $('.tv-chips').innerHTML = s.filters.map((f, i) => {
      const c = COL[f.k];
      return `<span class="chip">${esc(c.label)} ${f.op === '>=' ? '≥' : '≤'} ${esc(String(toShown(c, f.v)))}${c.unit === '%' ? '%' : c.unit ? ` ${c.unit}` : ''}<button type="button" data-i="${i}" aria-label="Remove filter">×</button></span>`;
    }).join('');
    $('.tv-q').value = s.q;
    el.querySelectorAll('.tv-status button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === s.status)));
    el.querySelectorAll('.tv-groups input').forEach((x) => { x.checked = s.groups.has(x.dataset.g); });
    if (write) toHash(s);
  };

  $('thead').onclick = (e) => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    const k = b.dataset.k, text = COL[k].type === 'text';
    s.sort = s.sort.k === k ? { k, dir: -s.sort.dir } : { k, dir: text ? 1 : -1 };
    draw();
  };
  $('.tv-q').oninput = (e) => { s.q = e.target.value; draw(); };
  $('.tv-status').onclick = (e) => { const b = e.target.closest('button[data-s]'); if (b) { s.status = b.dataset.s; draw(); } };
  $('.tv-groups').onchange = (e) => {
    const g = e.target.dataset.g; if (!g) return;
    if (e.target.checked) s.groups.add(g); else if (s.groups.size > 1) s.groups.delete(g);
    if (!s.groups.has(COL[s.sort.k]?.g) && s.sort.k !== 'name') s.sort = { k: 'name', dir: 1 };
    s.filters = s.filters.filter((f) => s.groups.has(COL[f.k].g));
    draw();
  };
  const add = () => {
    const v = parseFloat($('.tv-fv').value);
    if (Number.isNaN(v)) { $('.tv-fv').focus(); return; }
    const c = COL[fk.value];
    s.filters.push({ k: c.k, op: $('.tv-fo').value, v: toRaw(c, v) });
    s.groups.add(c.g);
    $('.tv-fv').value = '';
    draw();
  };
  $('.tv-add').onclick = add;
  $('.tv-fv').onkeydown = (e) => { if (e.key === 'Enter') add(); };
  $('.tv-chips').onclick = (e) => { const b = e.target.closest('button[data-i]'); if (b) { s.filters.splice(+b.dataset.i, 1); draw(); } };
  $('.tv-reset').onclick = () => { s = defaults(); if (!study) s.groups.delete('closures'); draw(); };
  $('.tv-csv').onclick = () => {
    const blob = new Blob([`﻿${csv(visibleRows(rows, s))}\n`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tet-countries.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  addEventListener('hashchange', () => {
    const h = fromHash();
    if (!h || location.hash === '#table') return;   // a plain link to the table keeps the current view
    s = h;
    draw(false);
    document.getElementById('table')?.scrollIntoView();
  });

  draw(false);
  if (fromHash() && !cameBack) requestAnimationFrame(() => document.getElementById('table')?.scrollIntoView());
}
