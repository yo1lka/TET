import { decodePolyline, fetchJson } from '../lib/util.js';

const params = new URLSearchParams(location.search);

export const store = {
  CC: (params.get('c') || 'NL').toUpperCase().replace(/[^A-Z]/g, ''),
  parts: {},     // per-version files that exist: { change_geom: Set(dates), ... }
  H: null,       // history
  valid: [],     // readable versions, oldest first, and the one in which TET removed the route
  last: null,    // latest version with a track
  S: null,       // surfaces
  A: null,       // aggregate
  R: null,       // reasons
  manifest: null,
  name: null,    // country name
  evidence: [],
  state: { mode: 'version', vi: -1, cluster: null, routeSurf: 'off' },
};

export const currentVersion = () => store.valid[store.state.vi];

export async function loadCountry() {
  const P = await fetchJson(`data/${store.CC}/page.json`, { optional: true });
  if (!P?.history) return false;
  const m = P.manifest;
  Object.assign(store, { H: P.history, S: P.surfaces, A: P.aggregate, R: P.reasons, manifest: m, name: P.name || m?.name || store.CC });
  store.parts = Object.fromEntries(Object.entries(P.parts || {}).map(([k, ds]) => [k, new Set(ds)]));
  store.evidence = (m?.evidence || []).map((def) => ({ def, data: P.evidence?.[def.file] })).filter((e) => e.data);
  store.valid = store.H.versions.filter((v) => v.status === 'ok' || (v.status === 'withdrawn' && v.changes?.length));
  store.last = store.valid.filter((v) => v.status === 'ok').pop();
  for (const v of store.H.versions) for (const c of v.changes || []) c.lines = [];
  for (const c of Object.values(store.S?.changes || {})) for (const ln of c.lines || []) ln.segments = [];
  return true;
}

const partCache = new Map();
function part(kind, v, attach) {
  if (!v || !store.parts[kind]?.has(v.date)) return null;
  const key = `${kind}/${v.date}`;
  if (!partCache.has(key)) {
    partCache.set(key, fetchJson(`data/${store.CC}/${key}.json`).then((d) => { attach(d, v); return d; })
      .catch((e) => { partCache.delete(key); console.warn(`${key}: ${e.message}`); return null; }));
  }
  return partCache.get(key);
}

const attachLines = (d, v) => {
  for (const c of v.changes) c.lines = (d[c.id] || []).map((ln) => ({ ...ln, latlngs: decodePolyline(ln.l) }));
};
const attachSurfaces = (d) => {
  for (const [id, lines] of Object.entries(d)) {
    (store.S.changes[id]?.lines || []).forEach((ln, i) => {
      ln.segments = (lines[i] || []).map((s) => ({ cat: s.c, highway: s.h, surface: s.s, latlngs: decodePolyline(s.l) }));
    });
  }
};
const attachWaypoints = (d, v) => { v.waypoint_changes = d; };
const attachEvidence = (d) => {
  for (const [id, ev] of Object.entries(d)) if (store.R?.changes[id]) store.R.changes[id].evidence = ev;
};

export function viewData({ surf, wpt }) {
  const { state, valid } = store;
  const v = currentVersion();
  const vs = state.mode === 'version' ? [v] : valid;
  const routeVer = state.mode === 'version' ? v : store.last;
  return Promise.all([
    routeVer?.geom ? geom(routeVer.geom).catch(() => null) : null,
    ...vs.map((x) => part('change_geom', x, attachLines)),
    ...(surf ? vs.map((x) => part('change_surf', x, attachSurfaces)) : []),
    state.mode === 'version' ? part('change_evidence', v, attachEvidence) : null,
    state.mode === 'version' && wpt ? part('waypoints', v, attachWaypoints) : null,
  ]);
}

const surfCache = new Map();
export function surfaceGeom(hash) {
  if (!surfCache.has(hash)) {
    surfCache.set(hash, fetchJson(`data/${store.CC}/surface_geom/${hash}.json`, { optional: true }).then((g) => {
      g?.runs.forEach((r) => { r.latlngs = decodePolyline(r.l); });
      return g;
    }));
  }
  return surfCache.get(hash);
}

const geomCache = new Map();
export function geom(hash) {
  if (!geomCache.has(hash)) {
    geomCache.set(hash, fetchJson(`data/${store.CC}/geom/${hash}.json`).then((g) => {
      g.tracks.forEach((t) => { t.latlngs = decodePolyline(t.line); });
      return g;
    }));
  }
  return geomCache.get(hash);
}
