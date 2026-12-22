// Paso 2: talla la garganta y las paredes de salto, prepara explanadas y deposita la nieve.
// Uso: node tools/gen-snow.mjs <carpeta-cache>
import fs from 'node:fs';
import path from 'node:path';
import { Noise, clamp, lerp, smooth } from './lib/noise.mjs';
import { settleSnow, blur, thermal } from './lib/erosion.mjs';
import { N, CELL, toWorld, toCell, sampler, curve, near, lerpAt } from './lib/grid.mjs';
import { GORGE, CLIFFS, SITES } from './lib/places.mjs';

const cache = process.argv[2];
const log = (...a) => console.log(((performance.now() / 1000) | 0) + 's', ...a);
const rd = (f) => { const b = fs.readFileSync(path.join(cache, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const h = rd('base2048.f32');
const n1 = new Noise(311), n2 = new Noise(77), n3 = new Noise(1234);
const H = sampler(h);

// Garganta del Eco: cauce encajado con paredes verticales y repisas.
{
  const line = curve(GORGE.pts, 8), L = line.length;
  let prof = line.map(([x, z]) => H(x, z));
  for (let pass = 0; pass < 30; pass++) prof = prof.map((v, i) => (prof[Math.max(0, i - 1)] + 2 * v + prof[Math.min(L - 1, i + 1)]) / 4);
  for (let i = 0; i < L; i++) {
    const t = i / (L - 1);
    prof[i] -= GORGE.depth * smooth(0, 0.22, t) * (1 - smooth(0.8, 1, t));
  }
  for (let i = 1; i < L; i++) prof[i] = Math.min(prof[i], prof[i - 1] - 0.4);
  const { cells, D, S } = near(line, 330);
  for (const k of cells) {
    const x = toWorld(k % N), z = toWorld((k / N) | 0), t = S[k] / (L - 1);
    const w0 = 24 + 14 * n1.fbm(x / 160, z / 160, 3) + 10 * smooth(0.6, 1, t);
    const d = Math.max(0, D[k] + 9 * n2.fbm(x / 45, z / 45, 3) - w0);
    let wall = d * 2.7;
    const ledge = 24;
    const f = wall / ledge, fl = Math.floor(f);
    wall = (fl + smooth(0.25, 0.95, f - fl)) * ledge;
    wall = Math.min(wall, 150 + (d - 55) * 0.8);
    const v = lerpAt(prof, S[k]) + 0.0035 * Math.min(D[k], w0) ** 2 + wall;
    if (v < h[k]) h[k] = v;
  }
  log('garganta');
}
// Paredes para salto BASE: escalón vertical con circo a los pies.
for (const c of CLIFFS) {
  const line = curve(c.pts, 8), { cells, D, S, side } = near(line, c.reach), L = line.length - 1;
  for (const k of cells) {
    const x = toWorld(k % N), z = toWorld((k / N) | 0);
    const sd = D[k] * side[k] * c.side + 14 * n2.fbm(x / 60, z / 60, 4);
    if (sd <= 0) continue;
    const t = S[k] / L;
    h[k] -= c.depth * smooth(0, c.run, sd) * (1 - smooth(c.reach * 0.3, c.reach, sd)) * smooth(0, 0.38, t) * (1 - smooth(0.62, 1, t));
  }
  log('pared', c.name);
}
// Unas pasadas térmicas suaves para integrar los cortes.
{
  const tal = new Float32Array(N * N).fill(3.4);
  thermal(h, N, CELL, 6, tal);
}
// Explanadas (pueblo, estaciones, miradores).
for (const s of SITES) {
  if (s.snap) {
    let best = -1e9, bx = s.x, bz = s.z;
    for (let dz = -s.snap; dz <= s.snap; dz += 4) for (let dx = -s.snap; dx <= s.snap; dx += 4) {
      if (dx * dx + dz * dz > s.snap * s.snap) continue;
      const e = H(s.x + dx, s.z + dz);
      if (e > best) { best = e; bx = s.x + dx; bz = s.z + dz; }
    }
    s.x = bx; s.z = bz;
    log('cumbre', s.id, bx, bz, best.toFixed(0));
  }
  const r = s.r, R = r * (s.soft || 1.9);
  let gx = 0, gz = 0;
  const e = s.y ?? H(s.x, s.z);
  const dd = r * 0.9;
  gx = (H(s.x + dd, s.z) - H(s.x - dd, s.z)) / (2 * dd);
  gz = (H(s.x, s.z + dd) - H(s.x, s.z - dd)) / (2 * dd);
  const g = Math.hypot(gx, gz) || 1, mg = Math.min(g, s.slope ?? 0.06) / g;
  const i0 = Math.floor(toCell(s.x - R)), i1 = Math.ceil(toCell(s.x + R)), j0 = Math.floor(toCell(s.z - R)), j1 = Math.ceil(toCell(s.z + R));
  for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
    const x = toWorld(i) - s.x, z = toWorld(j) - s.z, d = Math.hypot(x, z) + r * 0.18 * n1.fbm((x + s.x) / 90, (z + s.z) / 90, 2);
    const w = 1 - smooth(r, R, d);
    if (w > 0) { const k = j * N + i; h[k] = lerp(h[k], e + (gx * x + gz * z) * mg, w); }
  }
}
log('explanadas');

// Nieve: cae, resbala de las paredes, rellena canales y hondonadas.
const M = N * N, s = new Float32Array(M);
for (let k = 0; k < M; k++) {
  const x = toWorld(k % N), z = toWorld((k / N) | 0);
  s[k] = lerp(1.8, 5.2, smooth(1000, 2600, h[k])) * (0.75 + 0.5 * n3.fbm(x / 130, z / 130, 3));
}
settleSnow(h, s, N, CELL, { iters: 60, talus: 0.86, rate: 0.32 });
log('aludes');
const T = new Float32Array(M);
for (let k = 0; k < M; k++) T[k] = h[k] + s[k];
const B1 = blur(T, N, 3.2), B2 = blur(T, N, 8);
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = j * N + i;
  const sl = Math.hypot(T[k + 1] - T[k - 1], T[k + N] - T[k - N]) / (2 * CELL);
  const w = 1 - smooth(0.85, 1.25, sl);
  s[k] += w * Math.min(16, Math.max(0, B1[k] - T[k]) * 0.95 + Math.max(0, B2[k] - T[k]) * 0.6);
}
settleSnow(h, s, N, CELL, { iters: 24, talus: 0.84, rate: 0.3 });
log('relleno');
for (let k = 0; k < M; k++) T[k] = h[k] + s[k];
// La superficie de la nieve es lisa; la roca conserva su aspereza.
const B3 = blur(T, N, 2.2);
for (let k = 0; k < M; k++) T[k] = lerp(T[k], B3[k], 0.9 * smooth(0.5, 2.2, s[k]));
// Ondulaciones del viento: lomas y labios naturales para saltar.
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = j * N + i, x = toWorld(i), z = toWorld(j);
  const sl = Math.hypot(B3[k + 1] - B3[k - 1], B3[k + N] - B3[k - N]) / (2 * CELL);
  const m = smooth(1.2, 3, s[k]) * smooth(0.1, 0.25, sl) * (1 - smooth(0.7, 0.95, sl));
  const r = 1 - Math.abs(n1.fbm(x / 120, z / 62, 2)) * 2.4;
  T[k] += m * (1.5 * n2.fbm(x / 70, z / 70, 2) + 1.5 * Math.max(0, r) * smooth(-0.1, 0.3, n3.n(x / 330, z / 330)));
}
fs.writeFileSync(path.join(cache, 'snow.f32'), Buffer.from(T.buffer));
fs.writeFileSync(path.join(cache, 'sites.json'), JSON.stringify(SITES));
fs.writeFileSync(path.join(cache, 'depth.f32'), Buffer.from(s.buffer));
let lo = 1e9, hi = -1e9;
for (const v of T) { if (v < lo) lo = v; if (v > hi) hi = v; }
log('nieve lista', lo.toFixed(0), hi.toFixed(0));
void clamp;
