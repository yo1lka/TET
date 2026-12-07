import { esc, isDark, decodePolyline, fetchJson } from '../lib/util.js';
import { groupColor } from '../lib/palette.js';
import { recall, remember } from '../core/pageMemory.js';

const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min';
const TILES = {
  light: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
};
const ATTR = 'Tiles © Esri, HERE, Garmin · © OpenStreetMap contributors · Borders: Natural Earth';
const GROUP_LABEL = { hard: 'Hard surface', loose: 'Loose (gravel, dirt, sand)', trail: 'Trail / field', unknown: 'Unknown' };
const PLAY_MS = 1600;

const f0 = (n) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 });
const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const label = (d) => (d === 'now' ? 'Now' : d.slice(0, 4));

function loadLeaflet() {
  if (window.L) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${LEAFLET}.css` });
    const js = Object.assign(document.createElement('script'), { src: `${LEAFLET}.js`, onload: resolve, onerror: () => reject(new Error('map library')) });
    document.head.append(css, js);
  });
}

const routes = new Map();
function route(key, precision) {
  if (!routes.has(key)) {
    routes.set(key, fetchJson(`data/years/geom/${key}.json`).then((r) => r.chains.flatMap(([line, marks]) => {
      const pts = decodePolyline(line, precision);
      return marks.map(([g, i], j) => ({ g, latlngs: pts.slice(i, (marks[j + 1]?.[1] ?? pts.length - 1) + 1) }))
        .filter((p) => p.latlngs.length > 1);
    })).catch((e) => { routes.delete(key); throw e; }));
  }
  return routes.get(key);
}

export function renderYearMap(o) {
  const el = document.getElementById('ymap');
  const S = o?.snapshots;
  if (!el || !S?.totals?.length) return;
  const names = Object.fromEntries(o.countries.map((c) => [c.code, c.name]));
  const dates = S.dates;
  const mem = recall('ymap');
  let I = null, map = null, base = null, playing = null, token = 0;
  let cur = mem && dates.includes(mem.d) ? dates.indexOf(mem.d) : dates.length - 1;
  const layers = {};

  el.innerHTML = `<div class="ym-bar">
      <div class="seg ym-years" role="group" aria-label="Year">${dates.map((d, i) =>
        `<button type="button" data-i="${i}" aria-pressed="${i === cur}" title="${d === 'now' ? 'Latest downloads' : `1 January ${d.slice(0, 4)}`}">${label(d)}</button>`).join('')}</div>
      <button type="button" class="tv-btn ym-play" aria-pressed="false">▶ Play</button>
      <label class="ym-opt" title="Draw each changed country's route of the year before underneath, in grey: grey without colour on top was dropped, colour without grey was added">
        <input type="checkbox" class="ym-prev"> Year before underneath</label>
    </div>
    <div class="ym-stats" aria-live="polite"></div>
    <div class="ym-map" role="region" aria-label="Map of the TET route in the selected year"><p class="hint">The map loads when you scroll here.</p></div>
    <div class="ym-legend"></div>
    <p class="muted ym-note">Lines are simplified for this overview; click a country for its full map and history.
      Where a country's downloads start later in a year, that year shows its first download.</p>`;
  const $ = (s) => el.querySelector(s);
  const mapEl = $('.ym-map');
  if (mem?.prev) $('.ym-prev').checked = true;
  const keep = () => remember('ymap', { d: dates[cur], prev: $('.ym-prev').checked,
    ...(map ? { c: [+map.getCenter().lat.toFixed(4), +map.getCenter().lng.toFixed(4)], z: map.getZoom() } : {}) });

  function stats(i) {
    const t = S.totals[i], prev = S.totals[i - 1], d = dates[i];
    const when = d === 'now' ? 'Now (latest downloads)' : `1 January ${d.slice(0, 4)}`;
    const diff = prev ? t.km - prev.km : null;
    $('.ym-stats').innerHTML = `<b>${esc(when)}</b> · <b>${f0(t.km)} km</b> in ${t.countries.length} countries · ${pct(t.offroad_share)} offroad` +
      (diff != null ? ` · ${diff >= 0 ? '+' : '−'}${f0(Math.abs(diff))} km since 1 Jan ${prev.date.slice(0, 4)}` : '') +
      (t.first_record ? ' · <span class="muted-i">some countries shown with their first download</span>' : '');
    const known = S.groups.reduce((a, g) => a + (t.by_group[g] || 0), 0) || 1;
    $('.ym-legend').innerHTML = S.groups.map((g) => `<span class="ym-lg"><span class="ln" style="background:${groupColor(g)}"></span>${GROUP_LABEL[g] || g}
        <b>${f0(t.by_group[g] || 0)} km</b> <span class="muted-i">${pct((t.by_group[g] || 0) / known)}</span></span>`).join('') +
      ($('.ym-prev').checked && i > 0 ? '<span class="ym-lg"><span class="ln prev"></span>Route a year before, where it changed</span>' : '');
  }

  function countryTip(cc, d) {
    const s = S.countries[cc]?.[d];
    if (!s) return esc(names[cc] || cc);
    return `<b>${esc(names[cc] || cc)}</b><br>${s.first_record ? 'First download' : 'Route of'} ${esc(day(s.version))} · ${f0(s.km)} km` +
      `${s.offroad_share != null ? ` · ${pct(s.offroad_share)} offroad` : ''}<br><span class="muted-i">Click for the country's page</span>`;
  }

  async function draw(i) {
    const t = ++token, d = dates[i], keys = I.years[d] || {};
    const prevD = $('.ym-prev').checked && i > 0 ? dates[i - 1] : null;
    const prevKeys = prevD ? Object.entries(I.years[prevD] || {}).filter(([cc, k]) => keys[cc] !== k) : [];
    $('.ym-stats').classList.add('loading');
    let cur_, prev_;
    try {
      [cur_, prev_] = await Promise.all([
        Promise.all(Object.entries(keys).map(([cc, k]) => route(k, I.precision).then((p) => [cc, p]))),
        Promise.all(prevKeys.map(([cc, k]) => route(k, I.precision).then((p) => [cc, p]))),
      ]);
    } catch (e) {
      $('.ym-stats').insertAdjacentHTML('beforeend', ' · <b>Some lines could not be loaded.</b> Please reload the page.');
      return;
    } finally {
      if (t === token) $('.ym-stats').classList.remove('loading');
    }
    if (t !== token) return;   // another year was picked meanwhile
    const oldColor = getComputedStyle(document.documentElement).getPropertyValue('--route-old').trim();
    const prevGroup = L.layerGroup(prev_.map(([, pieces]) =>
      L.polyline(pieces.map((p) => p.latlngs), { color: oldColor, weight: 6, opacity: 0.75, interactive: false })));
    const curGroup = L.layerGroup(cur_.map(([cc, pieces]) => {
      const byGroup = I.groups.map((name, gi) => [name, pieces.filter((p) => p.g === gi).map((p) => p.latlngs)]).filter(([, ls]) => ls.length);
      const g = L.featureGroup(byGroup.map(([name, ls]) => L.polyline(ls, { color: groupColor(name), weight: 2.2, opacity: 0.95 })));
      g.bindTooltip(countryTip(cc, d), { sticky: true });
      g.on('mouseover', () => { g.setStyle({ weight: 4 }); shade(cc); })
        .on('mouseout', () => { g.setStyle({ weight: 2.2 }); unshade(); });
      g.on('click', () => { location.href = `track.html?c=${encodeURIComponent(cc)}${S.countries[cc]?.[d] ? `#v=${S.countries[cc][d].version}` : ''}`; });
      return g;
    }));
    unshadeNow();
    layers.prev?.remove(); layers.cur?.remove();
    layers.prev = prevGroup.addTo(map);
    layers.cur = curGroup.addTo(map);
    return true;
  }

  function select(i) {
    cur = Math.max(0, Math.min(dates.length - 1, i));
    el.querySelectorAll('.ym-years button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.i === cur)));
    stats(cur);
    keep();
    return map ? draw(cur) : Promise.resolve();
  }

  let outlines = null, shaded = null, want = null, unshadeTimer = null;
  const loadOutlines = () => (outlines ??= fetchJson('data/years/outlines.json', { optional: true })
    .then((o) => Object.fromEntries(Object.entries(o?.countries || {}).map(([cc, rings]) =>
      [cc, rings.map((r) => decodePolyline(r, o.precision))])))
    .catch(() => ({})));
  function shade(cc) {
    clearTimeout(unshadeTimer);
    want = cc;
    if (shaded?.cc === cc) return;
    unshadeNow();
    want = cc;
    loadOutlines().then((O) => {
      if (want !== cc || shaded || !O[cc]?.length) return;
      const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
      shaded = { cc, layer: L.polygon(O[cc], { pane: 'ymShade', interactive: false, fillRule: 'evenodd', fillColor: '#000',
        fillOpacity: isDark() ? 0.55 : 0.2, color: css('--text-2'), weight: 1.3, opacity: 0.9, smoothFactor: 0.5 }).addTo(map) };
    });
  }
  function unshadeNow() {
    clearTimeout(unshadeTimer);
    want = null;
    shaded?.layer.remove();
    shaded = null;
  }
  const unshade = () => { clearTimeout(unshadeTimer); unshadeTimer = setTimeout(unshadeNow, 80); };

  function setBase() {
    base?.remove();
    base = L.tileLayer(TILES[isDark() ? 'dark' : 'light'], { maxZoom: 16, attribution: ATTR }).addTo(map);
  }

  function stop() {
    clearTimeout(playing); playing = null;
    const b = $('.ym-play'); b.setAttribute('aria-pressed', 'false'); b.textContent = '▶ Play';
  }
  async function step() {
    if (cur >= dates.length - 1) { stop(); return; }
    await select(cur + 1);
    if (playing) playing = setTimeout(step, PLAY_MS);
  }

  async function init() {
    try {
      [I] = await Promise.all([fetchJson('data/years/index.json'), loadLeaflet()]);
    } catch (e) {
      mapEl.innerHTML = `<p class="hint">The map could not be loaded (${esc(e.message)}). Please reload the page.</p>`;
      return;
    }
    mapEl.innerHTML = '';
    const b = I.bbox;
    const touch = L.Browser.mobile;
    map = L.map(mapEl, { renderer: L.canvas({ tolerance: touch ? 10 : 6 }), zoomSnap: 0.5, minZoom: 3, maxZoom: 10,
      scrollWheelZoom: false, dragging: !touch });
    map.createPane('ymShade').style.zIndex = 350;   // above the tiles (200), below the route lines (400)
    if (mem?.c && mem.z != null) map.setView(mem.c, mem.z);
    else map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: [8, 8] });
    map.on('moveend', keep);
    map.on('click focus', () => { map.scrollWheelZoom.enable(); map.dragging.enable(); });
    mapEl.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());
    if (touch) $('.ym-note').insertAdjacentHTML('beforeend', ' Tap the map once to move it with one finger.');
    setBase();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { setBase(); select(cur); });
    await select(cur);
    if (!touch) loadOutlines();    // ready for the first hover
  }

  stats(cur);
  el.querySelector('.ym-years').onclick = (e) => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    stop(); select(+b.dataset.i);
  };
  $('.ym-prev').onchange = () => select(cur);
  $('.ym-play').onclick = () => {
    if (playing) { stop(); return; }
    if (!map) return;
    const b = $('.ym-play'); b.setAttribute('aria-pressed', 'true'); b.textContent = '❚❚ Pause';
    if (cur >= dates.length - 1) cur = -1;   // from the start again
    playing = setTimeout(step, 0);
  };
  document.addEventListener('tet:year', (e) => {
    const i = dates.indexOf(e.detail);
    if (i < 0) return;
    stop(); select(i);
    const r = el.getBoundingClientRect();
    if (r.top > innerHeight * 0.6 || r.bottom < 0) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const io = new IntersectionObserver((es) => {
    if (es.some((x) => x.isIntersecting)) { io.disconnect(); init(); }
  }, { rootMargin: '300px' });
  io.observe(mapEl);
}
