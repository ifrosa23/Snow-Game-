// El escenario: siempre apaisado. Con el móvil de pie la página se gira sola 90° (aunque el teléfono tenga bloqueado el giro) y todo lo demás,
// tamaños, dedos y cajas, trabaja en coordenadas del escenario: ningún otro archivo mira innerWidth ni clientX.
const dedo = matchMedia('(pointer: coarse)'), raiz = document.documentElement;
/** Ancho y alto del escenario en píxeles CSS; `g` = girado. */
export const VP = { w: innerWidth, h: innerHeight, g: false };

function ajusta() {
  const w = innerWidth, h = innerHeight; VP.g = dedo.matches && h > w; VP.w = VP.g ? h : w; VP.h = VP.g ? w : h;
  raiz.classList.toggle('girado', VP.g); raiz.style.setProperty('--W', VP.w + 'px'); raiz.style.setProperty('--H', VP.h + 'px');
}
ajusta(); addEventListener('resize', ajusta); dedo.addEventListener?.('change', () => { ajusta(); dispatchEvent(new Event('resize')); });

/** Dónde está el dedo o el ratón, en coordenadas del escenario. */
export const dedoX = (e) => (VP.g ? e.clientY : e.clientX);
export const dedoY = (e) => (VP.g ? VP.h - e.clientX : e.clientY);
/** Caja de un elemento en coordenadas del escenario. */
export function caja(n) {
  const r = n.getBoundingClientRect(); if (!VP.g) return r;
  return { left: r.top, right: r.bottom, top: VP.h - r.right, bottom: VP.h - r.left, width: r.height, height: r.width };
}

// ----- Pantalla completa (solo desde un toque o un clic)
const pide = raiz.requestFullscreen || raiz.webkitRequestFullscreen;
export const cabe = () => !!pide && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false);
export const llena = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
/** Entra en pantalla completa y, en el móvil, fija la orientación apaisada. Si el navegador no deja, se queda como estaba. */
export function completa(on = true) {
  try {
    if (!on) { if (llena()) Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {}); return; }
    if (!cabe() || llena()) return; Promise.resolve(pide.call(raiz, { navigationUI: 'hide' })).then(() => (dedo.matches ? screen.orientation?.lock?.('landscape') : null)).catch(() => {});
  } catch { /* sin pantalla completa */ }
}
export const tactil = () => dedo.matches;

// ----- Portapapeles: la app de Android tiene el suyo; los navegadores, según dónde esté metida la página
const app = globalThis.AludApp;
export async function copia(t) {
  if (app) return app.copia(t); try { await navigator.clipboard.writeText(t); return true; } catch { /* a la antigua */ }
  const n = document.createElement('textarea'); n.value = t; n.style.cssText = 'position:fixed;opacity:0'; document.body.append(n); n.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* no deja */ } n.remove(); return ok;
}
/** Lo que haya copiado, o null si no dejan mirarlo. */
export async function pega() { if (app) return app.pega(); try { return await navigator.clipboard.readText(); } catch { return null; } }

// Los deslizadores nativos solo siguen al dedo en horizontal de la pantalla física: con el escenario girado los movemos nosotros.
let barra = null;
const lleva = (e) => { const r = caja(barra), k = Math.max(0, Math.min(1, (dedoX(e) - r.left - 10) / Math.max(1, r.width - 20))), a = +barra.min || 0, b = barra.max === '' ? 100 : +barra.max, s = +barra.step || 0, v = a + k * (b - a), q = String(s ? a + Math.round((v - a) / s) * s : v); if (barra.value !== q) { barra.value = q; barra.dispatchEvent(new Event('input', { bubbles: true })); } };
addEventListener('pointerdown', (e) => { if (!VP.g || barra || e.target.type !== 'range') return; barra = e.target; barra._id = e.pointerId; try { barra.setPointerCapture(e.pointerId); } catch { /* sin captura */ } lleva(e); }, true);
addEventListener('pointermove', (e) => { if (barra && barra._id === e.pointerId) lleva(e); }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (barra && barra._id === e.pointerId) { const b = barra; barra = null; b.dispatchEvent(new Event('change', { bubbles: true })); } }, true);

// Y las listas: arrastrar sobre algo girado lo entiende cada navegador a su manera (a veces nada), así que se desplazan aquí, con su inercia.
let lista = null, suelta = 0, corta = 0;
const rueda = (n) => { for (; n && n !== document.body; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n; return null; };
addEventListener('pointerdown', (e) => { cancelAnimationFrame(suelta); if (!VP.g || barra || lista) return; const n = rueda(e.target), y = dedoY(e); if (n) lista = { n, id: e.pointerId, y, y0: y, v: 0, t: e.timeStamp, on: false }; }, true);
addEventListener('pointermove', (e) => {
  const l = lista; if (!l || l.id !== e.pointerId) return; const y = dedoY(e), d = l.y - y; if (!l.on) { if (Math.abs(y - l.y0) < 9) return; l.on = true; l.y = y; l.t = e.timeStamp; return; }
  l.n.scrollTop += d; const dt = Math.max(1, e.timeStamp - l.t); l.v += (d / dt - l.v) * Math.min(1, dt / 40); l.y = y; l.t = e.timeStamp;
}, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
  const l = lista; if (!l || l.id !== e.pointerId) return; lista = null; if (!l.on) return; corta = e.timeStamp + 80; let v = e.timeStamp - l.t > 90 ? 0 : l.v, a = performance.now(), s = l.n.scrollTop;
  const f = (b) => { const dt = Math.min(50, b - a); a = b; s += v * dt; v *= Math.exp(-dt / 320); l.n.scrollTop = s; if (Math.abs(v) > 0.02 && l.n.isConnected) suelta = requestAnimationFrame(f); }; if (Math.abs(v) > 0.05) suelta = requestAnimationFrame(f);
}, true);
addEventListener('click', (e) => { if (e.timeStamp < corta) { e.preventDefault(); e.stopPropagation(); } }, true); // soltar tras arrastrar no es pulsar
