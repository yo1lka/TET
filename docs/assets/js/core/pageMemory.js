const KEY = 'tetView';
const saved = history.state?.[KEY] || null;
const view = { ...saved };
let timer = null, settled = false, touched = false;

export const cameBack = saved?.y != null;
export const recall = (key) => saved?.[key];

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function save() {
  clearTimeout(timer);
  timer = null;
  if (settled || touched || !cameBack) view.y = Math.round(scrollY);
  try {
    history.replaceState({ ...history.state, [KEY]: view }, '');
  } catch {  }
}
const saveSoon = () => { clearTimeout(timer); timer = setTimeout(save, 250); };

export function remember(key, value) {
  view[key] = value;
  saveSoon();
}

addEventListener('scroll', saveSoon, { passive: true });
addEventListener('pagehide', save);
for (const ev of ['wheel', 'touchmove', 'keydown', 'mousedown']) {
  addEventListener(ev, () => { touched = true; }, { passive: true, once: true });
}

export function restoreScroll() {
  if (settled) return;
  settled = true;
  const y = saved?.y;
  if (y == null || touched) return;
  const go = () => { if (!touched && Math.abs(scrollY - y) > 1) scrollTo(0, y); };
  go();
  const ro = new ResizeObserver(go);
  ro.observe(document.body);
  setTimeout(() => ro.disconnect(), 1500);
}
