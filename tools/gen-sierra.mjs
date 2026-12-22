// Sierra que rodea el mapa: una loseta de 16,4 km que se repite sin costuras, tallada con la misma erosión que la montaña.
// Uso: node tools/gen-sierra.mjs [carpeta-cache]   → assets/world/sierra.png (1024², 16 m por celda, 16 bits en dos planos)
import fs from 'node:fs';
import path from 'node:path';
import { fluvial } from './lib/erosion.mjs';
import { encodePNG } from './lib/png.mjs';
import { rng, clamp, lerp, smooth } from './lib/noise.mjs';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '../assets/world'), cache = process.argv[2], L = 16384, t0 = Date.now();
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

/** Ruido de gradiente periódico (p celdas por loseta). */
function noise(seed) {
  const r = rng(seed), P = new Uint8Array(512), G = []; for (let i = 0; i < 256; i++) { P[i] = i; const a = r() * 6.2832; G.push([Math.cos(a), Math.sin(a)]); }
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [P[i], P[j]] = [P[j], P[i]]; } for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const f = (t) => t * t * t * (t * (t * 6 - 15) + 10), g = (i, j, x, y) => { const q = G[P[(P[i & 255] + j) & 255]]; return q[0] * x + q[1] * y; };
  const n = (u, v, p) => { const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, m = (k) => ((k % p) + p) % p; return lerp(lerp(g(m(i), m(j), a, b), g(m(i + 1), m(j), a - 1, b), f(a)), lerp(g(m(i), m(j + 1), a, b - 1), g(m(i + 1), m(j + 1), a - 1, b - 1), f(a)), f(b)) * 1.5; };
  return { n, fbm: (u, v, p, o, k = 0.5) => { let s = 0, a = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n(u + i * 0.137, v + i * 0.311, p); t += a; a *= k; p *= 2; } return s / t; } };
}
const A = noise(41), B = noise(97), C = noise(7), rnd = rng(5);

let N = 256, h = null;
const field = (n) => {
  const up = new Float32Array(n * n), tal = new Float32Array(n * n), out = new Uint8Array(n * n), px = 1 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x * px, v = y * px, w1 = 0.030 * A.fbm(u, v, 5, 3), w2 = 0.030 * B.fbm(u, v, 5, 3), i = y * n + x;
    // Valles: líneas donde se anula un ruido muy ancho; entre valle y valle crece un macizo.
    const val = Math.abs(C.fbm(u + w1, v + w2, 3, 2, 0.42)), m = 0.5 + 0.5 * B.fbm(u + 0.3 + w2, v + w1, 4, 2);
    out[i] = val < 0.010 + 0.35 * px ? 1 : 0; up[i] = 9 * smooth(0.0, 0.16, val) * lerp(0.35, 1.45, smooth(0.28, 0.78, m));
    const q = A.fbm(u, v, 12, 3), k = B.fbm(u, v, 34, 2); tal[i] = clamp(1.02 + 1.05 * q + 0.6 * k, 0.55, 2.1);
  }
  return { up, tal, out };
};
const twice = (a, n) => { const o = new Float32Array(n * n * 4), at = (x, y) => a[((y + n) % n) * n + ((x + n) % n)], W = n * 2; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const X = (x - 0.5) / 2, Y = (y - 0.5) / 2, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j; o[y * W + x] = lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g); } return o; };

for (const [n, iters] of [[256, 90], [512, 34], [1024, 18]]) {
  const F = field(n), cell = L / n;
  if (!h) { h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, u = x / n, v = y / n; h[i] = F.out[i] ? 0 : Math.max(1, 90 * F.up[i] * (0.55 + 0.9 * A.fbm(u + 0.2, v, 7, 5, 0.6) + 0.7 * Math.abs(B.fbm(u, v + 0.4, 9, 4, 0.55))) + 12 * rnd()); } }
  else { h = twice(h, N); const am = cell * 0.35; for (let i = 0; i < h.length; i++) { h[i] = F.out[i] ? 0 : Math.max(0, h[i] + (rnd() - 0.5) * am); } }
  // Entre pasada y pasada se deforma un poco: rompe las líneas rectas que deja la rejilla.
  if (n > 256) { const o = new Float32Array(n * n), am = (n === 512 ? 95 : 42) / cell, p = n === 512 ? 22 : 54, at = (x, y) => h[((y + n) % n) * n + ((x + n) % n)]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, X = x + am * A.fbm(u, v, p, 2) * 2, Y = y + am * B.fbm(u, v, p, 2) * 2, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j; o[y * n + x] = F.out[y * n + x] ? 0 : lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g); } h = o; }
  N = n; fluvial(h, n, cell, { iters, K: 0.021, m: 0.5, dt: 1, outlet: F.out, talus: F.tal, uplift: F.up, diffuse: 0.02, rnd, wrap: true });
  log(n + '²', iters, 'pasadas; techo', Math.max(...[0, 1, 2, 3, 4].map((k) => h.reduce((m, v, i) => (i % 5 === k && v > m ? v : m), 0))).toFixed(0));
}
// La nieve rellena los fondos y redondea lo tendido; las crestas quedan vivas.
const M = N * N, wrap = (i) => (i + N) % N, blurP = (a, r) => { let s = a; for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Float32Array(M); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let t = 0, w = 0; const R = Math.ceil(r * 2); for (let k = -R; k <= R; k++) { const g = Math.exp((-k * k) / (2 * r * r)); t += g * s[wrap(y + k * dy) * N + wrap(x + k * dx)]; w += g; } o[y * N + x] = t / w; } s = o; } return s; };
const S1 = blurP(h, 1.2), S4 = blurP(h, 4); for (let i = 0; i < M; i++) { const hol = smooth(2, 26, S4[i] - h[i]); h[i] = lerp(h[i], S1[i] + 0.35 * (S4[i] - S1[i]), hol * 0.8); }
let top = 0; for (const v of h) if (v > top) top = v; const q = new Uint16Array(M); for (let i = 0; i < M; i++) q[i] = Math.round(clamp(h[i] / top, 0, 1) * 2600);
// Diferencias (como el mapa principal) para que comprima bien.
const pl = new Uint8Array(M * 2); for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const p = x && y ? q[k - 1] + q[k - N] - q[k - N - 1] : x ? q[k - 1] : y ? q[k - N] : 0, d = q[k] - p, z = d < 0 ? -d * 2 - 1 : d * 2; pl[k] = z & 255; pl[M + k] = z >> 8; }
const png = encodePNG(N, N * 2, 1, pl); fs.writeFileSync(path.join(OUT, 'sierra.png'), png); log('sierra.png', (png.length / 1e6).toFixed(2) + ' MB');
if (cache) { const img = new Uint8Array(M * 3), at = (x, y) => (q[wrap(y) * N + wrap(x)] / 2600) * 1050; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (at(x + 1, y) - at(x - 1, y)) / 32, b = (at(x, y + 1) - at(x, y - 1)) / 32, l = 1 / Math.hypot(a, 1, b), d = Math.max(0, (a * 0.55 + 0.6 + b * 0.58) * l), s = Math.hypot(a, b), r = smooth(0.7, 1.15, s); for (let c = 0; c < 3; c++) img[(y * N + x) * 3 + c] = clamp((0.2 + 0.8 * d) * lerp([235, 240, 250][c], [120, 108, 100][c], r), 0, 255); } fs.writeFileSync(path.join(cache, 'sierra-vista.png'), encodePNG(N, N, 3, img)); }
