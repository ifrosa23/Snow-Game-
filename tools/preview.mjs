// Relieve sombreado para revisar el terreno a ojo. Uso: node tools/preview.mjs entrada.f32 salida.png [N] [x0 z0 tam]
import fs from 'node:fs';
import { encodePNG } from './lib/png.mjs';
const [, , inp, out, Ns = '2048', x0 = '-4096', z0 = '-4096', ss = '8192'] = process.argv;
const N = +Ns, buf = fs.readFileSync(inp);
const h = new Float32Array(buf.buffer, buf.byteOffset, N * N);
const W = 1024, img = new Uint8Array(W * W * 3), cell = 8192 / N;
const sx = +x0, sz = +z0, S = +ss;
const L = [-0.55, 0.55, -0.62];
const at = (x, z) => h[Math.min(N - 1, Math.max(0, z)) * N + Math.min(N - 1, Math.max(0, x))];
const samp = (x, z) => {
  const fx = (x + 4096) / cell - 0.5, fz = (z + 4096) / cell - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
};
for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
  const x = sx + ((i + 0.5) / W) * S, z = sz + ((j + 0.5) / W) * S, e = Math.max(cell, S / W);
  const hx = (samp(x + e, z) - samp(x - e, z)) / (2 * e), hz = (samp(x, z + e) - samp(x, z - e)) / (2 * e);
  const l = 1 / Math.hypot(hx, 1, hz);
  const d = Math.max(0, (-hx * L[0] + L[1] - hz * L[2]) * l);
  const slope = Math.hypot(hx, hz), alt = (samp(x, z) - 950) / 2350;
  let r = 60 + 190 * d, g = 66 + 188 * d, b = 90 + 165 * d;
  if (slope > 0.95) { const k = Math.min(1, (slope - 0.95) * 3); r += (110 * d + 45 - r) * k; g += (98 * d + 42 - g) * k; b += (90 * d + 45 - b) * k; }
  const c = samp(x, z) / 100, f = c - Math.floor(c);
  if (f < 0.012 * Math.max(1, slope * 6)) { r *= 0.8; g *= 0.85; b *= 0.95; }
  if (alt < 0.4) { r *= 0.86; b *= 0.9; }
  const o = (j * W + i) * 3;
  img[o] = Math.min(255, r); img[o + 1] = Math.min(255, g); img[o + 2] = Math.min(255, b);
}
fs.writeFileSync(out, encodePNG(W, W, 3, img));
