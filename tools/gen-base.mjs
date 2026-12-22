// Paso 1: relieve base. Un esqueleto de crestas y valles dibujado a mano + ruido + erosión fluvial.
// Uso: node tools/gen-base.mjs <carpeta-cache> [resolución]
import fs from 'node:fs';
import path from 'node:path';
import { Noise, rng, clamp, lerp, smooth } from './lib/noise.mjs';
import { fluvial, thermal, upsample2 } from './lib/erosion.mjs';
import { RIDGES, VALLEYS } from './lib/layout.mjs';

const cache = process.argv[2];
fs.mkdirSync(cache, { recursive: true });
const SIZE = 8192;
const n1 = new Noise(7101), n2 = new Noise(902), n3 = new Noise(41), n4 = new Noise(5599);
const rnd = rng(12345);
const log = (...a) => console.log(((performance.now() / 1000) | 0) + 's', ...a);

function segs(lines) {
  const out = [];
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) {
    const [x0, z0, e0] = l[i], [x1, z1, e1] = l[i + 1];
    const dx = x1 - x0, dz = z1 - z0;
    out.push([x0, z0, dx, dz, 1 / (dx * dx + dz * dz), e0, e1 - e0]);
  }
  return out;
}
const R = segs(RIDGES), V = segs(VALLEYS);
function field(S, x, z, soft) {
  let W = 0, E = 0, dmin = 1e9;
  for (const s of S) {
    const px = x - s[0], pz = z - s[1];
    let t = (px * s[2] + pz * s[3]) * s[4];
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - s[2] * t, ez = pz - s[3] * t;
    const d2 = ex * ex + ez * ez;
    if (d2 < dmin) dmin = d2;
    const w = 1 / ((d2 + soft) * (d2 + soft) * (d2 + soft));
    W += w; E += w * (s[5] + s[6] * t);
  }
  return [Math.sqrt(dmin), E / W];
}

const MAX = +(process.argv[3] || 2048);
let N = 512, cell = SIZE / N;
let h = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x0 = -SIZE / 2 + (i + 0.5) * cell, z0 = -SIZE / 2 + (j + 0.5) * cell;
  const x = x0 + 170 * n1.fbm(x0 / 1100, z0 / 1100, 3) + 70 * n2.fbm(x0 / 330, z0 / 330, 3);
  const z = z0 + 170 * n2.fbm(x0 / 1100 + 40, z0 / 1100 - 7, 3) + 70 * n1.fbm(x0 / 330 + 9, z0 / 330, 3);
  const [dr, er] = field(R, x, z, 90 * 90), [dv, ev] = field(V, x, z, 140 * 140);
  const t = dv / (dv + dr + 1);
  // Perfil en U: fondo ancho, ladera esquiable, remate empinado bajo la cresta.
  const f = lerp(Math.pow(t, 1.35), t * t * (3 - 2 * t), 0.35);
  let e = ev + (er - ev) * f;
  const mask = smooth(0.1, 0.55, t), alt = smooth(1200, 2700, e);
  e += mask * lerp(70, 210, alt) * (n3.ridged(x0 / 1000, z0 / 1000, 5) - 0.4);
  e += mask * lerp(16, 40, alt) * n4.fbm(x0 / 230, z0 / 230, 4);
  e += mask * smooth(1900, 2700, e) * 70 * (n1.ridged(x0 / 340 + 5, z0 / 340, 4) - 0.4);
  h[j * N + i] = e;
}
log('macro');

function run(iters, K, critA, thermIters) {
  const M = N * N, outlet = new Uint8Array(M), talus = new Float32Array(M).fill(6);
  for (let i = 0; i < N; i++) outlet[i] = outlet[M - 1 - i] = outlet[i * N] = outlet[i * N + N - 1] = 1;
  // La erosión se ceba en la zona alta: allí talla canales y espolones de roca.
  const Kmap = new Float32Array(M);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i;
    Kmap[k] = lerp(0.55, 2.6, smooth(1900, 2700, h[k])) * (0.55 + 0.9 * smooth(-0.35, 0.45, n1.fbm(i * cell / 520, j * cell / 520, 3)));
  }
  fluvial(h, N, cell, { iters, K, m: 0.45, dt: 1, outlet, talus, diffuse: 0.02, rnd, critA, Kmap });
  // Erosión térmica isótropa: la roca blanda se tumba, la dura aguanta como pared.
  const tal = new Float32Array(M);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = -SIZE / 2 + (i + 0.5) * cell, z = -SIZE / 2 + (j + 0.5) * cell;
    const hard = n2.fbm(x / 700 + 3, z / 700, 3) * 0.5 + 0.5;
    const strata = 0.5 + 0.5 * Math.sin(h[k] / 38 + 4 * n1.fbm(x / 900, z / 900, 2));
    const alt = smooth(1500, 2500, h[k]);
    tal[k] = lerp(0.66, 0.84, alt) + smooth(0.45, 0.68, hard) * smooth(0.3, 0.8, strata) * lerp(0.6, 2.2, alt);
  }
  thermal(h, N, cell, thermIters, tal);
}
run(26, 0.008, 1500, 40);
log('erosión 512');
while (N < MAX) {
  h = upsample2(h, N); N *= 2; cell /= 2;
  const fine = N === 2048;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell, z = j * cell, k = j * N + i;
    h[k] += fine ? smooth(1400, 2400, h[k]) * 5 * n1.fbm(x / 42, z / 42, 3)
      : smooth(1300, 2300, h[k]) * 11 * n4.fbm(x / 95, z / 95, 3) + 2 * n3.fbm(x / 50, z / 50, 2);
  }
  run(fine ? 7 : 14, 0.009, fine ? 250 : 700, fine ? 30 : 36);
  log('erosión', N);
}
let lo = 1e9, hi = -1e9;
for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
log('rango', lo.toFixed(0), hi.toFixed(0));
fs.writeFileSync(path.join(cache, `base${N}.f32`), Buffer.from(h.buffer));
