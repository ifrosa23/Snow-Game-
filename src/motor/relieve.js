// Del mapa del juego a lo que lee la tarjeta: alturas a varias finuras, pendientes y tipo de suelo. Solo cuentas, para poder hacerlo en otro núcleo.
import { N, CELL } from '../world/mapa.js';

export const ANCHO = 3074, ALTO = 2049, HUECO = [[0, 0], [2049, 0], [2049, 1025], [2562, 1025], [2819, 1025], [2948, 1025]];
const mir = (i) => { i &= 4095; return i < N ? i : 4095 - i; };
/** Número de 0 a 1023 para una pendiente: más fino cuanto más llano. */
const cod = (s) => { const a = Math.sqrt(Math.min(4, Math.abs(s)) / 4); return Math.round((0.5 + 0.5 * (s < 0 ? -a : a)) * 1023); };

/** q: alturas en crudo; masks: roca, pisada, árboles y cielo tapado de cada celda; esc: metros por unidad. */
export function relieve(q, masks, esc) {
  const T = N + 1, a = new Float32Array(N * N), alt = new Uint16Array(ANCHO * ALTO), mapa = new Uint32Array(N * N);
  // La curva que pisa la física, en el centro de cada celda: el promedio 1-4-1 a lo largo y a lo ancho.
  const f = new Float32Array(N * N); for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) f[k] = (q[i ? k - 1 : k] + 4 * q[k] + q[i < N - 1 ? k + 1 : k]) / 6;
  for (let j = 0, k = 0; j < N; j++) { const u = j ? -N : 0, d = j < N - 1 ? N : 0; for (let i = 0; i < N; i++, k++) a[k] = (f[k + u] + 4 * f[k] + f[k + d]) / 6; }
  for (let j = 0; j < T; j++) { const r = mir(j) * N, o = j * ANCHO; for (let i = 0; i < N; i++) alt[o + i] = a[r + i] + 0.5; alt[o + N] = a[r + N - 1] + 0.5; }
  for (let l = 1; l < HUECO.length; l++) { const [x, y] = HUECO[l], [X, Y] = HUECO[l - 1], n = (N >> l) + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) alt[(y + j) * ANCHO + x + i] = alt[(Y + j * 2) * ANCHO + X + i * 2]; }
  const e = esc / (12 * CELL);
  for (let j = 0, k = 0; j < N; j++) {
    const ja = Math.max(0, j - 1) * N, jb = j * N, jc = Math.min(N - 1, j + 1) * N;
    for (let i = 0; i < N; i++, k++) {
      const m = Math.max(0, i - 1), p = Math.min(N - 1, i + 1), sx = (q[ja + p] - q[ja + m] + 4 * (q[jb + p] - q[jb + m]) + q[jc + p] - q[jc + m]) * e, sz = (q[jc + m] - q[ja + m] + 4 * (q[jc + i] - q[ja + i]) + q[jc + p] - q[ja + p]) * e, r = masks[k * 4], t = masks[k * 4 + 2];
      mapa[k] = (cod(sx) | (cod(sz) << 10) | (Math.round((0.5 + (0.5 * (r > t ? r : -t)) / 255) * 1023) << 20)) >>> 0;
    }
  }
  return { alt, mapa, cotas: cotas(a, esc) };
}
/** Alturas mínima y máxima de los cuadros de 64 m y de los que se forman juntándolos de cuatro en cuatro, para saber qué asoma en la imagen. */
function cotas(a, esc) {
  const L = []; let n = 128, lo = new Float32Array(n * n).fill(1e9), hi = new Float32Array(n * n).fill(-1e9);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let x = 1e9, y = -1e9; for (let v = 0; v <= 16; v += 2) { const r = Math.min(N - 1, j * 16 + v) * N; for (let u = 0; u <= 16; u += 2) { const h = a[r + Math.min(N - 1, i * 16 + u)]; if (h < x) x = h; if (h > y) y = h; } } lo[j * n + i] = x * esc - 2; hi[j * n + i] = y * esc + 2; }
  for (;;) { L.push({ n, lo, hi }); if (n === 4) return L; const m = n / 2, a2 = new Float32Array(m * m), b2 = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = (j * 2) * n + i * 2; a2[j * m + i] = Math.min(lo[k], lo[k + 1], lo[k + n], lo[k + n + 1]); b2[j * m + i] = Math.max(hi[k], hi[k + 1], hi[k + n], hi[k + n + 1]); } n = m; lo = a2; hi = b2; }
}

/** Pistas y calles, a 8 m por punto: cuánto está pisada la nieve y a cuántos metros de lado queda el eje (para el rayado de la máquina). */
export function pistas(hf) {
  const n = N / 2, D = new Uint16Array(n * n * 2), p = hf.pisteMap(), m = hf.masks, F = new Float32Array(1), I = new Uint32Array(F.buffer), media = (v) => { F[0] = v; const x = I[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112; return e <= 0 ? s : s | (e << 10) | ((x & 0x7fffff) >> 13); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * 2) * N + i * 2; let g = 0, d = 0, w = 0; for (const o of [k, k + 1, k + N, k + N + 1]) { g += m[o * 4 + 1]; const x = p[o * 2]; if (Math.abs(x) < 800) { d += x; w++; } } const q = (j * n + i) * 2; D[q] = media(g / 1020); D[q + 1] = media(w ? d / w : 900); } return D;
}
