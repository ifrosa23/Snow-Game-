// Pisanieves: de día aparcadas junto a las estaciones o repasando el borde de una pista; al anochecer salen con los faros puestos.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { GeoB, rgb } from '../gfx/geo.js';
import { SHADOW_LAYER, SHADOW_FAR } from '../gfx/shadows.js';
import { P } from '../gfx/particles.js';
import { luces } from './luces.js';
import { Track, clamp, lerp, smooth, damp, wrapPi, TAU } from '../core/util.js';

const NAR = rgb(0xf26a0a), NARO = rgb(0xb84a05), GRA = rgb(0x2a2f36), NEG = rgb(0x14161a), GOM = rgb(0x1b1c1f), ACE = rgb(0x9aa4ad), ALU = rgb(0xb9c0c6), BLA = rgb(0xeef1f3), NIE = [0.60, 0.62, 0.66], LUZ = [1, 0.95, 0.86], ROJ = [1, 0.03, 0.02], AMB = [1, 0.36, 0.02];
// Acabados (unidades) y piezas con movimiento (decenas) de cada vértice.
export const PINT = 0, GOMA = 1, METAL = 2, VIDRIO = 3, FARO = 4, NIEVE = 5, ROTULO = 6, DENTRO = 7, GIRO = 8;
export const ORI = 10, ORD = 20, RUI = 30, RUD = 40, PALA = 50, FRESA = 60, ROTOR = 70, ROLLO = 90, HELICE = 100, COLA = 110;
const NO = 48, RU = [[0.62, -1.98, 0.35], [0.37, -1.36, 0.32], [0.37, -0.46, 0.32], [0.37, 0.44, 0.32], [0.37, 1.34, 0.32], [0.64, 2.02, 0.33]], EJE = [0.40, -3.36];

/** Contorno de la oruga: cinta tensa alrededor de sus ruedas en NO puntos a igual distancia (altura, z y normal). Avanza hacia atrás por el suelo. */
const CONT = (() => {
  const A = [], S = [0]; for (let i = 0; i < 900; i++) { const a = (i / 900) * TAU, ny = -Math.cos(a), nz = -Math.sin(a); let m = -9, q = null; for (const [y, z, r] of RU) { const d = y * ny + z * nz + r; if (d > m) { m = d; q = [y + ny * (r + 0.02), z + nz * (r + 0.02), ny, nz]; } } A.push(q); if (i) S.push(S[i - 1] + Math.hypot(q[0] - A[i - 1][0], q[1] - A[i - 1][1])); }
  A.push(A[0]); const L = S[899] + Math.hypot(A[899][0] - A[0][0], A[899][1] - A[0][1]); S.push(L); const O = []; for (let k = 0, i = 0; k < NO; k++) { const s = (k / NO) * L; while (S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i] || 1); O.push(A[i].map((v, c) => lerp(v, A[i + 1][c], t))); }
  return { O, L };
})();

/** Máquina entera, morro hacia +z y suelo en y = 0. hi: con todo el detalle y el cristal aparte (devuelve [cuerpo, cristal]); si no, versión sencilla para lejos. */
function pisanieves(hi) {
  const b = new GeoB(), g = hi ? new GeoB() : b, { O, L } = CONT, dato = (k0, u, v) => { for (let i = k0; i < b.p.length / 3; i++) { b.q[i * 3] = u; b.q[i * 3 + 1] = v; } }, n0 = () => b.p.length / 3;
  g.any = true;
  // Orugas: bandas de goma, traviesas de aluminio que dan la vuelta y ruedas
  for (const s of [1, -1]) {
    b.mat(GOMA); const ns = hi ? 32 : 14; for (const [x0, x1] of hi ? [[0.78, 1.04], [1.27, 1.55], [1.78, 2.04]] : [[0.74, 2.08]]) for (let i = 0; i < ns; i++) { const p = (k, x) => { const q = O[Math.floor((k / ns) * NO) % NO]; return [s * x, q[0], q[1]]; }, a = p(i, x0), c = p(i + 1, x0), d = p(i + 1, x1), e = p(i, x1); if (s > 0) b.quad(a, c, d, e, GOM); else b.quad(e, d, c, a, GOM); }
    if (hi) for (let i = 0; i < 36; i++) { const k0 = n0(), w = 0.67, X = s * 1.41, B = 0.052, T = 0.016, H = 0.085; b.mat(METAL + (s > 0 ? ORI : ORD)); // perfil en cuña: ancho de base y canto fino que muerde la nieve
      b.quad([X - w, 0, B], [X + w, 0, B], [X + w * 0.97, H, T], [X - w * 0.97, H, T], ALU).quad([X + w, 0, -B], [X - w, 0, -B], [X - w * 0.97, H, -T], [X + w * 0.97, H, -T], ALU).quad([X - w * 0.97, H, T], [X + w * 0.97, H, T], [X + w * 0.97, H, -T], [X - w * 0.97, H, -T], BLA).quad([X + w, 0, B], [X + w, 0, -B], [X + w * 0.97, H, -T], [X + w * 0.97, H, T], ALU).quad([X - w, 0, -B], [X - w, 0, B], [X - w * 0.97, H, T], [X - w * 0.97, H, -T], ALU); dato(k0, (i / 36) * L, 0); }
    for (const [y, z, r] of RU) { const k0 = n0(), sg = hi ? 14 : 8; b.mat(GOMA + (s > 0 ? RUI : RUD)); for (const x of hi ? [1.155, 1.665] : [1.9]) { b.push(s * x, y, z, 0, 0, (-s * Math.PI) / 2); b.lathe([[r * 0.7, -0.1], [r, -0.08], [r, 0.08], [r * 0.7, 0.1]], sg, GOM); if (x > 1.2) b.mat(PINT + (s > 0 ? RUI : RUD)).lathe([[r * 0.72, 0.085], [r * 0.55, 0.02], [r * 0.24, 0.03], [r * 0.2, 0.10], [0.001, 0.11]], sg, (j, i) => (i === 1 && j % 3 === 0 ? NEG : i > 2 ? ACE : NAR)).mat(GOMA + (s > 0 ? RUI : RUD)); b.pop(); } dato(k0, y, z); }
    b.mat(PINT).box(0.1, 0.2, 3.5, s * 1.41, 0.66, 0, GRA, { sn: 1 });
  }
  // Bastidor, estribos y plataforma trasera
  b.mat(PINT).box(1.44, 0.6, 4.6, 0, 0.74, 0, GRA, { sn: 0.9 }).box(1.36, 0.34, 0.5, 0, 0.74, 2.36, NARO, { taper: 0.86 }).box(2.5, 0.09, 1.45, 0, 1.12, -1.86, GRA, { sn: 1 });
  for (const s of [1, -1]) { b.box(0.62, 0.06, 1.5, s * 1.26, 1.03, 1.12, GRA, { sn: 0.9 }); b.box(0.34, 0.16, 0.5, s * 1.08, 1.24, -1.6, NEG, { sn: 1 }); if (hi) { b.mat(METAL).box(0.42, 0.03, 0.22, s * 2.16, 0.86, 0.9, ACE).bar([s * 1.96, 0.86, 0.82], [s * 1.5, 1.02, 0.82], 0.018, ACE, 4).bar([s * 1.96, 0.86, 0.98], [s * 1.5, 1.02, 0.98], 0.018, ACE, 4).mat(PINT); } }
  // Motor: capó redondeado, rejillas, tubo de escape y barandilla de la plataforma
  b.hull(1.86, 0.98, 1.72, 0, 1.52, -0.62, (ny) => [ny > 0.30 ? NAR : ny > 0.16 ? BLA : ny > -0.6 ? NAR : GRA, 0, 1], { e: 0.32, rows: hi ? 12 : 6, seg: hi ? 24 : 12, nose: 7 });
  if (hi) {
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) b.box(0.02, 0.028, 0.62, s * 0.935, 1.30 + i * 0.052, -0.95, NEG, { rz: -s * 0.5 });
    b.mat(METAL).cyl(0.07, 0.07, 0.95, 10, -0.66, 1.92, -1.14, ACE).cyl(0.092, 0.092, 0.5, 10, -0.66, 2.05, -1.14, ALU).bar([-0.66, 2.84, -1.14], [-0.66, 3.0, -1.24], 0.068, ACE, 10, { cap: false });
    for (const x of [-1.18, 1.18]) b.tube([[x, 1.16, -2.5], [x, 1.62, -2.5], [x, 1.70, -2.42], [x, 1.70, -1.4], [x, 1.62, -1.32], [x, 1.16, -1.32]], 0.022, 5, NEG); b.bar([-1.18, 1.64, -2.5], [1.18, 1.64, -2.5], 0.022, NEG, 5).bar([-1.18, 1.40, -2.5], [1.18, 1.40, -2.5], 0.018, NEG, 5);
    b.mat(PINT).box(0.7, 0.34, 0.5, 0.62, 1.34, -2.12, GRA, { sn: 1 }).mat(METAL).bar([-0.9, 1.22, -2.3], [0.1, 1.34, -2.0], 0.018, rgb(0xb98a52), 5).box(0.26, 0.05, 0.34, 0.22, 1.36, -1.96, rgb(0xd8232a), { ry: 1.2, rx: 0.2 }); // caja y pala de mano
  } else b.mat(METAL).box(0.14, 0.95, 0.14, -0.66, 2.4, -1.14, ACE);
  cabina(b, g, hi); if (!hi) b.mat(PINT);
  // Pala: vertedera curva con aletas, cuchilla, nervios por detrás y brazos con sus cilindros
  { const pf = [[3.38, 0.03], [3.18, 0.20], [3.07, 0.46], [3.08, 0.74], [3.20, 1.00], [3.36, 1.13]], cur = (v) => { const q = v * 5, i = Math.min(4, Math.floor(q)), t = q - i; return [lerp(pf[i][0], pf[i + 1][0], t), lerp(pf[i][1], pf[i + 1][1], t)]; }, F = (dz) => (u, v) => { const x = (u - 0.5) * 5.5, [z, y] = cur(v), a = Math.max(0, Math.abs(x) - 2.2); return [x - Math.sign(x) * a * 0.12, y, z + a * 0.95 + dz]; }, nu = hi ? 10 : 5, nv = hi ? 10 : 3;
    b.mat(METAL + PALA).grid(nu, nv, F(0), (u, v) => (v < 0.12 ? ALU : ACE), { up: [0, 0, 1] }).mat(PINT + PALA).grid(nu, nv, F(-0.05), NAR, { up: [0, 0, -1] });
    b.tube(Array.from({ length: nu + 1 }, (_, i) => { const q = F(-0.025)(i / nu, 1); return [q[0], q[1] + 0.01, q[2]]; }), 0.04, hi ? 6 : 3, NARO, { sn: 1 });
    if (hi) for (const u of [0.0, 1.0]) b.tube([0, 0.25, 0.5, 0.75, 1].map((v) => F(-0.025)(u, v)), 0.032, 5, NARO);
    b.box(3.9, 0.2, 0.16, 0, 0.62, 2.95, GRA); if (hi) for (const x of [-1.9, -1.15, -0.4, 0.4, 1.15, 1.9]) b.box(0.05, 0.80, 0.13, x, 0.60, 2.945, NARO);
    for (const s of [1, -1]) { b.bar([s * 0.52, 0.62, 2.1], [s * 0.62, 0.55, 2.95], 0.085, NARO, hi ? 8 : 4); if (hi) b.mat(METAL + PALA).bar([s * 0.30, 0.98, 2.2], [s * 0.42, 1.0, 2.72], 0.055, NEG, 8).bar([s * 0.42, 1.0, 2.7], [s * 0.54, 1.02, 3.08], 0.028, BLA, 6).mat(PINT + PALA); }
    if (hi) { b.mat(METAL + PALA); for (let i = 0; i < 22; i++) { const q = F(0.012)((i + 0.5) / 22, 0.02); b.box(0.12, 0.09, 0.025, q[0], 0.05, q[2] + 0.01, ALU, { rx: -0.8 }); } }
  }
  // Fresa: carcasa de media caña en dos tramos, tambor dentado, faldón de goma con peine y brazos
  { const [ye, ze] = EJE, ns = hi ? 9 : 4, R = 0.42; b.mat(PINT + FRESA);
    for (const s of [1, -1]) {
      const x0 = s * 0.05, x1 = s * 2.42, P0 = (i, x, r = R) => { const a = -0.35 + (i / ns) * (Math.PI + 0.5); return [x, ye + Math.sin(a) * r, ze + Math.cos(a) * r]; };
      for (let i = 0; i < ns; i++) { const a = P0(i, x0), c = P0(i, x1), d = P0(i + 1, x1), e = P0(i + 1, x0), k = i === ns >> 1 ? BLA : NAR; if (s > 0) b.quad(a, c, d, e, k, 0, 0.9); else b.quad(c, a, e, d, k, 0, 0.9); for (const [x, q] of [[x1, 1], [x0, -1]]) { const o = [x, ye, ze], m = P0(i, x), n = P0(i + 1, x); if (q * s > 0) b.tri(o, n, m, GRA); else b.tri(o, m, n, GRA); } }
      b.bar([s * 0.42, 0.76, -2.2], [s * 0.62, 0.80, ze + 0.1], 0.08, NARO, hi ? 8 : 4);
      if (hi) { b.box(0.08, 0.5, 0.9, x1 + s * 0.06, 0.32, ze - 0.42, NARO, { taper: 0.8 }); for (const x of [0.5, 1.2, 1.9]) b.box(0.06, 0.12, 0.66, s * x, ye + R + 0.02, ze - 0.02, GRA, { sn: 1 }); }
    }
    b.mat(GOMA + FRESA).grid(hi ? 20 : 6, hi ? 5 : 2, (u, v) => [(u - 0.5) * 5.0, 0.34 * Math.pow(1 - v, 1.7) + 0.012 + (v > 0.6 ? 0.012 * Math.sin(u * 190) : 0), ze - 0.34 - v * 0.95], GOM);
    if (hi) { b.mat(METAL + FRESA).bar([0.0, 1.06, -2.3], [0.0, 0.98, -2.8], 0.06, NEG, 8).bar([0, 0.98, -2.78], [0, 0.90, ze + 0.12], 0.03, BLA, 6); const k0 = n0(); b.mat(METAL + ROTOR).cyl(0.2, 0.2, 4.7, 10, 2.35, ye, ze, NEG, { rz: Math.PI / 2 }); for (let i = 0; i < 30; i++) { const a = i * 2.4, x = -2.25 + (i / 29) * 4.5; b.push(x, ye, ze, 0, a).box(0.05, 0.12, 0.07, 0, 0.25, 0, ACE, { taper: 0.6 }).pop(); } dato(k0, ye, ze); }
  }
  // Nieve que rueda delante de la pala
  b.mat(NIEVE + ROLLO).tube(Array.from({ length: hi ? 34 : 8 }, (_, i, n = hi ? 33 : 7) => { const x = (i / n - 0.5) * 5.6, a = Math.max(0, Math.abs(x) - 2.2); return [x, 0.12, 3.52 + a * 0.9]; }), (t) => 0.02 + (0.22 + 0.07 * Math.sin(t * 31) + 0.04 * Math.sin(t * 77)) * Math.pow(Math.sin(Math.PI * clamp(t, 0.02, 0.98)), 0.35), hi ? 8 : 5, NIE);
  // Rótulos: valle en los costados del capó y número en la puerta
  if (hi) for (const s of [1, -1]) for (const [y0, y1, z0, z1, v0, v1] of [[1.50, 1.76, -1.32, -0.02, 0, 0.25], [1.08, 1.32, 0.95, 1.45, 0.25, 0.5]]) { const x = s * (z0 < 0 ? 0.944 : 1.035), k0 = n0(); b.mat(ROTULO); if (s > 0) b.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], NAR); else b.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], NAR); [[0, v1], [1, v1], [1, v0], [0, v0]].forEach(([u, v], i) => { b.q[(k0 + i) * 3] = u; b.q[(k0 + i) * 3 + 1] = v; }); }
  return hi ? [b.build(), g.build()] : [b.build()];
}

/** Lámpara de trabajo: carcasa y lente. */
export function faro(b, x, y, z, ry, rx, r, col, em, hi) { b.push(x, y, z, ry, rx); if (hi) b.mat(GOMA).cyl(r * 0.6, r * 1.12, 0.09, 9, 0, 0, -0.09, NEG, { rx: Math.PI / 2 }).mat(FARO).cyl(r, r * 0.9, 0.014, 9, 0, 0, 0, col, { rx: Math.PI / 2, em }); else b.mat(FARO).quad([-r, -r, 0], [r, -r, 0], [r, r, 0], [-r, r, 0], col, em); b.pop(); }

/** Cabina panorámica: anillos de planta redondeada; los paños acristalados van a g. */
function cabina(b, g, hi) {
  const H = [[1.02, 0.93, 2.20, 0.16], [1.30, 1.02, 2.40, 0.11], [1.95, 1.05, 2.34, 0.10], [2.50, 0.99, 2.08, 0.15], [2.68, 0.94, 1.94, 0.22]], J = 8; // altura, semiancho, frente y trasera
  const pl = ([y, w, f, t]) => [[0, y, f], [w * 0.5, y, f - 0.035], [w * 0.83, y, f - 0.16], [w * 0.95, y, f - 0.34], [w, y, f - 0.60], [w, y, t + 0.52], [w * 0.985, y, t + 0.28], [w * 0.86, y, t + 0.04], [0, y, t]], Q = H.map(pl), at = (i, j) => (j < 0 ? [-Q[i][-j][0], Q[i][-j][1], Q[i][-j][2]] : j > J ? [-Q[i][2 * J - j][0], Q[i][2 * J - j][1], Q[i][2 * J - j][2]] : Q[i][j]);
  const nor = (i, j) => { const a = at(i, j + 1), c = at(i, j - 1), d = at(Math.min(4, i + 1), j), e = at(Math.max(0, i - 1), j), u = a.map((v, k) => v - c[k]), w = d.map((v, k) => v - e[k]), n = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], l = -Math.hypot(...n) || 1; return n.map((v) => v / l); };
  const vid = (i, j) => (i === 1 || i === 2) && j !== 2 && j !== 5 && j !== 6;
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) for (let j = 0; j < J; j++) {
    const v = vid(i, j), B = v ? g : b, o = B.p.length / 3, off = v ? -0.014 : 0; B.mat(v ? VIDRIO : PINT);
    for (const [y, x] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) { const p = at(y, x), n = nor(y, x); B.vert(s * (p[0] + n[0] * off), p[1] + n[1] * off, p[2] + n[2] * off, s * n[0], n[1], n[2], v ? NEG : i === 3 || (i > 0 && j !== 6) ? GRA : i === 0 && j < 7 ? NAR : GRA, v ? 0.5 : 0, 0); }
    if (s > 0) B.i.push(o, o + 2, o + 1, o, o + 3, o + 2); else B.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  // Techo con visera, barra de luces, girofaro y focos de trabajo hacia la fresa
  b.mat(PINT).hull(2.08, 0.25, 2.3, 0, 2.78, 1.13, (ny) => [ny > -0.2 ? NAR : GRA, 0, 1], { e: 0.3, rows: hi ? 10 : 4, seg: hi ? 22 : 8, nose: 7 }).box(1.8, 0.15, 0.2, 0, 2.86, 2.2, NEG, { sn: 1 }).box(1.5, 0.12, 0.14, 0, 2.86, 0.1, NEG, { sn: 1 });
  for (let i = 0; i < 6; i++) faro(b, (i - 2.5) * 0.295, 2.86, 2.32, (i - 2.5) * 0.12, 0.10, 0.082, LUZ, 6, hi); for (const x of [-0.6, -0.2, 0.2, 0.6]) faro(b, x, 2.86, 0.02, Math.PI + x * 0.4, 0.35, 0.07, LUZ, 5, hi);
  for (const s of [1, -1]) { faro(b, s * 0.56, 0.84, 2.62, s * 0.08, 0, 0.09, LUZ, 6, hi); faro(b, s * 0.98, 1.2, -2.6, Math.PI, 0, 0.05, ROJ, 1.6, hi); }
  if (hi) b.mat(GOMA).cyl(0.085, 0.085, 0.05, 10, 0.68, 2.89, 0.72, NEG).mat(GIRO).lathe([[0.075, 2.94], [0.075, 3.05], [0.055, 3.10], [0.001, 3.12]].map(([r, y]) => [r, y]), 10, AMB, { em: 1 }); else b.mat(GIRO).box(0.15, 0.17, 0.15, 0.68, 3.02, 0.72, AMB, { em: 1 });
  if (!hi) return;
  // el girofaro se tornea en el eje: se lleva a su sitio
  for (let i = b.p.length / 3 - 1; i >= 0 && b.q[i * 3 + 2] === GIRO; i--) { b.p[i * 3] += 0.68; b.p[i * 3 + 2] += 0.72; }
  // Juntas de goma, espejos, limpiaparabrisas, asideros, antena y emisora
  b.mat(GOMA); const junta = (i0, i1, j0, j1, s) => { const L = []; for (let j = j0; j <= j1; j++) L.push(at(i0, j)); for (let i = i0 + 1; i <= i1; i++) L.push(at(i, j1)); for (let j = j1 - 1; j >= j0; j--) L.push(at(i1, j)); for (let i = i1 - 1; i > i0; i--) L.push(at(i, j0)); b.tube(L.map((p) => [s * p[0], p[1], p[2]]), 0.017, 4, NEG, { closed: true }); }; junta(1, 3, -2, 2, 1); junta(1, 3, 7, 9, 1); for (const s of [1, -1]) junta(1, 3, 3, 5, s);
  for (const s of [1, -1]) { b.mat(METAL).tube([[s * 0.98, 2.55, 2.0], [s * 1.26, 2.52, 2.26], [s * 1.26, 2.05, 2.28]], 0.014, 4, NEG).mat(PINT).box(0.2, 0.36, 0.09, s * 1.27, 2.2, 2.28, GRA).mat(VIDRIO).box(0.165, 0.31, 0.012, s * 1.27, 2.2, 2.23, NEG).mat(METAL).bar([s * 1.075, 1.36, 0.72], [s * 1.075, 2.06, 0.72], 0.015, ACE, 5).box(0.03, 0.03, 0.13, s * 1.06, 1.44, 0.98, ACE); b.mat(GOMA).bar([s * 0.18, 1.32, 2.42], [s * 0.42, 1.98, 2.35], 0.011, NEG, 4).box(0.018, 0.62, 0.02, s * 0.45, 1.78, 2.36, NEG, { rx: -0.1, rz: -s * 0.12 }); }
  b.mat(METAL).bar([-0.72, 2.9, 0.5], [-0.80, 4.0, 0.36], 0.007, NEG, 4, { r1: 0.003 });
  // Dentro: suelo, asiento, salpicadero con pantallas y quien conduce, con gorro y mano en la palanca
  const JER = rgb(0x1d4f8a), PIEL = rgb(0xd9a184); b.mat(DENTRO).box(1.8, 0.04, 2.0, 0, 1.06, 1.2, NEG).box(0.56, 0.16, 0.5, 0, 1.30, 0.92, GRA).box(0.54, 0.78, 0.14, 0, 1.74, 0.66, GRA, { rx: -0.12 }).box(0.3, 0.2, 0.1, 0, 2.18, 0.62, GRA, { rx: -0.12 }).box(1.5, 0.24, 0.34, 0, 1.24, 2.0, NEG).box(0.36, 0.24, 0.03, -0.48, 1.56, 1.96, [0.05, 0.30, 0.55], { em: 1.1, ry: 2.8, rx: 0.2 }).box(0.22, 0.16, 0.03, 0.55, 1.50, 1.98, [0.55, 0.28, 0.04], { em: 1.1, ry: 3.4, rx: 0.2 }).box(0.16, 0.34, 0.5, -0.44, 1.34, 1.14, NEG);
  b.hull(0.50, 0.62, 0.30, 0, 1.70, 0.90, JER, { e: 0.8, rows: 6, seg: 10, nose: 3 }).ball(0.112, 0, 2.12, 0.96, PIEL, { sy: 1.15, seg: 9 }).ball(0.122, 0, 2.17, 0.945, rgb(0xc3162b), { sy: 0.95, seg: 9 }).ball(0.04, 0, 2.31, 0.93, BLA, { seg: 6 });
  for (const s of [1, -1]) { b.bar([s * 0.24, 1.86, 0.92], [s * 0.36, 1.58, 1.06], 0.062, JER, 6, { r1: 0.055 }).bar([s * 0.36, 1.58, 1.06], [s < 0 ? -0.42 : 0.2, s < 0 ? 1.58 : 1.52, 1.36], 0.055, JER, 6, { r1: 0.042 }).ball(0.052, s < 0 ? -0.42 : 0.2, s < 0 ? 1.59 : 1.53, 1.40, NEG, { seg: 6 }).bar([s * 0.12, 1.42, 1.0], [s * 0.16, 1.40, 1.46], 0.085, GRA, 6); } b.bar([0.2, 1.30, 1.62], [0.2, 1.52, 1.42], 0.018, NEG, 5);
}

const VS = /* glsl */ `
in vec3 aCol, aUV; in vec2 aMat; in vec4 iS, iT; uniform vec4 uOr[${NO}];
void pieza(out vec3 p, out vec3 n){
  p = position; n = normal; int k = int(aUV.z * 0.1 + 0.01); float av = k == 1 || k == 3 ? iS.x : iS.y;
  if (k == 1 || k == 2) { float q = fract((aUV.x + av) / ${CONT.L.toFixed(4)}) * ${NO}.0; int i = int(q); vec4 o = mix(uOr[i], uOr[(i + 1) % ${NO}], q - float(i)); vec2 m = normalize(o.zw), t = vec2(-m.y, m.x); p = vec3(p.x, o.xy + m * p.y + t * p.z); n = vec3(n.x, m * n.y + t * n.z); }
  else if (k == 3 || k == 4 || k == 7) { float a = k == 7 ? uTime * 31.0 * step(iS.w, 0.05) : av / 0.35, c = cos(a), s = sin(a); mat2 R = mat2(c, s, -s, c); p.yz = aUV.xy + R * (p.yz - aUV.xy); n.yz = R * n.yz; if (k == 7) p.y += iS.w; }
  else if (k == 10 || k == 11) { float a = uTime * (k == 10 ? 31.0 : 57.0), c = cos(a), s = sin(a); mat2 R = mat2(c, s, -s, c); if (k == 10) { p.xz = vec2(0.0, aUV.y) + R * (p.xz - vec2(0.0, aUV.y)); n.xz = R * n.xz; } else { p.yz = aUV.xy + R * (p.yz - aUV.xy); n.yz = R * n.yz; } }
  else if (k == 5) p.y += iS.z * smoothstep(2.1, 2.9, p.z);
  else if (k == 6) p.y += iS.w * smoothstep(-2.2, -3.1, p.z);
  else if (k == 9) { float r = 1.0 - smoothstep(0.02, 0.25, iS.z); p += n * (0.05 * sin(p.x * 6.0 + uTime * 5.0 + n.y * 3.0) + 0.03 * sin(p.x * 13.0 - uTime * 7.0 + n.z * 2.0)); p.y -= (1.0 - r) * 0.9; }
}
`;

/** Resplandores que se ven de lejos: halos de cara a la cámara y haces en el aire. Una sola llamada para todos. */
export class Destellos {
  constructor(n = 48) {
    this.max = n; this.n = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = ['iP', 'iD', 'iC'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    this.mesh = new THREE.Mesh(g, mat({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // iP: sitio y tamaño; iD: hacia dónde mira y largo del haz (0 = halo); iC: color y cierre
      vs: /* glsl */ `in vec4 iP, iD, iC; out vec2 vQ; out vec3 vC; flat out float vH;
      void main(){
        vec3 V = uCam - iP.xyz, c = iC.rgb; float d = length(V); V /= d; vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), p; vQ = position.xy; vH = iD.w;
        float od = uFog.x * exp(min((uFog.z - uCam.y) * uFog.y, 0.8)) + uFog.w; c *= exp(-od * d);
        if (iD.w > 0.0) { vec3 s = normalize(cross(iD.xyz, V)); float t = position.y * 0.5 + 0.5; p = iP.xyz + iD.xyz * iD.w * t + s * position.x * iP.w * (0.08 + t); vQ = vec2(position.x, t); c *= smoothstep(1.0, 0.75, abs(dot(iD.xyz, V))) * smoothstep(1.0, 6.0, d); }
        else { float k = iC.w > 0.0 ? smoothstep(-0.1, 1.0, dot(iD.xyz, V)) : 1.0; k = iC.w > 0.0 ? pow(k, iC.w) : 1.0; float s = iP.w * (0.35 + 0.65 * k) * (1.0 + d * 0.012); c *= k / (1.0 + d * 0.0035); p = iP.xyz + V * min(0.5, d * 0.3) + (X * position.x + Y * position.y) * s; if (k < 0.004) p = vec3(1e6); }
        vC = c; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
      fs: /* glsl */ `in vec2 vQ; in vec3 vC; flat in float vH;
      void main(){
        float a; if (vH > 0.0) { float x = abs(vQ.x); a = pow(max(0.0, 1.0 - x), 1.5) * pow(1.0 - vQ.y, 2.0) * smoothstep(0.0, 0.03, vQ.y); } else { float r = length(vQ); if (r > 1.0) discard; float s = 1.0 - r; a = s * s * s * 0.20 + pow(s, 14.0) * 3.0; }
        outColor = vec4(finish(vC * a, 1.0).rgb, 0.0);
      }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 935;
  }
  begin() { this.n = 0; }
  /** Halo (largo 0) o haz. cierre: cuánto hay que estar delante para verlo; 0 = se ve desde todas partes. */
  pon(x, y, z, tam, dx, dy, dz, largo, r, g, b, cierre = 0) { if (this.n >= this.max) return; const o = this.n++ * 4, [p, d, c] = this.a.map((q) => q.array); p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = tam; d[o] = dx; d[o + 1] = dy; d[o + 2] = dz; d[o + 3] = largo; c[o] = r; c[o + 1] = g; c[o + 2] = b; c[o + 3] = cierre; }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}

const q = {}, m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), v = new THREE.Vector3(), esf = new THREE.Sphere(), fru = new THREE.Frustum();
/** Plazas de aparcamiento llanas junto a las estaciones: x, z, rumbo. */
const PLAZAS = [[285.3, 366.6, 0.39], [46.1, 1979.2, 0.1], [142.1, -1033.8, 1.96]];
const N = 3, LADO = 4.4, DENTRO_M = 4.7; // máquinas; metros del borde a su eje; separación al ir en pareja

export class Maquinas {
  constructor(G) {
    this.G = G; luces.monta(G.props.group); // ya no queda nada por levantar: las luces del valle, a su sitio
    const [hi, vi] = pisanieves(true), [lo] = pisanieves(false), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 512;
    const t = new THREE.CanvasTexture(c), pinta = () => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 800 92px "Barlow Condensed", sans-serif'; g.fillText('VALDENIEVE', 256, 70); g.font = 'italic 800 112px "Barlow Condensed", sans-serif'; g.fillText('PISTAS', 256, 198); g.fillText('RESCATE', 256, 326); g.fillText('112', 256, 454); t.needsUpdate = true; };
    pinta(); document.fonts?.load('italic 800 40px "Barlow Condensed"').then(pinta, () => {}); t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    const uniforms = { uOr: { value: CONT.O.map((o) => new THREE.Vector4(...o)) }, uRot: { value: t } }, sale = 'out vec3 vC, vN, vW, vO; out vec2 vU, vM; flat out float vK; flat out vec4 vT; void main(){ vec3 p, n; pieza(p, n); vec4 w = instanceMatrix * vec4(p, 1.0); vW = w.xyz; vO = p; vN = mat3(instanceMatrix) * n; vC = aCol; vU = aUV.xy; vM = aMat; vK = mod(aUV.z + 0.01, 10.0); vT = iT; gl_Position = projectionMatrix * viewMatrix * w; }';
    const ent = 'in vec3 vC, vN, vW, vO; in vec2 vU, vM; flat in float vK; flat in vec4 vT;';
    const cuerpo = mat({ uniforms, side: THREE.DoubleSide, vs: VS + sale, fs: LIT + ent + /* glsl */ `
      uniform sampler2D uRot;
      void main(){
        vec3 n = normalize(vN), a = vC; bool den = !gl_FrontFacing; if (den) n = -n; int k = int(vK); float ro = 0.26, sp = 0.46, ao = 0.45 + 0.55 * smoothstep(-0.1, 1.15, vO.y), em = 0.0; vec3 luz = vec3(0.0);
        float n1 = texture(uNoiseT, vO.xz * 0.31 + vO.y * 0.23).g, n2 = texture(uNoiseT, vO.zy * 1.3 + vO.x * 0.9).r, bajo = smoothstep(1.35, 0.1, vO.y);
        if (k == ${PINT}) { if (den) { a = vec3(0.045, 0.047, 0.05); ro = 0.8; sp = 0.05; } a *= 0.90 + 0.2 * n1; }
        else if (k == ${GOMA}) { ro = 0.75; sp = 0.08; }
        else if (k == ${METAL}) { ro = 0.42; sp = 0.30; a *= 0.72 + 0.5 * n2; }
        else if (k == ${VIDRIO}) { a = vec3(0.012, 0.016, 0.022); ro = 0.04; sp = 0.95; luz = vec3(1.0, 0.62, 0.30) * vM.x * vT.y * 0.55; }
        else if (k == ${FARO}) { a = vC * 0.42; ro = 0.1; sp = 0.7; luz = vC * vM.x * vT.y * 2.4; }
        else if (k == ${NIEVE}) { vec4 t = texture(uSnowT, vO.xy * 0.9 + vec2(0.0, uTime * 0.5 * step(0.5, vT.w))), u = texture(uSnowT, vO.xz * 2.1); n = normalize(n + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 0.9 + vec3(u.r - 0.5, 0.0, u.g - 0.5) * 0.6); a *= 0.86 + 0.4 * (t.b - 0.45); ro = 1.0; sp = 0.0; ao = 0.7 + 0.5 * t.b; }
        else if (k == ${ROTULO}) a = mix(a, vec3(0.85, 0.87, 0.88), texture(uRot, vU).r);
        else if (k == ${DENTRO}) { ro = 0.8; sp = 0.04; ao = 0.42; luz = a * vec3(1.0, 0.72, 0.44) * vT.y * 0.5 + vC * vM.x * (0.12 + vT.y * 0.8); }
        else if (k == ${GIRO}) { float g = vT.z > 0.5 ? pow(0.5 + 0.5 * dot(normalize(vN.xz + 1e-4), vec2(sin(vT.x), cos(vT.x))), 5.0) : 0.0; a = vC * 0.5; ro = 0.12; sp = 0.7; luz = vC * (g * 9.0 + 0.35 * step(0.5, vT.z)); }
        if (k < 4 && k != ${VIDRIO} && !den) { // nieve posada arriba y salpicada en los bajos
          float s = vM.y * smoothstep(0.42, 0.78, n.y + (n1 - 0.5) * 0.9 + (n2 - 0.5) * 0.25), b = bajo * smoothstep(0.42, 0.68, n1 * 0.55 + n2 * 0.45) * (k == ${GOMA} ? 0.85 : 0.6); s = max(s, b); a = mix(a, vec3(0.60, 0.62, 0.66), s); ro = mix(ro, 1.0, s); sp *= 1.0 - s; }
        vec3 c = lit(a, n, vW, 1.6, ao, ro, sp, k == ${NIEVE} ? 0.3 : 0.0) + luz;
        outColor = finish(applyFog(c, vW), 1.0);
      }` });
    const vidrio = mat({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vs: VS + sale, fs: ent + /* glsl */ `
      void main(){
        vec3 n = normalize(vN), V = normalize(uCam - vW); if (dot(n, V) < 0.0) n = -n; vec3 R = reflect(-V, n); float f = 0.05 + 0.95 * pow(1.0 - max(dot(n, V), 0.0), 4.5), sol = mountainSun(vW.xz, 2.0);
        vec3 c = skyBase(normalize(vec3(R.x, abs(R.y) * 0.9 + 0.03, R.z))) * f + uSunCol * sol * pow(max(dot(R, uSunDir), 0.0), 500.0) * 6.0; float s = smoothstep(0.66, 0.92, texture(uNoiseT, vO.xy * 0.7 + vO.z * 0.4).g * 0.5 + 0.62 * smoothstep(1.62, 1.28, vO.y)) * 0.6;
        c = mix(c, vec3(0.62, 0.64, 0.68) * (uSunCol * sol * 0.4 + ambient(n, 1.0)), s); float al = max(clamp(0.26 + f, 0.0, 1.0), s); outColor = vec4(finish(applyFog(c, vW), 1.0).rgb * mix(1.0, al, s), al);
      }` });
    const dep = mat({ uniforms, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 }, vs: VS + 'void main(){ vec3 p, n; pieza(p, n); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
    this.mat = { cuerpo, vidrio, dep }; this.group = new THREE.Group(); const lote = (geo, m, capa, extra) => { const im = new THREE.InstancedBufferAttribute(new Float32Array(N * 16), 16), S = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), T = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), L = [], mk = (ge, ma, ca) => { ge.setAttribute('iS', S); ge.setAttribute('iT', T); const o = new THREE.InstancedMesh(ge, ma, N); o.instanceMatrix = im; o.frustumCulled = false; o.visible = false; if (ca) o.layers.set(ca); this.group.add(o); L.push(o); return o; }; for (const a of [im, S, T]) a.setUsage(THREE.DynamicDrawUsage); mk(geo, m); mk(geo, dep, capa); if (extra) mk(extra, vidrio).renderOrder = 900; return { im, S, T, L, n: 0 }; };
    this.hi = lote(hi, cuerpo, SHADOW_LAYER, vi); this.lo = lote(lo, cuerpo, SHADOW_FAR); this.des = new Destellos(); this.group.add(this.des.mesh); G.scene.add(this.group);
    this.tramos = this._tramos(); this.list = Array.from({ length: N }, (_, i) => { const box = { x: 0, z: 0, s: 0, c: 1, w: 2.55, d: 4.3, y0: 0, y1: 0, r: -1e9 }; G.props.boxes.push(box); return { i, box, on: false, tr: null, x: 0, y: 0, z: 0, yaw: 0, v: 0, w: 0, s: 0, dir: 1, a: 0, d: 1e9, fy: 0, sy: 0, il: 0, ir: 0, pala: 0.5, fresa: 0.5, luz: 0, gi: i * 2, gion: 0, cabo: {}, cabo2: {}, m: new THREE.Matrix4(), pol: 0, pita: 0 }; });
    this.px = this.pz = 1e9; this.t = 0; this.noche = null; this.veto = null; U.uFocos.value = 0;
  }
  /** Tramos de borde de pista por los que cabe una máquina sin saltos, árboles ni ladeos fuertes. */
  _tramos() {
    const { hf, world: W } = this.G, out = [], q2 = {}, libre = (x, z, dx, dz) => { for (const [u, o] of [[0, 0], [0, 2.5], [0, -2.5], [3.4, 0], [-3.4, 0]]) { const a = x + dx * u - dz * o, c = z + dz * u + dx * o; if (hf.featureAt(a, c) || W.hit(a, hf.at(a, c) + 0.7, c, 0.8, q2)) return false; } return Math.abs(hf.at(x - dz * 2, z + dx * 2) - hf.at(x + dz * 2, z - dx * 2)) < 1.7 && Math.abs(hf.at(x + dx * 3, z + dz * 3) - hf.at(x - dx * 3, z - dz * 3)) < 3.6; };
    for (const p of hf.world.pistes) { const t = new Track(p.pts); for (const lado of [1, -1]) { const o = lado * (p.w / 2 - LADO), den = lado * (p.w / 2 - LADO - DENTRO_M); let a = -1; const cierra = (s) => { if (a >= 0 && s - a > 230) out.push({ t, id: p.id, o, den, lado, s0: a + 8, s1: s - 8, ok: new Set(Array.from({ length: Math.floor((s - a) / 6) }, (_, k) => k).filter((k) => { t.at(a + k * 6, q); return libre(q.x - q.dz * den, q.z + q.dx * den, q.dx, q.dz); }).map((k) => Math.round((a + k * 6) / 6))) }); a = -1; }; for (let s = 24; s < t.length - 24; s += 6) { t.at(s, q); if (libre(q.x - q.dz * o, q.z + q.dx * o, q.dx, q.dz)) { if (a < 0) a = s; } else cierra(s); } cierra(t.length - 24); } }
    return out;
  }
  /** Pistas que no se pueden pisar mientras dura una prueba: las del recorrido y las que cruza. */
  _veto() {
    const R = this.G.run, e = R?.ev; if (!e) return null; const V = new Set([e.on, ...(e.legs || []).map((l) => l.on)]), L = [R.track, R.tr, ...(R.legs || []).map((l) => l.track)].filter(Boolean);
    for (const T of this.tramos) { if (V.has(T.id)) continue; if (!L.length) { T.t.nearest(e.x, e.z, -1, 0, q); if (Math.abs(q.d) < 500) V.add(T.id); } for (let s = T.s0; s < T.s1 && !V.has(T.id); s += 40) { T.t.at(s, q); const { x, z } = q; for (const t of L) { t.nearest(x, z, -1, 0, q); if (Math.abs(q.d) < 60) { V.add(T.id); break; } } } }
    return V;
  }
  /** Tramo libre más cercano a quien juega. */
  _elige(p, menos) { let b = null, bd = 1e9; for (const T of this.tramos) { if (this.veto?.has(T.id) || menos.includes(T.id)) continue; T.t.nearest(p.x, p.z, -1, 0, q); const s = clamp(q.s, T.s0, T.s1); T.t.at(s, q); const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = T; } } return b && { T: b, d: bd }; }
  _pon(m, T, s, dir, o = T.o) { T.t.at(s, q); m.on = true; m.tr = T; m.s = s; m.dir = dir; m.x = q.x - q.dz * o; m.z = q.z + q.dx * o; m.yaw = Math.atan2(q.dx * dir, q.dz * dir); m.v = 3; m.w = 0; m.nuevo = true; m.cabo.on = m.cabo2.on = false; }
  /** Reparte las máquinas: pareja en la pista más cercana y otra en la siguiente; de día una sola trabaja y el resto espera aparcado. */
  _reparte(p, solo = null) {
    const L = this.list, usa = (m, menos, lejos) => { const e = this._elige(p, menos); if (!e) { m.on = false; m.tr = null; return null; } const { T } = e; T.t.nearest(p.x, p.z, -1, 0, q); let s = clamp(q.s, T.s0, T.s1), k = 0; const s0 = s; do { const r = (90 + Math.random() * lejos) * (Math.random() < 0.6 ? 1 : -1); s = clamp(s0 + r, T.s0, T.s1); T.t.at(s, q); } while (Math.hypot(q.x - p.x, q.z - p.z) < 60 && ++k < 12); if (k >= 12) s = s0 > (T.s0 + T.s1) / 2 ? T.s0 : T.s1; this._pon(m, T, s, s0 >= s ? 1 : -1); return T; };
    if (this.noche) { let A = L[0].tr; if (!solo || solo === L[0]) { A = usa(L[0], [], 260); if (A) this._pon(L[1], A, clamp(L[0].s - 20 * L[0].dir, A.s0 - 6, A.s1 + 6), L[0].dir); else L[1].on = false; } if (!solo || solo === L[2]) usa(L[2], A ? [A.id] : [], 420); } else { if (!solo || solo === L[0]) usa(L[0], [], 300); if (!solo) for (const i of [1, 2]) { const m = L[i], d = PLAZAS.map((c) => [Math.hypot(c[0] - p.x, c[1] - p.z), c]).sort((a, c) => a[0] - c[0])[i - 1][1]; m.on = true; m.tr = null; [m.x, m.z, m.yaw] = d; m.v = m.w = 0; m.nuevo = true; } }
  }
  /** ¿Está encima de una máquina o pegado a ella? */
  toca(p) { return this.list.some((m) => m.on && Math.hypot(m.x - p.x, m.z - p.z) < 6.5 && Math.abs(m.y - p.y) < 4); }
  /** Distancia de la más cercana en marcha, para el motor. */
  cerca() { let d = 1e9, r = null; for (const m of this.list) if (m.on && m.tr && m.d < d) { d = m.d; r = m; } return r; }
  occ(put) { for (const m of this.list) if (m.on && m.d < 260) for (const o of [-2.6, 0, 2.6]) put(m.x + Math.sin(m.yaw) * o, m.z + Math.cos(m.yaw) * o, 3.4, 1); }

  update(dt) {
    const { G } = this, p = G.player.r.p, luces = U.uLuces.value, no = luces > 0.4, run = G.run; this.t -= dt;
    if (run !== this.run) { this.run = run; this.veto = this._veto(); if (run) for (const m of this.list) if (m.on && (m.tr ? this.veto.has(m.tr.id) : Math.hypot(m.x - run.ev.x, m.z - run.ev.z) < 60)) { m.on = false; m.tr = null; } this.t = 0; }
    if (this.noche === null || Math.hypot(p.x - this.px, p.z - this.pz) > 90) { this.noche = no; this._reparte(p); }
    this.px = p.x; this.pz = p.z;
    if (this.t < 0) { // de vez en cuando: cambio de turno al anochecer y mudanza a donde se las vea, siempre fuera de cuadro
      this.t = 1.1; const c = G.camera, oculta = (m) => { if (!m.on || m.d > 2400) return true; c.getWorldDirection(v); return v.x * (m.x - c.position.x) + v.y * (m.y - c.position.y) + v.z * (m.z - c.position.z) < m.d * 0.35 && m.d > 45; };
      if (no !== this.noche) { if (this.list.every(oculta)) { this.noche = no; this._reparte(p); } } else for (const m of no ? [this.list[0], this.list[2]] : [this.list[0]]) if (!m.on || (m.d > 900 && oculta(m))) { const e = this._elige(p, m.i === 2 && this.list[0].tr ? [this.list[0].tr.id] : []); if (e && e.d < (m.on ? m.d * 0.5 : 1e9)) { this._reparte(p, m); break; } }
    }
    for (const m of this.list) { if (m.on) { if (m.tr && dt > 0) this._mueve(m, dt, p); this._asienta(m, dt); const e = m.box; e.x = m.x - Math.sin(m.yaw) * 0.4; e.z = m.z - Math.cos(m.yaw) * 0.4; e.s = Math.sin(m.yaw); e.c = Math.cos(m.yaw); e.y0 = m.y - 3; e.y1 = m.y + 2.7; e.r = 5; } else m.box.r = -1e9; m.d = m.on ? Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) : 1e9; m.luz = damp(m.luz, m.on ? (m.tr ? Math.max(0.12, luces) : luces * 0.8 * (this.noche ? 1 : 0.6)) : 0, 3, dt); m.gion = m.tr || luces > 0.4 ? 1 : 0; m.gi = (m.gi + dt * 7.2) % TAU; }
  }
  _mueve(m, dt, p) {
    const T = m.tr, L = this.list, lider = this.noche && m.i === 1 ? L[0] : null; let o = T.o; T.t.nearest(m.x, m.z, m.s, 8, q); m.s = q.s; const lat = q.d;
    if (lider) { m.dir = lider.dir; const k = Math.round(m.s / 6); if ([1, 2, 3, 4].every((e) => T.ok.has(k + e * m.dir)) && T.ok.has(k)) o = T.den; } else if ((m.dir > 0 && m.s > T.s1) || (m.dir < 0 && m.s < T.s0)) m.dir = -m.dir;
    // Mira a un punto de su línea unos metros más allá; en los extremos da la vuelta hacia el centro de la pista.
    T.t.at(clamp(m.s + 9 * m.dir, 1, T.t.length - 1), q); const tx = q.x - q.dz * o, tz = q.z + q.dx * o; let e = wrapPi(Math.atan2(tx - m.x, tz - m.z) - m.yaw); if (Math.abs(e) > 2.2) { const ix = q.dz * Math.sign(lat), iz = -q.dx * Math.sign(lat); e = Math.abs(e) * (ix * Math.cos(m.yaw) - iz * Math.sin(m.yaw) >= 0 ? 1 : -1); }
    const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw), px = p.x - m.x, pz = p.z - m.z, de = px * sy + pz * cy, la = Math.abs(px * cy - pz * sy); let lim = this.noche ? 5 : 3.6; if (lider) lim *= clamp(1 + ((lider.s - m.s) * m.dir - 17) * 0.07, 0, 1.45);
    if (de > 0 && de < 17 && la < 4.4 && Math.abs(p.y - m.y) < 6) { lim = 0; if (m.pita <= 0 && de < 15) { m.pita = 9; this.G.audio.claxon?.(clamp(1 - m.d / 60)); } } m.pita -= dt; // frena y avisa si alguien se le pone delante
    const g = Math.abs(e), vt = lim * clamp(1.25 - g * 1.3, 0.10, 1), pend = lim > 0 ? clamp(e * 1.1, -0.42, 0.42) : 0; m.v = damp(m.v, vt, 1.6, dt); m.w = damp(m.w, pend, 3, dt); m.yaw = wrapPi(m.yaw + m.w * dt); m.x += Math.sin(m.yaw) * m.v * dt; m.z += Math.cos(m.yaw) * m.v * dt; m.il += (m.v - m.w * 1.41) * dt; m.ir += (m.v + m.w * 1.41) * dt;
    const tr = g < 0.5 && lim > 0; m.pala = damp(m.pala, tr ? 0 : 0.5, 2.2, dt); m.fresa = damp(m.fresa, tr ? 0 : 0.55, 2.2, dt); m.tra = tr && m.v > 1;
    if (m.d < 190) this._rastro(m, dt);
  }
  /** Nieve que suelta la fresa y cordones a los lados de la pasada. */
  _rastro(m, dt) {
    const { G } = this, s = Math.sin(m.yaw), c = Math.cos(m.yaw), at = (x, z) => [m.x + c * x + s * z, m.z - s * x + c * z]; if (!m.tra) { m.cabo.on = m.cabo2.on = false; return; }
    for (const [k, cb] of [[2.55, m.cabo], [-2.55, m.cabo2]]) { const [x, z] = at(k, -4.2); G.trails.line(cb, x, z, 0.16, 0.004, 0.035, 0.9, 1); }
    m.pol += dt * 60 * G.parts.k * (1 - smooth(110, 190, m.d)); while (m.pol > 1) { m.pol--; const f = Math.random() < 0.72, k = (Math.random() * 2 - 1) * (f ? 2.4 : 2.7), [x, z] = at(k, f ? -4.1 : 3.7), y = G.hf.at(x, z), R = Math.random; if (f) G.parts.emit(P.POLVO, x, y + 0.12, z, -s * (0.4 + R() * 1.2) + (R() - 0.5) * 0.9, 0.5 + R() * 1.3, -c * (0.4 + R() * 1.2) + (R() - 0.5) * 0.9, 0.20 + R() * 0.22, 1.0 + R() * 1.3, 0.8); else G.parts.emit(R() < 0.6 ? P.GRANO : P.POLVO, x, y + 0.3, z, s * (1 + m.v) + (R() - 0.5), 0.6 + R() * 1.2, c * (1 + m.v) + (R() - 0.5), 0.05 + R() * 0.05, 0.6 + R() * 0.5, 0.8); }
    if (m.d < 90 && Math.random() < dt * 7) { const [x, z] = at(-0.66, -1.24); G.parts.emit(P.VAHO, x, m.y + 3.0, z, 0, 0.8, 0, 0.10, 1.6, 0.8); }
  }
  /** Se apoya en los cuatro extremos de las orugas. */
  _asienta(m, dt) {
    const hf = this.G.hf, s = Math.sin(m.yaw), c = Math.cos(m.yaw), h = (x, z) => (m.d < 400 ? hf.at(m.x + c * x + s * z, m.z - s * x + c * z) : hf.base(m.x + c * x + s * z, m.z - s * x + c * z)), a = h(1.41, 1.7), b = h(-1.41, 1.7), d = h(1.41, -1.7), e = h(-1.41, -1.7), y = (a + b + d + e) / 4 - 0.05, fy = (a + b - d - e) / 6.8, sy = (a + d - b - e) / 5.64, k = m.nuevo ? 1 : 1 - Math.exp(-9 * dt); m.nuevo = false;
    m.y += (y - m.y) * k; m.fy += (fy - m.fy) * k; m.sy += (sy - m.sy) * k; Y.set(-(s * m.fy + c * m.sy), 1, -(c * m.fy - s * m.sy)).normalize(); Z.set(s, 0, c).addScaledVector(Y, -(s * Y.x + c * Y.z)).normalize(); X.crossVectors(Y, Z); m.m.makeBasis(X, Y, Z).setPosition(m.x, m.y, m.z);
  }
  /** Dibujo: de cerca la máquina entera, de lejos la sencilla; focos, halos y haces. this.extra(destellos, n) añade los de fuera (el helicóptero). */
  render(cam) {
    luces.update(this.G, cam); const D = this.des, luz = U.uLuces.value, cp = cam.position, cerca = this.G.quality.q.hq ? 95 : 42; D.begin(); this.hi.n = this.lo.n = 0; let nf = 0; fru.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const m of this.list) {
      if (!m.on) continue; const d = Math.hypot(m.x - cp.x, m.y - cp.y, m.z - cp.z); if (d > 5200) continue; esf.center.set(m.x, m.y + 1.4, m.z); esf.radius = 5.6; const ve = fru.intersectsSphere(esf), l = m.luz, e = m.m.elements, at = (x, y, z) => v.set(x, y, z).applyMatrix4(m.m), fx = e[8], fy = e[9], fz = e[10];
      if ((ve || d < 240) && d < 2600) { const B = d < cerca ? this.hi : this.lo, i = B.n++; B.im.array.set(e, i * 16); B.S.array.set([m.il % CONT.L, m.ir % CONT.L, m.pala, m.fresa], i * 4); B.T.array.set([m.gi + m.yaw, l, m.gion, m.tra ? 1 : 0], i * 4); }
      if (l > 0.02 && nf < 4 && d < 2600 && luz > 0.02) { const F = U.uFocoP.value[nf], K = U.uFocoD.value[nf++]; at(0, 2.9, 2.2); F.set(v.x, v.y, v.z, l * 0.62); K.set(fx, fy, fz, m.gion ? m.gi + m.yaw : -99); }
      if (d > 3) { // halos de los focos, haces y girofaro
        const h = l * 5, dy = fy - 0.12; for (const x of [-0.6, 0.6]) { at(x, 2.86, 2.4); D.pon(v.x, v.y, v.z, 0.9, fx, dy, fz, 0, h, h * 0.92, h * 0.78, 3); at(x, 2.86, -0.05); D.pon(v.x, v.y, v.z, 0.6, -fx, -fy - 0.2, -fz, 0, h * 0.5, h * 0.46, h * 0.38, 3); } at(0, 0.84, 2.7); D.pon(v.x, v.y, v.z, 0.7, fx, fy, fz, 0, h * 0.5, h * 0.46, h * 0.4, 3);
        if (l > 0.3 && d < 900) { const k = l * 0.045; at(0, 2.8, 2.3); D.pon(v.x, v.y, v.z, 7.5, fx, dy, fz, 26, k, k * 0.93, k * 0.80); }
        if (m.gion) { const g = m.gi + m.yaw, sx = Math.sin(g), cz = Math.cos(g), k = 0.35 + luz * 0.9; at(0.68, 3.03, 0.72); D.pon(v.x, v.y, v.z, 0.8, sx, 0, cz, 0, 6 * k, 1.9 * k, 0.1 * k, 4); D.pon(v.x, v.y, v.z, 0.35, 0, 1, 0, 0, 1.2 * k, 0.4 * k, 0.03 * k); }
      }
    }
    U.uFocos.value = this.extra ? this.extra(D, nf) : nf; for (const B of [this.hi, this.lo]) { for (const o of B.L) { o.count = B.n; o.visible = B.n > 0; } if (B.n) for (const [a, k] of [[B.im, 16], [B.S, 4], [B.T, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, B.n * k); a.needsUpdate = true; } } D.end();
  }
}
