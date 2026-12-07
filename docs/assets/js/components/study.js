import { esc, placeTip } from '../lib/util.js';
import { dirColor } from '../lib/palette.js';

const f0 = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 });
const f1 = (n) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f2 = (n) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pc = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
const pval = (p, bound) => (p == null ? '–' : bound ? `≤ ${p.toPrecision(1)}` : p < 0.001 ? '< 0.001' : `= ${p.toPrecision(2)}`);
const ci = (e) => (e && e.lo != null ? `${f2(e.lo)}–${f2(e.hi)}` : '–');
const times = (x) => `${f2(x)}×`;

function tips(box) {
  const tip = box.querySelector('.tip');
  box.onmousemove = (e) => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tip.style.display = 'none'; return; }
    tip.innerHTML = t.dataset.tip;
    placeTip(tip, box, e.clientX, e.clientY);
  };
  box.onmouseleave = () => { tip.style.display = 'none'; };
}

export function verdict(S) {
  const P = S.pooled, rr = P.rr_on_never, b = P.bootstrap || {}, rem = P.removal || {};
  const lo = b.lo ?? rr.lo, hi = b.hi ?? rr.hi;
  const off = (k) => (rem[k] ? rem[k][1] : 0);
  const dropped = ['open', 'before', 'during', 'after_left', 'closed_now'].reduce((a, k) => a + off(k), 0);
  const answer = hi < 1 ? 'No: TET tracks were closed less often than the tracks beside them.'
    : lo > 1 ? 'Yes: TET tracks were closed more often than the tracks beside them.'
      : 'No clear difference between TET tracks and the tracks beside them.';
  const ep = P.episodes || {};
  return `<p class="v-answer">${esc(answer)}</p>
    <ul class="v-facts">
      <li>Across <b>${P.countries} countries</b> with the full OpenStreetMap history, an offroad track was closed to motorcycles
        <b>${times(rr.rr)}</b> as often while it carried the TET as a comparable track next to it
        (95% interval ${f2(lo)}–${f2(hi)}, allowing for closures that come in bursts). In ${P.sign_test?.lower_on_tet} of
        ${(P.sign_test?.lower_on_tet || 0) + (P.sign_test?.higher_on_tet || 0)} countries with enough data, fewer TET tracks were closed than expected. <a href="#ratio">How this ratio is worked out</a></li>
      <li>Of the <b>${f0(dropped)} km of offroad</b> the TET dropped, <b>${pc(off('open') / dropped)}</b> is still open to motorcycles.
        Only <b>${f0(off('during'))} km</b> (${pc(off('during') / dropped, 1)}) was on roads closed while the TET used them;
        ${f0(off('before'))} km had been closed before.</li>
      <li>Closures do happen: <b>${f0(ep.on?.closures || 0)} TET tracks</b> in ${f0(ep.on?.episodes || 0)} separate episodes since 2020,
        ${f0(ep.on_with_neighbours || 0)} of which also closed neighbouring tracks at the same time, which points to decisions about an area rather than about the TET.</li>
    </ul>
    <p class="v-note">What this cannot show: OpenStreetMap records closures, not anger, and records them late. The TET favours public
      through-routes, which may be closed less often anyway, so the test rules out a large effect, not every local one.
      <a href="#study">How it was tested ↓</a></p>`;
}

function ratesChart(P, width) {
  const R = P.rates, sj = P.since_joined || {};
  const rows = [
    { k: 'never', label: 'Neighbouring tracks', sub: 'never on the TET', e: R.never, c: 'var(--text-3)' },
    { k: 'on', label: 'TET tracks', sub: 'while on the TET', e: R.on, c: 'var(--accent)', strong: true },
    { k: 'start', label: 'on it at the first download', e: sj.start, c: 'var(--accent)', ind: true },
    { k: '0-1', label: 'added later: 1st year', e: sj['0-1'], c: 'var(--accent)', ind: true },
    { k: '1-2', label: '2nd year', e: sj['1-2'], c: 'var(--accent)', ind: true },
    { k: '2-4', label: '3rd–4th year', e: sj['2-4'], c: 'var(--accent)', ind: true },
    { k: '4+', label: '5th year on', e: sj['4+'], c: 'var(--accent)', ind: true },
    { k: 'after', label: 'Tracks the TET left', sub: 'after it left', e: R.after, c: dirColor('same_mix') },
  ].filter((r) => r.e && r.e.rate != null);
  const W = Math.max(340, Math.round(width)), lw = Math.min(230, W * 0.42), rh = 26, m = { t: 22, b: 30, r: 54 };
  const H = m.t + rows.length * rh + m.b, iw = W - lw - m.r;
  const max = Math.ceil(Math.max(...rows.map((r) => r.e.hi)) * 2) / 2;
  const x = (v) => lw + Math.min(v, max) / max * iw;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Closures to motorcycles per 1,000 track-years, with 95% intervals">`;
  for (let v = 0; v <= max + 1e-9; v += max > 3 ? 1 : 0.5) {
    s += `<line x1="${x(v)}" x2="${x(v)}" y1="${m.t - 6}" y2="${H - m.b}" stroke="var(--grid)"/>` +
      `<text x="${x(v)}" y="${H - m.b + 16}" text-anchor="middle" font-size="11" fill="var(--text-3)">${v}</text>`;
  }
  s += `<text x="${lw}" y="12" font-size="11" fill="var(--text-2)">Closures per 1,000 track-years · line = 95% interval</text>`;
  const ref = R.never.rate;
  s += `<line x1="${x(ref)}" x2="${x(ref)}" y1="${m.t - 6}" y2="${H - m.b}" stroke="var(--text-3)" stroke-width="1"/>`;
  rows.forEach((r, i) => {
    const cy = m.t + i * rh + rh / 2;
    s += `<text x="${r.ind ? 18 : 0}" y="${cy + 4}" font-size="12" fill="var(--text${r.ind ? '-2' : ''})"${r.strong ? ' font-weight="600"' : ''}>${esc(r.label)}</text>`;
    s += `<line x1="${x(r.e.lo)}" x2="${x(r.e.hi)}" y1="${cy}" y2="${cy}" stroke="${r.c}" stroke-width="2" stroke-linecap="round"/>`;
    s += `<circle cx="${x(r.e.rate)}" cy="${cy}" r="${r.ind ? 4 : 5.5}" fill="${r.c}" stroke="var(--surface)" stroke-width="2"/>`;
    s += `<text x="${W - 4}" y="${cy + 4}" text-anchor="end" font-size="12" fill="var(--text)">${f2(r.e.rate)}</text>`;
    const tip = `<b>${esc(r.label)}${r.sub ? ` (${esc(r.sub)})` : ''}</b><br>${f2(r.e.rate)} per 1,000 track-years (95%: ${ci(r.e)})<br>` +
      `${f0(r.e.events)} closures in ${f0(r.e.years)} track-years`;
    s += `<rect data-tip="${esc(tip)}" x="0" y="${cy - rh / 2}" width="${W}" height="${rh}" fill="transparent"/>`;
  });
  return s + '</svg>';
}

function forestChart(S, width) {
  const P = S.pooled;
  const rows = S.countries.filter((c) => c.oe && c.oe.e >= 1)
    .sort((a, b) => a.oe.ratio - b.oe.ratio || b.oe.e - a.oe.e);
  const W = Math.max(340, Math.round(width)), lw = Math.min(150, W * 0.3), rh = 22, m = { t: 22, b: 30, r: 72 };
  const all = [...rows.map((c) => ({ label: `${c.code} ${c.name}`, e: c.oe, code: c.code })),
    { label: 'All countries', e: P.oe, pooled: true }];
  const H = m.t + all.length * rh + 8 + m.b, iw = W - lw - m.r, max = 3;
  const x = (v) => lw + Math.min(v, max) / max * iw;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Closures of TET tracks per country, observed divided by expected">`;
  for (const v of [0, 0.5, 1, 1.5, 2, 2.5, 3]) {
    s += `<line x1="${x(v)}" x2="${x(v)}" y1="${m.t - 6}" y2="${H - m.b}" stroke="var(--grid)"/>` +
      `<text x="${x(v)}" y="${H - m.b + 16}" text-anchor="middle" font-size="11" fill="var(--text-3)">${v}${v === 3 ? '+' : ''}</text>`;
  }
  s += `<line x1="${x(1)}" x2="${x(1)}" y1="${m.t - 6}" y2="${H - m.b}" stroke="var(--text-3)"/>`;
  s += `<text x="${x(1) - 6}" y="12" text-anchor="end" font-size="11" fill="var(--text-2)">← fewer closures than beside the TET</text>`;
  s += `<text x="${x(1) + 6}" y="12" font-size="11" fill="var(--text-2)">more →</text>`;
  all.forEach((r, i) => {
    const cy = m.t + i * rh + rh / 2 + (r.pooled ? 8 : 0);
    const c = r.pooled ? 'var(--text)' : 'var(--accent)';
    if (r.pooled) s += `<line x1="0" x2="${W}" y1="${cy - rh / 2 - 4}" y2="${cy - rh / 2 - 4}" stroke="var(--border)"/>`;
    s += `<text x="0" y="${cy + 4}" font-size="12" fill="var(--text)"${r.pooled ? ' font-weight="600"' : ''}>${esc(r.label)}</text>`;
    const hi = Math.min(r.e.hi, max);
    s += `<line x1="${x(r.e.lo)}" x2="${x(hi)}" y1="${cy}" y2="${cy}" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
    if (r.e.hi > max) s += `<path d="M${x(max)} ${cy - 4}l5 4l-5 4z" fill="${c}"/>`;
    if (r.pooled) {
      const cx = x(r.e.ratio);
      s += `<path d="M${cx - 7} ${cy}L${cx} ${cy - 6}L${cx + 7} ${cy}L${cx} ${cy + 6}z" fill="${c}" stroke="var(--surface)" stroke-width="2"/>`;
    } else {
      s += `<circle cx="${x(r.e.ratio)}" cy="${cy}" r="4.5" fill="${c}" stroke="var(--surface)" stroke-width="2"/>`;
    }
    s += `<text x="${W - 4}" y="${cy + 4}" text-anchor="end" font-size="12" fill="var(--text-2)">${f0(r.e.o)} / ${f1(r.e.e)}</text>`;
    const tip = `<b>${esc(r.label)}</b><br>${f0(r.e.o)} TET tracks closed; ${f1(r.e.e)} expected at the neighbours' rate<br>` +
      `Observed ÷ expected: ${f2(r.e.ratio)} (95%: ${ci(r.e)})`;
    s += `<rect data-tip="${esc(tip)}" x="0" y="${cy - rh / 2}" width="${W}" height="${rh}" fill="transparent"/>`;
  });
  return s + '</svg>';
}

const TIMING = [
  { k: 'open', label: 'Still open to motorcycles', c: 'var(--route-old)' },
  { k: 'before', label: 'Already closed when the TET used it', c: 'var(--text-3)' },
  { k: 'during', label: 'Closed while the TET used it', c: 'var(--removed)' },
  { k: 'after_left', label: 'Closed after the TET left', c: () => dirColor('to_offroad') },
  { k: 'closed_now', label: 'Closed now, date unknown', c: 'var(--text-3)' },
];

function droppedBars(P) {
  const rem = P.removal || {};
  const rows = TIMING.filter((t) => rem[t.k] && rem[t.k][1] > 0.05);
  const tot = rows.reduce((a, t) => a + rem[t.k][1], 0);
  const max = Math.max(...rows.map((t) => rem[t.k][1]));
  return `<div class="hb">${rows.map((t) => {
    const km = rem[t.k][1], col = typeof t.c === 'function' ? t.c() : t.c;
    return `<div class="hb-row" data-tip="${esc(`<b>${t.label}</b><br>${f0(km)} km of offroad route, ${f0(rem[t.k][2])} roads`)}">
      <span class="hb-l">${esc(t.label)}</span>
      <span class="hb-bar"><span style="width:${Math.max(0.6, km / max * 100)}%;background:${col}"></span></span>
      <span class="hb-v">${f0(km)} km <span class="muted-i">${pc(km / tot, km / tot < 0.1 ? 1 : 0)}</span></span></div>`;
  }).join('')}</div>`;
}

function currentList(S) {
  const rows = S.countries.filter((c) => c.current && c.current.km > 100)
    .map((c) => ({ c, v: c.current.closed_km / c.current.km })).sort((a, b) => b.v - a.v).slice(0, 5);
  return rows.map(({ c, v }) => `<li><a href="track.html?c=${encodeURIComponent(c.code)}"><b>${esc(c.code)}</b> ${esc(c.name)}</a>
    <span>${f0(c.current.closed_km)} km · ${pc(v, 1)}</span></li>`).join('');
}

function hotspots(P) {
  const hs = (P.episodes?.hotspots || []).slice(0, 5);
  const since = { start: 'on the TET since the first download', '0-1': 'within a year of joining the TET',
    '1-2': '1–2 years after joining the TET', '2-4': '2–4 years after joining', '4+': '4+ years after joining' };
  return hs.map((h) => {
    const when = h.first === h.last ? h.first : `${h.first} to ${h.last}`;
    const osm = `https://www.openstreetmap.org/#map=12/${h.lat}/${h.lon}`;
    return `<li><a href="track.html?c=${encodeURIComponent(h.code)}"><b>${esc(h.code)}</b> ${esc(h.name)}</a>,
      ${esc(when)}: <b>${h.on}</b> TET track${h.on === 1 ? '' : 's'}${h.never ? ` and ${h.never} neighbouring` : ', no neighbouring track'}
      (${esc(h.since.map((k) => since[k] || k).join('; '))}) · <a href="${osm}" rel="noopener">map</a></li>`;
  }).join('');
}

function robustness(S) {
  const P = S.pooled, sc = P.split_check || {};
  const row = (name, e, note, val) => `<tr><td>${name}</td><td>${val ?? (e?.rr != null ? times(e.rr) : '–')}</td><td>${e?.lo != null ? ci(e) : '–'}</td><td>${note}</td></tr>`;
  const het = P.heterogeneity || {};
  return `<div class="tbl"><table class="rob"><thead><tr><th>Estimate</th><th>TET vs neighbours</th><th>95% interval</th><th>What it checks</th></tr></thead><tbody>
    ${row('Rate ratio, stratified', P.rr_on_never, `Main result. Same country, year, road type and road size. p ${pval(P.rr_on_never.p)}`)}
    ${row('Same area and year', P.rr_local, 'Compared only within ~25 km squares: regional rules and local mappers are the same')}
    ${row('Cluster bootstrap', { rr: P.rr_on_never.rr, ...P.bootstrap }, `Areas resampled ${P.bootstrap?.reps} times: closures come in bursts. p ${pval(P.bootstrap?.p, P.bootstrap?.p_is_bound)}`)}
    ${row('Countries pooled, random effects', { rr: het.random_rr, lo: het.random_lo, hi: het.random_hi }, `${het.countries} countries; they differ (I² ${pc(het.i2 || 0)}) but agree on the direction`)}
    ${row('Observed ÷ expected', { rr: P.oe.ratio, lo: P.oe.lo, hi: P.oe.hi }, `${f0(P.oe.o)} TET tracks closed, ${f0(P.oe.e)} expected at the neighbours' rate`)}
    ${row('Long tracks only', P.rr_on_never_long_track, 'Tracks of 30+ mapped points on both sides: like for like')}
    ${row('Wider outcome', P.rr_on_never_wider, 'Also counts a track re-tagged as a path or as abandoned')}
    ${row('Closed by today, ways edited since', P.cohort_rr_edited, 'Only roads someone edited after the first download: TET riders may map more on TET roads')}
    ${row('After the TET left', P.rr_after_never, 'Tracks the TET dropped, vs neighbours: no delayed reaction either')}
    <tr><td>Countries</td><td colspan="2">${P.sign_test?.lower_on_tet} lower, ${P.sign_test?.higher_on_tet} higher</td><td>Sign test over countries with at least one expected closure: p ${pval(P.sign_test?.p)}</td></tr>
    <tr><td>Closed pieces split off</td><td colspan="2">${f2(sc.tet?.born_closed_per_100km ?? 0)} vs ${f2(sc.never?.born_closed_per_100km ?? 0)} km per 100 km</td><td>A closure on a long road is often mapped as a new, closed piece; such pieces are rarer along the TET too</td></tr>
  </tbody></table></div>`;
}

function method(S) {
  const p = S.params;
  return `<details class="method"><summary>Method and limits</summary>
    <p><b>Data.</b> Every TET track download since 2020 (the route of each version) and the full OpenStreetMap history of every road within
      about 100 m of any TET line in ${S.pooled.countries} countries. Countries without a full OSM history (the Netherlands, Portugal) and the five
      countries with one download are left out of the test; the current-route figures include them.</p>
    <p><b>Groups.</b> A road is on the TET in a version when the route runs ${p.ON_MIN_M} m along it (a point every ${p.STEP_M} m, nearest road within
      ${p.RADIUS_M} m). Neighbours are the roads the route never runs along: tracks that cross or branch off it, in the same places and mapped
      by the same people. Both groups are offroad (loose surface or trail) and open to motorcycles at the first download.</p>
    <p><b>Closure.</b> The first later OSM version whose access tags shut the road to motorcycles (motorcycle, motor_vehicle, vehicle or access =
      no, private, destination, agricultural, forestry…). Barriers and signs are not counted: they are only mapped near the route, which would
      favour finding them on TET roads.</p>
    <p><b>Time.</b> Each road is followed from the first download to its closure or today, split by calendar year and by whether it was on the
      TET (plus ${p.WINDOW_DAYS} days after it left, as closures are mapped late), had left it, or never carried it. Time before a road joined the
      TET is left out: the TET only adds open roads, so that time could not contain a closure.</p>
    <p><b>Statistics.</b> Mantel-Haenszel rate ratio stratified by country, year, road type and road size, with the Greenland-Robins interval and the
      Mantel-Haenszel test; a bootstrap that resamples ~25 km areas; a random-effects pool of the countries (DerSimonian-Laird) with Cochran's Q;
      a sign test over countries. Closures within ${p.EPISODE_KM} km and ${p.EPISODE_DAYS} days of each other are counted as one episode.</p>
    <p><b>Limits.</b> OpenStreetMap is a proxy: closures are mapped late or never, and some access tags are wrong. The TET chooses public through-routes,
      which may be closed less often in any case, so a lower rate does not prove the TET protects a track; it does show that TET tracks are not
      where closures concentrate. Whole routes the TET withdrew are outside the test: Romania's in 2024 (TET's notice cited doubts about
      legal and sustainable tracks), Belarus's, suspended in 2023, and Estonia's, taken down in December 2026 for maintenance until spring.
      Such decisions do not show up as closures of single roads.</p>
  </details>`;
}

export function renderStudy(S) {
  const el = document.getElementById('study-body');
  if (!el || !S) return;
  const P = S.pooled, cur = P.current || {};
  const gone = S.countries.filter((c) => c.withdrawn).map((c) => c.name).sort();
  const goneList = gone.length < 2 ? gone.join('') : `${gone.slice(0, -1).join(', ')} and ${gone[gone.length - 1]}`;
  el.innerHTML = `
    <div class="st-grid">
      <section class="st-card"><h3>How often tracks were closed</h3>
        <p class="hint">Offroad tracks open to motorcycles at the first download. Grey line: neighbouring tracks' rate.</p>
        <div class="chart" id="stRates"></div></section>
      <section class="st-card"><h3>Country by country</h3>
        <p class="hint">TET tracks closed ÷ expected at the neighbours' rate (countries with at least one expected). Right: observed / expected. <a href="#ratio">Explained</a></p>
        <div class="chart" id="stForest"></div></section>
      <section class="st-card"><h3>Where the dropped offroad went</h3>
        <p class="hint">Offroad km the TET dropped since the first download, by the state of the road in OpenStreetMap.
          Not included: the ${f0(((P.removal || {}).withdrawn || [0, 0])[1])} offroad km of the ${gone.length === 1 ? 'route' : 'routes'} TET withdrew as a whole (${esc(goneList)}).</p>
        <div class="chart" id="stDropped">${droppedBars(P)}<div class="tip"></div></div></section>
      <section class="st-card"><h3>Where to look</h3>
        <p class="hint">The largest closure episodes on TET tracks (same place, same month).</p>
        <ol class="hot">${hotspots(P)}</ol>
        <p class="hint">Today's route on roads OpenStreetMap marks closed to motorcycles: <b>${f0(cur.closed_km)} km</b>
          (${pc(cur.closed_km / cur.km, 1)}), plus ${f0(cur.nonmotor_km)} km on paths and other ways closed by default. Highest shares:</p>
        <ol class="cur">${currentList(S)}</ol></section>
    </div>
    <h3 class="st-h">Every way of measuring it gives the same answer</h3>
    ${robustness(S)}
    ${method(S)}
    <p class="muted">Data generated ${esc(S.generated.slice(0, 10))}. Road data © OpenStreetMap contributors (ODbL).</p>`;
  const draw = () => {
    const r = el.querySelector('#stRates'), f = el.querySelector('#stForest');
    r.innerHTML = ratesChart(P, r.clientWidth - 16) + '<div class="tip"></div>';
    f.innerHTML = forestChart(S, f.clientWidth - 16) + '<div class="tip"></div>';
    tips(r); tips(f);
  };
  draw();
  tips(el.querySelector('#stDropped'));
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 150); });
}
