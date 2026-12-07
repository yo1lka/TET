import { esc, fetchJson, ccBadge } from './lib/util.js';
import { renderSiteNav, loadCountries } from './components/siteNav.js';
import { renderEvolution } from './components/evolution.js';
import { renderYearMap } from './components/yearMap.js';
import { renderRankings } from './components/rankings.js';
import { renderStudy, verdict } from './components/study.js';
import { renderCountryTable } from './components/countryTable.js';
import { initRatioExplainer } from './components/ratioExplainer.js';
import { restoreScroll } from './core/pageMemory.js';
import './core/analytics.js';

const f0 = (n) => (n == null ? '–' : Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 }));
const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);

function renderKpis(o, study) {
  const el = document.getElementById('kpis');
  if (!el) return;
  const t = o.totals, live = o.countries.filter((r) => !r.withdrawn && r.current_km > 0);
  const gone = o.countries.filter((r) => r.withdrawn).map((r) => r.name).sort();
  const goneList = gone.length < 2 ? gone.join('') : `${gone.slice(0, -1).join(', ')} and ${gone[gone.length - 1]}`;
  const growth = t.first_km ? t.current_km / t.first_km - 1 : null;
  const tile = (label, value, sub) => `<div class="kpi"><div class="kpi-l">${label}</div><div class="kpi-v">${value}</div><div class="kpi-s">${sub}</div></div>`;
  const rr = study?.pooled?.rr_on_never;
  el.innerHTML = [
    tile('TET route now', `${f0(t.current_km)} km`, `${live.length} countries · ${growth == null ? '' : `${growth >= 0 ? '+' : '−'}${Math.round(Math.abs(growth) * 100)}%`} since the first downloads (${f0(t.first_km)} km)`),
    tile('Offroad now', pct(t.offroad_share_now), `loose surface or trail · was ${pct(t.offroad_share_first)} at the first downloads`),
    tile('Route added', `+${f0(t.new_km)} km`, `and ${f0(t.dropped_km)} km dropped${gone.length ? `, incl. ${esc(goneList)} (withdrawn)` : ''}`),
    rr ? tile('TET tracks closed', `${rr.rr.toFixed(2)}×`, 'the rate of comparable tracks next to the TET · <a href="#ratio">what this means</a>') : '',
  ].join('');
}

async function renderGrid() {
  const reg = await loadCountries();
  const el = document.getElementById('cgrid');
  if (!reg || !el) return;
  el.innerHTML = reg.countries.filter((c) => c.has_track || c.analysed).map((c) => c.analysed
    ? `<a class="cc on" href="track.html?c=${encodeURIComponent(c.code)}">${ccBadge(c.code, c.withdrawn)} ${esc(c.name)}</a>`
    : `<span class="cc" title="No usable TET route file"><b>${esc(c.code)}</b> ${esc(c.name)}</span>`).join('');
}

async function main() {
  renderSiteNav('overview');
  renderGrid();
  const tEl = document.getElementById('ctable');
  const vEl = document.getElementById('verdict-body');
  try {
    const [o, study] = await Promise.all([fetchJson('data/overview.json', { optional: true }),
      fetchJson('data/closure_study.json', { optional: true })]);
    if (study) {
      vEl.innerHTML = verdict(study);
      renderStudy(study);
    }
    if (!study || !initRatioExplainer(study)) {
      document.querySelectorAll('[data-needs="study"]').forEach((n) => n.remove());
      if (!study) {
        document.getElementById('verdict')?.remove();
        document.getElementById('study')?.remove();
      }
    }
    if (o) {
      renderKpis(o, study);
      renderRankings(o, study);
      renderCountryTable(o, study);
      document.getElementById('gen').textContent = `Data generated ${o.generated}. ${o.notes} Countries not listed have no usable TET route file.`;
      renderEvolution(o);
      renderYearMap(o);
      return;
    }
    const idx = await fetchJson('data/index.json');
    renderCountryTable({ countries: Object.values(idx.countries).map((s) => ({ ...s, code: s.country })) }, null);
  } catch (e) {
    tEl.innerHTML = `<p class="hint">Could not load the data (${esc(e.message)}). Please reload the page.</p>`;
  } finally {
    restoreScroll();   // Back from a country page: where the reader was, now that the page has its full height
  }
}
main();
