const TAG_ID = 'GTM-TQN45HRX';
const GTM = TAG_ID.startsWith('GTM-');
const PARAMS = ['tet_country', 'version', 'change', 'control', 'value', 'from', 'explainer'];

const KEY = 'tet-analytics-consent';
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const CC = /\/track(\.html)?$/.test(location.pathname)   // Cloudflare Pages serves track.html as /track
  ? (new URLSearchParams(location.search).get('c') || 'NL').toUpperCase().replace(/[^A-Z]/g, '') : null;

let on = false;
let loaded = false;

function readChoice() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

function saveChoice(v) {
  try { localStorage.setItem(KEY, v); } catch { }
}

function start() {
  on = true;
  if (!GTM) window[`ga-disable-${TAG_ID}`] = false;
  if (LOCAL) { console.info('[analytics] on (local host: nothing is sent)'); return; }
  if (loaded) { window.gtag('consent', 'update', { analytics_storage: 'granted' }); return; }
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  if (CC) window.dataLayer.push({ tet_country: CC });
  window.gtag('js', new Date());
  if (!GTM) window.gtag('config', TAG_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/${GTM ? 'gtm.js' : 'gtag/js'}?id=${encodeURIComponent(TAG_ID)}`;
  document.head.append(s);
}

function stop() {
  on = false;
  if (loaded) window.gtag('consent', 'update', { analytics_storage: 'denied' });
  if (!GTM) window[`ga-disable-${TAG_ID}`] = true;
  for (const c of document.cookie.split(';')) {
    const name = c.split('=')[0].trim();
    if (name !== '_ga' && !name.startsWith('_ga_')) continue;
    for (const domain of ['', `; domain=${location.hostname}`, `; domain=.${location.hostname}`]) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
    }
  }
}

export function track(name, params = {}) {
  if (!on) return;
  const p = { ...(CC ? { tet_country: CC } : {}), ...params };
  if (LOCAL || !loaded) { console.info('[analytics]', name, p); return; }
  if (GTM) window.dataLayer.push({ ...Object.fromEntries(PARAMS.map((k) => [k, undefined])), event: name, ...p });
  else window.gtag('event', name, p);
}

const timers = {};
export function trackSettled(name, params, ms = 1500) {
  clearTimeout(timers[name]);
  timers[name] = setTimeout(() => track(name, params), ms);
}

function banner() {
  document.getElementById('consent')?.remove();
  const el = document.createElement('div');
  el.id = 'consent';
  el.className = 'consent';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Analytics cookies');
  el.innerHTML = '<p>Can this site use Google Analytics? It counts visits and which parts of the site are used, to see what to improve. ' +
    'Its cookies are set only if you accept; no ads, no data shared for advertising. ' +
    '<a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">How Google uses this data</a></p>' +
    '<div class="consent-b"><button type="button" data-consent="denied">Decline</button>' +
    '<button type="button" data-consent="granted">Accept</button></div>';
  el.onclick = (e) => {
    const b = e.target.closest('button[data-consent]');
    if (!b) return;
    saveChoice(b.dataset.consent);
    if (b.dataset.consent === 'granted') start(); else stop();
    el.remove();
  };
  document.body.append(el);
}

const AREAS = [
  ['.mapcard .controls', 'map_control'],
  ['#ctable', 'table_control'],
  ['#evolution', 'chart_control'],
  ['#ymap', 'chart_control'],
  ['#study-body', 'chart_control'],
];
const SKIP = new Set(['prev', 'next', 'verSel']);
const DATA_NAMES = { rs: 'route_surface', k: 'sort', s: 'status', g: 'columns', m: 'scale', i: 'remove_filter' };

function describe(el) {
  const [dk, dv] = Object.entries(el.dataset)[0] || [];
  const cls = (el.className || el.closest('[class]')?.className || '').split(' ')[0].replace(/^tv-/, '');
  const control = el.id || DATA_NAMES[dk] || dk || cls || el.tagName.toLowerCase();
  let value;
  if (el.type === 'checkbox') value = `${dv ? `${dv} ` : ''}${el.checked ? 'on' : 'off'}`;
  else if (el.tagName === 'SELECT' || el.type === 'range') value = el.value;
  else if (el.tagName === 'SUMMARY') value = el.parentElement.open ? 'close' : 'open';
  else if (el.tagName === 'BUTTON') value = dv ?? el.textContent.trim().slice(0, 40);
  return value === undefined ? { control } : { control, value };
}

function area(el) {
  for (const [sel, name] of AREAS) if (el.closest(sel)) return name;
  return null;
}

function onClick(e) {
  const a = e.target.closest('a[href]');
  if (a) {
    const href = a.getAttribute('href');
    const m = href.match(/track\.html\?c=([A-Za-z]+)/);
    if (m) {
      const from = a.closest('#rankings, #ctable, #cgrid, #sitenav, #study-body, #verdict')?.id || 'page';
      track('select_country', { tet_country: m[1].toUpperCase(), from });
    } else if (href === '#ratio') {
      track('open_explainer', { explainer: 'ratio' });
    }
    return;
  }
  const el = e.target.closest('button, summary');
  if (!el || SKIP.has(el.id)) return;
  const name = area(el);
  if (name) track(name, describe(el));
}

function onChange(e) {
  const el = e.target;
  if (!el.matches('input, select') || SKIP.has(el.id)) return;
  const name = area(el);
  if (name) track(name, describe(el));
}

if (TAG_ID) {
  const choice = readChoice();
  if (choice === 'granted') start();
  else if (choice !== 'denied') banner();
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'consent-open';
  open.textContent = 'Analytics cookies';
  open.onclick = banner;
  document.body.append(open);
  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
}
