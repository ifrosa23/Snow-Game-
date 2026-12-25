// Del mapa comprimido a lo que usa el juego: alturas y máscaras con los claros del bosque ya abiertos. Solo cuentas: lo hace el taller (core/taller.js) mientras se abre la página.
import { decodePNG } from '../core/png.js';
import { smooth, rng } from '../core/util.js';

export const SIZE = 8192, HALF = 4096, N = 2048, CELL = 4;

/** Alturas en crudo (metros = min + q · esc). Cada una viene como diferencia con lo que apuntan las tres de al lado. */
function alturas(planes) {
  const M = N * N, q = new Uint16Array(M);
  for (let j = 0, k = 0; j < N; j++) for (let i = 0, a = 0, c = 0; i < N; i++, k++) {
    const z = planes[k] | (planes[M + k] << 8), b = j ? q[k - N] : 0; q[k] = a = (a + b - c + ((z >> 1) ^ -(z & 1))) & 65535; c = b;
  }
  return q;
}
/** El bosque no es una alfombra: rodales más y menos espesos, claros, y canales que abren los aludes por donde cae la nieve. Va a la máscara, así árboles, sombra y vista lejana coinciden. */
function claros(m, h, min, esc) {
  const r = rng(4177), red = (n) => { const R = new Float32Array(n * n); for (let i = 0; i < R.length; i++) R[i] = r(); return R; }, A = red(38), B = red(118), C = red(356), T = new Float32Array(N * N >> 2).fill(1), M = N >> 1;
  const ru = (R, n, i, j) => { const x = (i / M) * (n - 1.01), y = (j / M) * (n - 1.01), a = x | 0, b = y | 0; let u = x - a, v = y - b; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const k = b * n + a; return (R[k] * (1 - u) + R[k + 1] * u) * (1 - v) + (R[k + n] * (1 - u) + R[k + n + 1] * u) * v; };
  const alt = (x, z) => { const i = Math.max(1, Math.min(N - 2, ((x + HALF) / CELL) | 0)), j = Math.max(1, Math.min(N - 2, ((z + HALF) / CELL) | 0)); return Math.fround(min + h[j * N + i] * esc); }, arb = (x, z) => m[(Math.min(N - 1, Math.max(0, ((z + HALF) / CELL) | 0)) * N + Math.min(N - 1, Math.max(0, ((x + HALF) / CELL) | 0))) * 4 + 2];
  // Canales: desde lo alto del bosque, por la línea de máxima pendiente y con algo de inercia; se juntan solos en las vaguadas y abajo se abren en abanico.
  for (let n = 0, q = 0; n < 150 && q < 9000; q++) {
    let x = (r() - 0.5) * SIZE * 0.98, z = (r() - 0.5) * SIZE * 0.98; if (arb(x, z) < 90) continue; const E = 14, g = (a, b) => [(alt(a + E, b) - alt(a - E, b)) / (2 * E), (alt(a, b + E) - alt(a, b - E)) / (2 * E)]; let [gx, gz] = g(x, z), l = Math.hypot(gx, gz); if (l < 0.52) continue;
    let dx = -gx / l, dz = -gz / l; const P = [], w0 = 3.5 + r() * 7; for (let k = 0; k < 330; k++) { [gx, gz] = g(x, z); l = Math.hypot(gx, gz); if (l < 0.17 || Math.abs(x) > HALF - 30 || Math.abs(z) > HALF - 30) break; dx = dx * 0.72 - (gx / l) * 0.28; dz = dz * 0.72 - (gz / l) * 0.28; const s = 1 / Math.hypot(dx, dz); dx *= s; dz *= s; P.push([x, z]); x += dx * 4; z += dz * 4; }
    if (P.length < 45) continue; n++;
    for (let k = 0; k < P.length; k++) {
      const [px, pz] = P[k], f = k / P.length, w = w0 * (0.45 + 1.0 * smooth(0, 0.35, f) + 0.7 * smooth(0.65, 1, f)) * (0.75 + 0.5 * Math.sin(k * 0.21 + n) * Math.sin(k * 0.077 + n * 2)), R = Math.ceil((w * 1.5) / 8) + 1, ci = ((px + HALF) / 8) | 0, cj = ((pz + HALF) / 8) | 0, a = w * 0.75, b = w * 1.35 + 2, L = (b + 2.51) ** 2, i1 = Math.min(M - 1, ci + R), j1 = Math.min(M - 1, cj + R); // L: más allá no llega ni con el borde comido
      for (let j = Math.max(0, cj - R); j <= j1; j++) for (let i = Math.max(0, ci - R); i <= i1; i++) { const x = (i + 0.5) * 8 - HALF - px, z = (j + 0.5) * 8 - HALF - pz, o = j * M + i; if (T[o] === 0 || x * x + z * z > L) continue; const c = smooth(a, b, Math.hypot(x, z) + (C[(i * 7 + j * 13) % C.length] - 0.5) * 5); if (c < T[o]) T[o] = c; }
    }
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const o = ((j * 2) * N + i * 2) * 4; if (!(m[o + 2] | m[o + 6] | m[o + N * 4 + 2] | m[o + N * 4 + 6])) continue;
    const wi = Math.min(M - 1, Math.max(0, i + (ru(B, 118, j, i) - 0.5) * 26)), wj = Math.min(M - 1, Math.max(0, j + (ru(C, 118, i, j) - 0.5) * 26)), a = ru(A, 38, wi, wj), b = ru(B, 118, wi, wj), c = ru(C, 356, wj, wi), e = smooth(0.28, 0.55, a * 0.42 + b * 0.36 + c * 0.22), k = (0.52 + 0.48 * e) * (1 - 0.92 * smooth(0.665, 0.725, a * 0.28 + b * 0.46 + c * 0.26)) * T[j * M + i];
    m[o + 2] *= k; m[o + 6] *= k; m[o + N * 4 + 2] *= k; m[o + N * 4 + 6] *= k;
  }
}
/** Lo que traen height.png y masks.png, listo. */
export async function mapa(alto, masc, min, esc) {
  const [a, b] = await Promise.all([decodePNG(alto), decodePNG(masc)]), q = alturas(a.data); claros(b.data, q, min, esc); return { q, masks: b.data };
}
