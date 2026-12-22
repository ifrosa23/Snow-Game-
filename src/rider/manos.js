// Guantes con dedos. Se esculpen con la mano abierta y los dedos separados; doblando cada falange salen dos posturas de la misma malla
// (puño cerrado sobre una barra y mano suelta), y el juego mezcla entre ellas según lo que cada uno lleve en la mano.
import { BufferGeometry, BufferAttribute } from '../../vendor/three/three.module.min.js';
import { cone, ell, shape, nets } from './sdf.js';

const norma = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sua = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Ejes de la mano izquierda en reposo: U hacia los dedos, E hacia el pulgar, N hacia la palma. Origen en la muñeca. */
export const MU = [0.62, 1.05, 0.06], U = norma([0.708, -0.673, 0.2125]), N = norma(cruz(U, [-0.154, 0.146, 0.977])).map((v) => -v), E = cruz(N, U).map((v) => -v);
if (N[1] > 0) { for (let i = 0; i < 3; i++) N[i] = -N[i]; }
const aMundo = (p, s) => { const q = [0, 1, 2].map((i) => U[i] * p[0] + E[i] * p[1] + N[i] * p[2]); return [s * (q[0] + MU[0]), q[1] + MU[1], q[2] + MU[2]]; }, giraMundo = (p, s) => { const q = [0, 1, 2].map((i) => U[i] * p[0] + E[i] * p[1] + N[i] * p[2]); return [s * q[0], q[1], q[2]]; };

/**
 * Dedos: nudillo [u, e, n], largo, radios, separación al esculpir y al doblar (rad), y ángulos de las tres articulaciones con el puño cerrado y con la mano suelta.
 * El eje de la barra pasa a 7,8 cm de la muñeca y 2,7 cm por debajo de la palma.
 */
const DEDOS = [
  { k: [0.094, 0.0325, -0.002], l: 0.074, r: [0.0122, 0.0102], a: 0.13, a1: 0.02, puno: [1.15, 1.08, 0.76], suelta: [0.34, 0.50, 0.28] },
  { k: [0.098, 0.0108, -0.0045], l: 0.082, r: [0.0125, 0.0104], a: 0.04, a1: 0.0, puno: [1.27, 1.17, 0.80], suelta: [0.44, 0.58, 0.32] },
  { k: [0.095, -0.0112, -0.0035], l: 0.077, r: [0.0121, 0.0101], a: -0.06, a1: -0.02, puno: [1.20, 1.10, 0.76], suelta: [0.54, 0.64, 0.36] },
  { k: [0.088, -0.0318, 0.0000], l: 0.061, r: [0.0111, 0.0093], a: -0.20, a1: -0.05, puno: [0.98, 0.95, 0.68], suelta: [0.62, 0.68, 0.40] },
];
const PULGAR = { p: [[0.024, 0.026, 0.010], [0.052, 0.050, 0.016], [0.080, 0.0665, 0.0165], [0.102, 0.0745, 0.0150]], r: [0.0175, 0.0150, 0.0132, 0.0112],
  puno: [[0.024, 0.026, 0.010], [0.046, 0.048, 0.026], [0.063, 0.0535, 0.051], [0.0865, 0.0465, 0.0550]], suelta: [[0.024, 0.026, 0.010], [0.048, 0.046, 0.024], [0.0765, 0.0510, 0.0375], [0.0985, 0.0480, 0.0465]] };

/** Campo de distancia de la mano abierta (coordenadas locales). */
function campo() {
  const P = []; for (const [i, d] of DEDOS.entries()) { const [u, e, n] = d.k, b = [0.012, e * 0.55, 0.002 + (i === 0 ? 0.001 : 0)], c = Math.cos(d.a), s = Math.sin(d.a), at = (t) => [u + c * t, e + s * t, n - 0.0010 * Math.sin((t / d.l) * Math.PI)]; P.push(cone(b, d.k, 0.0205, 0.0148), cone(d.k, at(d.l * 0.5), d.r[0] + 0.0006, d.r[0]), cone(at(d.l * 0.5), at(d.l - d.r[1]), d.r[0], d.r[1])); }
  P.push(ell([0.036, 0.022, 0.0125], [0.032, 0.021, 0.0185]), ell([0.036, -0.021, 0.010], [0.034, 0.018, 0.0165]), ell([0.055, 0.0, -0.006], [0.046, 0.041, 0.016]));
  for (let i = 0; i < 3; i++) P.push(cone(PULGAR.p[i], PULGAR.p[i + 1], PULGAR.r[i], PULGAR.r[i + 1]));
  P.push(cone([-0.004, 0, 0.001], [0.022, 0, 0.001], 0.0315, 0.030)); return P;
}
/** Boca del guante: manguito abierto que cubre el puño de la chaqueta, con su goma y su vuelta por dentro. */
const BOCA = [[0.030, 0.0335], [0.016, 0.0345], [0.004, 0.0358], [-0.004, 0.0366], [-0.010, 0.0392], [-0.016, 0.0402], [-0.024, 0.0412], [-0.040, 0.0465], [-0.058, 0.0520], [-0.076, 0.0562], [-0.0845, 0.0578], [-0.0880, 0.0600], [-0.0925, 0.0598], [-0.0945, 0.0572], [-0.0920, 0.0545], [-0.080, 0.0528], [-0.055, 0.0470]];

/** Punto p llevado por un hueso que pasa de A→A1 a B→B1, con el giro mínimo entre las dos direcciones. */
function hueso(A, A1, B, B1, p) {
  const a = norma([0, 1, 2].map((i) => A1[i] - A[i])), b = norma([0, 1, 2].map((i) => B1[i] - B[i])), k = cruz(a, b), c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], d = [0, 1, 2].map((i) => p[i] - A[i]), x = cruz(k, d), m = (k[0] * d[0] + k[1] * d[1] + k[2] * d[2]) / (1 + c); return [0, 1, 2].map((i) => B[i] + d[i] * c + x[i] + k[i] * m);
}
/** Lleva un punto de la mano abierta a una postura. `cual`: 'puno' o 'suelta'. */
function dobla(p, cual) {
  const [u, e, n] = p, cerr = cual === 'puno'; let sx = 0, sy = 0, sz = 0, sw = 0; const mete = (q, w) => { sx += q[0] * w; sy += q[1] * w; sz += q[2] * w; sw += w; };
  // Pulgar: tres huesos que van de su sitio abierto al de la postura; con el puño rodea la barra por encima del índice.
  const T = PULGAR.p, B = PULGAR[cual]; let k = 0, m = 9, kt = 0; for (let i = 0; i < 3; i++) { const d = T[i + 1].map((v, a) => v - T[i][a]), l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], t = ((u - T[i][0]) * d[0] + (e - T[i][1]) * d[1] + (n - T[i][2]) * d[2]) / l, c = Math.max(i ? 0 : -0.3, Math.min(i < 2 ? 1 : 1.5, t)), h = Math.hypot(u - T[i][0] - d[0] * c, e - T[i][1] - d[1] * c, n - T[i][2] - d[2] * c); if (h < m) { m = h; k = i; kt = t; } }
  let wp = sua(0.0250, 0.0165, m) * sua(0.10, 0.85, k + kt); // solo la parte que asoma de la palma
  if (u > 0.066 && e < DEDOS[0].k[1] + 0.0145 + Math.max(0, u - 0.094) * 0.14) wp = 0; // es del índice
  if (wp > 0) { const f = k + kt, w1 = sua(0.78, 1.22, f), w2 = sua(1.76, 2.24, f), W = [1 - w1, w1 * (1 - w2), w2], q = [0, 0, 0]; for (let i = 0; i < 3; i++) if (W[i] > 0) { const r = hueso(T[i], T[i + 1], B[i], B[i + 1], p); for (let a = 0; a < 3; a++) q[a] += r[a] * W[i]; } mete(q, wp); }
  // Dedos: la distancia a cada nudillo manda; entre dedos la piel reparte.
  const wd = 1 - wp; if (wd > 0) {
    let W = 0; const L = []; for (const d of DEDOS) { const c = Math.cos(d.a), s = Math.sin(d.a), a = (u - d.k[0]) * c + (e - d.k[1]) * s, b = -(u - d.k[0]) * s + (e - d.k[1]) * c, w = Math.exp(-((b / 0.0066) ** 2)); W += w; L.push([d, a, b, w]); }
    for (const [d, a, b, w0] of L) {
      const w = w0 / (W || 1); if (w < 0.002) continue; if (a <= -0.022) { mete(p, w * wd); continue; }
      const A = d[cual], l = d.l, J = [0, l * 0.46, l * 0.76]; let x = -0.022, z = 0, g = 0; const paso = 0.001, fin = Math.min(a, l); // recorre el eje del dedo sumando giros
      const an = (s) => A[0] * sua(-0.012, 0.012, s - J[0]) + A[1] * sua(-0.008, 0.008, s - J[1]) + A[2] * sua(-0.007, 0.007, s - J[2]); for (let s = -0.022; s < fin; s += paso) { g = an(s + paso / 2); const h = Math.min(paso, fin - s); x += Math.cos(g) * h; z += Math.sin(g) * h; } g = an(fin); const so = a - fin; x += Math.cos(g) * so; z += Math.sin(g) * so;
      const nn = n - d.k[2], X = x - Math.sin(g) * nn, Z = z + Math.cos(g) * nn, r = d.a + (d.a1 - d.a) * sua(-0.01, 0.02, a), c = Math.cos(r), s = Math.sin(r), junta = cerr ? 1 - 0.06 * sua(0, 0.03, a) : 1, e0 = d.k[1] * junta; mete([d.k[0] + X * c - b * s, e0 + X * s * (cerr ? 0.3 : 1) + b * c, d.k[2] + Z], w * wd);
    }
    if (!W) mete(p, wd);
  }
  return sw ? [sx / sw, sy / sw, sz / sw] : p;
}

/**
 * Las dos manos: posiciones y normales con el puño cerrado y, aparte, lo que cambian con la mano suelta.
 * h: tamaño de celda. Zona 3; pesos: muñeca (6 y 9) y un poco de antebrazo en la boca del guante (5 y 8).
 */
export function manos(h) {
  const m = nets(shape(campo(), 0.0068), h), V = [], I = [...m.I]; for (let i = 0; i < m.P.length; i += 3) V.push([m.P[i], m.P[i + 1], m.P[i + 2]]);
  const nm = V.length, seg = h > 0.008 ? 14 : 28, base = V.length; for (const [u, r] of BOCA) for (let i = 0; i < seg; i++) { const a = (i / seg) * 2 * Math.PI, f = sua(-0.01, 0.025, u); V.push([u, Math.cos(a) * r * (1 + 0.12 * f), 0.001 + Math.sin(a) * r * (1 - 0.20 * f)]); }
  for (let j = 0; j + 1 < BOCA.length; j++) for (let i = 0; i < seg; i++) { const a = base + j * seg + i, b = base + j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; I.push(a, b, c, b, d, c); }
  const pos = { puno: V.map((p, i) => (i < nm ? dobla(p, 'puno') : p)), suelta: V.map((p, i) => (i < nm ? dobla(p, 'suelta') : p)) }, normales = (Q, s) => { const A = new Float64Array(V.length * 3); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [Q[I[i]], Q[I[i + 1]], Q[I[i + 2]]], k = cruz([0, 1, 2].map((j) => b[j] - a[j]), [0, 1, 2].map((j) => c[j] - a[j])); for (const v of [I[i], I[i + 1], I[i + 2]]) for (let j = 0; j < 3; j++) A[v * 3 + j] += k[j]; } return V.map((_, i) => norma([A[i * 3], A[i * 3 + 1], A[i * 3 + 2]].map((x) => (x || 1e-9) * s))); };
  // ¿La malla mira hacia fuera? Se comprueba una vez con la mano abierta.
  const n0 = normales(V, 1); let s = 0; for (let i = 0; i < nm; i++) s += n0[i][2] * (V[i][2] - 0.002) + n0[i][1] * V[i][1]; let sb = 0; for (let i = base; i < base + seg * 8; i++) sb += n0[i][1] * V[i][1] + n0[i][2] * V[i][2]; const g1 = s < 0 ? -1 : 1; if (g1 < 0) for (let i = 0; i < m.I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; if (sb < 0) for (let i = m.I.length; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  // Al revés que en el espejo: la base (U, E, N) puede ser zurda.
  const zurda = cruz(U, E)[0] * N[0] + cruz(U, E)[1] * N[1] + cruz(U, E)[2] * N[2] < 0, NA = normales(pos.puno, 1), NB = normales(pos.suelta, 1), nv = V.length, o = { pos: new Float32Array(nv * 6), nor: new Float32Array(nv * 6), dp: new Float32Array(nv * 6), dn: new Float32Array(nv * 6), loc: new Float32Array(nv * 6), hueso: new Uint8Array(nv * 8), peso: new Float32Array(nv * 8), ao: new Float32Array(nv * 2), dato: new Float32Array(nv * 8), pul: new Float32Array(nv * 2), idx: [] };
  // Para el dibujo: metros desde el nudillo a lo largo del dedo, cuánto mira a la palma (1) o al dorso (−1) y cuánto es del pulgar.
  const T0 = PULGAR.p[0], T3 = PULGAR.p[3], ax = [0, 1, 2].map((i) => T3[i] - T0[i]), la = Math.hypot(...ax), dat = V.map((p, i) => {
    let q = 9, a = p[0] - 0.094; if (i < nm) for (const d of DEDOS) { const c = Math.cos(d.a), s = Math.sin(d.a), u = (p[0] - d.k[0]) * c + (p[1] - d.k[1]) * s, b = Math.abs((p[1] - d.k[1]) * c - (p[0] - d.k[0]) * s); if (b < q) { q = b; a = u; } }
    const t = [0, 1, 2].reduce((s, e) => s + (p[e] - T0[e]) * ax[e], 0) / la, dp = Math.hypot(...[0, 1, 2].map((e) => p[e] - T0[e] - (ax[e] * Math.max(0, Math.min(la, t))) / la)), w = i < nm ? sua(0.024, 0.016, dp) * sua(0.030, 0.050, t) * (p[1] > 0.046 || p[0] < 0.07 ? 1 : 0) : 0; return [a + (t - 0.045 - a) * w, n0[i][2] * g1, w];
  });
  for (const [k, sd] of [[0, 1], [1, -1]]) for (let i = 0; i < nv; i++) {
    const j = k * nv + i, a = aMundo(pos.puno[i], sd), b = aMundo(pos.suelta[i], sd), na = giraMundo(NA[i], sd), nb = giraMundo(NB[i], sd); for (let e = 0; e < 3; e++) { o.pos[j * 3 + e] = a[e]; o.dp[j * 3 + e] = b[e] - a[e]; o.nor[j * 3 + e] = na[e]; o.dn[j * 3 + e] = nb[e] - na[e]; o.loc[j * 3 + e] = V[i][e]; } o.dato[j * 4] = dat[i][0]; o.dato[j * 4 + 1] = dat[i][1]; o.dato[j * 4 + 2] = k; o.dato[j * 4 + 3] = 2; o.pul[j] = dat[i][2];
    const w = sua(-0.085, -0.012, V[i][0]); o.hueso[j * 4] = k ? 9 : 6; o.hueso[j * 4 + 1] = k ? 8 : 5; o.peso[j * 4] = w; o.peso[j * 4 + 1] = 1 - w; if (w < 0.5) { [o.hueso[j * 4], o.hueso[j * 4 + 1]] = [o.hueso[j * 4 + 1], o.hueso[j * 4]]; o.peso[j * 4] = 1 - w; o.peso[j * 4 + 1] = w; }
    let q = 9; if (i < nm) for (const d of DEDOS) { const t = V[i][0] - d.k[0]; if (t < -0.004) continue; q = Math.min(q, Math.abs(V[i][1] - d.k[1] - Math.sin(d.a) * t) / d.r[0]); } o.ao[j] = i < nm ? (q < 9 ? 1 - 0.45 * sua(0.55, 1.0, q) : 1) : i - base >= seg * 13 ? 0.25 : 1;
  }
  const inv = (k) => (k === 1) !== zurda; for (const k of [0, 1]) for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map((v) => v + k * nv); inv(k) ? o.idx.push(a, c, b) : o.idx.push(a, b, c); } o.nv = nv * 2; return o;
}

/** Geometría de los guantes, con los mismos atributos que el resto de la ropa: aD paso del puño cerrado a la mano suelta (y su normal en aF), aB punto en los ejes de la mano, aT dibujo, lado y 2 = guante. */
export function guantes(h) {
  const m = manos(h), n = m.nv, g = new BufferGeometry(), pon = (k, a, w) => g.setAttribute(k, new BufferAttribute(a, w)), K = new Uint8Array(n * 4), W = new Float32Array(n * 4), Z = new Float32Array(n * 3), F = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { K.set(m.hueso.subarray(i * 4, i * 4 + 4), i * 4); W.set(m.peso.subarray(i * 4, i * 4 + 4), i * 4); Z[i * 3] = 3; Z[i * 3 + 1] = Z[i * 3 + 2] = m.ao[i]; F.set(m.dn.subarray(i * 3, i * 3 + 3), i * 4); F[i * 4 + 3] = m.pul[i]; }
  pon('position', m.pos, 3); pon('normal', m.nor, 3); pon('aK', K, 4); pon('aW', W, 4); pon('aZ', Z, 3); pon('aD', m.dp, 3); pon('aB', m.loc, 3); pon('aT', m.dato, 4); pon('aF', F, 4); g.setIndex(m.idx); return g;
}
