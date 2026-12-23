// Ropa de esquí: corta chaqueta y pantalón sobre el cuerpo en reposo, los deja caer con dinámica de tela en dos posturas (suelta y flexionada) y hornea lo que carga el juego.
// uso: node tools/gen-ropa.mjs [carpeta de caché] [sim|horno]  → assets/gente/ropa.png y ropa.jpg
// La tela de cada postura se devuelve al reposo invirtiendo la piel: la diferencia entre las dos es el corrector que el juego mezcla según cuánto se dobla cada articulación.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Vector3, Quaternion } from '../vendor/three/three.module.min.js';
import { J, BONES } from '../src/rider/body.js'; import { Avatar } from '../src/rider/pose.js'; import { cone, ell, shape } from '../src/rider/sdf.js';
import { Tela } from './lib/tela.mjs'; import { Noise, clamp, lerp, smooth } from './lib/noise.mjs';

const PI = Math.PI, TAU = PI * 2, mx = (p) => [-p[0], p[1], p[2]], sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), uni = (a) => { const l = len(a) || 1; return a.map((v) => v / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** Tabla de valores por tramos con unión suave (Hermite monótona simple). T: [[x, y…]…] */
const tabla = (T, x, e = 1) => { if (x <= T[0][0]) return T[0][e]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const t = (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0]), m = (k) => (k <= 0 || k >= T.length - 1 ? 0 : (T[k + 1][e] - T[k - 1][e]) / (T[k + 1][0] - T[k - 1][0])), h = T[i][0] - T[i - 1][0], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * T[i - 1][e] + (t3 - 2 * t2 + t) * h * m(i - 1) + (3 * t2 - 2 * t3) * T[i][e] + (t3 - t2) * h * m(i); } return T[T.length - 1][e]; };

// ---------- Posturas: se colocan con la misma cinemática inversa del juego
const PADRE = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14];
const giro = (x, y = 0, z = 0) => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), z).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), y)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), x));
const V = (x, y, z) => new Vector3(x, y, z);
export const POSTURAS = [
  { pel: V(0, 0.945, 0), hL: V(0.352, 0.888, 0.115), hR: V(-0.348, 0.892, 0.105), eL: V(0.4, 0, -1), eR: V(-0.42, 0, -1), fL: V(0.15, 0.09, 0.0), fR: V(-0.145, 0.09, 0.012), kL: V(0.15, 0, 1), kR: V(-0.15, 0, 1), pq: giro(0.03), cq: giro(0.03), hq: giro(0) },
  { pel: V(0, 0.775, -0.17), hL: V(0.33, 1.04, 0.33), hR: V(-0.335, 1.03, 0.335), eL: V(0.55, -0.45, -0.75), eR: V(-0.55, -0.45, -0.75), fL: V(0.165, 0.09, -0.03), fR: V(-0.16, 0.09, -0.02), kL: V(0.2, 0, 1), kR: V(-0.2, 0, 1), pq: giro(0.22), cq: giro(0.5), hq: giro(0.1) },
];
/** Gestos de paso, solo para arrugar: tronco girado a un lado y al otro con un brazo cruzado y otro arriba. */
const GESTOS = [
  { pel: V(0.02, 0.92, -0.03), hL: V(0.10, 1.20, 0.42), hR: V(-0.52, 1.30, 0.10), eL: V(0.7, -0.4, -0.2), eR: V(-0.3, -0.6, -0.8), fL: V(0.17, 0.09, 0.10), fR: V(-0.15, 0.09, -0.12), kL: V(0.15, 0, 1), kR: V(-0.15, 0, 1), pq: giro(0.10, -0.15), cq: giro(0.22, -0.55, 0.16), hq: giro(0) },
  { pel: V(-0.02, 0.88, -0.06), hL: V(0.50, 1.32, 0.12), hR: V(-0.08, 1.12, 0.42), eL: V(0.3, -0.6, -0.8), eR: V(-0.7, -0.4, -0.2), fL: V(0.15, 0.09, -0.14), fR: V(-0.17, 0.09, 0.12), kL: V(0.15, 0, 1), kR: V(-0.15, 0, 1), pq: giro(0.16, 0.15), cq: giro(0.34, 0.55, -0.16), hq: giro(0) },
];
/** Giros locales de una postura (hueso respecto a su padre) y sitio de cada hueso visto desde su padre (el hombro se desliza), para poder ir del reposo a ella poco a poco. */
function locales(P) { const a = new Avatar(), inv = (b) => a.q[PADRE[b]].clone().invert(); a.kb = a.kc = a.kh = 0; for (const k in P) a.P[k].copy(P[k]); a._solve(a.P, new Quaternion(), V(0, 0, 0)); return { p0: a.p[0].clone(), q: a.q.map((q, b) => (b ? inv(b).multiply(q) : q.clone())), d: a.p.map((p, b) => (b ? p.clone().sub(a.p[PADRE[b]]).applyQuaternion(inv(b)) : null)) }; }
/** Matrices de hueso (3×4 por filas) a una fracción s del camino, desde el reposo o desde otra postura A. */
function matrices(L, s, A = null) {
  const M = new Float64Array(BONES * 12), q = [], p = [], I = new Quaternion();
  for (let b = 0; b < BONES; b++) {
    const g = (A ? A.q[b] : I).clone().slerp(L.q[b], s), a = PADRE[b]; q[b] = a < 0 ? g : q[a].clone().multiply(g); p[b] = a < 0 ? (A ? A.p0.clone() : V(...J[0])).lerp(L.p0, s) : (A ? A.d[b].clone() : V(...sub(J[b], J[a]))).lerp(L.d[b], s).applyQuaternion(q[a]).add(p[a]);
    const { x, y, z, w } = q[b], j = J[b], o = b * 12, r = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], t = [p[b].x, p[b].y, p[b].z];
    for (let i = 0; i < 3; i++) { for (let k = 0; k < 3; k++) M[o + i * 4 + k] = r[i * 3 + k]; M[o + i * 4 + 3] = t[i] - (r[i * 3] * j[0] + r[i * 3 + 1] * j[1] + r[i * 3 + 2] * j[2]); }
  }
  return M;
}

// ---------- Pesos: funciones suaves de la posición de reposo, iguales a los dos lados de cada costura
const DU = uni(sub(J[5], J[4])), DL = uni(sub(J[6], J[5])), BIS = uni([DU[0] + DL[0], DU[1] + DL[1], DU[2] + DL[2]]);
const dSeg = (p, a, b) => { const d = sub(b, a), q = sub(p, a), t = clamp(dot(q, d) / dot(d, d), 0, 1); return len([q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t]); };
function limpia(w) { // cuatro huesos y pesos en 255avos, tal como los lee el juego
  w = w.filter((q) => q[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, q) => a + q[1], 0); let r = 255; const o = w.map((q) => { const v = Math.round((q[1] / s) * 255); r -= v; return [q[0], v]; }); o[0][1] += r; while (o.length < 4) o.push([0, 0]); return o;
}
export function pesosChaqueta(p) {
  const sd = p[0] < 0 ? -1 : 1, q = [Math.abs(p[0]), p[1], p[2]], dA = Math.min(dSeg(q, J[4], J[5]), dSeg(q, J[5], J[6]));
  const ta = ((q[0] - 0.192) - 0.12 * (q[1] - 1.39)), arm = smooth(-0.085, 0.085, ta) * (1 - smooth(0.095, 0.21, dA)), fo = smooth(-0.07, 0.07, dot(sub(q, J[5]), BIS)), w = [];
  const y = p[1], ab = smooth(0.97, 1.13, y), ch = smooth(1.13, 1.30, y), T = 1 - arm, H = [(1 - ab) * T, ab * (1 - ch) * T, ab * ch * T], mus = 0.45 * smooth(0.94, 0.79, y) * lerp(0.30, 1, smooth(-0.09, 0.09, p[2])), wl = smooth(-0.075, 0.075, p[0]);
  w.push([0, H[0] * (1 - mus)], [1, H[1]], [2, H[2]], [10, H[0] * mus * wl], [13, H[0] * mus * (1 - wl)], [sd > 0 ? 4 : 7, arm * (1 - fo)], [sd > 0 ? 5 : 8, arm * fo]); return limpia(w);
}
export function pesosPantalon(p, sd) {
  const y = p[1], th = smooth(-0.075, 0.10, 0.9 - y + 0.28 * p[2]), kn = smooth(-0.075, 0.075, 0.5 - y), pie = 0.30 * smooth(0.17, 0.07, y), otra = (1 - smooth(-0.05, 0.05, p[0] * sd)) * smooth(0.71, 0.80, y), a = sd > 0 ? 10 : 13, b = sd > 0 ? 13 : 10;
  return limpia([[0, 1 - th], [a, th * (1 - kn) * (1 - otra)], [b, th * (1 - kn) * otra], [a + 1, th * kn * (1 - pie)], [a + 2, th * kn * pie]]);
}

// ---------- Patrones: rejillas en postura de reposo
const NOR = new Noise(41), ruido = (p, e, s) => NOR.fbm(p[0] * e + s, p[1] * e + p[2] * e * 0.7 - s, 2);
/** Cuerpo de la chaqueta: medio ancho a, medio fondo b, centro z y exponente de la sección (elipse → caja) por altura. */
const TRONCO = [
  [0.74, 0.210, 0.164, -0.002, 2.35], [0.86, 0.210, 0.164, 0.000, 2.35], [0.98, 0.207, 0.160, 0.004, 2.3], [1.10, 0.204, 0.154, 0.006, 2.3], [1.20, 0.206, 0.152, 0.004, 2.3], [1.29, 0.208, 0.148, 0.000, 2.3], [1.35, 0.206, 0.139, -0.003, 2.2],
  [1.395, 0.200, 0.125, -0.006, 2.1], [1.425, 0.187, 0.112, -0.008, 2.0], [1.445, 0.166, 0.101, -0.009, 2.0], [1.460, 0.138, 0.092, -0.009, 2.0], [1.472, 0.110, 0.085, -0.008, 2.0], [1.482, 0.091, 0.081, -0.006, 2.0], [1.495, 0.083, 0.079, -0.004, 2.0], [1.52, 0.0815, 0.079, 0.000, 2.0], [1.56, 0.0845, 0.0825, 0.006, 2.0],
];
const sec = (y) => [1, 2, 3, 4].map((e) => tabla(TRONCO, y, e));
const vuelca = (y, z) => y - 0.27 * z * smooth(1.36, 1.475, y); // el escote cae hacia delante
/** 0 en el eje, 1 en la superficie del cuerpo de la chaqueta. */
const rhoT = (p) => { let y = p[1]; for (let k = 0; k < 4; k++) y = p[1] + 0.27 * p[2] * smooth(1.36, 1.475, y); if (y > 1.56 || y < 0.7) return 9; const [a, b, zc, n] = sec(y); return Math.pow(Math.pow(Math.abs(p[0]) / a, n) + Math.pow(Math.abs(p[2] - zc) / b, n), 1 / n); };
const EJE = [[0.07, 1.376, -0.004, 0.077, 0.072], [0.18, 1.370, -0.003, 0.0785, 0.0735], [0.30, 1.324, 0.0, 0.0765, 0.0745], [0.42, 1.237, 0.0, 0.0715, 0.0705], [0.515, 1.148, 0.0285, 0.0605, 0.0595], [0.555, 1.110, 0.0405, 0.0490, 0.0490], [0.592, 1.0745, 0.0515, 0.0390, 0.0390]]; // eje de la manga y sus dos radios; el puño entra en la boca del guante (6 cm de radio, a 9,4 cm de la muñeca)
const NU = { t: 224, m: 96, p: 128 }, NV = { t: 161, m: 129, p: 193 };

function rejilla(nu, nv, fn) { const R = new Float64Array(nu * nv * 3); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = fn(i, j); R[(j * nu + i) * 3] = p[0]; R[(j * nu + i) * 3 + 1] = p[1]; R[(j * nu + i) * 3 + 2] = p[2]; } return R; }
/** Reparte n+1 puntos por longitud de arco a lo largo de una polilínea. */
function reparte(P, n) { const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + len(sub(P[i], P[i - 1]))); const o = []; let k = 1; for (let j = 0; j <= n; j++) { const t = (s[s.length - 1] * j) / n; while (k < P.length - 1 && s[k] < t) k++; o.push(mix3(P[k - 1], P[k], clamp((t - s[k - 1]) / (s[k] - s[k - 1] || 1), 0, 1))); } return o; }

export const FILAS = { bajo: 96, cuello: 140 }; // filas del cuerpo donde acaban el faldón-pecho y empieza el cuello
function cuerpoChaqueta() {
  const nu = NU.t, nv = NV.t, S = (th, y) => { const [a, b, zc, n] = sec(y), s = Math.sin(th), c = Math.cos(th), r = 1 / Math.pow(Math.pow(Math.abs(s) / a, n) + Math.pow(Math.abs(c) / b, n), 1 / n), z = zc + c * r; return [s * r, vuelca(y, z), z]; };
  // Columnas repartidas por igual a la altura del pecho, por separado delante y detrás para que haya una justo en la cremallera
  const med = (a, b) => { const P = []; for (let k = 0; k <= 400; k++) P.push([a + ((b - a) * k) / 400]); const s = [0]; for (let k = 1; k <= 400; k++) s.push(s[k - 1] + len(sub(S(P[k][0], 1.2), S(P[k - 1][0], 1.2)))); return (f) => { const t = f * s[400]; let k = 1; while (k < 400 && s[k] < t) k++; return lerp(P[k - 1][0], P[k][0], (t - s[k - 1]) / (s[k] - s[k - 1])); }; }, fr = med(-PI / 2, PI / 2), es = med(PI / 2, PI * 1.5);
  const cols = []; for (let i = 0; i < nu; i++) {
    const u = i / nu, th = u < 0.5 ? fr(u * 2) : es(u * 2 - 1), c = Math.cos(th), d = Math.atan2(Math.sin(th), c), y0 = 0.782 - 0.022 * smooth(0.2, -0.9, c), dense = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => S(th, a + ((b - a) * k) / n));
    const y2 = 1.548 - 0.058 * Math.exp(-((d / 0.36) ** 2)); // pico de la cremallera, algo abierta
    cols.push([...reparte(dense(y0, 1.29, 80), FILAS.bajo).slice(0, -1), ...reparte(dense(1.29, 1.484, 80), FILAS.cuello - FILAS.bajo).slice(0, -1), ...reparte(dense(1.484, y2, 30), nv - 1 - FILAS.cuello)]);
  }
  return rejilla(nu, nv, (i, j) => cols[i][j]);
}
/** Eje curvo de la manga con un marco perpendicular en cada punto. */
function ejeManga() {
  const n = 600, C = []; for (let k = 0; k <= n; k++) { const t = (k / n) * (EJE.length - 1), i = Math.min(EJE.length - 2, t | 0), f = t - i, g = (q) => EJE[clamp(q, 0, EJE.length - 1)], cr = (e) => { const a = g(i - 1)[e], b = g(i)[e], c = g(i + 1)[e], d = g(i + 2)[e]; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }; C.push([0, 1, 2, 3, 4].map(cr)); }
  const s = [0]; for (let k = 1; k <= n; k++) s.push(s[k - 1] + len(sub(C[k].slice(0, 3), C[k - 1].slice(0, 3))));
  const at = (t) => { let k = 1; while (k < n && s[k] < t) k++; const c = mix3(C[k - 1], C[k], clamp((t - s[k - 1]) / (s[k] - s[k - 1]), -4, 1)), d = uni(sub(C[Math.min(n, k + 6)].slice(0, 3), C[Math.max(0, k - 7)].slice(0, 3))), e2 = uni(sub([0, 0, 1], d.map((v) => v * d[2]))), e1 = cruz(e2, d); return { c, d, e1, e2 }; }; // e1 hacia arriba, e2 hacia delante
  return { at, L: s[n] };
}
const EJM = ejeManga(), pManga = (t, a) => { const { c, e1, e2 } = EJM.at(t), k = Math.cos(a) * c[3], h = Math.sin(a) * c[4]; return [0, 1, 2].map((e) => c[e] + e1[e] * k + e2[e] * h); };
function manga() { // columna 0 en la costura de debajo del brazo; empieza donde sale de la chaqueta
  const nu = NU.m, nv = NV.m, cols = []; for (let i = 0; i < nu; i++) { const a = PI + (i / nu) * TAU; let t = 0.24; while (t > 0 && rhoT(pManga(t, a)) > 1) t -= 0.0008; const D = Array.from({ length: 160 }, (_, k) => pManga(lerp(t, EJM.L, k / 159), a)); cols.push(reparte(D, nv - 1)); }
  // La curva de la sisa se suaviza a lo largo del anillo
  return rejilla(nu, nv, (i, j) => cols[i][j]);
}
const min2 = (a, b) => ({ lo: a.lo.map((v, i) => Math.min(v, b.lo[i])), hi: a.hi.map((v, i) => Math.max(v, b.hi[i])), f: (x, y, z) => Math.min(a.f(x, y, z), b.f(x, y, z)) });
const PANT = shape([ell([0, 0.93, -0.004], [0.162, 0.15, 0.122]), ...[1, -1].flatMap((s) => [ell([0.076 * s, 0.888, -0.038], [0.090, 0.105, 0.090]), min2(cone([0.095 * s, 0.86, 0.004], [0.130 * s, 0.5, 0.030], 0.099, 0.092), cone([0.130 * s, 0.5, 0.030], [0.150 * s, 0.05, 0.006], 0.092, 0.096))])], 0.03);
function pernera() { // columna 0 en la costura de la entrepierna; la fila 0 es la cintura
  const nu = NU.p, nv = NV.p, cen = (y) => [tabla([[0.05, 0.150], [0.5, 0.130], [0.8, 0.104], [0.9, 0.094], [1.0, 0.085]], y), tabla([[0.05, 0.006], [0.5, 0.030], [0.75, 0.012], [0.9, -0.004], [1.0, 0]], y)], F = (x, y, z) => Math.max(PANT.f(x, y, z), 0.0012 - x);
  const S = (a, y) => { const [cx, cz] = cen(y), s = Math.cos(a), k = Math.sin(a); let r = 0.26; for (let q = 0; q < 60; q++) { const d = F(cx + s * r, y, cz + k * r); if (d < 2e-5) break; r -= d * 0.8; } return [cx + s * r, y, cz + k * r]; };
  const cols = []; for (let i = 0; i < nu; i++) { const a = PI + (i / nu) * TAU, y1 = 0.088 + 0.022 * Math.sin(a), D = Array.from({ length: 240 }, (_, k) => S(a, lerp(0.985, y1, k / 239))); cols.push(reparte(D, nv - 1)); }
  return rejilla(nu, nv, (i, j) => cols[i][j]);
}
const espejo = (R) => { const o = R.slice(); for (let i = 0; i < o.length; i += 3) o[i] *= -1; return o; };

// ---------- El cuerpo que va dentro
const cap = (b, a, c, r1, r2 = r1, margen = 0) => ({ t: 0, b, c: a, e: sub(c, a), r: r1, dr: r2 - r1, m: mix3(a, c, 0.5), rm: len(sub(c, a)) / 2 + Math.max(r1, r2), margen }), eli = (b, c, r, margen = 0) => ({ t: 1, b, c, e: r, r: 0, dr: 0, m: c, rm: Math.max(...r), margen });
const lados = (f) => [f(1, (p) => p, 0), f(-1, mx, 3)];
const TORSO = (g) => [eli(2, [0, 1.275, -0.004], [0.166, 0.165, 0.113], g), eli(1, [0, 1.09, 0.002], [0.146, 0.15, 0.108], g)];
const PELVIS = (g) => [eli(0, [0, 0.93, -0.004], [0.156, 0.125, 0.112], g), ...lados((s, m) => eli(0, m([0.076, 0.885, -0.042]), [0.084, 0.09, 0.083], g))];
const MUSLOS = (g) => lados((s, m, o) => cap(10 + o, m([0.098, 0.87, 0.002]), m(J[11]), 0.082, 0.060, g));
const CUERPO = {
  chaqueta: [...TORSO(0), cap(2, [-0.150, 1.398, -0.010], [0.150, 1.398, -0.010], 0.048), ...lados((s, m) => cap(2, m([0.040, 1.458, -0.014]), m([0.160, 1.408, -0.010]), 0.044, 0.042)), cap(2, [0, 1.42, -0.006], [0, 1.58, 0.006], 0.060), ...PELVIS(0.018), ...MUSLOS(0.024),
    ...lados((s, m, o) => cap(4 + s * -1.5 + 1.5, m([0.188, 1.399, 0]), m(J[5]), 0.047, 0.043)), ...lados((s, m) => cap(s > 0 ? 5 : 8, m(J[5]), m([0.60, 1.069, 0.054]), 0.044, 0.034)), ...TORSO(0.020), eli(0, [0, 0.93, -0.004], [0.156, 0.125, 0.112], 0.022)],
  pantalon: [...PELVIS(0), ...MUSLOS(0), ...lados((s, m, o) => cap(11 + o, m(J[11]), m([0.147, 0.26, 0.004]), 0.060, 0.050)), ...lados((s, m, o) => eli(11 + o, m([0.137, 0.37, 0.004]), [0.058, 0.13, 0.062])), ...lados((s, m, o) => cap(11 + o, m([0.149, 0.292, 0.006]), m([0.15, 0.15, -0.008]), 0.069, 0.070)), ...lados((s, m, o) => cap(12 + o, m([0.15, 0.075, -0.052]), m([0.15, 0.060, 0.115]), 0.058, 0.050)), ...lados((s, m, o) => cap(12 + o, m([0.15, 0.135, -0.004]), m([0.15, 0.085, 0.085]), 0.062, 0.048))],
};
const bits = (...L) => L.reduce((a, b) => a | (1 << b), 0);

// ---------- Prendas
const llena = (n, f) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = f(i); return o; };
function pieza(nu, nv, R, pesos, x) { const n = nu * nv, K = new Uint8Array(n * 4), W = new Float64Array(n * 4); for (let i = 0; i < n; i++) pesos([R[i * 3], R[i * 3 + 1], R[i * 3 + 2]]).forEach(([b, w], j) => { K[i * 4 + j] = b; W[i * 4 + j] = w / 255; }); const f = (g) => llena(n, (i) => g(i % nu, (i / nu) | 0, R.subarray(i * 3, i * 3 + 3))); return { nu, nv, R, K, W, eu: f(x.eu || (() => 1)), ev: f(x.ev || (() => 1)), B: f(x.B), rho: f(x.rho), suave: f(x.suave || (() => 0)), pin: f(x.pin || (() => 0)), sosten: f(x.sosten || (() => 0)), aire: f(x.aire || (() => 1)), margen: f(x.margen || (() => 0.006)), choca: Uint32Array.from(f(x.choca)), lado: x.lado || 1, pres: x.pres, G: x.G }; }
/** ¿Está este punto del cuerpo dentro de la boca de la manga? Radio relativo a la manga (menos de 1 = dentro). */
function bocaManga(p) { const q = [Math.abs(p[0]), p[1], p[2]]; if (q[0] < 0.1 || q[1] < 1.2) return 9; let m = 9; for (let t = 0.02; t < 0.26; t += 0.004) { const { c, d, e1, e2 } = EJM.at(t), v = sub(q, c.slice(0, 3)); if (Math.abs(dot(v, d)) > 0.004) continue; m = Math.min(m, Math.hypot(dot(v, e1) / c[3], dot(v, e2) / c[4])); } return m; }

export function prenda(id) {
  if (id === 'pantalon') {
    const nu = NU.p, nv = NV.p, R = pernera(), una = (sd) => { const S = sd > 0 ? R : espejo(R), o = sd > 0 ? 0 : 1, muslos = 3, tib = 5, gem = 7, cana = 9, pie = 11, emp = 13; return pieza(nu, nv, S, (p) => pesosPantalon(p, sd), {
      lado: sd > 0 ? 1 : -1, ev: (i, j) => (j < 12 ? 1 : j > nv - 7 ? 1 : lerp(1.03, 1.12, smooth(80, 130, j))), sosten: (i, j) => lerp(0.012, 0.005, smooth(60, 120, j)), B: (i, j) => (j > nv - 8 ? 1.5e-3 : 5e-4) * (Math.abs(i - nu / 2) < 2 ? 2.2 : 1), rho: (i, j) => (j > nv - 8 ? 0.55 : 0.32), pin: (i, j) => (j < 4 ? -1 : j > nv - 6 ? 0.5 : 0), margen: () => 0.005,
      choca: () => bits(0, 1, 2, muslos + o, tib + o, gem + o, cana + o, pie + o, emp + o), pres: 0.7,
    }); }, piezas = [una(1), una(-1)];
    const par = { nivel(T, f) { const p = T.piezas[0]; for (let j = 0; j < p.nvf; j++) for (let i = 0; i < p.nuf; i++) { const k = (j * f * nu + i * f) * 3; if (R[k] < 0.003 && R[k + 1] > 0.80) T.co.push({ i: T.off[0] + j * p.nuf + i, j: [T.off[1] + j * p.nuf + i], w: [1] }); } } };
    return { piezas, cosidos: [par], cuerpos: CUERPO.pantalon, op: { presion: 0.3, mu: 0.45, grosor: 0.0062 } };
  }
  const T = cuerpoChaqueta(), M = manga(), nt = NU.t, nm = NU.m, vm = NV.m, tapa = llena(nt * NV.t, (i) => bocaManga(T.subarray(i * 3, i * 3 + 3)));
  const cre = (p) => (p[2] > 0 && Math.abs(p[0]) < 0.017 ? 1 : 0), cu = FILAS.cuello, brazo = 11, ante = 13, tm = 15;
  const cuerpo = pieza(nt, NV.t, T, pesosChaqueta, {
    ev: (i, j, p) => lerp(1.075, 1.02, smooth(40, 120, j)) * (cre(p) ? 0.965 : 1), sosten: (i, j) => lerp(0.003, 0.012, smooth(30, 75, j)), aire: (i, j) => smooth(25, 80, j), eu: (i, j) => lerp(1.11, 1.02, smooth(5, 105, j)), B: (i, j, p) => (j > cu ? 4e-3 : j < 6 ? 2e-3 : 5e-4) * (cre(p) && j <= cu ? 4 : 1), rho: (i, j) => (j < 6 ? 0.6 : 0.34), suave: (i, j) => (tapa[j * nt + i] < 0.86 ? 1 : 0), pin: (i, j) => (j >= cu - 2 ? 4 : j < 5 ? 0.03 : 0),
    margen: () => 0.007, choca: () => bits(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, brazo, brazo + 1), pres: 0.5,
  });
  cuerpo.boca = tapa; // la malla recorta la sisa justo por la costura
  const mg = (sd) => pieza(nm, vm, sd > 0 ? M : espejo(M), pesosChaqueta, {
    lado: sd > 0 ? 1 : -1, ev: (i, j) => (j > vm - 9 ? 1 : lerp(1.02, 1.11, smooth(4, 34, j))), eu: (i, j) => 1 + 0.03 * smooth(20, 50, j) * smooth(118, 90, j), sosten: () => 0.007, B: (i, j) => (j > vm - 9 ? 2.5e-3 : 4.5e-4), rho: (i, j) => (j > vm - 9 ? 0.5 : 0.32), pin: (i, j) => (j > vm - 5 ? 3 : 0.8 * smooth(vm * 0.86, vm * 0.93, j)), margen: () => 0.006,
    choca: (i, j) => bits(brazo + (sd > 0 ? 0 : 1), ante + (sd > 0 ? 0 : 1)) | (j > 34 ? bits(tm, tm + 1, tm + 2) : 0), pres: 1,
  });
  // Sisa: cada punto del primer anillo de la manga va cosido al triángulo del cuerpo donde nace
  const sisa = (q) => ({ nivel(S, f) { const b = S.piezas[0], m = S.piezas[q], R = S.R, om = S.off[q], U = b.nuf, G = (k) => [R[k * 3], R[k * 3 + 1], R[k * 3 + 2]]; for (let i = 0; i < m.nuf; i++) { const p = G(om + i); let mejor = null, md = 1e9; for (let j = 0; j < b.nvf - 1; j++) for (let c = 0; c < U; c++) { const a = j * U + c, d = len(sub(G(a), p)); if (d > 0.03) continue; const r = j * U + ((c + 1) % U); for (const t of [[a, r, a + U], [r, r + U, a + U]]) { const A = G(t[0]), e1 = sub(G(t[1]), A), e2 = sub(G(t[2]), A), v = sub(p, A), d11 = dot(e1, e1), d12 = dot(e1, e2), d22 = dot(e2, e2), g1 = dot(v, e1), g2 = dot(v, e2), D = d11 * d22 - d12 * d12; let x = (g1 * d22 - g2 * d12) / D, y = (g2 * d11 - g1 * d12) / D; x = clamp(x, 0, 1); y = clamp(y, 0, 1 - x); const e = len([0, 1, 2].map((k) => v[k] - e1[k] * x - e2[k] * y)); if (e < md) { md = e; mejor = { i: om + i, j: t, w: [1 - x - y, x, y] }; } } } if (mejor) S.co.push(mejor); } } });
  return { piezas: [cuerpo, mg(1), mg(-1)], cosidos: [sisa(1), sisa(2)], cuerpos: CUERPO.chaqueta, op: { presion: 0.35, mu: 0.4, grosor: 0.0065 } };
}

// ---------- Arrugas de uso: dónde y hacia dónde pliega cada prenda. Se le dan a la tela como forma de descanso y la gravedad y el cuerpo deciden cuáles se quedan.
const PLI = new Noise(77), plie = (x, y, s) => Math.abs(PLI.n(x + s, y - s * 0.7) + 0.35 * PLI.n(x * 2.1 + s, y * 2.1)) * 2.2 - 0.5, campana = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
function pliegues(id, q, i, j, p) {
  const s = q * 17.3 + 3, k = (j * p.nu + i) * 3, x = p.R[k], y = p.R[k + 1], z = p.R[k + 2], u = i / p.nu, th = u * TAU;
  if (id === 'chaqueta' && q === 0) {
    const a = (u < 0.5 ? u - 0.25 : 0.75 - u) * 1.18, aa = Math.abs(a), at = u < 0.5 ? 0 : 40, r = Math.hypot(aa - 0.24, y - 1.29), g = Math.atan2(y - 1.29, 0.24 - aa) * (a < 0 ? 1 : 1.13);
    return smooth(1.46, 1.36, y) * (0.0075 * campana(r, 0.13, 0.09) * plie(g * 2.6 + (a < 0 ? 9 : 0), r * 3.2, s + at) + 0.0135 * campana(y, 1.03, 0.10) * plie(a * 3.6 + y * 2, y * 13 - aa * 5, s + at + 5) + 0.0100 * campana(y, 0.87, 0.07) * plie(a * 9, y * 8 + a * 3, s + at + 8) + 0.0055 * plie(a * 6.5 + y * 3, y * 7, s + at + 11));
  }
  if (id === 'chaqueta') { const l = (j / (p.nv - 1)) * 0.55, a = Math.sin(th), b = Math.cos(th), d = Math.sin(th * 2 + q); return smooth(0.505, 0.47, l) * (0.0085 * campana(l, 0.285, 0.085) * plie(l * 17 + d * 0.75, a * 0.8 + b * 0.5, s) + 0.0080 * campana(l, 0.425, 0.055) * plie(l * 22 - d * 0.6, a * 0.7 - b * 0.7, s + 4) + 0.0050 * campana(l, 0.10, 0.09) * plie(l * 5 + a * 1.4, b * 1.5 + a * 0.6 - l * 3, s + 7) + 0.0028 * plie(l * 9, a * 1.2 + b * 1.3, s + 9)); }
  const a = Math.sin(th), b = Math.cos(th), d = Math.sin(th * 2 + q * 2), r = Math.hypot(x * p.lado + 0.01, y - 0.82), g = Math.atan2(0.82 - y, x * p.lado + 0.01), de = z > 0.02 ? 0.55 : 1;
  return smooth(0.95, 0.90, y) * (0.0075 * campana(r, 0.12, 0.09) * plie(g * 3.0 + (z > 0 ? 6 : 0), r * 3, s) + 0.0100 * de * campana(y, 0.50, 0.095) * plie(y * 13 + d * 0.8, a * 0.6 + b * 0.6, s + 3) + 0.0100 * campana(y, 0.28, 0.10) * plie(y * 11 - d * 0.9, a * 0.7 + b * 0.5, s + 6) + 0.0100 * campana(y, 0.165, 0.045) * plie(y * 21 + d * 0.5, a * 0.8 - b * 0.6, s + 9) + 0.0032 * plie(y * 7 + a, a * 1.2 + b * 1.3 + y * 2, s + 12));
}

/** Deja caer una prenda en una postura. Devuelve las posiciones finales de todas sus piezas. */
export function simula(id, k, log = () => {}) {
  const q = prenda(id), L = locales(POSTURAS[k]), T = new Tela(q.piezas, q.cuerpos, q.cosidos, q.op), t0 = performance.now(), dt = 1 / 60;
  T.nivel(2); for (let i = 0; i < T.n; i++) { const p = [T.R[i * 3], T.R[i * 3 + 1], T.R[i * 3 + 2]]; for (let e = 0; e < 3; e++) T.x[i * 3 + e] += 0.0022 * ruido(p, 9, 3.7 * e + k * 11 + 1); }
  // Antes de quedarse quieto se retuerce y se agacha: la tela guarda arrugas de haberse movido, las mismas en las dos posturas
  const G = GESTOS.map(locales), F = locales(POSTURAS[1]), ir = (A, Bq, N) => { for (let f = 1; f <= N; f++) { T.cuerpo(matrices(Bq, smooth(0, 1, f / N), A)); T.avanza(8, dt / 8); } };
  T.arruga((q, i, j, p) => pliegues(id, q, i, j, p)); T.cuerpo(matrices(L, 0), false); ir(null, G[0], 40); T.memoria(0.3); ir(G[0], G[1], 45); T.memoria(0.25); ir(G[1], F, 45); T.memoria(0.25); if (!k) ir(F, L, 55);
  log(id, k, 'postura', ((performance.now() - t0) / 1000).toFixed(1)); for (let f = 0; f < 80; f++) T.avanza(9, dt / 9);
  log(id, k, 'asentada', ((performance.now() - t0) / 1000).toFixed(1)); T.afina(); T.memoria(0.85); for (let f = 0; f < 46; f++) T.avanza(12, dt / 12, { capas: 6, freno: f > 30 ? 12 : 4 });
  let vm = 0; for (let i = 0; i < T.n * 3; i++) vm = Math.max(vm, Math.abs(T.v[i])); log(id, k, 'fina', ((performance.now() - t0) / 1000).toFixed(1) + ' s', 'puntos', T.n, 'v máx', vm.toFixed(3));
  return Float32Array.from(T.x);
}

// ---------- Cuánto se dobla cada articulación entre las dos posturas, y qué articulaciones gobiernan cada punto
const rota = (M, b, v) => [0, 1, 2].map((i) => M[b * 12 + i * 4] * v[0] + M[b * 12 + i * 4 + 1] * v[1] + M[b * 12 + i * 4 + 2] * v[2]), desrota = (M, b, v) => [0, 1, 2].map((i) => M[b * 12 + i] * v[0] + M[b * 12 + 4 + i] * v[1] + M[b * 12 + 8 + i] * v[2]);
/** Por lado: codo y rodilla, coseno del ángulo entre sus dos huesos en cada postura; hombro y cadera, dirección del hueso vista desde el tronco. */
function flexiones() {
  const Ms = POSTURAS.map((p) => matrices(locales(p), 1)), dir = (a, b) => uni(sub(J[b], J[a])); return [0, 1].map((d) => { const s = d ? 7 : 4, h = d ? 13 : 10, bis = (a) => Ms.map((M) => dot(rota(M, a, dir(a, a + 1)), rota(M, a + 1, dir(a + 1, a + 2)))), ve = (t, a) => Ms.map((M) => desrota(M, t, rota(M, a, dir(a, a + 1)))); return { codo: bis(s), hombro: ve(2, s), rodilla: bis(h), cadera: ve(0, h) }; });
}
/** Reparto por punto. Cuerpo: hombro izq., hombro der., cadera izq., cadera der. Manga: codo, hombro. Pernera: rodilla, cadera y, hacia la entrepierna, la cadera de la otra pierna. */
function repartoFlex(q, p) {
  if (q === 0) { const a = smooth(1.14, 1.36, p[1]), l = smooth(-0.13, 0.13, p[0]); return [a * l, a * (1 - l), (1 - a) * l, (1 - a) * (1 - l)]; }
  if (q < 3) { const t = dot(sub([Math.abs(p[0]), p[1], p[2]], J[4]), DU), c = smooth(0.05, 0.21, t); return [c, 1 - c, 0, 0]; }
  const c = smooth(0.79, 0.63, p[1]), o = (1 - c) * (1 - smooth(-0.05, 0.05, p[0] * (q === 3 ? 1 : -1))) * smooth(0.71, 0.80, p[1]); return [c, 1 - c - o, o, 0];
}

// ---------- Reparto del trabajo
const AQUI = fileURLToPath(import.meta.url);
if (!isMainThread) { const { id, k } = workerData, x = simula(id, k, (...a) => console.log(...a)); parentPort.postMessage(x, [x.buffer]); }
else if (process.argv[1] && path.resolve(process.argv[1]) === AQUI) {
  const cache = process.argv[2] || path.join(path.dirname(AQUI), '../.cache/ropa'), paso = process.argv[3] || 'todo', solo = process.argv[4]; fs.mkdirSync(cache, { recursive: true });
  if (paso !== 'horno') {
    const L = [['chaqueta', 0], ['chaqueta', 1], ['pantalon', 0], ['pantalon', 1]].filter(([id, k]) => !solo || solo.split(',').includes(id + k));
    await Promise.all(L.map(([id, k]) => new Promise((ok, mal) => { const w = new Worker(AQUI, { workerData: { id, k } }); w.on('message', (x) => { fs.writeFileSync(path.join(cache, `${id}${k}.f32`), Buffer.from(x.buffer)); ok(); }); w.on('error', mal); })));
  }
  if (paso !== 'sim') { const { hornea } = await import('./lib/ropa-horno.mjs'); hornea({ prenda, matrices, locales, POSTURAS, pesosChaqueta, pesosPantalon, flexiones, repartoFlex, pliegues }, cache, path.join(path.dirname(AQUI), '../assets/gente')); }
}
export { matrices, locales, NU, NV, TRONCO };
