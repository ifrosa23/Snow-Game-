// Material deportivo: esquís, bastones, tabla, trineo, bici, moto, mochila cohete y velas.
import { THREE } from '../gfx/shared.js';
import { GeoB, rgb } from '../gfx/geo.js';
import { smooth, lerp, clamp, TAU } from '../core/util.js';
import { cone, ell, box, shape, nets } from './sdf.js';

const DARK = rgb(0x1a1c20), STEEL = rgb(0xaeb6bd), GREY = rgb(0x4d545c), RUB = rgb(0x141517), WOOD = rgb(0xa9713e), WHITE = rgb(0xf0f2f4), RED = rgb(0xd8232a);
const T1 = [-1, 0, 0], T2 = [0, -1, 0], T2D = [0, -0.45, 0]; // marcadores de tinte por copia

/**
 * Tabla alargada (esquí o snowboard) por secciones: ancho y altura según la longitud.
 * top(t, u) da el color de cada trozo; us reparte el ancho en tiras y zig adelanta cada una (m) para que el dibujo salga en picos.
 */
function plank(b, z0, z1, n, wid, rise, th, top, bot, us = [-1, 1], zig = [0, 0]) {
  const L = z1 - z0, P = (t, u, k, up) => { const q = clamp(t + (k * smooth(0, 0.14, t) * smooth(1, 0.86, t)) / L); return [(wid(q) / 2) * u, rise(q) + up, lerp(z0, z1, q)]; };
  for (let i = 0; i < n; i++) {
    const a = i / n, e = (i + 1) / n;
    for (let j = 0; j + 1 < us.length; j++) { const u = us[j], w = us[j + 1], k = zig[j], m = zig[j + 1]; b.quad(P(a, w, m, th), P(a, u, k, th), P(e, u, k, th), P(e, w, m, th), top((a + e) / 2, (u + w) / 2)); }
    b.quad(P(a, -1, 0, 0), P(a, 1, 0, 0), P(e, 1, 0, 0), P(e, -1, 0, 0), bot);
    b.quad(P(a, 1, 0, 0), P(a, 1, 0, th), P(e, 1, 0, th), P(e, 1, 0, 0), STEEL); b.quad(P(a, -1, 0, th), P(a, -1, 0, 0), P(e, -1, 0, 0), P(e, -1, 0, th), STEEL);
  }
  b.quad(P(0, -1, 0, 0), P(0, -1, 0, th), P(0, 1, 0, th), P(0, 1, 0, 0), STEEL); b.quad(P(1, 1, 0, 0), P(1, 1, 0, th), P(1, -1, 0, th), P(1, -1, 0, 0), STEEL);
}
/** Añade una pieza esculpida con distancia a un constructor de mallas. */
function sculpt(b, s, h, col, em = 0) { const m = nets(s, h), o = b.p.length / 3; for (let i = 0; i < m.P.length; i += 3) { b.p.push(m.P[i], m.P[i + 1], m.P[i + 2]); b.n.push(m.N[i], m.N[i + 1], m.N[i + 2]); b.c.push(...col); b.m.push(em, 0); } for (const i of m.I) b.i.push(i + o); }

function ski() { // origen: suela de la bota
  const b = new GeoB();
  // Dibujo: cresta de picos hacia la espátula, filete central y cola de color.
  const top = (t, u) => (t < 0.10 ? T2 : t < 0.125 ? DARK : t < 0.60 ? (Math.abs(u) < 0.5 && t > 0.15 && t < 0.31 ? T2D : T1) : t < 0.635 ? DARK : t < 0.72 ? T2 : t < 0.745 ? T1 : t < 0.80 ? T2D : t < 0.93 ? T1 : T2);
  plank(b, -0.8, 0.98, 44, (t) => (t < 0.04 ? 0.062 + t * 1.2 : t > 0.93 ? lerp(0.124, 0.03, smooth(0.93, 1, t)) : 0.088 + 0.033 * Math.pow(Math.abs(t - 0.44) / 0.5, 2)), (t) => -0.055 + 0.13 * Math.pow(smooth(0.8, 1.0, t), 1.4) + 0.025 * smooth(0.05, 0, t), 0.013, top, DARK, [-1, -0.5, 0, 0.5, 1], [0, 0.05, 0.012, 0.065, 0]);
  b.box(0.075, 0.03, 0.1, 0, -0.028, 0.17, DARK); b.box(0.06, 0.05, 0.05, 0, -0.012, 0.2, GREY); b.box(0.075, 0.03, 0.12, 0, -0.028, -0.13, DARK); b.box(0.06, 0.075, 0.05, 0, 0.0, -0.155, GREY, { rx: 0.2 });
  return b.build();
}
function pole() { // origen: empuñadura; apunta a −y
  const b = new GeoB();
  b.cyl(0.0055, 0.0085, 1.12, 6, 0, -1.1, 0, T1); b.cyl(0.015, 0.018, 0.13, 8, 0, -0.07, 0, DARK); b.cyl(0.022, 0.016, 0.02, 8, 0, 0.058, 0, DARK);
  b.cyl(0.038, 0.03, 0.012, 10, 0, -1.02, 0, T2); b.cyl(0.001, 0.0055, 0.03, 5, 0, -1.13, 0, STEEL);
  return b.build();
}
function board() { // origen: centro de la tabla, a la altura de las suelas
  const b = new GeoB(), wid = (t) => { const u = Math.abs(t - 0.5) * 2; return u > 0.8 ? 0.298 * Math.sqrt(Math.max(0.02, 1 - Math.pow((u - 0.8) / 0.2, 2))) : 0.252 + 0.046 * Math.pow(u / 0.8, 2); };
  const top = (t, u) => (t < 0.13 ? T2 : t < 0.155 ? DARK : t < 0.20 ? T2D : t < 0.55 ? T1 : t < 0.575 ? DARK : t < 0.66 ? T2 : t < 0.70 ? T1 : t < 0.75 ? T2D : t < 0.90 ? T1 : T2);
  plank(b, -0.78, 0.78, 50, wid, (t) => -0.045 + 0.085 * Math.pow(smooth(0.76, 1, Math.abs(t - 0.5) * 2), 1.5), 0.012, top, DARK, [-1, -0.72, -0.4, -0.12, 0.2, 0.5, 0.76, 1], [0, 0.07, 0.02, 0.13, 0.05, 0.10, 0.015, 0]);
  for (const s of [1, -1]) { b.push(0, 0, s * 0.255, s * 0.2); b.box(0.29, 0.02, 0.13, 0, -0.022, 0, DARK); b.box(0.025, 0.17, 0.14, 0.12, 0.06, 0, DARK, { rz: -0.22 }); b.box(0.16, 0.018, 0.03, -0.02, 0.075, 0.05, GREY, { rz: 0.35 }); b.pop(); }
  return b.build();
}
function sled() { // origen: suelo, bajo el asiento
  const b = new GeoB();
  for (const s of [1, -1]) {
    const x = s * 0.21; let p = null;
    for (let i = 0; i <= 12; i++) { const t = i / 12, a = smooth(0.62, 1, t) * 2.1, z = t < 0.62 ? lerp(-0.55, 0.42, t / 0.62) : 0.42 + Math.sin(a) * 0.2, y = t < 0.62 ? 0.02 : 0.02 + (1 - Math.cos(a)) * 0.2; if (p) { b.bar(p, [x, y, z], 0.016, STEEL, 6); b.bar([p[0], p[1] + 0.022, p[2]], [x, y + 0.022, z], 0.02, WOOD, 6); } p = [x, y, z]; }
    for (const z of [-0.42, 0.0, 0.36]) b.bar([x, 0.03, z], [x * 0.9, 0.24, z], 0.018, WOOD, 6);
    b.bar([x * 0.92, 0.25, -0.56], [x * 0.92, 0.25, 0.5], 0.018, WOOD, 6);
  }
  for (const z of [-0.42, 0.0, 0.36]) b.box(0.42, 0.03, 0.05, 0, 0.235, z, WOOD);
  for (let i = 0; i < 6; i++) b.box(0.058, 0.02, 1.06, (i - 2.5) * 0.068, 0.272, -0.03, i === 0 || i === 5 ? T2 : T1);
  b.bar([-0.2, 0.42, 0.53], [0.2, 0.42, 0.53], 0.014, WOOD, 6);
  return b.build();
}
const HEAD = [0, 0.86, 0.4], AX = [0, 0.36, 0.62];
export const BIKE = { wheel: 0.36, front: AX, rear: [0, 0.36, -0.5], head: HEAD, bar: [0, 1.04, 0.36] };
function bike() {
  const b = new GeoB(), P = (a, c, r, col = T1, r1 = r) => b.bar(a, c, r, col, 9, { r1 }), T1D = [-0.55, 0, 0];
  const bb = [0, 0.34, 0.02], seat = [0, 0.80, -0.22], hd = [0, 0.84, 0.36], hl = [0, 0.66, 0.425], rr = [0, 0.36, -0.5];
  P(bb, seat, 0.021); P([0, 0.755, -0.205], [0, 0.825, 0.355], 0.021, T1, 0.027); P(bb, [0, 0.70, 0.40], 0.031, T1, 0.036); P(hd, hl, 0.031, DARK); P([0, 0.44, 0.135], [0, 0.60, 0.30], 0.0335, T2, 0.0365); // tubo inferior con banda de color
  b.cyl(0.046, 0.046, 0.13, 12, 0.065, bb[1], bb[2], DARK, { rz: Math.PI / 2 });
  for (const s of [1, -1]) { P([s * 0.035, 0.345, -0.03], [s * 0.088, rr[1], rr[2]], 0.014, T1D); P([s * 0.022, 0.72, -0.195], [s * 0.088, rr[1], rr[2]], 0.0115, T1); b.box(0.012, 0.06, 0.07, s * 0.09, rr[1], rr[2] - 0.005, DARK); }
  // Transmisión: plato, cadena y cambio
  P([0.047, 0.405, 0.03], [0.047, 0.40, -0.5], 0.0045, DARK); P([0.047, 0.275, 0.03], [0.047, 0.285, -0.49], 0.0045, DARK); b.cyl(0.05, 0.035, 0.03, 14, 0.062, rr[1], rr[2], GREY, { rz: Math.PI / 2 }); b.box(0.02, 0.11, 0.035, 0.055, 0.275, -0.515, DARK, { rx: 0.3 });
  // Tija y sillín
  P(seat, [0, 0.955, -0.275], 0.0145, DARK); b.box(0.05, 0.03, 0.09, 0, 0.955, -0.275, GREY);
  loft(b, [[-0.415, [0, 0.992], [0.055, 0.988], [0.078, 0.968], [0.06, 0.948]], [-0.36, [0, 0.988], [0.055, 0.984], [0.08, 0.966], [0.055, 0.944]], [-0.26, [0, 0.978], [0.032, 0.975], [0.045, 0.96], [0.03, 0.944]], [-0.13, [0, 0.980], [0.016, 0.977], [0.021, 0.962], [0.012, 0.95]]], (i, j) => (j === 1 && i === 0 ? T2 : DARK));
  return b.build();
}
function fork() { // origen: tubo de dirección
  const b = new GeoB(), P = (a, c, r, col = T2, r1 = r) => b.bar(a, c, r, col, 9, { r1 }), ax = [AX[1] - HEAD[1], AX[2] - HEAD[2]];
  P([0, 0.15, -0.055], [0, -0.13, 0.05], 0.019, STEEL); b.box(0.24, 0.05, 0.062, 0, -0.145, 0.055, DARK, { taper: 0.9 });
  for (const s of [1, -1]) { const m = [s * 0.098, lerp(-0.14, ax[0], 0.42), lerp(0.055, ax[1], 0.42)]; P([s * 0.098, -0.14, 0.055], m, 0.0165, STEEL); P(m, [s * 0.098, ax[0], ax[1]], 0.0225, T2, 0.019); b.box(0.03, 0.045, 0.05, s * 0.098, ax[0], ax[1], DARK); }
  b.bar([-0.098, lerp(-0.14, ax[0], 0.5) + 0.02, lerp(0.055, ax[1], 0.5) + 0.03], [0.098, lerp(-0.14, ax[0], 0.5) + 0.02, lerp(0.055, ax[1], 0.5) + 0.03], 0.013, T2, 7);
  // Potencia, manillar con alza, puños, manetas y dorsal
  b.box(0.05, 0.045, 0.08, 0, 0.165, -0.035, DARK); b.tube([[-0.37, 0.205, -0.075], [-0.2, 0.198, -0.055], [-0.09, 0.172, -0.012], [0.09, 0.172, -0.012], [0.2, 0.198, -0.055], [0.37, 0.205, -0.075]], 0.0125, 7, DARK);
  for (const s of [1, -1]) { b.bar([s * 0.25, 0.2, -0.062], [s * 0.375, 0.206, -0.076], 0.0195, RUB, 8); b.bar([s * 0.225, 0.195, -0.045], [s * 0.225, 0.18, 0.005], 0.009, GREY, 5); b.bar([s * 0.225, 0.182, 0.0], [s * 0.315, 0.168, 0.012], 0.006, GREY, 5); }
  const Q = [[-0.085, 0.03, 0.075], [0.085, 0.03, 0.075], [0.098, 0.19, 0.045], [-0.098, 0.19, 0.045]], q2 = Q.map(([x, y, z]) => [x * 0.8, 0.11 + (y - 0.11) * 0.78, z + 0.003]); b.quad(...Q, T2); b.quad(Q[1], Q[0], Q[3], Q[2], DARK); b.quad(...q2, WHITE);
  for (const [x, y, w, h] of [[-0.028, 0.11, 0.012, 0.07], [0.02, 0.138, 0.042, 0.012], [0.02, 0.11, 0.042, 0.012], [0.02, 0.082, 0.042, 0.012], [0.0345, 0.124, 0.012, 0.03], [0.0055, 0.096, 0.012, 0.03]]) b.box(w, h, 0.002, x, y, lerp(0.075, 0.045, (y - 0.03) / 0.16) + 0.005, DARK, { rx: -0.18 }); // «12»
  return b.build();
}
function wheel() {
  const b = new GeoB(), R = 0.3, r = 0.062, N = 36, M = 9, col = (j, i) => RUB;
  const k = b.p.length / 3;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) { const a = (j / N) * TAU, c = (i / M) * TAU, q = 1 + (j & 1 ? 0.05 : 0), rr = R + Math.cos(c) * r * q; b.vert(Math.sin(c) * r, Math.sin(a) * rr, Math.cos(a) * rr, Math.sin(c), Math.sin(a) * Math.cos(c), Math.cos(a) * Math.cos(c), col()); }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = k + j * (M + 1) + i, c = a + M + 1; b.i.push(a, a + 1, c, a + 1, c + 1, c); }
  b.push(0, 0, 0, 0, 0, Math.PI / 2); b.lathe([[0.268, -0.040], [0.236, -0.034], [0.236, 0.034], [0.268, 0.040]], 28, (j, i) => (i === 0 || i === 3 ? T2 : DARK)); b.lathe([[0.268, 0.040], [0.240, 0.036]], 28, T2); b.lathe([[0.240, -0.036], [0.268, -0.040]], 28, T2); b.cyl(0.03, 0.03, 0.13, 10, 0, -0.065, 0, DARK); b.cyl(0.082, 0.082, 0.004, 20, 0, 0.066, 0, STEEL); b.pop();
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; b.bar([i & 1 ? 0.03 : -0.03, 0, 0], [0, Math.sin(a) * 0.25, Math.cos(a) * 0.25], 0.0025, STEEL, 3, { cap: false }); }
  return b.build();
}
function crank() { // origen: eje de pedalier; brazo izquierdo hacia +z
  const b = new GeoB();
  b.push(0, 0, 0, 0, 0, Math.PI / 2); b.cyl(0.075, 0.075, 0.008, 18, 0, 0.045, 0, DARK); b.cyl(0.02, 0.02, 0.15, 8, 0, -0.075, 0, STEEL); b.pop();
  b.bar([0.075, 0, 0], [0.08, 0, 0.17], 0.011, STEEL, 6); b.bar([-0.075, 0, 0], [-0.08, 0, -0.17], 0.011, STEEL, 6);
  b.box(0.1, 0.018, 0.09, 0.135, 0, 0.17, DARK); b.box(0.1, 0.018, 0.09, -0.135, 0, -0.17, DARK);
  return b.build();
}
/** Carrocería en facetas: secciones a lo largo de z, cada una con medio perfil de arriba abajo; col(i, j) = color del panel. */
function loft(b, Z, col, caps = true) {
  const m = ([x, y, z]) => [-x, y, z], P = Z.map(([z, ...q]) => q.map(([x, y]) => [x, y, z])), put = (q, c) => (Array.isArray(c[0]) ? b.quad(...q, c[0], c[1]) : b.quad(...q, c));
  for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j + 1 < P[i].length; j++) { const A = P[i][j], B = P[i][j + 1], C = P[i + 1][j + 1], D = P[i + 1][j], c = col(i, j); put([C, B, A, D], c); put([m(B), m(C), m(D), m(A)], c); }
  if (caps) for (const [k, f] of [[P.length - 1, 1], [0, 0]]) for (let j = 0; j + 1 < P[k].length; j++) { const A = P[k][j], B = P[k][j + 1], c = col(f ? P.length - 2 : 0, j); put(f ? [m(B), B, A, m(A)] : [B, m(B), m(A), A], c); }
}
function moto() { // origen: suelo bajo el centro
  const b = new GeoB(), LAMP = [[1, 0.95, 0.82], 1.7], TAIL = [1, 0.05, 0.03], VENT = rgb(0x0d0e10), GLASS = rgb(0x24333f), T1D = [-0.62, 0, 0];
  // Capó: lomo, bisel con faros, panel lateral de color, quilla oscura
  loft(b, [
    [0.06, [0, 0.80], [0.10, 0.79], [0.17, 0.71], [0.20, 0.55], [0.15, 0.36], [0, 0.35]],
    [0.30, [0, 0.86], [0.14, 0.845], [0.27, 0.74], [0.335, 0.57], [0.22, 0.31], [0, 0.30]],
    [0.56, [0, 0.80], [0.15, 0.785], [0.30, 0.68], [0.36, 0.535], [0.23, 0.28], [0, 0.27]],
    [0.80, [0, 0.715], [0.135, 0.70], [0.27, 0.605], [0.315, 0.49], [0.20, 0.285], [0, 0.275]],
    [1.00, [0, 0.61], [0.10, 0.60], [0.205, 0.53], [0.235, 0.45], [0.15, 0.31], [0, 0.30]],
    [1.14, [0, 0.515], [0.05, 0.51], [0.10, 0.475], [0.115, 0.43], [0.07, 0.35], [0, 0.345]],
  ], (i, j) => (j === 0 ? (i > 0 && i < 4 ? T1 : DARK) : j === 1 ? (i > 2 ? DARK : T1) : j === 2 ? (i === 1 ? T2 : i === 2 ? T2 : i === 3 ? T1 : i === 0 ? DARK : T1D) : DARK));
  for (const s of [1, -1]) {
    // Faros rasgados con ceja
    const F1 = [[0.232, 0.600, 0.842], [0.150, 0.668, 0.842], [0.125, 0.600, 0.985], [0.186, 0.553, 0.978]].map(([x, y, z]) => [s * (x + 0.006), y + 0.008, z]); b.quad(...(s > 0 ? F1 : [F1[1], F1[0], F1[3], F1[2]]), LAMP[0], LAMP[1]);
    // Tomas de aire, filete y aletas
    for (let k = 0; k < 3; k++) b.box(0.012, 0.028, 0.15, s * 0.334, 0.585 + k * 0.045 - 0.02, 0.44 + k * 0.02, VENT, { rx: 0.12, rz: s * 0.38, ry: s * -0.06 });
    b.quad(...(s > 0 ? [[0.125, 0.79, 0.62], [0.125, 0.835, 0.38], [0.045, 0.842, 0.40], [0.03, 0.752, 0.74]] : [[-0.03, 0.752, 0.74], [-0.045, 0.842, 0.40], [-0.125, 0.835, 0.38], [-0.125, 0.79, 0.62]]).map(([x, y, z]) => [x, y + 0.006, z]), T2);
    // Trapecios, amortiguador y estribo con su puntera
    b.bar([s * 0.18, 0.36, 0.50], [s * 0.42, 0.31, 0.60], 0.013, STEEL, 6); b.bar([s * 0.17, 0.35, 0.80], [s * 0.42, 0.30, 0.64], 0.013, STEEL, 6); b.bar([s * 0.22, 0.47, 0.66], [s * 0.42, 0.40, 0.62], 0.012, STEEL, 6);
    b.bar([s * 0.22, 0.60, 0.70], [s * 0.385, 0.36, 0.63], 0.011, STEEL, 6); b.bar([s * 0.24, 0.57, 0.695], [s * 0.355, 0.405, 0.64], 0.028, T2, 8);
    b.box(0.15, 0.022, 0.98, s * 0.265, 0.275, -0.18, DARK); for (let k = 0; k < 8; k++) b.box(0.13, 0.012, 0.03, s * 0.265, 0.290, -0.60 + k * 0.115, GREY); b.box(0.15, 0.022, 0.24, s * 0.265, 0.345, 0.37, DARK, { rx: -0.62 }); b.bar([s * 0.335, 0.285, -0.66], [s * 0.335, 0.285, 0.30], 0.012, T1, 6);
    // Túnel y panel trasero
    b.quad(...(s > 0 ? [[0.175, 0.29, 0.12], [0.175, 0.29, -1.0], [0.15, 0.56, -1.02], [0.15, 0.56, 0.12]] : [[-0.175, 0.29, -1.0], [-0.175, 0.29, 0.12], [-0.15, 0.56, 0.12], [-0.15, 0.56, -1.02]]), T1);
    b.quad(...(s > 0 ? [[0.178, 0.36, -0.30], [0.171, 0.36, -0.98], [0.160, 0.47, -0.99], [0.167, 0.47, -0.18]] : [[-0.171, 0.36, -0.98], [-0.178, 0.36, -0.30], [-0.167, 0.47, -0.18], [-0.160, 0.47, -0.99]]).map(([x, y, z]) => [x + s * 0.004, y, z]), T2);
    b.box(0.022, 0.05, 1.18, s * 0.13, 0.105, -0.36, T2); for (const [z, y, r] of [[-0.92, 0.17, 0.105], [-0.52, 0.10, 0.06], [-0.16, 0.10, 0.06], [0.16, 0.12, 0.07]]) b.cyl(r, r, 0.03, 12, s * 0.15 + (s > 0 ? 0 : 0.03), y, z, GREY, { rz: -1.5708 });
  }
  b.quad([0.15, 0.56, 0.12], [0.15, 0.56, -1.02], [-0.15, 0.56, -1.02], [-0.15, 0.56, 0.12], T1); b.quad([-0.15, 0.56, -1.02], [0.15, 0.56, -1.02], [0.16, 0.16, -1.24], [-0.16, 0.16, -1.24], VENT); b.quad([0.15, 0.56, -1.025], [-0.15, 0.56, -1.025], [-0.16, 0.16, -1.245], [0.16, 0.16, -1.245], VENT); // faldón
  // Asiento: lomo mullido con vivo de color
  loft(b, [
    [-1.00, [0, 0.775], [0.09, 0.77], [0.135, 0.71], [0.145, 0.56]], [-0.86, [0, 0.835], [0.10, 0.825], [0.155, 0.75], [0.155, 0.56]], [-0.52, [0, 0.80], [0.105, 0.79], [0.165, 0.72], [0.16, 0.56]],
    [-0.20, [0, 0.775], [0.095, 0.765], [0.15, 0.70], [0.15, 0.56]], [0.10, [0, 0.79], [0.07, 0.785], [0.12, 0.72], [0.15, 0.56]],
  ], (i, j) => (j === 2 ? (i < 2 ? T2 : DARK) : i === 1 && j === 0 ? GREY : DARK));
  // Parabrisas curvo, cuadro de mandos y asidero trasero
  const W = [-1, -0.58, 0, 0.58, 1].map((u) => [[u * 0.235, 0.80 - Math.abs(u) * 0.035, 0.47 - u * u * 0.17], [u * 0.17, 1.10 - u * u * 0.04, 0.27 - u * u * 0.10]]);
  for (let k = 0; k < 4; k++) { const [a, d] = W[k], [c, e] = W[k + 1]; b.quad(a, c, e, d, k === 1 || k === 2 ? GLASS : T1D); b.quad(c, a, d, e, k === 1 || k === 2 ? GLASS : DARK); }
  b.box(0.17, 0.09, 0.03, 0, 0.885, 0.24, DARK, { rx: -0.5 }); b.box(0.13, 0.06, 0.008, 0, 0.893, 0.223, [0.10, 0.45, 0.62], { rx: -0.5, em: 0.35 });
  b.bar([0, 0.76, 0.32], [0, 0.98, 0.26], 0.026, DARK, 8); b.box(0.24, 0.035, 0.02, 0, 0.70, -1.008, TAIL, { em: 1.2 });
  b.tube([[0.15, 0.60, -0.92], [0.17, 0.66, -1.06], [0.10, 0.68, -1.13], [-0.10, 0.68, -1.13], [-0.17, 0.66, -1.06], [-0.15, 0.60, -0.92]], 0.013, 6, GREY); b.tube([[0.12, 0.40, 1.02], [0.13, 0.45, 1.16], [0.06, 0.50, 1.22], [-0.06, 0.50, 1.22], [-0.13, 0.45, 1.16], [-0.12, 0.40, 1.02]], 0.014, 6, STEEL);
  // Oruga con tacos
  const F = [0.36, 0.30, 0.13], E = [-0.94, 0.185, 0.155], O = []; // [z, y, radio] del piñón delantero y de la rueda trasera
  for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 - (k / 8) * Math.PI; O.push([E[0] + Math.cos(a) * E[2], E[1] + Math.sin(a) * E[2]]); }
  for (let k = 0; k <= 7; k++) { const a = Math.PI / 2 - (k / 7) * Math.PI * 0.86; O.push([F[0] + Math.cos(a) * F[2], F[1] + Math.sin(a) * F[2]]); }
  O.push([0.20, 0.03]); const at = [], N = O.length; let L = 0; for (let k = 0; k < N; k++) { const a = O[k], c = O[(k + 1) % N], l = Math.hypot(c[0] - a[0], c[1] - a[1]); at.push([L, a, c, l]); L += l; }
  for (const [, a, c] of at) { b.quad([0.17, a[1], a[0]], [-0.17, a[1], a[0]], [-0.17, c[1], c[0]], [0.17, c[1], c[0]], RUB); b.quad([-0.17, a[1], a[0]], [0.17, a[1], a[0]], [0.17, c[1], c[0]], [-0.17, c[1], c[0]], RUB); }
  const nl = Math.round(L / 0.088); for (let k = 0; k < nl; k++) { const d = ((k + 0.5) / nl) * L, q = at.find((x) => d >= x[0] && d < x[0] + x[3]); if (!q) continue; const t = (d - q[0]) / q[3], z = lerp(q[1][0], q[2][0], t), y = lerp(q[1][1], q[2][1], t), an = Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]); b.box(0.345, 0.05, 0.02, 0, y, z, RUB, { rx: -an }); }
  return b.build();
}
function motoBar() { const b = new GeoB(); b.bar([-0.36, 0.02, -0.04], [-0.14, 0, 0], 0.014, DARK, 7); b.bar([0.36, 0.02, -0.04], [0.14, 0, 0], 0.014, DARK, 7); b.bar([-0.15, 0, 0], [0.15, 0, 0], 0.02, GREY, 7); b.box(0.12, 0.05, 0.08, 0, 0.02, 0.02, DARK); return b.build(); }
function motoSki() { // origen: eje de dirección
  const b = new GeoB();
  plank(b, -0.42, 0.56, 18, (t) => (t > 0.88 ? lerp(0.15, 0.07, (t - 0.88) / 0.12) : 0.15), (t) => -0.3 + 0.2 * Math.pow(smooth(0.68, 1, t), 1.5) + 0.03 * smooth(0.1, 0, t), 0.022, (t) => (t > 0.55 && t < 0.62 ? DARK : t > 0.8 ? T1 : T2), DARK);
  b.box(0.05, 0.045, 0.62, 0, -0.262, -0.02, T2, { taper: 0.55 }); b.tube([[0.045, -0.11, 0.52], [0.04, 0.0, 0.50], [0.03, 0.03, 0.42], [0.02, -0.06, 0.26], [0, -0.23, 0.18]], 0.0095, 5, GREY); b.tube([[-0.045, -0.11, 0.52], [-0.04, 0.0, 0.50], [-0.03, 0.03, 0.42], [-0.02, -0.06, 0.26], [0, -0.23, 0.18]], 0.0095, 5, GREY);
  b.bar([0, 0.12, -0.02], [0, -0.25, 0.02], 0.021, STEEL, 8); b.box(0.055, 0.09, 0.09, 0, -0.22, 0.02, DARK); b.box(0.05, 0.06, 0.05, 0, 0.0, 0, DARK);
  return b.build();
}
function jet() { // origen: pecho; mochila con dos motores y alas cortas (cuerpo de pie, espalda −z)
  const b = new GeoB();
  sculpt(b, shape([box([0, 0.02, -0.2], [0.13, 0.2, 0.06], 0.05), box([0, 0.1, -0.23], [0.34, 0.05, 0.035], 0.03)], 0.04), 0.022, T2);
  for (const s of [1, -1]) { b.cyl(0.05, 0.075, 0.12, 12, s * 0.25, -0.26, -0.24, DARK); b.cyl(0.078, 0.082, 0.36, 14, s * 0.25, -0.14, -0.24, T1); b.cyl(0.082, 0.02, 0.13, 14, s * 0.25, 0.22, -0.24, WHITE); b.cyl(0.045, 0.03, 0.02, 10, s * 0.25, -0.272, -0.24, [1, 0.5, 0.15], { em: 0.8 }); }
  return b.build();
}
export const JETS = [[0.25, -0.27, -0.24], [-0.25, -0.27, -0.24]];
function flame() { const b = new GeoB(); b.cyl(0.055, 0.004, 1, 9, 0, 0, 0, [0.5, 0.75, 1.6], { em: 2.2, cap: false }); b.cyl(0.09, 0.002, 1.5, 9, 0, 0, 0, [1.4, 0.5, 0.12], { em: 1.1, cap: false }); return b.build(); }

/** Vela con cajones y suspentes. Origen: mosquetones del arnés; la vela queda a `up` metros. */
function canopy(span, chord, up, arc, cells) {
  const b = new GeoB(), R = up, half = span / 2, P = (u, c, side) => {
    // u −1..1 a lo ancho; c 0 borde de ataque .. 1 borde de fuga; side 1 extradós, −1 intradós
    const a = u * arc, w = chord * Math.sqrt(Math.max(0.06, 1 - Math.pow(Math.abs(u), 2.6) * 0.86)), x = Math.sin(a) * (half / Math.sin(arc)), y = R - (1 - Math.cos(a)) * (half / Math.sin(arc)) * 0.92;
    const th = 0.15 * chord * Math.sqrt(c) * (1 - c) * 2.3, bump = side > 0 ? 1 : 0.35;
    return { x, y, z: chord * 0.32 - c * w - (1 - w / chord) * chord * 0.18, th: th * bump * side, nx: Math.sin(a), ny: Math.cos(a) };
  };
  const C = 9, sub = 3;
  for (const side of [1, -1]) {
    const o = b.p.length / 3, U = cells * sub;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= C; j++) {
      const u = (i / U) * 2 - 1, c = Math.pow(j / C, 1.35), q = P(u, c, side), k = Math.abs(((i / sub) % 1) - 0.5) * 2, puff = (1 - k * k) * 0.045 * side * Math.sin(Math.min(1, c * 5) * 1.57) * (1 - c * 0.6);
      const d = q.th + puff, col = Math.abs(u) > 0.72 || (c > 0.42 && c < 0.55) ? T2 : (Math.floor(i / sub) % 6 === 5 ? WHITE : T1), dk = Math.abs((i % sub) - (sub - 1) / 2) > 5 ? 0.6 : 1;
      const sl = (0.5 - c) * 0.9;
      b.vert(q.x + q.nx * d, q.y + q.ny * d, q.z, (q.nx + ((i % sub) - 1) * 0.0) * side, q.ny * side, sl * 0.6, col.map((v) => v * dk));
    }
    for (let i = 0; i < U; i++) for (let j = 0; j < C; j++) { const a = o + i * (C + 1) + j, c = a + C + 1; side > 0 ? b.i.push(a, a + 1, c, c, a + 1, c + 1) : b.i.push(a, c, a + 1, a + 1, c, c + 1); }
  }
  for (const s of [1, -1]) {
    const hx = s * 0.2, knots = [];
    for (const [u, c] of [[0.12, 0.12], [0.34, 0.12], [0.56, 0.14], [0.78, 0.18], [0.12, 0.5], [0.34, 0.5], [0.56, 0.5], [0.78, 0.5]]) { const q = P(u * s, c, -1); knots.push([q.x, q.y + q.th, q.z, c]); }
    for (const [i, k] of knots.entries()) { const mid = [lerp(hx, k[0], 0.45), k[1] * 0.45, lerp(i < 4 ? 0.06 : -0.06, k[2], 0.45)]; b.bar([hx, 0.35, i < 4 ? 0.04 : -0.04], mid, 0.006, GREY, 3, { cap: false }); b.bar(mid, [k[0], k[1], k[2]], 0.0045, GREY, 3, { cap: false }); }
    b.bar([hx, -0.02, 0], [hx, 0.36, 0.04], 0.013, DARK, 4); b.bar([hx, -0.02, 0], [hx, 0.36, -0.04], 0.013, DARK, 4);
    for (const u of [0.5, 0.85]) { const q = P(u * s, 0.98, -1); b.bar([s * 0.28, 0.45, -0.1], [q.x, q.y, q.z], 0.004, RED, 3, { cap: false }); }
  }
  return b.build();
}
function harness() { const b = new GeoB(); sculpt(b, shape([box([0, -0.13, -0.02], [0.18, 0.045, 0.2], 0.04), box([0, 0.12, -0.2], [0.17, 0.22, 0.05], 0.045, [-0.15, 0, 0])], 0.06), 0.03, T2); return b.build(); }

export function registerGear(R) {
  R.add('ski', ski(), { max: 120 }).add('pole', pole(), { max: 120 }).add('board', board()).add('sled', sled()).add('bike', bike()).add('fork', fork()).add('wheel', wheel(), { max: 120 }).add('crank', crank())
    .add('moto', moto()).add('motoBar', motoBar()).add('motoSki', motoSki(), { max: 120 }).add('jet', jet()).add('flame', flame(), { kind: 'glow', max: 120 })
    .add('para', canopy(8.6, 2.05, 5.6, 0.86, 16), { kind: 'cloth' }).add('speed', canopy(5.6, 1.75, 4.1, 0.72, 12), { kind: 'cloth' }).add('harness', harness());
}
void THREE;
