// Ayudas mínimas para crear y refrescar la interfaz sin tocar el DOM si nada cambia.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
/** Texto solo si ha cambiado. */
export function txt(n, v) { v = String(v); if (n && n._t !== v) { n._t = v; n.textContent = v; } }
export function html(n, v) { if (n && n._h !== v) { n._h = v; n.innerHTML = v; } }
/** Propiedad de estilo solo si ha cambiado. */
export function sty(n, k, v) { const c = (n._s ||= {}); if (c[k] !== v) { c[k] = v; n.style.setProperty(k, v); } }
export function cls(n, c, on) { const k = (n._c ||= {}); on = !!on; if (k[c] !== on) { k[c] = on; n.classList.toggle(c, on); } }
export function show(n, on) { on = !!on; if (n._v !== on) { n._v = on; n.hidden = !on; } }
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Relanza una animación CSS de clase. */
export function pulse(n, c) { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); }
export const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const dec = (n, d = 1) => n.toFixed(d).replace('.', ',');
export function clock(s, c = true) { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60), h = Math.floor((s * 100) % 100); return `${m}:${String(r).padStart(2, '0')}${c ? ',' + String(h).padStart(2, '0') : ''}`; }
export const dist = (m) => (m < 1000 ? `${Math.round(m)} m` : `${dec(m / 1000)} km`);
