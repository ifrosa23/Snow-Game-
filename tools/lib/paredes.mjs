// Paredes: en lo casi vertical, subir o bajar el terreno no se nota; lo que da volumen es meter la piedra hacia dentro.
// La pared se rehace como una pila de estratos y a cada uno se le recorta el contorno por su cuenta: pilares con caras y esquinas,
// diedros, canales que parten el muro y repisas donde el estrato de arriba queda más atrás que el de abajo.
import { Noise, clamp, lerp, smooth } from './noise.mjs';
import { blur } from './erosion.mjs';
import { CELL, toWorld, sampler } from './grid.mjs';

const azar = (i, j, s) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Pilares: celdas irregulares de L metros, cada una con su retranqueo y su cara girada respecto a la pared. tx, tz = dirección a lo largo de la pared. */
function pilar(x, z, L, s, tx, tz, giro) {
  const gx = Math.floor(x / L), gz = Math.floor(z / L); let b = 1e9, bi = 0, bj = 0, bx = 0, bz = 0;
  for (let j = gz - 1; j <= gz + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
    const cx = (i + 0.12 + 0.76 * azar(i, j, s)) * L, cz = (j + 0.12 + 0.76 * azar(i, j, s + 1)) * L, q = (x - cx) ** 2 + (z - cz) ** 2; if (q < b) { b = q; bi = i; bj = j; bx = cx; bz = cz; }
  }
  const g = azar(bi, bj, s + 3) * 2 - 1; return azar(bi, bj, s + 2) - 0.5 + (((x - bx) * tx + (z - bz) * tz) / L) * giro * Math.sign(g) * (0.45 + 0.55 * Math.abs(g));
}

/** Talla las paredes de h. guard: 0 = no se toca. Devuelve dónde ha actuado (0..1). */
export function tallaParedes(h, guard, N) {
  const M = N * N, src = h.slice(), S = blur(src, N, 2.6), H = sampler(src), SH = sampler(S), WH = sampler(blur(src, N, 5.5)), n1 = new Noise(9107), n2 = new Noise(2203), n3 = new Noise(431), act = new Float32Array(M), st = new Float32Array(M);
  for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { const k = j * N + i; st[k] = smooth(1.35, 2.15, Math.hypot(S[k + 1] - S[k - 1], S[k + N] - S[k - N]) / (2 * CELL)); }
  const A = blur(st, N, 6); // llega unos metros más allá del borde: arriba también tiene que poder retirarse
  // Espesor irregular de los estratos: e[i] = cota de la base del estrato i.
  const e = [0]; while (e[e.length - 1] < 4200) { const i = e.length, r = azar(i, 7, 3); e.push(e[i - 1] + 22 + 62 * r * r); }
  // Pie y borde de cada pared, siguiendo la línea de caída: de su altura depende cuánto se le puede meter.
  const E = 6, grad = (x, z, F = SH) => { const a = (F(x + E, z) - F(x - E, z)) / (2 * E), b = (F(x, z + E) - F(x, z - E)) / (2 * E), g = Math.hypot(a, b) || 1e-6; return [-a / g, -b / g, g]; };
  const pie = new Float32Array(M), alto = new Float32Array(M), peso = new Float32Array(M), celdas = [];
  for (let j = 8; j < N - 8; j++) for (let i = 8; i < N - 8; i++) {
    const k = j * N + i, w = guard[k] * smooth(0.05, 0.32, A[k]); if (w <= 0.004) continue; act[k] = w; celdas.push(k); const y = [0, 0];
    for (const d of [1, -1]) { let x = toWorld(i), z = toWorld(j), f = 0, yy = S[k]; for (let t = 0; t < 44 && f < 3; t++) { const [gx, gz, g] = grad(x, z); f = g < 0.95 ? f + 1 : 0; x += gx * 5 * d; z += gz * 5 * d; if (f < 2) yy = SH(x, z); } y[d < 0 ? 1 : 0] = yy; }
    pie[k] = y[0]; alto[k] = Math.max(0, y[1] - y[0]); peso[k] = 1;
  }
  const BW = blur(peso, N, 4), BP = blur(pie, N, 4), BA = blur(alto, N, 4);
  /** Altura final en un punto. */
  const talla = (x, z, w, pie, alto) => {
    const y0 = H(x, z), [gx, gz, g] = grad(x, z, WH), tx = -gz, tz = gx, gran = smooth(35, 230, alto);
    // Estratos algo tumbados y ondulados.
    const o = 0.13 * x - 0.08 * z + 26 * n1.fbm(x / 420, z / 420, 3) + 1000, liso = 0.92 * w; let L = 0; while (e[L + 1] < y0 + o) L++;
    for (let n = L; ; n--) {
      const a = e[n] - o, b = e[n + 1] - o, my = (a + b) / 2;
      // Punto del borde del estrato que queda en esta misma línea de caída: así el recorte no cambia al subir o bajar por ella.
      let q = 0; for (let t = 0; t < 4; t++) q = clamp(q + clamp((WH(x + gx * q, z + gz * q) - my) / Math.max(g, 1.6), -26, 26), -70, 70);
      const X = x + gx * q, Z = z + gz * q, wx = X + 12 * n2.n(X / 60, Z / 60), wz = Z + 12 * n2.n(X / 60 + 9, Z / 60), propio = azar(n, 1, 5) < 0.4 ? 40 + n * 6 : 11; // unos pilares suben por varios estratos y otros se quedan en uno
      let R = 5 + 21 * pilar(wx, wz, 88, propio, tx, tz, 1.7) + 7 * pilar(wx, wz, 37, 300 + (n >> 1) * 6, tx, tz, 1.4) + 13 * (azar(n, 2, 9) - 0.5) + 8 * n3.fbm(X / 120 + n * 3.7, Z / 120, 2) + 30 * (clamp((my - pie) / Math.max(alto, 60), 0, 1) - 0.5);
      R += 26 * smooth(0.085, 0.012, Math.abs(n1.fbm(X / 300 + 40, Z / 300, 2))); // canales
      R = clamp(R, -12, 46) * w * gran; const px = x + gx * R, pz = z + gz * R, v = Math.min(lerp(H(px, pz), WH(px, pz), liso), b); if (v > a || n <= 0 || n < L - 9) return Math.min(y0 + 12 * Math.min(g, 6) * w, lerp(v, lerp(a, b, smooth(0.26, 0.80, (v - a) / (b - a))), 0.85 * w * gran)); // el estrato se corta a pico y deja repisa encima
    }
  };
  for (const k of celdas) { const x = toWorld(k % N), z = toWorld((k / N) | 0), p = BP[k] / BW[k], a = BA[k] / BW[k]; let y = 0; for (let v = -2.2; v < 3; v += 2.2) for (let u = -2.2; u < 3; u += 2.2) y += talla(x + u, z + v, act[k], p, a); h[k] = lerp(src[k], y / 9, Math.min(1, act[k] * 6)); }
  // Conos de nieve y derrubios: lo que cae de los canales se amontona al pie y tapa el quiebro.
  const L = []; { const D = blur(act, N, 4); for (let k = 0; k < M; k++) if (D[k] > 0.01 && guard[k] > 0) L.push(k); }
  const s = new Float32Array(M); for (const k of L) s[k] = 3.4 * Math.min(1, act[k] * 1.4) * guard[k];
  const T = 0.80 * CELL, nb = [[1, 1], [-1, 1], [N, 1], [-N, 1], [N + 1, Math.SQRT2], [N - 1, Math.SQRT2], [-N + 1, Math.SQRT2], [-N - 1, Math.SQRT2]], ds = new Float32Array(M);
  for (let it = 0; it < 70; it++) {
    for (const k of L) { if (s[k] < 0.01) continue; const y = h[k] + s[k]; let sum = 0, mx = 0; for (const [q, d] of nb) { const f = y - h[k + q] - s[k + q] - T * d; if (f > 0) { sum += f; if (f > mx) mx = f; } } if (sum <= 0) continue; const m = Math.min(s[k], mx * 0.45); ds[k] -= m; for (const [q, d] of nb) { const f = y - h[k + q] - s[k + q] - T * d; if (f > 0) ds[k + q] += (m * f) / sum; } }
    for (const k of L) for (const c of [k]) { s[c] += ds[c]; ds[c] = 0; }
  }
  for (const k of L) h[k] += Math.min(s[k], 26);
  // El visor suaviza el relieve al reconstruirlo: aquí se afila antes, sin pasarse de lo que hay alrededor.
  const B = h.slice(); for (const k of L) { if (!(act[k] > 0.05)) continue; let lo = 1e9, hi = -1e9, m = 0; for (const [q] of nb) { const v = B[k + q]; m += v; if (v < lo) lo = v; if (v > hi) hi = v; } h[k] = lerp(B[k], clamp(B[k] + 0.2 * (B[k] - m / 8), Math.min(lo, B[k]), Math.max(hi, B[k])), act[k]); }
  return { act, s };
}
