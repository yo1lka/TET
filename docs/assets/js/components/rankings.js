import { esc, ccBadge } from '../lib/util.js';
import { dirColor, groupColor } from '../lib/palette.js';

const f0 = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 });
const pct = (x) => `${Math.round(x * 100)}%`;
const sgn = (x, s) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${s(Math.abs(x))}`;

const hasHistory = (r) => r.first && r.last && r.first < r.last;
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function measures(o, study) {
  const rows = o.countries;
  const live = rows.filter((r) => !r.withdrawn);
  const gone = andList(rows.filter((r) => r.withdrawn).map((r) => r.name).sort());
  const closed = new Map((study?.countries || []).filter((c) => c.history && !c.withdrawn).map((c) => {
    const d = c.removal?.during;
    return [c.code, d ? Math.round(d[1] * 10) / 10 : 0];
  }));
  return [
    {
      id: 'longest', sort: '-km_now', title: 'Longest routes', sub: 'Route length now',
      rows: live.map((r) => ({ r, v: r.current_km })), fmt: (v) => `${f0(v)} km`,
      top: 'Longest', bottom: 'Shortest', color: () => 'var(--route)',
    },
    {
      id: 'growth', sort: '-growth', title: 'Growth', sub: 'Route length, first download → now',
      rows: rows.filter(hasHistory).map((r) => ({ r, v: r.current_km / r.first_km - 1,
        note: r.withdrawn ? 'route withdrawn' : `${f0(r.first_km)} → ${f0(r.current_km)} km` })),
      fmt: (v) => sgn(v, pct), top: 'Grew most', bottom: 'Grew least or shrank',
      color: (v) => (v >= 0 ? 'var(--added)' : 'var(--removed)'),
    },
    {
      id: 'offroad', sort: '-off_now', title: 'Offroad', sub: 'Share of the route on loose surface or trail, now',
      rows: live.filter((r) => r.offroad_share_now != null).map((r) => ({ r, v: r.offroad_share_now, note: `${f0(r.offroad_km_now)} km` })),
      fmt: pct, top: 'Most offroad', bottom: 'Least offroad', color: () => groupColor('loose'),
    },
    {
      id: 'reduced', sort: 'off_change', title: 'Offroad reduced', sub: 'Change in the offroad share, first download → now',
      rows: live.filter((r) => hasHistory(r) && r.offroad_share_now != null && r.offroad_share_first != null)
        .map((r) => ({ r, v: -(r.offroad_share_now - r.offroad_share_first),
          note: `${pct(r.offroad_share_first)} → ${pct(r.offroad_share_now)}` })),
      fmt: (v) => `${v > 0 ? '−' : v < 0 ? '+' : '±'}${Math.abs(Math.round(v * 100))} pts`,
      top: 'Lost most offroad', bottom: 'Gained most offroad',
      color: (v) => (v > 0 ? dirColor('to_paved') : dirColor('to_offroad')),
    },
    study && {
      id: 'closed', sort: '-closed_off', title: 'Offroad closed', sub: 'Offroad km the TET dropped from roads closed to motorcycles while it used them',
      rows: rows.filter((r) => closed.has(r.code) && hasHistory(r)).map((r) => ({ r, v: closed.get(r.code),
        note: r.offroad_km_first ? `${(closed.get(r.code) / r.offroad_km_first * 100).toFixed(1)}% of first offroad km` : '' })),
      fmt: (v) => `${v < 10 && v > 0 ? v.toFixed(1) : f0(v)} km`, top: 'Most closed', bottom: 'Least closed',
      color: () => 'var(--removed)',
      foot: `Not measurable: the Netherlands and Portugal (no full OSM history)${gone ? `, ${gone} (withdrawn as a whole)` : ''} and countries with one download.`,
    },
  ].filter(Boolean);
}

function list(items, max, m, label) {
  return `<div class="rk-col"><div class="rk-h">${esc(label)}</div><ol>${items.map(({ r, v, note }) => {
    const w = max ? Math.max(1.5, Math.abs(v) / max * 100) : 0;
    const t = `${r.name}: ${m.fmt(v)}${note ? ` (${note})` : ''}`;
    return `<li title="${esc(t)}"><a href="track.html?c=${encodeURIComponent(r.code)}">${ccBadge(r.code, r.withdrawn)} <span class="nm">${esc(r.name)}</span></a>
      <span class="rk-v">${esc(m.fmt(v))}</span>
      <span class="rk-bar"><span style="width:${w}%;background:${m.color(v)}"></span></span>
      ${note ? `<span class="rk-n">${esc(note)}</span>` : ''}</li>`;
  }).join('')}</ol></div>`;
}

function card(m) {
  const sorted = [...m.rows].sort((a, b) => b.v - a.v || a.r.name.localeCompare(b.r.name));
  const top = sorted.slice(0, 5);
  const bottom = [...m.rows].sort((a, b) => a.v - b.v || a.r.name.localeCompare(b.r.name)).slice(0, 5)
    .filter((x) => !top.includes(x));
  const max = Math.max(...sorted.map((x) => Math.abs(x.v)));
  const ties = m.id === 'closed' ? sorted.filter((x) => x.v === 0).length : 0;
  const tieNote = m.id !== 'closed' ? '' : `<p class="rk-foot">${ties > 5 ? `${ties} countries dropped no offroad km from such roads; five are shown, alphabetically. ` : ''}` +
    `${esc(m.foot)}</p>`;
  return `<section class="rk-card" id="rk-${m.id}"><h3>${esc(m.title)}</h3><p class="rk-sub">${esc(m.sub)} · ${sorted.length} countries</p>
    <div class="rk-cols">${list(top, max, m, m.top)}${list(bottom, max, m, m.bottom)}</div>${tieNote}
    <a class="rk-more" href="#table&sort=${encodeURIComponent(m.sort)}">All ${sorted.length} countries, sorted by this ↓</a></section>`;
}

export function renderRankings(o, study) {
  const el = document.getElementById('rankings');
  if (!el || !o) return;
  el.innerHTML = measures(o, study).map(card).join('');
}
