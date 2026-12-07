import { esc, fetchJson, ccBadge } from '../lib/util.js';

let list = null;
export const loadCountries = () => (list ??= fetchJson('data/countries.json', { optional: true }));

export async function renderSiteNav(current) {
  const el = document.getElementById('sitenav');
  if (!el) return;
  const reg = await loadCountries();
  const countries = (reg?.countries || []).filter((c) => c.analysed)
    .map((c) => ({ code: c.code, name: c.name || c.code, withdrawn: c.withdrawn }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const link = (href, label, title, on) =>
    `<a href="${href}"${on ? ' aria-current="page"' : ''}${title ? ` title="${esc(title)}"` : ''}>${label}</a>`;
  el.innerHTML = `<a class="brand" href="./">TET route history</a>` +
    `<div class="links">${link('./', 'Overview', 'All countries', current === 'overview')}<span class="div" aria-hidden="true"></span>` +
    countries.map((c) => link(`track.html?c=${encodeURIComponent(c.code)}`,
      `${ccBadge(c.code, c.withdrawn)} ${esc(c.name)}`,
      `${c.name}: ${c.withdrawn ? 'route withdrawn by TET; ' : ''}timeline, map and reasons for each change`, current === c.code)).join('') +
    '</div>';
}
