// Rocas talladas: un bloque al que se le van dando cortes planos, como a golpe de cincel. Salen peñascos, lajas y colmillos, con la nieve en lo que mira arriba.
import { Forma, roca } from '../motor/forma.js';
import { Matrix4, Vector3, Quaternion, Euler } from '../motor/mates.js';
import { rng, hash2, TAU, Track, clamp } from '../core/util.js';

/** Corta un poliedro convexo (lista de caras) por el plano n·p = d y se queda con lo de dentro. */
function corta(C, n, d) {
  const S = [], E = [], v = (p) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d; for (const Q of C) { const R = []; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], x = v(a), y = v(b); if (x <= 0) R.push(a); if (x < 0 !== y < 0) { const t = x / (x - y), p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t); R.push(p); E.push(p); } } if (R.length > 2) S.push(R); }
  if (E.length > 2) { const c = [0, 1, 2].map((k) => E.reduce((s, p) => s + p[k], 0) / E.length), u = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], a = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]], b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]], g = (p) => Math.atan2((p[0] - c[0]) * b[0] + (p[1] - c[1]) * b[1] + (p[2] - c[2]) * b[2], (p[0] - c[0]) * a[0] + (p[1] - c[1]) * a[1] + (p[2] - c[2]) * a[2]), L = E.map((p) => [g(p), p]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), F = []; for (const p of L) { const q = F[F.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-4) F.push(p); } if (F.length > 2) S.push(F); }
  return S;
}
/** Tipo: caja de partida, cuántos cortes y hacia dónde. */
const TIPOS = [{ s: [1, 0.85, 1], n: 15, a: 0.1 }, { s: [1.15, 0.75, 0.9], n: 14, a: 0.25 }, { s: [0.9, 1.05, 0.95], n: 16, a: 0 }, { s: [1.5, 0.55, 1.0], n: 12, a: 0.5 }, { s: [1.25, 0.95, 0.6], n: 12, a: 0.1 }, { s: [0.62, 1.7, 0.7], n: 13, a: -0.15 }, { s: [0.85, 1.35, 0.6], n: 13, a: -0.1 }];
function talla(k, r, cortes) {
  const { s, a } = TIPOS[k], [x, y, z] = s, p = (i, j, l) => [i * x, j * y, l * z]; let C = [[p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)], [p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1)], [p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1)], [p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)], [p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1)], [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)]];
  for (let i = 0; i < cortes; i++) { const g = (i / cortes) * TAU * 2.62 + r() * 0.9, e = -0.35 + a + r() * 1.35, n = [Math.cos(g) * Math.cos(e), Math.sin(e), Math.sin(g) * Math.cos(e)], R = 1 / Math.sqrt((n[0] / x) ** 2 + (n[1] / y) ** 2 + (n[2] / z) ** 2) * 0 + Math.sqrt((n[0] * x) ** 2 + (n[1] * y) ** 2 + (n[2] * z) ** 2); C = corta(C, n, R * (0.70 + 0.26 * r())); }
  const f = new Forma(), T = [0x9b7f82, 0x8f747e, 0xa88a84]; for (const Q of C) f.cara(Q, roca(T[(r() * 3) | 0])); return f.sombrea((a, b) => clamp(0.55 + (b / y + 0.75) * 0.6));
}
const NT = 7, E = new Euler(), QT = new Quaternion(), S = new Vector3(), V = new Vector3();
/** Reparte rocas: en lo pedregoso, sueltas por el bosque y, en grupos, a los lados de las pistas. P: Props. */
export function rocas(P) {
  const { hf } = P, HALF = 4096; for (let k = 0; k < NT; k++) { const t = k % TIPOS.length, s = 40 + k * 7; P.quietas.mete('roca' + k, talla(t, rng(s), TIPOS[t].n), talla(t, rng(s), 7)); } P.rockCount = 0;
  const rutas = new Set(); for (const l of Object.values(hf.world.routes)) for (const [a, b] of l) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) rutas.add((Math.floor(a / 8) + i) * 4096 + Math.floor(b / 8) + j); const enRuta = (x, z) => rutas.has(Math.floor(x / 8) * 4096 + Math.floor(z / 8)), mas = (x, z, c) => hf.masks[((((z + HALF) / 4) | 0) * 2048 + (((x + HALF) / 4) | 0)) * 4 + c] / 255;
  const pon = (x, z, t, h, hunde = 0.3) => { let k = (h * NT) | 0; if (k > 4 && t > 3) k -= 4; const T = TIPOS[k % TIPOS.length].s, y = hf.at(x, z), g = hash2(x * 3.1, z * 1.7) * TAU, n = hf.normal(x, z, Math.max(2, t), {}); hunde += (1 - n.y) * 0.9; P.trees.add(x, y - 0.5, z, t * (T[0] + T[2]) * 0.40, t * T[1] * 0.75 + 0.5, 1); P.rockCount++; P.fija('roca' + k, new Matrix4().compose(V.set(x, y + t * T[1] * (0.62 - hunde), z), QT.setFromEuler(E.set(Math.asin(clamp(n.z * 0.5, -0.4, 0.4)) + (h * 7 % 1 - 0.5) * 0.3, g, (h * 13 % 1 - 0.5) * 0.3)), S.set(t, t, t)), -1, -1, 200 + t * 170, 40 + t * 22); };
  const G = 1024; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const h = hash2(i + 333, j - 91); if (h > 0.045) continue; const x = -HALF + (i + hash2(i, j + 5)) * 8, z = -HALF + (j + hash2(i + 5, j)) * 8, ro = mas(x, z, 0), p = (ro > 0.08 && ro < 0.95 ? 0.9 : 0) + mas(x, z, 2) * 0.12;
    if (mas(x, z, 1) > 0.05 || h > 0.045 * p || P._nearRoute(x, z)) continue; const n = hf.normal(x, z, 3, {}); if (n.y < 0.55) continue; pon(x, z, 0.6 + Math.pow(hash2(i * 7, j * 3), 2.4) * 5.2, hash2(i, j * 9));
  }
  // A los lados de cada pista: un peñasco con los suyos alrededor, donde no estorbe a nada.
  const q = {}; for (const p of hf.world.pistes) { const T = new Track(p.pts), r = rng(p.pts.length * 7 + p.w); for (let s = 30; s < T.length - 30; s += 17 + r() * 24) { const lado = r() < 0.5 ? 1 : -1, t0 = 2.2 + r() * r() * 7.5, cx = p.w / 2 + 6 + t0 * 1.35 + r() * 12; for (let k = 0, m = 3 + ((r() * 5) | 0); k < m; k++) { const t = k ? t0 * (k < 3 ? 0.50 + 0.35 * r() : 0.16 + 0.24 * r()) : t0, u = s + (k ? (r() - 0.5) * t0 * (k < 3 ? 2.6 : 5) : 0), o = lado * (cx + (k ? (r() - 0.25) * t0 * 2.2 : 0)); if (u < 5 || u > T.length - 5) continue; T.at(u, q); const x = q.x + q.dz * o, z = q.z - q.dx * o, h = r(); if (Math.abs(o) - t * 1.3 < p.w / 2 + 3 || mas(x, z, 1) > 0.05 || enRuta(x, z) || hf.featureAt(x, z) || P.ocupado(x, z) && P._oc.has(Math.floor(x / 9) * 4096 + Math.floor(z / 9)) || P.trees.hit(x, hf.at(x, z) + 1, z, t + 1.5) || Math.hypot(x + 112, z - 2104) < 90) continue; let libre = true; for (const w of hf.world.pistes) if (w !== p) { (w.T ||= new Track(w.pts)).nearest(x, z, -1, 0, q); if (Math.abs(q.d) < w.w / 2 + t * 1.3 + 4) libre = false; } if (libre) pon(x, z, t, h); } } }
}
