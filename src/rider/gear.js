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
  const b = new GeoB(), P = (a, c, r, col = T1) => b.bar(a, c, r, col, 8);
  const bb = [0, 0.34, 0.02], seat = [0, 0.83, -0.24], hd = [0, 0.84, 0.36], hl = [0, 0.68, 0.42], rr = [0, 0.36, -0.5];
  P(bb, seat, 0.02); P(seat, hd, 0.019); P(bb, hl, 0.024); P(hd, hl, 0.027);
  for (const s of [1, -1]) { P([s * 0.03, 0.34, -0.02], [s * 0.075, rr[1], rr[2]], 0.012); P([s * 0.02, 0.76, -0.22], [s * 0.075, rr[1], rr[2]], 0.011); }
  P(seat, [0, 0.95, -0.275], 0.014, STEEL); b.box(0.13, 0.05, 0.27, 0, 0.975, -0.28, DARK, { taper: 0.6 });
  return b.build();
}
function fork() { // origen: tubo de dirección
  const b = new GeoB(), P = (a, c, r, col = T2) => b.bar(a, c, r, col, 8);
  P([0, 0.14, -0.05], [0, -0.13, 0.05], 0.018, STEEL); b.box(0.22, 0.045, 0.06, 0, -0.15, 0.055, DARK);
  for (const s of [1, -1]) P([s * 0.09, -0.14, 0.055], [s * 0.09, AX[1] - HEAD[1], AX[2] - HEAD[2]], 0.017);
  P([-0.36, 0.19, -0.05], [0.36, 0.19, -0.05], 0.012, DARK); for (const s of [1, -1]) P([s * 0.25, 0.19, -0.05], [s * 0.37, 0.19, -0.055], 0.019, RUB);
  return b.build();
}
function wheel() {
  const b = new GeoB(), R = 0.3, r = 0.062, N = 26, M = 9, col = (j, i) => RUB;
  const k = b.p.length / 3;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) { const a = (j / N) * TAU, c = (i / M) * TAU, q = 1 + (j & 1 ? 0.05 : 0), rr = R + Math.cos(c) * r * q; b.vert(Math.sin(c) * r, Math.sin(a) * rr, Math.cos(a) * rr, Math.sin(c), Math.sin(a) * Math.cos(c), Math.cos(a) * Math.cos(c), col()); }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = k + j * (M + 1) + i, c = a + M + 1; b.i.push(a, a + 1, c, a + 1, c + 1, c); }
  b.push(0, 0, 0, 0, 0, Math.PI / 2); b.cyl(0.255, 0.255, 0.03, 24, 0, -0.015, 0, T2, { cap: false }); b.cyl(0.035, 0.035, 0.11, 8, 0, -0.055, 0, STEEL); b.pop();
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
function moto() { // origen: suelo bajo el centro
  const b = new GeoB(), two = (f) => [f(1), f(-1)], h = 0.035;
  sculpt(b, shape([box([0, 0.36, 0.0], [0.2, 0.12, 0.9], 0.09), box([0, 0.55, 0.52], [0.26, 0.15, 0.42], 0.12, [0.25, 0, 0]), ell([0, 0.62, 0.72], [0.2, 0.12, 0.34])], 0.12), h, T1);
  sculpt(b, shape([box([0, 0.6, -0.42], [0.14, 0.1, 0.55], 0.07, [-0.05, 0, 0]), ell([0, 0.68, -0.08], [0.13, 0.08, 0.2])], 0.08), h, DARK);
  sculpt(b, shape([...two((s) => box([s * 0.2, 0.56, 0.7], [0.05, 0.04, 0.26], 0.03, [0.2, s * 0.25, 0]))], 0.02), h, T2);
  sculpt(b, shape([box([0, 0.2, -0.38], [0.19, 0.14, 0.72], 0.13)], 0.02, { warp: (x, y, z) => 0.012 * Math.sin(z * 70) }), h, RUB);
  b.quad([-0.17, 0.72, 0.66], [0.17, 0.72, 0.66], [0.13, 1.0, 0.46], [-0.13, 1.0, 0.46], rgb(0x2a3a48)); b.quad([0.17, 0.72, 0.66], [-0.17, 0.72, 0.66], [-0.13, 1.0, 0.46], [0.13, 1.0, 0.46], rgb(0x2a3a48));
  for (const s of [1, -1]) { b.box(0.13, 0.03, 0.72, s * 0.27, 0.27, 0.1, DARK); b.box(0.1, 0.05, 0.05, s * 0.09, 0.62, 1.035, [1, 0.95, 0.8], { em: 1.4 }); b.box(0.1, 0.04, 0.03, s * 0.07, 0.62, -0.98, [1, 0.05, 0.03], { em: 1.1 }); }
  b.box(0.4, 0.03, 0.12, 0, 0.5, -1.0, DARK); b.bar([0, 0.72, 0.34], [0, 0.98, 0.26], 0.03, DARK, 8);
  return b.build();
}
function motoBar() { const b = new GeoB(); b.bar([-0.36, 0.02, -0.04], [-0.14, 0, 0], 0.014, DARK, 7); b.bar([0.36, 0.02, -0.04], [0.14, 0, 0], 0.014, DARK, 7); b.bar([-0.15, 0, 0], [0.15, 0, 0], 0.02, GREY, 7); b.box(0.12, 0.05, 0.08, 0, 0.02, 0.02, DARK); return b.build(); }
function motoSki() { // origen: eje de dirección
  const b = new GeoB();
  plank(b, -0.42, 0.52, 14, (t) => (t > 0.85 ? 0.1 : 0.14), (t) => -0.3 + 0.2 * Math.pow(smooth(0.7, 1, t), 1.5), 0.03, () => T2, DARK);
  b.bar([0, 0.05, 0], [0, -0.27, 0.02], 0.022, STEEL, 7); b.bar([0, -0.02, 0], [0, 0.1, -0.08], 0.03, RED, 7); b.bar([0, -0.13, 0.36], [0, -0.02, 0.5], 0.01, DARK, 5);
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
