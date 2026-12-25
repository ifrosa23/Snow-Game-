// Lo que la tarjeta gráfica necesita saber del suelo, sacado del mapa de alturas. Son cuentas largas y sin prisa: mientras carga el juego se hacen en otro núcleo (core/taller.js).
import { HeightField, N, slopeTexels } from './height.js';
import { medias } from '../gfx/cuentas.js';

/** d: { q, min, esc, world, zonas, ejes }, del campo de alturas. Devuelve alturas (m), pendientes en media precisión con todas sus reducciones, mapa de pisada y alturas extremas por bloques. */
export function suelo(d) {
  const { q: h, min, esc } = d, alto = new Float32Array(N * N); for (let i = 0; i < alto.length; i++) alto[i] = min + h[i] * esc;
  const pend = []; for (let s = slopeTexels(d), n = N; ; n >>= 1) {
    pend.push({ data: medias(s), width: n, height: n }); if (n === 1) break;
    const m = n >> 1, w = n * 2, o = new Float32Array(m * m * 2); for (let y = 0, k = 0; y < m; y++) for (let x = 0, a = y * 2 * w; x < m; x++, a += 4) for (let c = 0; c < 2; c++, k++) o[k] = (s[a + c] + s[a + c + 2] + s[a + w + c] + s[a + w + c + 2]) * 0.25; s = o;
  }
  return { alto, pend, pisada: HeightField.prototype.pisteMap.call(Object.assign(Object.create(HeightField.prototype), d)), mm: extremos(h, min, esc) };
}
/** Pirámide de mínimos y máximos: nivel 0 = bloques de 16 m más dos muestras alrededor (la superficie es una curva entre muestras: en una pared se sale del bloque por decenas de metros). */
function extremos(h, min, esc) {
  let n = N / 4, lo = new Float32Array(n * n).fill(1e9), hi = new Float32Array(n * n).fill(-1e9);
  const A = new Float32Array(n), B = new Float32Array(n), mm = [];
  for (let j = 0; j < N; j++) {
    for (let b = 0, o = j * N; b < n; b++) { let l = 1e9, m = -1e9; for (let i = Math.max(0, b * 4 - 2), e = Math.min(N, b * 4 + 6); i < e; i++) { const v = h[o + i]; if (v < l) l = v; if (v > m) m = v; } A[b] = l; B[b] = m; }
    for (let q = Math.max(0, (j - 2) >> 2), e = Math.min(n - 1, (j + 2) >> 2); q <= e; q++) for (let b = 0, k = q * n; b < n; b++, k++) { if (A[b] < lo[k]) lo[k] = A[b]; if (B[b] > hi[k]) hi[k] = B[b]; }
  }
  for (let k = 0; k < n * n; k++) { lo[k] = min + lo[k] * esc; hi[k] = min + hi[k] * esc; }
  mm.push({ n, lo, hi });
  while (n > 1) {
    const m = n >> 1, a = new Float32Array(m * m).fill(1e9), b = new Float32Array(m * m).fill(-1e9);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j >> 1) * m + (i >> 1), q = j * n + i; if (lo[q] < a[k]) a[k] = lo[q]; if (hi[q] > b[k]) b[k] = hi[q]; }
    lo = a; hi = b; n = m;
    mm.push({ n, lo, hi });
  }
  return mm;
}
