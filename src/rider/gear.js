// Material deportivo: esquís, bastones, tabla, trineo, bici, moto, mochila cohete y velas.
import { THREE } from '../gfx/shared.js';
import { GeoB, rgb } from '../gfx/geo.js';
import { smooth, lerp, clamp, PI, TAU } from '../core/util.js';
import { cone, ell, box, shape, nets } from './sdf.js';

const DARK = rgb(0x1a1c20), STEEL = rgb(0xaeb6bd), GREY = rgb(0x4d545c), RUB = rgb(0x141517), WOOD = rgb(0xa9713e), WHITE = rgb(0xf0f2f4), RED = rgb(0xd8232a);
const T1 = [-1, 0, 0], T2 = [0, -1, 0], T2D = [0, -0.45, 0]; // marcadores de tinte por copia

/** Dónde van las secciones de una tabla: apretadas en las puntas (a y c, con m y k tramos), que se cierran en curva, y n iguales en medio. */
const reparto = (a, m, n, c, k) => [...Array.from({ length: m }, (_, i) => a * (1 - Math.cos((i / m) * PI * 0.5))), ...Array.from({ length: n }, (_, i) => lerp(a, 1 - c, i / n)), ...Array.from({ length: k + 1 }, (_, i) => 1 - c * (1 - Math.sin((i / k) * PI * 0.5)))];
/**
 * Tabla alargada (esquí o snowboard) por secciones: ancho y altura según la longitud.
 * top(t, u) da el color de cada trozo; us reparte el ancho en tiras y zig adelanta cada una (m) para que el dibujo salga en picos.
 */
function plank(b, z0, z1, T, wid, rise, th, top, bot, us = [-1, 1], zig = [0, 0]) {
  const n = T.length - 1, L = z1 - z0, D = (f, q) => { const a = Math.max(0, q - 2e-3), e = Math.min(1, q + 2e-3); return (f(e) - f(a)) / ((e - a) * L); }; // pendiente
  const N = (f) => { const o = b.p.length - 12; for (let i = 0; i < 4; i++) { const v = f(clamp((b.p[o + i * 3 + 2] - z0) / L)), l = Math.hypot(...v); for (let e = 0; e < 3; e++) b.n[o + i * 3 + e] = v[e] / l; } }, nt = (q) => [0, 1, -D(rise, q)], nb = (q) => [0, -1, D(rise, q)], ns = (s) => (q) => [s, 0, -D(wid, q) / 2]; // normales de la curva, no de cada trozo
  const P = (t, u, k, up) => { const q = clamp(t + (k * smooth(0, 0.14, t) * smooth(1, 0.86, t)) / L); return [(wid(q) / 2) * u, rise(q) + up, lerp(z0, z1, q)]; };
  for (let i = 0; i < n; i++) {
    const a = T[i], e = T[i + 1];
    for (let j = 0; j + 1 < us.length; j++) { const u = us[j], w = us[j + 1], k = zig[j], m = zig[j + 1]; b.quad(P(a, w, m, th), P(a, u, k, th), P(e, u, k, th), P(e, w, m, th), top((a + e) / 2, (u + w) / 2)); N(nt); }
    b.quad(P(a, -1, 0, 0), P(a, 1, 0, 0), P(e, 1, 0, 0), P(e, -1, 0, 0), bot); N(nb);
    b.quad(P(a, 1, 0, 0), P(a, 1, 0, th), P(e, 1, 0, th), P(e, 1, 0, 0), STEEL); N(ns(1)); b.quad(P(a, -1, 0, th), P(a, -1, 0, 0), P(e, -1, 0, 0), P(e, -1, 0, th), STEEL); N(ns(-1));
  }
  b.quad(P(0, -1, 0, 0), P(0, -1, 0, th), P(0, 1, 0, th), P(0, 1, 0, 0), STEEL); b.quad(P(1, 1, 0, 0), P(1, 1, 0, th), P(1, -1, 0, th), P(1, -1, 0, 0), STEEL);
}
/** Bloque con los cantos biselados: coge brillos en las aristas, como una pieza moldeada. tx, tz: cuánto se estrecha arriba; k: cuánto se corre la cara de arriba. */
function bloque(b, w, h, d, x, y, z, col, { r = 0.004, tx = 1, tz = 1, k = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  const V = (s, e) => { const u = s[1] > 0; return [s[0] * ((w / 2) * (u ? tx : 1) - (e === 0 ? 0 : r)), s[1] * (h / 2 - (e === 1 ? 0 : r)), s[2] * ((d / 2) * (u ? tz : 1) - (e === 2 ? 0 : r)) + (u ? k : 0)]; }, S = [-1, 1], fuera = (Q) => { const [a, q, c] = Q, u = q.map((v, i) => v - a[i]), t = c.map((v, i) => v - a[i]), n = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]]; return n[0] * a[0] + n[1] * a[1] + n[2] * (a[2] - (a[1] > 0 ? k : 0) * 0.5) < 0 ? Q.reverse() : Q; };
  b.push(x, y, z, ry, rx, rz); for (let e = 0; e < 3; e++) { const f = (e + 1) % 3, g = (e + 2) % 3, P = (i, j, l) => { const s = []; s[e] = i; s[f] = j; s[g] = l; return s; }; for (const i of S) b.quad(...fuera([P(i, -1, -1), P(i, 1, -1), P(i, 1, 1), P(i, -1, 1)].map((s) => V(s, e))), col); for (const j of S) for (const l of S) b.quad(...fuera([V(P(-1, j, l), f), V(P(1, j, l), f), V(P(1, j, l), g), V(P(-1, j, l), g)]), col); }
  for (const i of S) for (const j of S) for (const l of S) b.tri(...fuera([0, 1, 2].map((e) => V([i, j, l], e))), col); b.pop();
}
/** Añade una pieza esculpida con distancia a un constructor de mallas. */
function sculpt(b, s, h, col, em = 0) { const m = nets(s, h), o = b.p.length / 3, v = new THREE.Vector3(); for (let i = 0; i < m.P.length; i += 3) { v.set(m.P[i], m.P[i + 1], m.P[i + 2]).applyMatrix4(b.M); b.p.push(v.x, v.y, v.z); v.set(m.N[i], m.N[i + 1], m.N[i + 2]).transformDirection(b.M); b.n.push(v.x, v.y, v.z); b.c.push(...col); b.m.push(em, 0); } for (const i of m.I) b.i.push(i + o); }

function ski(far) { // origen: suela de la bota; far: versión sencilla para los que van lejos
  const b = new GeoB();
  // Dibujo: cresta de picos hacia la espátula, filete central y cola de color.
  const top = (t, u) => (t < 0.10 ? T2 : t < 0.125 ? DARK : t < 0.60 ? (Math.abs(u) < 0.5 && t > 0.15 && t < 0.31 ? T2D : T1) : t < 0.635 ? DARK : t < 0.72 ? T2 : t < 0.745 ? T1 : t < 0.80 ? T2D : t < 0.93 ? T1 : T2);
  plank(b, -0.8, 0.98, far ? reparto(0.04, 2, 18, 0.09, 5) : reparto(0.04, 3, 37, 0.09, 12), (t) => (t < 0.04 ? 0.062 + t * 1.2 : t > 0.93 ? 0.1197 * Math.pow(Math.max(0.004, 1 - Math.pow((t - 0.93) / 0.07, 2.4)), 0.6) : 0.088 + 0.033 * Math.pow(Math.abs(t - 0.44) / 0.5, 2)), (t) => -0.055 + 0.13 * Math.pow(smooth(0.8, 1.0, t), 1.4) + 0.025 * smooth(0.05, 0, t), 0.013, top, DARK, [-1, -0.5, 0, 0.5, 1], [0, 0.05, 0.012, 0.065, 0]);
  if (far) { b.box(0.075, 0.03, 0.13, 0, -0.028, 0.17, DARK); b.box(0.06, 0.045, 0.06, 0, -0.012, 0.19, T2D); b.box(0.075, 0.03, 0.14, 0, -0.028, -0.13, DARK); b.box(0.058, 0.065, 0.055, 0, 0.0, -0.165, T2D); return b.build(); }
  // Fijación: alzas, puntera con sus alas, talonera con palanca y frenos
  bloque(b, 0.064, 0.011, 0.150, 0, -0.0365, 0.155, DARK, { r: 0.0025, tx: 0.94 }); bloque(b, 0.050, 0.010, 0.060, 0, -0.0265, 0.128, GREY, { r: 0.002 }); // carril y placa bajo la puntera
  bloque(b, 0.054, 0.038, 0.058, 0, -0.0085, 0.208, T2D, { r: 0.0055, tx: 0.76, tz: 0.66, k: -0.007 }); bloque(b, 0.022, 0.006, 0.030, 0, 0.0115, 0.200, DARK, { r: 0.002, rx: 0.10 }); bloque(b, 0.034, 0.012, 0.020, 0, -0.017, 0.236, DARK, { r: 0.004, tz: 0.6, k: -0.004 });
  for (const s of [1, -1]) bloque(b, 0.0135, 0.0235, 0.036, s * 0.0265, -0.0035, 0.176, DARK, { r: 0.004, ry: s * -0.38, tx: 0.8 }); // alas que abrazan la puntera
  bloque(b, 0.058, 0.011, 0.150, 0, -0.0365, -0.132, DARK, { r: 0.0025, tx: 0.94 }); bloque(b, 0.050, 0.052, 0.048, 0, -0.0055, -0.176, T2D, { r: 0.0055, tx: 0.80, tz: 0.72, k: 0.006 }); bloque(b, 0.048, 0.0135, 0.034, 0, 0.0185, -0.147, DARK, { r: 0.004, tz: 0.8 }); // talonera y su copa
  bloque(b, 0.030, 0.0085, 0.066, 0, 0.0285, -0.203, GREY, { r: 0.0028, rx: 0.52, tz: 0.94 }); bloque(b, 0.044, 0.006, 0.050, 0, -0.0275, -0.100, GREY, { r: 0.002 }); // palanca y pedal del freno
  for (const s of [1, -1]) { b.bar([s * 0.034, -0.030, -0.085], [s * 0.058, -0.047, -0.196], 0.0028, STEEL, 5); bloque(b, 0.010, 0.013, 0.040, s * 0.0585, -0.0475, -0.206, DARK, { r: 0.003, rx: 0.12 }); }
  return b.build();
}
function pole(far = 0) { // origen: empuñadura; apunta a −y
  const b = new GeoB(); if (far) { const n = far > 1 ? 3 : 5; b.cyl(0.0055, 0.0085, 1.2, n, 0, -1.13, 0, T1, { cap: false }); if (far < 2) b.cyl(0.015, 0.016, 0.13, 5, 0, -0.072, 0, DARK, { cap: false }).cyl(0.0205, 0.015, 0.026, 5, 0, 0.056, 0, T2D); b.cyl(0.020, 0.041, 0.018, n + 2, 0, -1.024, 0, T2); return b.build(); }
  b.cyl(0.0055, 0.0085, 1.12, 6, 0, -1.1, 0, T1); b.lathe([[0.0105, -0.078], [0.0165, -0.072], [0.0170, -0.064], [0.0145, -0.054], [0.0158, -0.038], [0.0142, -0.024], [0.0156, -0.008], [0.0142, 0.008], [0.0155, 0.024], [0.0145, 0.040], [0.0165, 0.052], [0.0215, 0.062], [0.0225, 0.070], [0.0190, 0.078], [0.0001, 0.082]], 12, (j, i) => (i > 10 ? T2D : DARK)); // puño con sus dedos y el pomo de color
  b.lathe([[0.0085, -1.030], [0.016, -1.024], [0.0400, -1.012], [0.0415, -1.006], [0.0380, -1.004], [0.015, -1.012], [0.0075, -0.996]], 14, (j, i) => (i > 1 && i < 5 ? T2 : DARK)); b.cyl(0.001, 0.0055, 0.03, 5, 0, -1.13, 0, STEEL);
  return b.build();
}
function board(far) { // origen: centro de la tabla, a la altura de las suelas
  const b = new GeoB(), wid = (t) => { const u = Math.abs(t - 0.5) * 2; return u > 0.8 ? 0.298 * Math.sqrt(Math.max(0.0004, 1 - Math.pow((u - 0.8) / 0.2, 2))) : 0.252 + 0.046 * Math.pow(u / 0.8, 2); };
  const top = (t, u) => (t < 0.13 ? T2 : t < 0.155 ? DARK : t < 0.20 ? T2D : t < 0.55 ? T1 : t < 0.575 ? DARK : t < 0.66 ? T2 : t < 0.70 ? T1 : t < 0.75 ? T2D : t < 0.90 ? T1 : T2);
  plank(b, -0.78, 0.78, far ? reparto(0.1, 5, 20, 0.1, 5) : reparto(0.1, 10, 40, 0.1, 10), wid, (t) => -0.045 + 0.085 * Math.pow(smooth(0.76, 1, Math.abs(t - 0.5) * 2), 1.5), 0.012, top, DARK, [-1, -0.72, -0.4, -0.12, 0.2, 0.5, 0.76, 1], [0, 0.07, 0.02, 0.13, 0.05, 0.10, 0.015, 0]);
  if (far) { for (const s of [1, -1]) { b.push(0, 0, s * 0.255, s * 0.2); b.box(0.27, 0.02, 0.13, 0, -0.022, 0, DARK); b.box(0.02, 0.17, 0.14, 0.13, 0.07, 0, T2D, { rz: -0.22 }); b.pop(); } return b.build(); }
  for (const s of [1, -1]) { b.push(0, 0, s * 0.255, s * 0.2); 
    const arc = (P, r) => P.slice(1).map((q, i) => cone(P[i], q, r));
    sculpt(b, shape([box([-0.005, -0.021, 0], [0.132, 0.0105, 0.056], 0.009), ...[1, -1].map((k) => box([0.045, 0.002, k * 0.069], [0.062, 0.022, 0.0075], 0.006))], 0.012), 0.012, DARK); // base y aletas
    sculpt(b, { lo: [0.05, -0.02, -0.095], hi: [0.21, 0.19, 0.095], f: (x, y, z) => { const X = x - 0.028 - 0.24 * Math.max(0, y), a = Math.abs(Math.hypot(X, z) - 0.092) - 0.003, b = Math.max(0.05 - X, -0.01 - y, y - 0.172 + z * z * 9, 0.014 - Math.hypot((y - 0.085) * 0.5, z)); return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - 0.005; } }, 0.0095, T2D); // espóiler con su hueco
    sculpt(b, shape([...arc([[0.045, 0.018, 0.071], [-0.005, 0.085, 0.064], [-0.04, 0.128, 0.03], [-0.04, 0.128, -0.03], [-0.005, 0.085, -0.064], [0.045, 0.018, -0.071]], 0.0125)], 0.01), 0.013, DARK); // correa del empeine
    sculpt(b, shape([...arc([[-0.078, 0.0, 0.064], [-0.092, 0.07, 0.056], [-0.1, 0.098, 0.022], [-0.1, 0.098, -0.022], [-0.092, 0.07, -0.056], [-0.078, 0.0, -0.064]], 0.0115)], 0.01), 0.013, DARK); // correa de la puntera
    sculpt(b, shape([box([0.006, 0.066, 0.079 * s], [0.017, 0.011, 0.006], 0.005, [0, 0, -0.95])], 0.004), 0.0085, GREY); b.pop(); // hebilla
  }
  return b.build();
}
function sled() { // origen: suelo, bajo el asiento
  const b = new GeoB();
  for (const s of [1, -1]) {
    const x = s * 0.21; let p = null;
    for (let i = 0; i <= 12; i++) { const t = i / 12, a = smooth(0.62, 1, t) * 2.1, z = t < 0.62 ? lerp(-0.55, 0.42, t / 0.62) : 0.42 + Math.sin(a) * 0.2, y = t < 0.62 ? 0.02 : 0.02 + (1 - Math.cos(a)) * 0.2; if (p) { b.bar(p, [x, y, z], 0.016, STEEL, 6); b.bar([p[0], p[1] + 0.022, p[2]], [x, y + 0.022, z], 0.02, WOOD, 6); } p = [x, y, z]; }
    for (const z of [-0.42, 0.0, 0.36]) b.bar([x, 0.03, z], [x * 0.9, 0.24, z], 0.018, WOOD, 6);
    b.bar([x * 0.92, 0.25, -0.56], [x * 0.92, 0.25, 0.5], 0.018, WOOD, 6);
    b.bar([x, 0.31, 0.6], [x * 0.96, 0.43, 0.53], 0.017, WOOD, 6); // la punta del patín sube hasta el travesaño
  }
  for (const z of [-0.42, 0.0, 0.36]) b.box(0.42, 0.03, 0.05, 0, 0.235, z, WOOD);
  for (let i = 0; i < 6; i++) b.box(0.058, 0.02, 1.06, (i - 2.5) * 0.068, 0.272, -0.03, i === 0 || i === 5 ? T2 : T1);
  b.bar([-0.215, 0.43, 0.53], [0.215, 0.43, 0.53], 0.015, WOOD, 6);
  return b.build();
}
/** Rienda del trineo: un metro hacia −y; se estira hasta la mano. */
function rienda() { const b = new GeoB(); b.bar([0, 0, 0], [0, -1, 0], 0.0065, rgb(0x8f2f2a), 5); return b.build(); }
export const RIENDA = [0.075, 0.43, 0.53];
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
  const b = new GeoB(), R = 0.3, r = 0.060, N = 44, M = 10, col = (j, i) => RUB, TACO = rgb(0x202226);
  const k = b.p.length / 3;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) { const a = (j / N) * TAU, c = (i / M) * TAU, q = 1, rr = R + Math.cos(c) * r * q; b.vert(Math.sin(c) * r, Math.sin(a) * rr, Math.cos(a) * rr, Math.sin(c), Math.sin(a) * Math.cos(c), Math.cos(a) * Math.cos(c), col()); }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = k + j * (M + 1) + i, c = a + M + 1; b.i.push(a, a + 1, c, a + 1, c + 1, c); }
  // Tacos: dos filas en el centro y otras dos en los hombros, al tresbolillo
  for (const [c, w, l, n, o] of [[0.27, 0.026, 0.020, 27, 0], [-0.27, 0.026, 0.020, 27, 0.5], [0.86, 0.022, 0.026, 27, 0.5], [-0.86, 0.022, 0.026, 27, 0]]) for (let k = 0; k < n; k++) { const a = ((k + o) / n) * TAU, q = R + Math.cos(c) * r; b.push(Math.sin(c) * r, Math.sin(a) * q, Math.cos(a) * q, 0, Math.PI / 2 - a, -c); b.box(w, 0.016, l, 0, 0.003, 0, TACO, { taper: 0.8 }); b.pop(); }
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
/**
 * Carrocería por secciones: z y medio perfil de arriba abajo en cada una; col(i, j) = color del panel. La superficie pasa suave de una
 * sección a otra y los cantos del perfil van redondeados (r = cuánto se come cada arista). Devuelve F(t, v) → punto y normal, para pegar piezas encima.
 */
function loft(b, Z, col, { caps = true, nz = 4, r = 0.26 } = {}) {
  const S = Z.length, J = Z[0].length - 2, cr = (a, p, q, d, t) => 0.5 * (2 * p + (q - a) * t + (2 * a - 5 * p + 4 * q - d) * t * t + (3 * p - a - 3 * q + d) * t * t * t), mix = (a, c, t) => [lerp(a[0], c[0], t), lerp(a[1], c[1], t)];
  const P = (t, v) => {
    const i = clamp(Math.floor(t), 0, S - 2), f = t - i, A = Z[Math.max(0, i - 1)], B = Z[i], C = Z[i + 1], D = Z[Math.min(S - 1, i + 2)], at = (k) => [cr(A[k + 1][0], B[k + 1][0], C[k + 1][0], D[k + 1][0], f), cr(A[k + 1][1], B[k + 1][1], C[k + 1][1], D[k + 1][1], f)];
    const j = clamp(Math.floor(v), 0, J - 1), w = v - j, corner = (k, s) => { const p = at(k), q = k > 0 ? at(k - 1) : [-at(1)[0], at(1)[1]], n = k < J ? at(k + 1) : [-at(J - 1)[0], at(J - 1)[1]]; if (k === J && Math.abs(p[0]) > 1e-4) return p; const a = mix(p, q, r), c = mix(p, n, r); return mix(mix(a, p, s), mix(p, c, s), s); };
    const e = w < 0.25 ? corner(j, 0.5 + w * 2) : w > 0.75 ? corner(j + 1, (w - 0.75) * 2) : mix(corner(j, 1), corner(j + 1, 0), (w - 0.25) * 2); return [e[0], e[1], cr(A[0], B[0], C[0], D[0], f)];
  };
  const F = (t, v) => {
    const h = 0.02, a = P(Math.min(S - 1, t + h), v), c = P(Math.max(0, t - h), v), d = P(t, Math.min(J, v + h)), e = P(t, Math.max(0, v - h)), u = [a[0] - c[0], a[1] - c[1], a[2] - c[2]], w = [d[0] - e[0], d[1] - e[1], d[2] - e[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return { p: P(t, v), n: n.map((q) => q / l) };
  };
  const V = [0, 0.09, 0.18, 0.25, 0.75, 0.82, 0.91, 1];
  for (let i = 0; i + 1 < S; i++) for (let j = 0; j < J; j++) { const c = col(i, j), [k, em] = Array.isArray(c[0]) ? c : [c, 0]; patch(b, F, (x, y) => [i + x, j + V[Math.round(y * 7)]], 0, k, em, nz, 7); }
  if (caps) for (const t of [0, S - 1]) { const f = t ? 1 : -1, z = P(t, 0)[2], q = []; for (let j = 0; j < J; j++) for (let k = 0; k < 7; k++) q.push(P(t, j + V[k])); q.push(P(t, J)); const c = col(t ? S - 2 : 0, 1), k = Array.isArray(c[0]) ? c[0] : c, o = [0, (q[0][1] + q[q.length - 1][1]) / 2, z]; for (let i = 0; i + 1 < q.length; i++) { const a = q[i], d = q[i + 1], m = (p) => [-p[0], p[1], p[2]]; f > 0 ? (b.tri(o, d, a, k), b.tri(o, m(a), m(d), k)) : (b.tri(o, a, d, k), b.tri(o, m(d), m(a), k)); } }
  return F;
}
/** Pieza pegada a los dos costados de una carrocería: fn(x, y) → [t, v] con x, y en 0..1; off = cuánto sobresale. */
function patch(b, F, fn, off, col, em = 0, nx = 4, ny = 4) {
  for (const s of [1, -1]) {
    const o = b.p.length / 3; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const { p, n } = F(...fn(i / nx, j / ny)); b.vert(s * (p[0] + n[0] * off), p[1] + n[1] * off, p[2] + n[2] * off, s * n[0], n[1], n[2], col, em); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const A = o + i * (ny + 1) + j, B = A + 1, D = A + ny + 1, C = D + 1; s > 0 ? b.i.push(C, B, A, C, A, D) : b.i.push(B, C, D, B, D, A); }
  }
}
const cuatro = (a, c, d, e) => (x, y) => [lerp(lerp(a[0], c[0], x), lerp(e[0], d[0], x), y), lerp(lerp(a[1], c[1], x), lerp(e[1], d[1], x), y)]; // cuadrilátero en coordenadas de la carrocería
/** Lámina curva con las dos caras: fn(u, h) → punto; la de delante mira a +z. */
function sheet(b, fn, [u0, u1], [h0, h1], front, back, nu, nh) {
  for (const s of [1, -1]) {
    const o = b.p.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nh; j++) { const u = lerp(u0, u1, i / nu), h = lerp(h0, h1, j / nh), p = fn(u, h), a = fn(u + 0.02, h), c = fn(u - 0.02, h), d = fn(u, h + 0.02), e = fn(u, h - 0.02), x = [a[0] - c[0], a[1] - c[1], a[2] - c[2]], y = [d[0] - e[0], d[1] - e[1], d[2] - e[2]]; b.vert(p[0], p[1], p[2] - (s < 0 ? 0.004 : 0), s * (x[1] * y[2] - x[2] * y[1]), s * (x[2] * y[0] - x[0] * y[2]), s * (x[0] * y[1] - x[1] * y[0]), s > 0 ? front : back); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nh; j++) { const A = o + i * (nh + 1) + j, B = A + nh + 1, C = B + 1, D = A + 1; s > 0 ? b.i.push(A, B, C, A, C, D) : b.i.push(A, C, B, A, D, C); }
  }
}
function moto() { // origen: suelo bajo el centro
  const b = new GeoB(), LAMP = [[0.92, 0.90, 0.82], 0.75], TAIL = [1, 0.05, 0.03], VENT = rgb(0x0d0e10), GLASS = rgb(0x24333f), T1D = [-0.62, 0, 0];
  // Capó: lomo, bisel con faros, panel lateral de color, quilla oscura
  const H = loft(b, [
    [0.06, [0, 0.80], [0.10, 0.79], [0.17, 0.71], [0.20, 0.55], [0.15, 0.36], [0, 0.35]],
    [0.30, [0, 0.86], [0.14, 0.845], [0.27, 0.74], [0.335, 0.57], [0.22, 0.31], [0, 0.30]],
    [0.56, [0, 0.80], [0.15, 0.785], [0.30, 0.68], [0.36, 0.535], [0.23, 0.28], [0, 0.27]],
    [0.80, [0, 0.715], [0.135, 0.70], [0.27, 0.605], [0.315, 0.49], [0.20, 0.285], [0, 0.275]],
    [1.00, [0, 0.61], [0.10, 0.60], [0.205, 0.53], [0.235, 0.45], [0.15, 0.31], [0, 0.30]],
    [1.14, [0, 0.515], [0.05, 0.51], [0.10, 0.475], [0.115, 0.43], [0.07, 0.35], [0, 0.345]],
  ], (i, j) => (j === 0 ? (i > 0 && i < 4 ? T1 : DARK) : j === 1 ? (i > 2 ? DARK : T1) : j === 2 ? (i === 1 ? T2 : i === 2 ? T2 : i === 3 ? T1 : i === 0 ? DARK : T1D) : DARK));
  // Faros rasgados con su cerco, tomas de aire, vivos de color y junta de los paneles
  patch(b, H, cuatro([3.06, 1.20], [4.20, 1.34], [3.98, 2.02], [3.02, 1.98]), 0.004, DARK); patch(b, H, cuatro([3.16, 1.30], [4.04, 1.42], [3.86, 1.90], [3.12, 1.86]), 0.008, LAMP[0], LAMP[1]);
  for (let k = 0; k < 4; k++) patch(b, H, cuatro([1.42 + k * 0.05, 2.20 + k * 0.17], [2.10 + k * 0.03, 2.22 + k * 0.17], [2.06 + k * 0.03, 2.30 + k * 0.17], [1.46 + k * 0.05, 2.29 + k * 0.17]), 0.005, VENT, 0, 4, 2);
  patch(b, H, cuatro([1.0, 0.52], [3.4, 0.30], [3.4, 0.62], [1.0, 0.88]), 0.003, T2, 0, 10, 3); patch(b, H, cuatro([0.1, 1.94], [4.9, 1.97], [4.9, 2.04], [0.1, 2.05]), 0.003, DARK, 0, 20, 1); patch(b, H, cuatro([2.55, 2.30], [3.75, 2.24], [3.55, 2.72], [2.35, 2.86]), 0.003, WHITE, 0, 6, 3);
  for (const s of [1, -1]) {
    // Trapecios, amortiguador y estribo con su puntera
    b.bar([s * 0.18, 0.36, 0.50], [s * 0.42, 0.31, 0.60], 0.013, STEEL, 6); b.bar([s * 0.17, 0.35, 0.80], [s * 0.42, 0.30, 0.64], 0.013, STEEL, 6); b.bar([s * 0.22, 0.47, 0.66], [s * 0.42, 0.40, 0.62], 0.012, STEEL, 6);
    b.bar([s * 0.22, 0.60, 0.70], [s * 0.385, 0.36, 0.63], 0.011, STEEL, 6); b.bar([s * 0.24, 0.57, 0.695], [s * 0.355, 0.405, 0.64], 0.028, T2, 8);
    b.box(0.15, 0.022, 0.98, s * 0.265, 0.275, -0.18, DARK); for (let k = 0; k < 8; k++) b.box(0.13, 0.012, 0.03, s * 0.265, 0.290, -0.60 + k * 0.115, GREY); b.box(0.15, 0.022, 0.24, s * 0.265, 0.345, 0.37, DARK, { rx: -0.62 }); b.bar([s * 0.335, 0.285, -0.66], [s * 0.335, 0.285, 0.30], 0.012, T1, 6);
    // Túnel y panel trasero
    b.quad(...(s > 0 ? [[0.175, 0.29, 0.12], [0.175, 0.29, -1.0], [0.15, 0.56, -1.02], [0.15, 0.56, 0.12]] : [[-0.175, 0.29, -1.0], [-0.175, 0.29, 0.12], [-0.15, 0.56, 0.12], [-0.15, 0.56, -1.02]]), T1);
    b.quad(...(s > 0 ? [[0.178, 0.36, -0.30], [0.171, 0.36, -0.98], [0.160, 0.47, -0.99], [0.167, 0.47, -0.18]] : [[-0.171, 0.36, -0.98], [-0.178, 0.36, -0.30], [-0.167, 0.47, -0.18], [-0.160, 0.47, -0.99]]).map(([x, y, z]) => [x + s * 0.004, y, z]), T2);
    b.box(0.022, 0.05, 1.18, s * 0.13, 0.105, -0.36, T2); for (const [z, y, r] of [[-0.92, 0.17, 0.105], [-0.52, 0.10, 0.06], [-0.16, 0.10, 0.06], [0.16, 0.12, 0.07]]) b.cyl(r, r, 0.03, 12, s * 0.15 + (s > 0 ? 0 : 0.03), y, z, GREY, { rz: -1.5708 });
  }
  b.quad([0.15, 0.56, 0.12], [0.15, 0.56, -1.02], [-0.15, 0.56, -1.02], [-0.15, 0.56, 0.12], T1);
  // Faldón de goma con nervios, vivo de color, matrícula y dos reflectantes
  const GOMA = rgb(0x2a2d32), FL = (u, h) => [u * lerp(0.15, 0.168, h), lerp(0.565, 0.15, h), -1.022 - 0.20 * Math.max(0, h) ** 1.25 - 0.012 * (1 - u * u)], tira = (u0, u1, h0, h1, c, o = 0.004) => sheet(b, (u, h) => { const p = FL(u, h); return [p[0], p[1] - o * 0.4, p[2] - o]; }, [u0, u1], [h0, h1], c, c, 3, 5);
  sheet(b, FL, [-1, 1], [0, 1], GOMA, GOMA, 6, 8); tira(-1, 1, 0.0, 0.09, T2); for (const u of [-0.62, -0.31, 0, 0.31, 0.62]) tira(u - 0.045, u + 0.045, 0.52, 0.96, DARK, 0.006); tira(-0.95, -0.66, 0.20, 0.34, TAIL); tira(0.66, 0.95, 0.20, 0.34, TAIL); tira(-0.50, 0.50, 0.16, 0.42, WHITE, 0.005); tira(-0.40, 0.40, 0.25, 0.33, DARK, 0.007);
  // Asiento: lomo mullido con vivo de color
  loft(b, [
    [-1.00, [0, 0.775], [0.09, 0.77], [0.135, 0.71], [0.145, 0.56]], [-0.86, [0, 0.835], [0.10, 0.825], [0.155, 0.75], [0.155, 0.56]], [-0.52, [0, 0.80], [0.105, 0.79], [0.165, 0.72], [0.16, 0.56]],
    [-0.20, [0, 0.775], [0.095, 0.765], [0.15, 0.70], [0.15, 0.56]], [0.10, [0, 0.79], [0.07, 0.785], [0.12, 0.72], [0.15, 0.56]],
  ], (i, j) => (j === 2 ? (i < 2 ? T2 : DARK) : i === 1 && j === 0 ? GREY : DARK));
  // Parabrisas curvo, cuadro de mandos y asidero trasero
  const W = (u, h) => { const q = u * u, k = Math.sin(h * Math.PI) * 0.018; return [u * lerp(0.232, 0.165, h * h), lerp(0.79 - q * 0.05, 1.12 - q * 0.05 - q * q * 0.03, h), lerp(0.50 - q * 0.19, 0.27 - q * 0.12, h) + k]; };
  sheet(b, W, [-0.80, 0.80], [0.0, 0.86], GLASS, DARK, 12, 5); sheet(b, W, [-1, -0.80], [0, 1], T1, DARK, 3, 5); sheet(b, W, [0.80, 1], [0, 1], T1, DARK, 3, 5); sheet(b, W, [-0.80, 0.80], [0.86, 1], T1, DARK, 12, 1);
  b.box(0.15, 0.08, 0.03, 0, 0.885, 0.215, DARK, { rx: -0.6 }); b.box(0.12, 0.055, 0.008, 0, 0.893, 0.197, [0.10, 0.45, 0.62], { rx: -0.6, em: 0.35 });
  b.bar([0, 0.76, 0.32], [0, 0.98, 0.26], 0.026, DARK, 8); b.box(0.24, 0.035, 0.02, 0, 0.70, -1.008, TAIL, { em: 1.2 });
  b.tube([[0.15, 0.60, -0.92], [0.17, 0.66, -1.06], [0.10, 0.68, -1.13], [-0.10, 0.68, -1.13], [-0.17, 0.66, -1.06], [-0.15, 0.60, -0.92]], 0.013, 6, GREY); b.tube([[0.12, 0.40, 1.02], [0.13, 0.45, 1.16], [0.06, 0.50, 1.22], [-0.06, 0.50, 1.22], [-0.13, 0.45, 1.16], [-0.12, 0.40, 1.02]], 0.014, 6, STEEL);
  // Oruga con tacos
  const F = [0.36, 0.30, 0.13], E = [-0.94, 0.185, 0.155], O = []; // [z, y, radio] del piñón delantero y de la rueda trasera
  for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 - (k / 8) * Math.PI; O.push([E[0] + Math.cos(a) * E[2], E[1] + Math.sin(a) * E[2]]); }
  for (let k = 0; k <= 7; k++) { const a = Math.PI / 2 - (k / 7) * Math.PI * 0.86; O.push([F[0] + Math.cos(a) * F[2], F[1] + Math.sin(a) * F[2]]); }
  O.push([0.20, 0.03]); const at = [], N = O.length; let L = 0; for (let k = 0; k < N; k++) { const a = O[k], c = O[(k + 1) % N], l = Math.hypot(c[0] - a[0], c[1] - a[1]); at.push([L, a, c, l]); L += l; }
  for (const [, a, c] of at) { b.quad([0.15, a[1], a[0]], [-0.15, a[1], a[0]], [-0.15, c[1], c[0]], [0.15, c[1], c[0]], RUB); b.quad([-0.15, a[1], a[0]], [0.15, a[1], a[0]], [0.15, c[1], c[0]], [-0.15, c[1], c[0]], RUB); }
  const nl = Math.round(L / 0.088); for (let k = 0; k < nl; k++) { const d = ((k + 0.5) / nl) * L, q = at.find((x) => d >= x[0] && d < x[0] + x[3]); if (!q) continue; const t = (d - q[0]) / q[3], z = lerp(q[1][0], q[2][0], t), y = lerp(q[1][1], q[2][1], t), an = Math.atan2(q[2][1] - q[1][1], q[2][0] - q[1][0]); b.box(0.305, 0.05, 0.02, 0, y, z, RUB, { rx: -an }); }
  return b.build();
}
function motoBar() { const b = new GeoB(); b.bar([-0.36, 0.02, -0.04], [-0.14, 0, 0], 0.014, DARK, 7); b.bar([0.36, 0.02, -0.04], [0.14, 0, 0], 0.014, DARK, 7); b.bar([-0.15, 0, 0], [0.15, 0, 0], 0.02, GREY, 7); b.box(0.12, 0.05, 0.08, 0, 0.02, 0.02, DARK); return b.build(); }
function motoSki() { // origen: eje de dirección
  const b = new GeoB();
  plank(b, -0.42, 0.56, reparto(0.02, 1, 14, 0.12, 6), (t) => (t > 0.88 ? lerp(0.15, 0.07, (t - 0.88) / 0.12) : 0.15), (t) => -0.3 + 0.2 * Math.pow(smooth(0.68, 1, t), 1.5) + 0.03 * smooth(0.1, 0, t), 0.022, (t) => (t > 0.55 && t < 0.62 ? DARK : t > 0.8 ? T1 : T2), DARK);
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
function flame() { // núcleo azulado, envoltura naranja y resplandor en la tobera
  const b = new GeoB(), perfil = (r, L) => Array.from({ length: 11 }, (_, i) => { const y = i / 10; return [Math.max(0.0015, r * (1 + 0.45 * Math.sin(Math.min(1, y * 2.6) * Math.PI)) * Math.pow(1 - y, 0.75)), y * L]; });
  b.lathe(perfil(0.05, 1), 14, [0.62, 0.8, 1.5], { em: 5 }); b.lathe(perfil(0.078, 1.5), 14, [1.5, 0.5, 0.12], { em: 2.4, sn: 1 }); b.ball(0.17, 0, 0.03, 0, [1.4, 0.75, 0.35], { em: 1.1, sn: 2, seg: 14 });
  return b.build();
}

/** Vela con cajones y suspentes. Origen: mosquetones del arnés; la vela queda a `up` metros.
 *  aMat lleva aquí la posición en la vela (u a lo ancho, c de borde de ataque a fuga, +2 en el intradós); los dibujos y costuras los pone el material. */
function canopy(span, chord, up, arc, cells) {
  const b = new GeoB(), R = up, half = span / 2, P = (u, c, side) => {
    // u −1..1 a lo ancho; c 0 borde de ataque .. 1 borde de fuga; side 1 extradós, −1 intradós
    const a = u * arc, w = chord * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(u), 2.6) * 0.88)), x = Math.sin(a) * (half / Math.sin(arc)), y = R - (1 - Math.cos(a)) * (half / Math.sin(arc)) * 0.92;
    const th = 0.17 * w * Math.sqrt(c) * (1 - c) * 2.3 + 0.012 * chord * (1 - c), bump = side > 0 ? 1 : 0.3;
    return { x, y, z: chord * 0.32 - c * w - (1 - w / chord) * chord * 0.18, th: th * bump * side, nx: Math.sin(a), ny: Math.cos(a) };
  };
  const C = 12, sub = 4, U = cells * sub, CW = span / cells;
  for (const side of [1, -1]) {
    const o = b.p.length / 3;
    for (let i = 0; i <= U; i++) for (let j = 0; j <= C; j++) {
      const u = (i / U) * 2 - 1, c = Math.pow(j / C, 1.6), q = P(u, c, side), q2 = P(u, Math.min(1, c + 0.02), side), q1 = P(u, Math.max(0, c - 0.02), side), k = ((i / sub) % 1) * 2 - 1, puff = (1 - k * k) * CW * 0.13 * side * Math.min(1, c * 7 + 0.35) * (1 - c * 0.75), d = q.th + puff, sl = ((q2.th - q1.th) * side) / Math.max(1e-4, q1.z - q2.z);
      b.vert(q.x + q.nx * d, q.y + q.ny * d, q.z, q.nx * side, q.ny * side, sl, [cells / 100, 0, 0], u, c + (side < 0 ? 2 : 0));
    }
    for (let i = 0; i < U; i++) for (let j = 0; j < C; j++) { const a = o + i * (C + 1) + j, c = a + C + 1; side > 0 ? b.i.push(a, a + 1, c, c, a + 1, c + 1) : b.i.push(a, c, a + 1, a + 1, c, c + 1); }
  }
  // Suspentes en cascada: de cada banda salen cuatro líneas por fila y cada una se abre en tres
  const L = { em: 9, cap: false };
  for (const s of [1, -1]) {
    const hx = s * 0.2;
    for (const [r, c] of [[0, 0.09], [1, 0.36], [2, 0.64]]) for (const g of [0.16, 0.42, 0.67, 0.88]) {
      const col = r === 0 ? [0.34, 0.05, 0.04] : r === 1 ? [0.05, 0.10, 0.22] : [0.10, 0.10, 0.11], q = P(g * s, c, -1), z0 = 0.05 - r * 0.05, m = [lerp(hx, q.x, 0.66), lerp(0.36, q.y + q.th, 0.66), lerp(z0, q.z, 0.66)]; b.bar([hx, 0.36, z0], m, 0.0036, col, 3, L);
      for (const e of [-0.085, 0, 0.085]) { const t = P((g + e) * s, c, -1); b.bar(m, [t.x, t.y + t.th * 0.8, t.z], 0.0026, col, 3, L); }
    }
    b.bar([hx, -0.02, 0], [hx, 0.36, 0.05], 0.013, DARK, 4, { em: 9 }); b.bar([hx, -0.02, 0], [hx, 0.36, -0.05], 0.013, DARK, 4, { em: 9 });
    for (const u of [0.35, 0.6, 0.85]) { const q = P(u * s, 0.985, -1), t = [s * 0.27, 0.46, -0.1], m = [lerp(t[0], q.x, 0.6), lerp(t[1], q.y, 0.6), lerp(t[2], q.z, 0.6)]; b.bar(t, m, 0.0032, RED, 3, L); for (const e of [-0.1, 0.06]) { const w = P((u + e) * s, 0.985, -1); b.bar(m, [w.x, w.y, w.z], 0.0025, RED, 3, L); } } // frenos
  }
  return b.build();
}
function harness() { const b = new GeoB(); sculpt(b, shape([box([0, -0.13, -0.02], [0.18, 0.045, 0.2], 0.04), box([0, 0.12, -0.2], [0.17, 0.22, 0.05], 0.045, [-0.15, 0, 0])], 0.06), 0.03, T2); return b.build(); }

export function registerGear(R) {
  R.add('ski', ski(), { max: 120 }).add('ski1', ski(true), { max: 120 }).add('board1', board(true)).add('pole', pole(), { max: 120 }).add('pole1', pole(1), { max: 120 }).add('pole2', pole(2), { max: 120 }).add('board', board()).add('sled', sled()).add('rienda', rienda()).add('bike', bike()).add('fork', fork()).add('wheel', wheel(), { max: 120 }).add('crank', crank())
    .add('moto', moto()).add('motoBar', motoBar()).add('motoSki', motoSki(), { max: 120 }).add('jet', jet()).add('flame', flame(), { kind: 'glow', max: 120 })
    .add('para', canopy(8.6, 2.05, 5.6, 0.86, 34), { kind: 'cloth' }).add('speed', canopy(5.6, 1.75, 4.1, 0.72, 22), { kind: 'cloth' }).add('harness', harness());
  // Versiones para media distancia y para lejos (y para las sombras). Las velas van siempre enteras: son grandes y sus costuras dependen de cada vértice.
  R.niveles('ski', 'ski1', 0.09); R.niveles('board', 'board1', 0.10); R.niveles('pole', 'pole1', 'pole2'); R.niveles('sled', 0.03, 0.09); R.niveles('bike', 0.03, 0.09); R.niveles('fork', 0.03, 0.09); R.niveles('wheel', 0.04, 0.12); R.niveles('moto', 0.045, 0.11); R.niveles('motoSki', 'motoSki', 0.10); R.niveles('jet', 0.03, 0.09); R.niveles('harness', 0.04, 0.10);
}
void THREE;
