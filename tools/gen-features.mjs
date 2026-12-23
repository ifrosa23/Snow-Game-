// Paso 3: pistas, snowpark, lago, bosque, rutas, máscaras y empaquetado de assets/world.
// Uso: node tools/gen-features.mjs <carpeta-cache>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Noise, rng, clamp, lerp, smooth } from './lib/noise.mjs';
import { blur } from './lib/erosion.mjs';
import { N, CELL, SIZE, HALF, toWorld, toCell, sampler, curve, near, lerpAt, smoothLine, resample } from './lib/grid.mjs';
import { encodePNG } from './lib/png.mjs';
import { Pather } from './lib/path.mjs';
import { GORGE } from './lib/places.mjs';
import { tallaParedes } from './lib/paredes.mjs';
import { tiendeTaludes, modelaLaderas } from './lib/laderas.mjs';
import { LAKE, PARK, PISTES, ROUTES, LIFTS, PLACES } from './lib/plan.mjs';

const cache = process.argv[2];
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'world');
const log = (...a) => console.log((performance.now() / 1000).toFixed(1) + 's', ...a);
const rd = (f) => { const b = fs.readFileSync(path.join(cache, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const SITES = JSON.parse(fs.readFileSync(path.join(cache, 'sites.json')));
// Los puntos del plano pueden nombrar un sitio ('cima') en vez de dar coordenadas.
const siteAt = (id) => { const s = SITES.find((q) => q.id === id); return [s.x, s.z]; };
for (const r of [...PISTES, ...ROUTES]) r.pts = r.pts.map((p) => (typeof p === 'string' ? siteAt(p) : p));
for (const l of LIFTS) for (const k of ['from', 'to']) if (typeof l[k] === 'string') { const [x, z] = siteAt(l[k]); l[k] = [x - 6, z + 6]; }
for (const p of PLACES) if (p.site) { [p.x, p.z] = siteAt(p.site); delete p.site; }
const h = rd('snow.f32'), depth = rd('depth.f32'), M = N * N;
const n1 = new Noise(8801), n2 = new Noise(515), n3 = new Noise(64);
const H = sampler(h), Dp = sampler(depth);
const slopeAt = (k) => Math.hypot(h[k + 1] - h[k - 1], h[k + N] - h[k - N]) / (2 * CELL);

// ---------- Lago helado
{
  const ca = Math.cos(LAKE.a), sa = Math.sin(LAKE.a);
  for (let j = Math.floor(toCell(LAKE.z - 420)); j < toCell(LAKE.z + 420); j++) for (let i = Math.floor(toCell(LAKE.x - 520)); i < toCell(LAKE.x + 520); i++) {
    const x = toWorld(i) - LAKE.x, z = toWorld(j) - LAKE.z, k = j * N + i;
    const u = (x * ca + z * sa) / LAKE.rx, v = (-x * sa + z * ca) / LAKE.rz;
    const r = Math.hypot(u, v) + 0.16 * n1.fbm(toWorld(i) / 130, toWorld(j) / 130, 3);
    const bank = LAKE.y + 2.2 + Math.max(0, r - 1.05) * 26;
    if (r < 1) h[k] = LAKE.y;
    else if (r < 1.9) h[k] = lerp(lerp(LAKE.y, bank, smooth(1, 1.08, r)), h[k], smooth(1.1, 1.9, r));
  }
}

const rockAt = (x, z) => 1 - smooth(0.3, 1.2, Dp(x, z));
const pather = new Pather(H, rockAt);

// ---------- Snowpark: rampa de pendiente constante
const groomed = new Float32Array(M);
const parkLine = curve([PARK.from, PARK.to], 8);
{
  const L = parkLine.length - 1, len = L * 8, mid = parkLine.reduce((a, [x, z]) => a + H(x, z), 0) / (L + 1);
  const y0 = mid + (PARK.grade * len) / 2, y1 = mid - (PARK.grade * len) / 2;
  const { cells, D, S } = near(parkLine, PARK.width / 2 + 110);
  for (const k of cells) {
    const y = lerp(y0, y1, S[k] / L), w = 1 - smooth(PARK.width / 2, PARK.width / 2 + 105, D[k]);
    h[k] = lerp(h[k], y, w);
    groomed[k] = Math.max(groomed[k], 1 - smooth(PARK.width / 2 - 4, PARK.width / 2 + 4, D[k]));
  }
  log('snowpark pendiente', ((y0 - y1) / (L * 8)).toFixed(3), 'altitud', y0.toFixed(0), y1.toFixed(0));
}
pather.penalize(parkLine, 110, 40);

// ---------- Pistas
function profile(line, sigma, step) {
  const e = smoothLine(line.map(([x, z]) => [H(x, z)]), sigma, step).map((v) => v[0]);
  for (let i = 1; i < e.length; i++) e[i] = Math.min(e[i], e[i - 1] - 0.03 * step);
  const end = H(...line[line.length - 1]);
  const err = end - e[e.length - 1];
  for (let i = 0; i < e.length; i++) e[i] += err * smooth(0.75, 1, i / (e.length - 1));
  return e;
}
const pistes = [];
for (const p of PISTES) {
  const line = pather.route(p.pts, { grade: p.grade, sigma: p.sigma, step: 10, wGrade: 1.1, max: 0.6 });
  pather.penalize(line, 70, 9);
  const prof = profile(line, 32, 10);
  const { cells, D, S, side } = near(line, p.w / 2 + 34);
  for (const k of cells) {
    const w = 1 - smooth(p.w / 2 - 2, p.w / 2 + 32, D[k]);
    const y = lerpAt(prof, S[k]);
    // Conserva parte del peralte natural para que la pista tenga vida.
    const target = lerp(y, h[k], 0.22);
    h[k] = lerp(h[k], target, w);
    groomed[k] = Math.max(groomed[k], 1 - smooth(p.w / 2 - 3, p.w / 2 + 3, D[k] + 3 * n1.fbm(toWorld(k % N) / 24, toWorld((k / N) | 0) / 24, 2)));
  }
  void side;
  const len = (line.length - 1) * 10, drop = prof[0] - prof[prof.length - 1];
  pistes.push({ id: p.id, name: p.name, dif: p.dif, w: p.w, len: Math.round(len), drop: Math.round(drop), pts: line });
  log('pista', p.name, `${len | 0} m, desnivel ${drop | 0} m, media ${((drop / len) * 100) | 0}%`);
}
// Alisa pistas y explanadas.
{
  const B = blur(h, N, 1.6);
  for (let k = 0; k < M; k++) if (groomed[k] > 0) h[k] = lerp(h[k], B[k], groomed[k] * 0.85);
}

// ---------- Rutas fuera de pista
const routes = {}, routeW = new Float32Array(M);
for (const r of ROUTES) {
  const line = pather.route(r.pts, { grade: r.grade, sigma: r.sigma, step: 10, max: r.max || 0.75, wRock: 20, avoid: 0.4 });
  // Rebaja del trazado: limita la pendiente, quita la roca y deja un pasillo de nieve continuo.
  let prof = profile(line, 26, 10);
  for (let it = 0; it < 400; it++) for (let i = 1; i < prof.length; i++) {
    const over = prof[i - 1] - prof[i] - 9.2;
    if (over > 0) { prof[i - 1] -= over * 0.3; prof[i] += over * 0.3; }
  }
  const W = r.w || 26, nn = near(line, W / 2 + 46);
  for (const k of nn.cells) {
    if (groomed[k] > 0.5) continue;
    const w = 1 - smooth(W / 2, W / 2 + 44, nn.D[k]);
    h[k] = lerp(h[k], lerp(lerpAt(prof, nn.S[k]), h[k], 0.3), w);
    depth[k] = Math.max(depth[k], 3 * (1 - smooth(W / 2 - 2, W / 2 + 16, nn.D[k])));
    routeW[k] = Math.max(routeW[k], 1 - smooth(W / 2, W / 2 + 12, nn.D[k]));
  }
  const len = (line.length - 1) * 10, y0 = H(...line[0]), y1 = H(...line[line.length - 1]);
  let maxG = 0, up = 0;
  for (let i = 1; i < line.length; i++) { const g = (H(...line[i - 1]) - H(...line[i])) / 10; maxG = Math.max(maxG, g); if (g < 0) up -= g * 10; }
  routes[r.id] = line;
  log('ruta', r.id, `${len} m, desnivel ${(y0 - y1) | 0}, máx ${(maxG * 100) | 0}%, subidas ${up.toFixed(0)} m`);
}
// Suaviza un pasillo por las rutas para que fluyan sin escalones.
{
  const B = blur(h, N, 5);
  for (const r of ROUTES) {
    const { cells, D } = near(routes[r.id], 46);
    for (const k of cells) h[k] = lerp(h[k], B[k], 0.75 * (1 - smooth(12, 46, D[k])));
  }
}

// ---------- Explanadas de los remontes
for (const l of LIFTS) for (const [cx, cz] of [l.from, l.to]) {
  let y = 0, n = 0; const R = 34, each = (f) => { for (let j = Math.floor(toCell(cz - R)); j <= toCell(cz + R); j++) for (let i = Math.floor(toCell(cx - R)); i <= toCell(cx + R); i++) f(j * N + i, Math.hypot(toWorld(i) - cx, toWorld(j) - cz)); };
  each((k, d) => { if (d < 12) { y += h[k]; n++; } }); y /= n;
  each((k, d) => { const w = (1 - smooth(12, R, d)) * (1 - groomed[k]); h[k] = lerp(h[k], y, w); depth[k] = Math.max(depth[k], 2.5 * (1 - smooth(14, 24, d))); if (d < 18) groomed[k] = Math.max(groomed[k], 1 - smooth(13, 18, d)); });
}

// ---------- Taludes: la pista se apoya en la ladera en vez de cortarla
const alejado = (line, r0, r1, a) => { const { cells, D } = near(line, r1); for (const k of cells) a[k] = Math.min(a[k], smooth(r0, r1, D[k])); };
// Lo mismo, pero lo que ya queda bastante por encima de la pista no es terreno de juego aunque esté cerca.
const apartado = (p, r0, r1, a) => { const { cells, D, S } = near(p.pts, r1), Y = p.pts.map((q) => H(q[0], q[1])); for (const k of cells) a[k] = Math.min(a[k], Math.max(smooth(r0, r1, D[k]), smooth(r0 + 1, r0 + 17, D[k]) * smooth(5, 17, h[k] - lerpAt(Y, S[k])))); };
const alrededor = (cx, cz, r0, r1, a) => { for (let j = Math.max(1, Math.floor(toCell(cz - r1))); j < Math.min(N - 1, toCell(cz + r1)); j++) for (let i = Math.max(1, Math.floor(toCell(cx - r1))); i < Math.min(N - 1, toCell(cx + r1)); i++) { const k = j * N + i; a[k] = Math.min(a[k], smooth(r0, r1, Math.hypot(toWorld(i) - cx, toWorld(j) - cz))); } };
{
  const libre = new Float32Array(M).fill(1), P = new Float32Array(M);
  for (const q of ROUTES) alejado(routes[q.id], (q.w || 26) / 2 + 12, (q.w || 26) / 2 + 60, libre);
  alejado(parkLine, PARK.width / 2 + 24, PARK.width / 2 + 110, libre);
  for (const q of SITES) alrededor(q.x, q.z, q.r * 1.25, q.r * 1.9 + 20, libre);
  for (const l of LIFTS) for (const [x, z] of [l.from, l.to]) alrededor(x, z, 34, 70, libre);
  alrededor(LAKE.x, LAKE.z, 330, 420, libre);
  // La altura de la pista se tomó del punto más próximo de su trazado, que en las curvas va a saltos y deja los bordes dentados: se liman antes de nada.
  { const B = blur(h, N, 2.6); for (const p of pistes) { const { cells, D } = near(p.pts, p.w / 2 + 48); for (const k of cells) { const d = D[k] - p.w / 2; h[k] = lerp(h[k], B[k], smooth(6, 20, d) * (1 - smooth(32, 48, d)) * libre[k] * (1 - groomed[k])); } } }
  pistes.forEach((p, i) => {
    const { cells, D, S } = near(p.pts, p.w / 2 + 210), Y = p.pts.map((q) => H(q[0], q[1])), U = new Float32Array(M); for (const k of cells) { P[k] = lerpAt(Y, S[k]); U[k] = 1; }
    const B = blur(P, N, 3), W = blur(U, N, 3); for (const k of cells) P[k] = B[k] / W[k];
    const [mn, mx] = tiendeTaludes(h, cells, D, p.w / 2, P, (k) => groomed[k] > 0, libre, N, i); log('taludes de', p.name + ', de', mn.toFixed(0), 'a +' + mx.toFixed(0), 'm'); P.fill(0);
  });
}

// ---------- Crestas y paredes: lo alto y empinado se talla en espolones, canales y repisas
{
  const guard = new Float32Array(M).fill(1); // 0 = terreno de juego, no se toca
  const pared = guard.slice(); // lo mismo para las paredes, solo que muy por debajo o por encima de donde se pasa la piedra sí se talla
  const keep = (line, r0, r1) => { const { cells, D, S } = near(line, r1), Y = line.map((p) => H(p[0], p[1])); for (const k of cells) { const w = smooth(r0, r1, D[k]); guard[k] = Math.min(guard[k], w); pared[k] = Math.min(pared[k], Math.max(w, smooth(16, 60, Math.abs(lerpAt(Y, S[k]) - h[k])))); } };
  const spot = (cx, cz, r0, r1) => { const y0 = H(cx, cz); for (let j = Math.max(1, Math.floor(toCell(cz - r1))); j < Math.min(N - 1, toCell(cz + r1)); j++) for (let i = Math.max(1, Math.floor(toCell(cx - r1))); i < Math.min(N - 1, toCell(cx + r1)); i++) { const k = j * N + i, w = smooth(r0, r1, Math.hypot(toWorld(i) - cx, toWorld(j) - cz)); guard[k] = Math.min(guard[k], w); pared[k] = Math.min(pared[k], Math.max(w, smooth(14, 60, y0 - h[k]))); } };
  for (const p of pistes) keep(p.pts, p.w / 2 + 34, p.w / 2 + 120);
  for (const q of ROUTES) keep(routes[q.id], (q.w || 26) / 2 + 30, (q.w || 26) / 2 + 95);
  for (const l of LIFTS) keep(resample([l.from, l.to], 10), 22, 60);
  keep(parkLine, PARK.width / 2 + 60, PARK.width / 2 + 160);
  for (const p of PLACES) spot(p.x, p.z, 45, 110);
  for (const q of SITES) spot(q.x, q.z, 45, 110);
  spot(LAKE.x, LAKE.z, 330, 520); spot(-2745, 636, 60, 130); // y el borde del Muro de la Bruja, de donde se salta
  const S4 = blur(h, N, 3.2), W9 = blur(h, N, 10), d = new Float32Array(M), T = 27;
  for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
    const k = j * N + i; if (guard[k] <= 0) continue;
    const y = h[k], sl = Math.hypot(S4[k + 2] - S4[k - 2], S4[k + 2 * N] - S4[k - 2 * N]) / (4 * CELL), alt = smooth(1500, 2350, y);
    const w = guard[k] * smooth(0.50, 0.92, sl) * lerp(0.35, 1, alt); if (w <= 0.003) continue;
    const x = toWorld(i), z = toWorld(j), wx = x + 34 * n1.fbm(x / 140, z / 140, 3), wz = z + 34 * n2.fbm(x / 140 + 7, z / 140, 3);
    let e = clamp(y - W9[k], -34, 46) * 0.62; // crestas más afiladas y canales más hondos
    e += (n3.ridged(wx / 165, wz / 165, 5) - 0.42) * lerp(20, 44, alt); // espolones
    e += (n2.ridged(wx / 58 + 3, wz / 58, 3) - 0.45) * lerp(5, 11, alt);
    // Repisas: escalones de grosor irregular, algo tumbados, que se pierden, reaparecen y se cortan en los canales.
    const yy = y + e * w + 0.16 * x - 0.09 * z + 34 * n1.fbm(x / 310, z / 310, 4), q = (yy + 17 * Math.sin(yy / 43) + 9.5 * Math.sin(yy / 23.7 + 1.3)) / T, f = q - Math.floor(q);
    const hard = smooth(-0.10, 0.34, n2.fbm(x / 230 + 31, z / 230, 4)) * smooth(-11, 3, y - W9[k] + 9 * n3.n(x / 37, z / 37)) * smooth(0.66, 1.05, sl);
    const step = smooth(0.36, 0.74, f); e += (step - f) * T * hard * lerp(0.18, 1, smooth(1720, 2200, y)); // por debajo del bosque, laderas más lisas
    d[k] = e * w;
  }
  let mx = 0; for (let k = 0; k < M; k++) { h[k] += d[k]; if (d[k] > mx) mx = d[k]; }
  // Se reposa la nieve: las repisas la guardan y los escalones la pierden.
  for (let k = N + 1; k < M - N - 1; k++) { const a = Math.min(1, Math.abs(d[k]) / 4); if (a > 0) { const sl = slopeAt(k); depth[k] = lerp(depth[k], 2.6 * (1 - smooth(0.62, 0.98, sl)), a * 0.85); } }
  log('crestas, hasta +' + mx.toFixed(0) + ' m');
  const t = tallaParedes(h, pared, N); // y lo casi vertical, por estratos
  for (let k = N + 1; k < M - N - 1; k++) if (t.act[k] > 0.02) depth[k] = lerp(depth[k], Math.max(2.6 * (1 - smooth(0.62, 0.98, slopeAt(k))), Math.min(t.s[k], 3)), Math.min(1, t.act[k] * 2));
  log('paredes');
  // Y las palas de nieve cogen forma: panzas, vaguadas, canales y lomos.
  const libre = new Float32Array(M).fill(1), amplio = libre.slice(), hecho = new Float32Array(M), calle = (line, r0, r1, r2) => { alejado(line, r0, r1, libre); alejado(line, r0, r2, amplio); }, sitio = (x, z, r0, r1, r2) => { alrededor(x, z, r0, r1, libre); alrededor(x, z, r0, r2, amplio); };
  for (const p of pistes) { apartado(p, p.w / 2 + 8, p.w / 2 + 44, libre); apartado(p, p.w / 2 + 8, p.w / 2 + 100, amplio); }
  for (const q of ROUTES) calle(routes[q.id], (q.w || 26) / 2 + 14, (q.w || 26) / 2 + 54, (q.w || 26) / 2 + 110);
  for (const l of LIFTS) { calle(resample([l.from, l.to], 10), 4, 36, 80); for (const [x, z] of [l.from, l.to]) sitio(x, z, 34, 70, 120); }
  calle(parkLine, PARK.width / 2 + 20, PARK.width / 2 + 80, PARK.width / 2 + 140);
  for (const p of PLACES) sitio(p.x, p.z, 26, 80, 130);
  for (const q of SITES) sitio(q.x, q.z, q.r * 1.2, q.r * 1.8 + 30, q.r * 1.8 + 90);
  sitio(LAKE.x, LAKE.z, 330, 420, 460);
  for (let k = 0; k < M; k++) hecho[k] = Math.min(1, Math.max(t.act[k] * 3, Math.abs(d[k]) / 5, 1 - smooth(0.3, 1.2, depth[k])));
  const e = modelaLaderas(h, rd('base2048.f32'), libre, amplio, hecho, N); let q = 0, c = 0, m = 0; for (let k = 0; k < M; k++) if (e[k]) { q += e[k] * e[k]; c++; m = Math.max(m, Math.abs(e[k])); }
  log('laderas', c, 'celdas, relieve medio', Math.sqrt(q / c).toFixed(1), 'm, máximo', m.toFixed(1));
}

// ---------- Peñascos: en los hombros empinados que se asoman a una pista la nieve no aguanta y sale la roca, escalonada, sobre todo arriba y en los lomos
const penas = new Float32Array(M);
{
  const B = blur(h, N, 6), S3 = blur(h, N, 2), e = new Float32Array(M), T = 8.5; let c = 0;
  for (const p of pistes) {
    const { cells, D, S } = near(p.pts, p.w / 2 + 150), Y = p.pts.map((q) => H(q[0], q[1]));
    for (const k of cells) {
      const d = D[k] - p.w / 2; if (d < 12 || groomed[k] > 0) continue; const sl = Math.hypot(S3[k + 2] - S3[k - 2], S3[k + 2 * N] - S3[k - 2 * N]) / (4 * CELL), v = smooth(12, 26, d) * smooth(9, 24, h[k] - lerpAt(Y, S[k])) * smooth(0.76, 1.02, sl) * (1 - smooth(105, 150, d)) * smooth(1500, 1900, h[k]); if (v <= 0) continue;
      const x = toWorld(k % N), z = toWorld((k / N) | 0), q = 1.15 * n1.fbm(x / 58 + 17, z / 58, 3) + 0.09 * clamp(h[k] - B[k], -4, 5) + 0.16 * n3.n(x / 14, z / 14); penas[k] = Math.max(penas[k], v * smooth(0.06, 0.24, q));
    }
  }
  for (let k = N; k < M - N; k++) if (penas[k] > 0) { const x = toWorld(k % N), z = toWorld((k / N) | 0), q = (h[k] + 0.22 * x - 0.13 * z + 13 * n2.fbm(x / 80 + 9, z / 80, 3)) / T, f = q - Math.floor(q); e[k] = penas[k] * ((smooth(0.30, 0.72, f) - f) * T * 0.95 + 1.5); c++; }
  for (let k = N; k < M - N; k++) if (penas[k] > 0) h[k] += e[k];
  for (let k = N + 1; k < M - N - 1; k++) if (penas[k] > 0) depth[k] = lerp(depth[k], 2.4 * (1 - smooth(0.60, 0.95, slopeAt(k))), penas[k]);
  log('peñascos,', c, 'celdas');
}

// ---------- Máscaras
const rock = new Float32Array(M), trees = new Float32Array(M);
// Los taludes de las pistas guardan nieve: sin esto quedan ribeteados de piedra.
const calm = new Float32Array(M).fill(1);
for (const p of pistes) { const { cells, D } = near(p.pts, p.w / 2 + 64); for (const k of cells) calm[k] = Math.min(calm[k], 0.06 + 0.94 * smooth(p.w / 2 + 26, p.w / 2 + 64, D[k])); }
for (const r of ROUTES) { const w = (r.w || 26) / 2, { cells, D } = near(routes[r.id], w + 78); for (const k of cells) calm[k] = Math.min(calm[k], lerp(1, 0.08 + 0.92 * smooth(w + 40, w + 78, D[k]), 1 - smooth(1880, 2180, h[k]))); }
const clear = new Float32Array(M).fill(1);
const carve = (line, r0, r1, irr = 0) => { const { cells, D } = near(line, r1 + irr); for (const k of cells) clear[k] = Math.min(clear[k], smooth(r0, r1, D[k] + (irr ? irr * Math.min(0, n1.fbm(toWorld(k % N) / 34, toWorld((k / N) | 0) / 34, 3) * 2) : 0))); };
for (const p of pistes) carve(p.pts, p.w / 2 + 5, p.w / 2 + 14, 9);
for (const id in routes) carve(routes[id], 16, 27, 11); // margen de sobra y orilla irregular
for (const l of LIFTS) carve(resample([l.from, l.to], 10), 9, 15);
carve(parkLine, PARK.width / 2 + 6, PARK.width / 2 + 20);
for (const s of SITES) {
  const R = s.r * 1.25;
  for (let j = Math.floor(toCell(s.z - R)); j < toCell(s.z + R); j++) for (let i = Math.floor(toCell(s.x - R)); i < toCell(s.x + R); i++)
    clear[j * N + i] = Math.min(clear[j * N + i], smooth(s.r * 0.98, R, Math.hypot(toWorld(i) - s.x, toWorld(j) - s.z) + s.r * 0.35 * n1.fbm(toWorld(i) / 110, toWorld(j) / 110, 3)));
}
// Canales de alud: bajan de las palas altas por las vaguadas y dejan calles abiertas en el bosque.
{
  const B = blur(h, N, 5), W = blur(h, N, 15), BH = sampler(B), WH = sampler(W), R = rng(4242), heads = [], q = 10;
  const grad = (x, z) => [(BH(x + q, z) - BH(x - q, z)) / (2 * q), (BH(x, z + q) - BH(x, z - q)) / (2 * q)];
  for (let a = 0; a < 60000 && heads.length < 130; a++) {
    let x = (R() - 0.5) * 7900, z = (R() - 0.5) * 7900, y = BH(x, z); if (y < 1930 || y > 2230 || WH(x, z) - y < 1.6) continue;
    let [gx, gz] = grad(x, z), g = Math.hypot(gx, gz); if (g < 0.5 || g > 1.15 || heads.some((p) => Math.hypot(p[0] - x, p[1] - z) < 190)) continue;
    const line = [[x, z]]; let dx = -gx / g, dz = -gz / g, flat = 0;
    while (line.length < 170 && flat < 9) {
      [gx, gz] = grad(x, z); g = Math.hypot(gx, gz) || 1; dx = dx * 0.45 - (gx / g) * 0.55; dz = dz * 0.45 - (gz / g) * 0.55; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; x += dx * 8; z += dz * 8; y = BH(x, z);
      if (Math.abs(x) > 4040 || Math.abs(z) > 4040 || y < 1090) break; flat = g < 0.24 ? flat + 1 : 0; line.push([x, z]);
    }
    if (line.length < 34) continue; heads.push(line[0]); const w0 = 7 + R() * 9, nn = near(line, 62), L = line.length - 1;
    for (const k of nn.cells) { const X = toWorld(k % N), Z = toWorld((k / N) | 0), t = nn.S[k] / L, w = w0 * (0.7 + 0.5 * n1.fbm(X / 90, Z / 90, 2)) + 12 * smooth(0.72, 0.95, t); clear[k] = Math.min(clear[k], smooth(w, w + 10, nn.D[k] + 9 * n2.fbm(X / 24, Z / 24, 3))); }
  }
  log('canales de alud', heads.length);
}
const SB = blur(h, N, 1.8), slB = (k) => Math.hypot(SB[k + 1] - SB[k - 1], SB[k + N] - SB[k - N]) / (2 * CELL);
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = j * N + i, x = toWorld(i), z = toWorld(j), sl = slopeAt(k), y = h[k], high = smooth(1900, 2350, y);
  const jag = 0.35 * n2.fbm(x / 28, z / 28, 3) + 0.18 * n3.n(x / 9, z / 9);
  rock[k] = clamp(Math.max(1 - smooth(0.25, 1.5, depth[k] + jag), smooth(0.80, 1.18, sl + jag * 0.5) * (1 - routeW[k])) * calm[k], 0, 1) * (1 - groomed[k]) * lerp(smooth(0.62, 0.98, slB(k) + jag * 0.3), 1, high); // en lo llano y bajo la nieve lo tapa todo
}
// La piedra se agrupa en paredes enteras y los neveros quedan limpios: sin esto, de lejos la montaña parece moteada.
{
  const R = blur(rock, N, 8);
  for (let k = 0; k < M; k++) { if (!(R[k] > 0.001)) continue; const x = toWorld(k % N), z = toWorld((k / N) | 0), m = smooth(0.20, 0.46, R[k] + 0.20 * n1.fbm(x / 460 + 5, z / 460, 3)); rock[k] = clamp(rock[k] * lerp(0.10, 1.12, m), 0, 1); }
  for (let k = N + 1; k < M - N - 1; k++) if (penas[k] > 0) { const x = toWorld(k % N), z = toWorld((k / N) | 0); rock[k] = Math.max(rock[k], penas[k] * smooth(0.60, 0.92, slopeAt(k) + 0.14 * n2.fbm(x / 20, z / 20, 3))); }
}
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = j * N + i, x = toWorld(i), z = toWorld(j), y = h[k];
  // Bosque: hasta ~2050 m, trepa por laderas empinadas y se abre con la altura.
  const line = 1990 + 110 * n1.fbm(x / 420, z / 420, 3), hi = 1 - smooth(line - 330, line, y);
  const wx = x + 46 * n2.fbm(x / 80, z / 80, 2), wz = z + 46 * n1.fbm(x / 80 + 9, z / 80, 2);
  const patch = smooth(-0.44, -0.04, n2.fbm(x / 260 + 11, z / 260, 4) + 0.25 * hi), glade = smooth(-0.60, -0.42, n3.fbm(wx / 130, wz / 130, 3));
  let t = hi * patch * glade * (1 - smooth(0.98, 1.34, slB(k))) * clear[k] * (1 - 0.85 * smooth(0.45, 0.95, rock[k]));
  if (Math.abs(y - LAKE.y) < 0.6 && Math.hypot(x - LAKE.x, z - LAKE.z) < 420) t = 0;
  trees[k] = t;
}
log('máscaras');

// Oclusión ambiental a media resolución (8 m): horizonte medio en 12 direcciones.
const A = N / 2, ao = new Float32Array(A * A);
{
  const e = new Float32Array(A * A);
  for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) { const k = j * 2 * N + i * 2; e[j * A + i] = (h[k] + h[k + 1] + h[k + N] + h[k + N + 1]) / 4; }
  const dirs = Array.from({ length: 12 }, (_, d) => [Math.cos((d / 12) * 2 * Math.PI), Math.sin((d / 12) * 2 * Math.PI)]);
  const dist = [1, 2, 4, 7, 12, 20, 34, 58];
  for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) {
    let s = 0;
    const y = e[j * A + i];
    for (const [dx, dz] of dirs) {
      let m = 0;
      for (const r of dist) {
        const X = clamp((i + dx * r) | 0, 0, A - 1), Y = clamp((j + dz * r) | 0, 0, A - 1);
        const t = (e[Y * A + X] - y) / (r * 8);
        if (t > m) m = t;
      }
      s += 1 - m / Math.sqrt(1 + m * m);
    }
    ao[j * A + i] = s / dirs.length;
  }
}
log('oclusión');

// ---------- Objetos: pueblo, saltos, raíles
const r = rng(2024);
const houses = [];
{
  const V = SITES[0], main = curve([[-355, 2050], [-240, 2095], [-140, 2125], [-40, 2120], [70, 2165]], 4);
  const side = curve([[-150, 2125], [-170, 2200], [-230, 2270]], 4), up = curve([[-60, 2118], [-40, 2060], [10, 2010]], 4);
  const plaza = [-138, 2098];
  const place = (line, off0) => {
    for (let s = 3; s < line.length - 3; s += 5 + ((r() * 3) | 0)) for (const sg of [-1, 1]) {
      const [x, z] = line[s], [x2, z2] = line[s + 1], a = Math.atan2(x2 - x, z2 - z);
      const w = 8 + r() * 4.5, d = 9 + r() * 5, fl = 1 + ((r() * 2.4) | 0);
      const o = off0 + d / 2 + r() * 5;
      const hx = x + Math.cos(a) * sg * o, hz = z - Math.sin(a) * sg * o;
      if (Math.hypot(hx - V.x, hz - V.z) > V.r * 1.05 || Math.hypot(hx - plaza[0], hz - plaza[1]) < 25) continue;
      if (houses.some((q) => Math.hypot(q.x - hx, q.z - hz) < (q.r + Math.hypot(w, d) / 2) * 0.92)) continue;
      houses.push({ x: +hx.toFixed(1), z: +hz.toFixed(1), a: +(a + (sg > 0 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 0.12).toFixed(3), w: +w.toFixed(1), d: +d.toFixed(1), f: fl, r: Math.hypot(w, d) / 2, c: (r() * 5) | 0 });
    }
  };
  place(main, 7); place(side, 6); place(up, 6);
  for (let t = 0; t < 400 && houses.length < 62; t++) {
    const a = r() * 6.28, q = V.r * (0.35 + 0.62 * Math.sqrt(r())), hx = V.x + Math.cos(a) * q, hz = V.z + Math.sin(a) * q;
    const w = 8 + r() * 3, d = 9 + r() * 4;
    if (houses.some((o) => Math.hypot(o.x - hx, o.z - hz) < o.r + 13)) continue;
    if ([main, side, up].some((l) => l.some(([x, z]) => Math.hypot(x - hx, z - hz) < 14))) continue;
    if (pistes.some((p) => p.pts.some(([x, z]) => Math.hypot(x - hx, z - hz) < p.w / 2 + 12))) continue;
    if (LIFTS.some((l) => Math.hypot(l.from[0] - hx, l.from[1] - hz) < 26)) continue;
    houses.push({ x: +hx.toFixed(1), z: +hz.toFixed(1), a: +(r() * 6.28).toFixed(3), w: +w.toFixed(1), d: +d.toFixed(1), f: 1 + ((r() * 2) | 0), r: Math.hypot(w, d) / 2, c: (r() * 5) | 0 });
  }
  houses.forEach((q) => delete q.r);
  log('casas', houses.length);
}
const features = [], rails = [];
{
  // Línea de saltos: cuatro mesas, de menor a mayor.
  const [ax, az] = PARK.from, [bx, bz] = PARK.to, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
  const yaw = Math.atan2(dx, dz), rx = dz, rz = -dx; // derecha de la marcha: (−dz, dx) => usamos lateral positivo = rx,rz
  const at = (s, o) => [ax + dx * s + rx * o, az + dz * s + rz * o];
  const table = (s, o, hr, Lr, T, W) => { const [x, z] = at(s, o); features.push({ t: 'mesa', x: +x.toFixed(2), z: +z.toFixed(2), a: +yaw.toFixed(4), hr, Lr, T, W }); };
  // Largos pensados para llegar a tope: sin saltar se cae al principio de la recepción y saltando, al final.
  table(70, -30, 2.0, 8, 22, 13);
  table(165, -30, 2.7, 10, 38, 14);
  table(280, -30, 3.4, 12, 50, 15);
  table(410, -30, 4.4, 15, 54, 17);
  const rail = (s, o, len, h0, h1, kind) => { const [x0, z0] = at(s, o), [x1, z1] = at(s + len, o); rails.push({ x0: +x0.toFixed(2), z0: +z0.toFixed(2), x1: +x1.toFixed(2), z1: +z1.toFixed(2), h0, h1, k: kind }); };
  rail(60, -4, 10, 0.75, 0.75, 'cajon'); rail(110, -8, 12, 0.9, 0.9, 'tubo'); rail(112, 0, 12, 0.9, 1.3, 'tubo');
  rail(165, -4, 16, 0.9, 0.9, 'cajon'); rail(225, -8, 14, 1.2, 0.8, 'tubo'); rail(226, 0, 14, 1.0, 1.0, 'tubo');
  rail(285, -4, 20, 1.0, 1.0, 'cajon'); rail(350, -8, 18, 1.3, 0.9, 'tubo'); rail(352, 0, 12, 0.9, 1.6, 'tubo'); rail(415, -4, 22, 1.1, 1.1, 'tubo');
  const [px, pz] = at(150, 36);
  features.push({ t: 'pipe', x: +px.toFixed(2), z: +pz.toFixed(2), a: +yaw.toFixed(4), L: 230, W: 19, H: 5.6 });
  // Quarter final para lucirse delante de la estación.
  // Saltos sueltos en pistas y rutas, en tramos rectos.
  const scatter = (line, w, every, start, big) => {
    for (let i = start; i < line.length - 14; i += every + ((r() * 6) | 0)) {
      const [x, z] = line[i], [x1, z1] = line[i + 4], [x2, z2] = line[i + 9];
      const a1 = Math.atan2(x1 - x, z1 - z), a2 = Math.atan2(x2 - x1, z2 - z1);
      if (Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1))) > 0.3) continue;
      const g = (H(x, z) - H(x2, z2)) / Math.hypot(x2 - x, z2 - z);
      if (g < 0.16 || g > 0.62) continue;
      const o = (r() - 0.5) * w, hr = big ? 1.7 + r() * 1.1 : 1.1 + r() * 0.9;
      features.push({ t: 'labio', x: +(x + Math.cos(a1) * o).toFixed(2), z: +(z - Math.sin(a1) * o).toFixed(2), a: +a1.toFixed(4), hr: +hr.toFixed(2), Lr: +(hr * 3.6 + 1.5).toFixed(2), T: 1.5, W: +(6 + r() * 3).toFixed(1) });
    }
  };
  for (const p of pistes) scatter(p.pts, p.w * 0.6, p.id === 'loma' ? 26 : 19, 12, p.dif !== 'verde');
  for (const id in routes) if (id !== 'corredor') scatter(routes[id], 9, 22, 16, true);
  log('saltos', features.length, 'raíles', rails.length);
}
// Troncos para deslizar en el bosque, junto a la pista del Urogallo.
{
  const p = pistes.find((q) => q.id === 'bosque').pts;
  for (let i = 30; i < p.length - 10; i += 24) {
    const [x, z] = p[i], [x2, z2] = p[i + 1], a = Math.atan2(x2 - x, z2 - z), o = (i % 48 ? 1 : -1) * 11, len = 13;
    const X = x + Math.cos(a) * o, Z = z - Math.sin(a) * o;
    rails.push({ x0: +X.toFixed(2), z0: +Z.toFixed(2), x1: +(X + Math.sin(a) * len).toFixed(2), z1: +(Z + Math.cos(a) * len).toFixed(2), h0: 0.7, h1: 0.75, k: 'tronco' });
  }
}

// ---------- Empaquetado
let lo = 1e9, hi = -1e9;
for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
const scale = (hi - lo) / 65535, q = new Uint16Array(M);
for (let k = 0; k < M; k++) q[k] = Math.round((h[k] - lo) / scale);
// Predictor de plano + zigzag, en dos planos de bytes dentro de un PNG gris.
const planes = new Uint8Array(M * 2);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i, a = i ? q[k - 1] : 0, b = j ? q[k - N] : 0, c = i && j ? q[k - N - 1] : 0;
  const p = i && j ? a + b - c : a + b;
  let d = (q[k] - p) << 16 >> 16;
  d = d >= 0 ? d * 2 : -d * 2 - 1;
  planes[k] = d & 255; planes[M + k] = (d >> 8) & 255;
}
fs.mkdirSync(OUT, { recursive: true });
const png1 = encodePNG(N, N * 2, 1, planes, { filter: 'none' });
fs.writeFileSync(path.join(OUT, 'height.png'), png1);
const rgba = new Uint8Array(M * 4), aoS = sampler(ao, A);
for (let k = 0; k < M; k++) {
  rgba[k * 4] = Math.round(rock[k] * 31) * 8;
  rgba[k * 4 + 1] = Math.round(groomed[k] * 15) * 17;
  rgba[k * 4 + 2] = Math.round(trees[k] * 15) * 17;
  rgba[k * 4 + 3] = Math.round(clamp(aoS(toWorld(k % N), toWorld((k / N) | 0)), 0, 1) * 63) * 4;
}
const png2 = encodePNG(N, N, 4, rgba);
fs.writeFileSync(path.join(OUT, 'masks.png'), png2);
const rnd1 = (p) => p.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]);
const siteOut = Object.fromEntries(SITES.map((s) => [s.id, { x: s.x, z: s.z, r: s.r }]));
const world = {
  size: SIZE, n: N, min: lo, scale, lake: LAKE, park: PARK, sites: siteOut,
  pistes: pistes.map((p) => ({ ...p, pts: rnd1(p.pts) })), routes: Object.fromEntries(Object.entries(routes).map(([k, v]) => [k, rnd1(v)])),
  gorge: rnd1(curve(GORGE.pts, 20)), lifts: LIFTS, places: PLACES, houses, features, rails,
};
fs.writeFileSync(path.join(OUT, 'world.json'), JSON.stringify(world));
fs.writeFileSync(path.join(cache, 'final.f32'), Buffer.from(h.buffer));
log('hecho', (png1.length / 1e6).toFixed(2) + ' MB alturas', (png2.length / 1e6).toFixed(2) + ' MB máscaras', (JSON.stringify(world).length / 1e3).toFixed(0) + ' KB json');

// ---------- Mapa de revisión
{
  const W = 1024, img = new Uint8Array(W * W * 3), sm = (arr) => sampler(arr);
  const Rk = sm(rock), Gm = sm(groomed), Tr = sm(trees), L = [-0.55, 0.6, -0.58];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = -HALF + (i + 0.5) * 8, z = -HALF + (j + 0.5) * 8;
    const hx = (H(x + 6, z) - H(x - 6, z)) / 12, hz = (H(x, z + 6) - H(x, z - 6)) / 12, l = 1 / Math.hypot(hx, 1, hz);
    const d = Math.max(0, (-hx * L[0] + L[1] - hz * L[2]) * l) * 0.75 + 0.25 * aoS(x, z);
    let c = [70 + 185 * d, 78 + 178 * d, 105 + 150 * d];
    const mix = (t, m) => { c = c.map((v, q2) => v + (t[q2] * (0.45 + 0.7 * d) - v) * m); };
    mix([120, 105, 98], Rk(x, z)); mix([45, 85, 65], Tr(x, z) * 0.85); mix([150, 200, 255], Gm(x, z) * 0.5);
    if (Math.abs(H(x, z) - LAKE.y) < 0.4 && Math.hypot(x - LAKE.x, z - LAKE.z) < 420) c = [120, 190, 225];
    const o = (j * W + i) * 3; for (let q2 = 0; q2 < 3; q2++) img[o + q2] = clamp(c[q2], 0, 255);
  }
  const dot = (x, z, col, rad = 1) => { const I = Math.round((x + HALF) / 8), J = Math.round((z + HALF) / 8); for (let b = -rad; b <= rad; b++) for (let a = -rad; a <= rad; a++) { const X = I + a, Y = J + b; if (X >= 0 && Y >= 0 && X < W && Y < W) img.set(col, (Y * W + X) * 3); } };
  const col = { verde: [40, 200, 80], azul: [40, 90, 255], roja: [230, 30, 40], negra: [10, 10, 10] };
  for (const p of pistes) for (const [x, z] of p.pts) dot(x, z, col[p.dif]);
  for (const id in routes) for (const [x, z] of routes[id]) dot(x, z, [255, 140, 0], 0);
  for (const l of LIFTS) for (const [x, z] of resample([l.from, l.to], 8)) dot(x, z, [160, 0, 200], 0);
  for (const f of features) dot(f.x, f.z, [255, 230, 0], 1);
  for (const q2 of houses) dot(q2.x, q2.z, [180, 60, 30], 0);
  fs.writeFileSync(path.join(cache, 'mapa.png'), encodePNG(W, W, 3, img));
}
