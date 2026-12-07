import { esc } from '../lib/util.js';
import { dirColor } from '../lib/palette.js';

const f0 = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 });
const f1 = (n) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f2 = (n) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const times = (x) => `${f2(x)}×`;
const range = (e) => (e && e.lo != null ? `${f2(e.lo)}–${f2(e.hi)}` : '–');
const date = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const span = (h) => (h.first === h.last ? `on ${date(h.first)}` : `from ${date(h.first)} to ${date(h.last)}`);
const SMALL = 4;   // countries expecting fewer closures than this are not judged one by one

function bars(rows) {
  const max = Math.max(...rows.map((r) => r.e.rate));
  return `<div class="rx-bars">${rows.map((r) => `<div class="rx-row${r.ind ? ' ind' : ''}">
      <span class="rx-l">${esc(r.label)}${r.note ? `<span class="rx-n">${esc(r.note)}</span>` : ''}</span>
      <span class="rx-track"><span style="width:${Math.max(1, r.e.rate / max * 100)}%;background:${r.c}"></span></span>
      <span class="rx-v"><b>${f2(r.e.rate)}</b></span></div>`).join('')}
    <div class="rx-unit">closures per 1,000 track-years</div></div>`;
}

function scale(rr, lo, hi) {
  const x = (v) => `${Math.min(100, Math.max(0, v / 2 * 100))}%`;
  return `<div class="rx-scale" role="img" aria-label="Ratio ${times(rr)}, 95% range ${f2(lo)} to ${f2(hi)}; 1 means no difference">
    <div class="rx-axis"></div>
    <div class="rx-band" style="left:${x(lo)};width:calc(${x(hi)} - ${x(lo)})"></div>
    <div class="rx-one" style="left:${x(1)}"><span>1 = no difference</span></div>
    <div class="rx-dot" style="left:${x(rr)}"><span>${times(rr)}</span></div>
    ${[0, 0.5, 1.5, 2].map((t) => `<div class="rx-tick" style="left:${x(t)}">${t === 2 ? '2×' : t}</div>`).join('')}
    <div class="rx-ends"><span>← TET tracks closed less often</span><span>more often →</span></div>
  </div>`;
}

function content(S) {
  const P = S.pooled, R = P.rates, rr = P.rr_on_never, b = P.bootstrap || {}, sj = P.since_joined || {};
  const oe = P.oe, het = P.heterogeneity || {}, st = P.sign_test || {}, co = P.cohort || {};
  const crude = R.on.rate / R.never.rate;
  const per10 = Math.round(rr.rr * 10);
  const lo = b.lo ?? rr.lo, hi = b.hi ?? rr.hi;

  const cs = S.countries.filter((c) => c.oe && c.oe.e > 0).sort((a, c) => c.oe.e - a.oe.e);
  const big = cs.filter((c) => c.oe.e >= SMALL), small = cs.filter((c) => c.oe.e < SMALL);
  const swing = [...small].filter((c) => c.oe.o > 0).sort((a, c) => c.oe.ratio - a.oe.ratio)[0];

  const hot = [...(P.episodes?.hotspots || [])].sort((a, c) => c.on - a.on);
  const burst = hot.slice(0, 2).map((h) => `${h.on} TET tracks in ${esc(h.name)} ${span(h)}`);
  const y2 = hot.filter((h) => h.since?.length === 1 && h.since[0] === '1-2');
  const y2n = y2.reduce((a, h) => a + h.on, 0);
  const y2e = sj['1-2'];
  const y2rest = y2e && y2n ? (y2e.events - y2n) / y2e.years * 1000 : null;
  const y2names = [...new Set(y2.map((h) => h.name))];

  const row = (name, e, note) => `<tr><td>${name}</td><td>${e?.rr != null ? times(e.rr) : '–'}</td><td>${range(e)}</td><td>${note}</td></tr>`;

  return `<header class="dlg-head"><h2 id="rx-title">The closure ratio, explained</h2>
      <button type="button" class="dlg-x" aria-label="Close">×</button></header>
    <div class="dlg-body">
      <p class="rx-lead"><b>${times(rr.rr)}</b>: while an offroad track was part of the TET, it was closed to motorcycles at
        <b>${f2(rr.rr)} times</b> the rate of a comparable track right next to it. Put simply: for every 10 closures you would
        expect if the TET made no difference, about ${per10} happened.</p>
      ${scale(rr.rr, lo, hi)}

      <h3>1. The question it answers</h3>
      <p>Tracks get closed all the time for reasons that have nothing to do with the TET: forestry work, a landowner's gate,
        a new protected area, or a mapper correcting an old mistake. So "were TET tracks closed?" is the wrong question: yes,
        <b>${f0(R.on.events)}</b> were. The useful question is whether they were closed <i>more often than they would have been anyway</i>.
        That needs something to compare with.</p>

      <h3>2. The comparison: the tracks next to the TET</h3>
      <p>The <b>neighbours</b> are offroad tracks within about 100 m of a TET line that the route never used: tracks that cross the
        trail or branch off it. They lie in the same valleys and forests, fall under the same local rules and are edited by the same
        OpenStreetMap mappers. The one thing that differs is the TET. If riders on the TET made locals close tracks, TET tracks would
        be closed more often than these.</p>
      <p>Both groups start equal: every track counted was offroad (loose surface or trail) and open to motorcycles at the country's
        first TET download. A "track" here is one OpenStreetMap way, a stretch of road usually a few hundred metres long:
        ${co.on?.ways ? `<b>${f0(co.on.ways)}</b> used by the TET and <b>${f0(co.never.ways)}</b> beside it.` : ''}</p>
      <p>A <b>closure</b> is the first edit that shuts the track to motorcycles in its access tags (motorcycle, motor vehicle or access
        set to no, private, forestry, agricultural and the like). Gates and signs are not counted: the data holds the whole of every TET
        road but only the first hundred metres or so of a neighbour, so they would turn up more often on the TET just because more of
        it is visible.</p>

      <h3>3. Counting fairly: closures per track-year</h3>
      <p>There are ${co.on?.ways ? `${Math.round(co.never.ways / co.on.ways)} times` : 'many'} more neighbours than TET tracks, and each track is followed for a different time: some joined the TET
        in 2020, others in 2025. So closures are counted against the time each track was watched. One track watched for one year is
        one <b>track-year</b>; a track on the TET from mid-2023 until today adds about three and a half TET track-years.</p>
      <div class="tbl"><table class="rx-t"><thead><tr><th></th><th>TET tracks<br>while on the TET</th><th>Neighbouring<br>tracks</th></tr></thead><tbody>
        <tr><td>Closures</td><td>${f0(R.on.events)}</td><td>${f0(R.never.events)}</td></tr>
        <tr><td>Track-years watched</td><td>${f0(R.on.years)}</td><td>${f0(R.never.years)}</td></tr>
        <tr class="tot"><td>Closures per 1,000 track-years</td><td>${f2(R.on.rate)}</td><td>${f2(R.never.rate)}</td></tr>
      </tbody></table></div>
      <p class="rx-sum">${f2(R.on.rate)} ÷ ${f2(R.never.rate)} = <b>${f2(crude)}</b>: the raw ratio.</p>
      ${bars([
        { label: 'Neighbouring tracks', e: R.never, c: 'var(--text-3)' },
        { label: 'TET tracks, while on the TET', e: R.on, c: 'var(--accent)' },
        R.after && { label: 'TET tracks, after it left', e: R.after, c: dirColor('same_mix'), note: `${times(P.rr_after_never.rr)} the neighbours: no delayed reaction` },
      ].filter(Boolean))}
      <p>Two rules keep the count honest:</p>
      <ul>
        <li>A track's time on the TET runs until ${esc(String(S.params?.WINDOW_DAYS ?? 180))} days after it left the route, because closures are often
          mapped months late. A closure just after the TET dropped a track still counts against the TET.</li>
        <li>Time before a track joined the TET is not counted at all. The TET only adds open tracks, so that time could never hold a
          closure; counting it would flatter the TET.</li>
      </ul>

      <h3>4. Like with like: from ${f2(crude)} to ${f2(rr.rr)}</h3>
      <p>The raw ratio mixes very different places and years: Great Britain has many closures and many neighbours, Montenegro almost
        none of either, and mapping habits change from year to year. So the comparison is first made inside small groups, each holding
        one country, one calendar year, one road type (mapped as a track or as another kind of road) and one size of way (short, medium
        or long by its number of mapped points). The groups are then combined, those with more data weighing more (the Mantel-Haenszel
        method). That gives <b>${times(rr.rr)}</b>, the headline ratio.</p>

      <h3>5. Country by country: "Closed ÷ expected"</h3>
      <p>The same idea gives one number per country, the table's <b>Closed ÷ expected</b> column:</p>
      <ol>
        <li>Take the neighbours' closure rate in each group (country, year, road type, size).</li>
        <li>Apply it to the TET's own track-years in that group and add up. That is <b>Expected</b>: the closures the TET would have
          had if it made no difference.</li>
        <li>Divide the closures that happened by it. 1 means no difference; below 1, fewer TET tracks were closed than expected;
          above 1, more.</li>
      </ol>
      <div class="tbl"><table class="rx-t"><thead><tr><th>Country</th><th>Closed</th><th>Expected</th><th>Closed ÷ expected</th><th>95% range</th></tr></thead><tbody>
        ${big.map((c) => `<tr><td>${esc(c.name)}</td><td>${f0(c.oe.o)}</td><td>${f1(c.oe.e)}</td><td><b>${times(c.oe.ratio)}</b></td><td>${range(c.oe)}</td></tr>`).join('')}
        <tr class="tot"><td>All ${P.countries} countries</td><td>${f0(oe.o)}</td><td>${f1(oe.e)}</td><td><b>${times(oe.ratio)}</b></td><td>${range(oe)}</td></tr>
      </tbody></table></div>
      <p>${small.length} more countries expected fewer than ${SMALL} closures each. There one closure more or less swings the ratio
        wildly${swing ? ` (${esc(swing.name)}: ${f0(swing.oe.o)} closure${swing.oe.o === 1 ? '' : 's'} against ${f1(swing.oe.e)} expected
        is ${times(swing.oe.ratio)}, with a 95% range of ${range(swing.oe)})` : ''}, so they are not judged one by one, but they count in
        the totals. ${st.lower_on_tet != null ? `Of the ${st.lower_on_tet + st.higher_on_tet} countries with at least one expected closure,
        <b>${st.lower_on_tet}</b> came out below 1 and ${st.higher_on_tet} above.` : ''} The totals row (${times(oe.ratio)}) and the headline
        ${times(rr.rr)} make the same like-with-like comparison and only weigh the groups differently: the totals by the TET's own
        track-years, the headline by how much data both sides have.</p>

      <h3>6. How sure is it?</h3>
      <p>The 95% range shows where the true ratio most likely lies, given how much data there is. Counting each closure on its own,
        it is <b>${range(rr)}</b>. But closures come in bursts: one mapper, one day, a whole valley${burst.length ? ` (the largest:
        ${burst.join('; ')})` : ''}. Treating each ~25 km area as one unit and resampling the areas ${f0(b.reps || 500)} times widens the
        range to <b>${f2(lo)}–${f2(hi)}</b>. Even the top of that range means TET tracks were closed at about half the neighbours' rate;
        a TET that doubled closures would show 2×, far outside it.</p>
      <p>Other ways of counting give the same answer:</p>
      <div class="tbl"><table class="rx-t rob"><thead><tr><th>Counted as</th><th>Ratio</th><th>95% range</th><th>Why</th></tr></thead><tbody>
        ${row('Same area and year only', P.rr_local, 'Within ~25 km squares: same regional rules, same mappers')}
        ${row('Countries allowed to differ', { rr: het.random_rr, lo: het.random_lo, hi: het.random_hi }, 'They do differ, but all lean the same way')}
        ${row('Also re-tags to path or abandoned', P.rr_on_never_wider, 'A wider idea of "closed"')}
        ${row('Long tracks only', P.rr_on_never_long_track, '30 or more mapped points on both sides')}
        ${row('Only roads edited since the first download', P.cohort_rr_edited, 'TET riders may map their roads more often')}
      </tbody></table></div>

      <h3>7. Does closure follow opening?</h3>
      <p>If the arrival of TET riders provoked closures, they would show up in the first years after a track joined the TET.
        The rate by time on the TET:</p>
      ${bars([
        { label: 'Neighbouring tracks', e: R.never, c: 'var(--text-3)' },
        sj.start && { label: 'On the TET at the first download', e: sj.start, c: 'var(--accent)' },
        sj['0-1'] && { label: 'Added later: 1st year', e: sj['0-1'], c: 'var(--accent)' },
        sj['1-2'] && { label: '2nd year', e: sj['1-2'], c: 'var(--accent)', ind: true },
        sj['2-4'] && { label: '3rd–4th year', e: sj['2-4'], c: 'var(--accent)', ind: true },
        sj['4+'] && { label: '5th year on', e: sj['4+'], c: 'var(--accent)', ind: true },
      ].filter(Boolean))}
      ${y2e ? `<p>The first year is low (${f2(sj['0-1']?.rate ?? 0)}). The second year is the one stretch close to the neighbours' rate
        (${f2(y2e.rate)})${y2rest != null ? `, and most of it is ${y2.length} burst${y2.length === 1 ? '' : 's'} (${esc(y2names.join(' and '))}:
        ${y2n} of its ${y2e.events} closures); without ${y2.length === 1 ? 'it' : 'them'} it is about ${f1(y2rest)}` : ''}. After that it stays low.
        No pattern of closures following the TET's arrival.</p>` : ''}

      <h3>8. What the ratio does not say</h3>
      <ul>
        <li><b>It does not prove the TET protects tracks.</b> The TET is built from public through-routes, which are probably closed less
          often than a forestry spur or a farm drive next to them, whoever rides them. Part of the gap is that choice.</li>
        <li><b>OpenStreetMap records closures, not anger,</b> and often late or never. That affects both groups alike, except that TET
          riders may map their own roads more, which would make TET closures easier to find, not harder.</li>
        <li><b>It speaks for the TET as a whole.</b> A local conflict over one track can still be real; the test rules out a large,
          general effect. Whole routes the TET withdrew (Romania in 2024, Belarus in 2023, Estonia for maintenance in 2026) are outside it: those were decisions about
          a country, not closures of single tracks.</li>
      </ul>
      <p class="rx-foot"><a href="#study">Charts and the full method: the closure test ↓</a></p>
    </div>`;
}

let dlg = null, back = null;

function open(viaHash) {
  if (!dlg || dlg.open) return;
  back = viaHash ? location.pathname + location.search : location.href;
  if (location.hash !== '#ratio') history.replaceState(history.state, '', '#ratio');
  dlg.showModal();
  dlg.scrollTop = 0;
}

export function initRatioExplainer(S) {
  if (!S?.pooled?.rr_on_never || !S.pooled.rates?.on) return false;
  dlg = document.createElement('dialog');
  dlg.className = 'dlg';
  dlg.id = 'ratio-dlg';
  dlg.setAttribute('aria-labelledby', 'rx-title');
  dlg.innerHTML = content(S);
  document.body.append(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });   // backdrop
  dlg.querySelector('.dlg-x').addEventListener('click', () => dlg.close());
  dlg.querySelector('.rx-foot a').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => {
    if (location.hash === '#ratio') history.replaceState(history.state, '', back || location.pathname + location.search);
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href="#ratio"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;   // new tab: opens there from the address
    e.preventDefault();
    open(false);
  });
  addEventListener('hashchange', () => { if (location.hash === '#ratio') open(true); });
  if (location.hash === '#ratio') open(true);
  return true;
}
