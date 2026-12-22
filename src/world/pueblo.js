// Valdenieve: casas de montaña, iglesia, mercadillo, calles despejadas, cordones de nieve y todo lo que hay por el suelo.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { GeoB, rgb, ACABADO as K } from '../gfx/geo.js';
import { castShadow } from '../gfx/shadows.js';
import { rng, clamp, lerp, TAU, Track } from '../core/util.js';
import { label, signMat } from './course.js';
import { ABETO_PLAZA } from './forest.js';

const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const C = {
  piedra: rgb(0x9a938a), piedra2: rgb(0xa89c8c), cal: rgb(0xe2d6bf), ocre: rgb(0xcfa873), rosa: rgb(0xcf9f86), pino: rgb(0x9a6236), roble: rgb(0x6e4326), viejo: rgb(0x584334), oscura: rgb(0x35241a), pizarra: rgb(0x3a4048), nieve: [0.60, 0.62, 0.66],
  luz: [1.0, 0.58, 0.22], hielo: [0.42, 0.56, 0.68], hierro: rgb(0x1b1d21), acero: rgb(0x9aa4ad), rojo: rgb(0xb3231f), verde: rgb(0x255c40), azul: rgb(0x27508a), mostaza: rgb(0xd99a1c), blanco: rgb(0xe9ebec), abeto: rgb(0x1f4a30), oro: rgb(0xe0a72a), goma: rgb(0x121315), vino: rgb(0x6f1f2b),
};
const MURO = [[C.piedra, K.PIEDRA, C.pino], [C.cal, K.REVOCO, C.roble], [C.piedra2, K.PIEDRA, C.viejo], [C.viejo, K.TABLA, C.viejo], [C.ocre, K.REVOCO, C.pino], [C.rosa, K.REVOCO, C.roble]];

/** Manto de nieve de un tejado a dos aguas: grueso, redondo en los bordes y algo caído en el alero. */
function manto(b, hw, y0, rh, hd, th, seed, nu = 16, nv = 10) {
  const sp = (w) => Math.sign(w) * (1 - Math.pow(1 - Math.abs(w), 1.9));
  b.mat(K.NIEVE).grid(nu, nv, (u, v) => {
    const x = sp(u * 2 - 1), z = sp(v * 2 - 1), ax = Math.abs(x), e = Math.sqrt(Math.max(0, (1 - Math.pow(ax, 8)) * (1 - Math.pow(Math.abs(z), 12))));
    return [x * hw, y0 + rh * (1 - Math.sqrt(ax * ax + 0.0012)) + th * e * (0.88 + 0.22 * Math.sin(x * 4.1 + seed) * Math.sin(z * 3.7 + seed * 2.3)) - 0.10 * smooth(0.88, 1, ax), z * hd];
  }, C.nieve).mat(0);
}
/** Cojín de nieve sobre algo rectangular. */
function cojin(b, w, h, d, x, y, z, ry = 0, n = 6) {
  b.push(x, y, z, ry); const f = (q) => Math.sign(q) * (1 - Math.pow(1 - Math.abs(q), 1.8));
  b.mat(K.NIEVE).grid(n, n, (u, v) => { const X = f(u * 2 - 1), Z = f(v * 2 - 1); return [X * w / 2, h * Math.sqrt(Math.max(0, (1 - Math.pow(Math.abs(X), 4)) * (1 - Math.pow(Math.abs(Z), 4)))), Z * d / 2]; }, C.nieve).mat(0); b.pop();
}
function carambanos(t, r, x, y, z0, z1, k = 1) {
  t.mat(K.HIELO); for (let z = z0; z < z1; z += 0.16 + r() * 0.42) { if (r() < 0.16) { z += r() * 1.3; continue; } const l = (0.10 + Math.pow(r(), 3) * 0.95) * k; t.cyl(0.016 + l * 0.030, 0.002, l, 4, x, y, z, C.hielo, { rx: Math.PI, cap: false }); } t.mat(0);
}
function ventana(b, t, r, x, y, z, ry, cont, marco, on, nieve = true) {
  b.push(x, y, z, ry); b.mat(K.VIDRIO).quad([-0.41, -0.52, 0.05], [0.41, -0.52, 0.05], [0.41, 0.52, 0.05], [-0.41, 0.52, 0.05], C.luz, on ? 0.48 : 0).mat(0); b.pop();
  t.push(x, y, z, ry); t.box(0.98, 1.2, 0.06, 0, 0, 0.005, marco); t.box(0.045, 1.04, 0.04, 0, 0, 0.06, marco); t.box(0.82, 0.045, 0.04, 0, 0.14, 0.06, marco); t.box(1.16, 0.09, 0.22, 0, -0.645, 0.09, C.piedra);
  if (nieve) cojin(t, 1.12, 0.10, 0.2, 0, -0.6, 0.1, 0, 3); if (cont) { t.mat(K.PIE); for (const s of [-1, 1]) t.box(0.42, 1.12, 0.05, s * 0.72, 0, 0.04, cont); t.mat(0); } t.pop();
}
/** Corona de abeto con lazo. */
function corona(t, x, y, z, R = 0.3) { t.push(x, y, z); t.tube(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * R, Math.sin((i / 12) * TAU) * R, 0]), 0.075, 5, C.abeto, { closed: true, sn: 0.4 }); for (let i = 0; i < 5; i++) t.box(0.06, 0.06, 0.06, Math.cos(i * 1.26 + 0.5) * R, Math.sin(i * 1.26 + 0.5) * R, 0.08, C.rojo); t.box(0.2, 0.1, 0.05, 0, -R, 0.09, C.rojo); t.pop(); }
function farol(b, x, y, z) { b.box(0.05, 0.05, 0.34, x, y + 0.24, z - 0.14, C.hierro); b.box(0.17, 0.24, 0.17, x, y, z, C.luz, { em: 2.6 }); b.cyl(0.15, 0.02, 0.12, 4, x, y + 0.13, z, C.hierro, { ry: Math.PI / 4 }); b.box(0.19, 0.03, 0.19, x, y - 0.13, z, C.hierro); }

/** Una casa. Local: fachada en +z, cumbrera a lo largo de z. */
function casa(b, t, r, { w, d, f: fl, c }) {
  const [col, kind, mad] = MURO[c % MURO.length], h1 = 2.75, H = fl * 2.7 + 0.75, rh = w * 0.46, o = 0.95, of = 1.05, hw = w / 2 + o, y0 = H - (o * rh) / (w / 2), RH = rh + (o * rh) / (w / 2), seed = r() * 9;
  b.mat(K.PIEDRA).box(w + 0.3, 3.0, d + 0.3, 0, -0.95, 0, C.piedra, { sn: 0.3 });
  b.mat(kind).box(w, h1, d, 0, h1 / 2 + 0.05, 0, col);
  // Plantas altas de madera, algo voladas, con pies derechos en las esquinas.
  const up = fl > 1 && kind !== K.TABLA; if (H > h1) b.mat(up ? K.TABLA : kind).box(w + (up ? 0.22 : 0), H - h1 + 0.1, d + (up ? 0.22 : 0), 0, (H + h1) / 2, 0, up ? mad : col);
  const ww = up ? w + 0.22 : w, dd = up ? d + 0.22 : d; b.mat(0);
  if (up) { b.box(ww + 0.12, 0.2, dd + 0.12, 0, h1, 0, C.oscura); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box(0.24, H - h1, 0.24, (x * ww) / 2, (H + h1) / 2, (z * dd) / 2, C.oscura); }
  b.mat(K.PIE); { const z = dd / 2, x = ww / 2, R = (rh * x) / (w / 2); b.tri([-x, H, z], [x, H, z], [0, H + R, z], mad); b.tri([x, H, -z], [-x, H, -z], [0, H + R, -z], mad); } b.mat(0);
  // Tejado: losa, pares a la vista, tabla de remate y nieve.
  const L = Math.hypot(hw, RH), an = Math.atan2(RH, hw), D = d + 2 * of;
  for (const s of [1, -1]) {
    b.mat(K.LAJA).box(L, 0.16, D, (s * hw) / 2, y0 + RH / 2 + 0.06, 0, C.pizarra, { rz: -s * an }); b.mat(0);
    for (const q of [1, -1]) b.box(L, 0.30, 0.07, (s * hw) / 2 + s * 0.02, y0 + RH / 2 - 0.02, q * (D / 2 + 0.02), C.roble, { rz: -s * an });
    for (let z = -d / 2 + 0.3; z <= d / 2; z += 0.95) t.box(o + 0.5, 0.16, 0.12, s * (w / 2 + o * 0.42), y0 + ((o * 0.58) * RH) / hw - 0.12, z, C.oscura, { rz: -s * an });
    carambanos(t, r, s * (hw - 0.05), y0 + 0.02, -D / 2 + 0.2, D / 2 - 0.2, 0.5 + r() * 0.9);
  }
  for (const [x, q] of [[0, 1], [0.5, 1], [-0.5, 1], [0, -1]]) t.box(0.18, 0.2, 1.5, x * hw, y0 + RH * (1 - Math.abs(x)) - 0.22, q * (d / 2 + 0.5), C.oscura);
  manto(b, hw + 0.06, y0 + 0.08, RH, D / 2 + 0.05, 0.40 + r() * 0.24, seed);
  // Huecos
  const cont = [C.vino, C.verde, C.azul, C.roble, null][(r() * 5) | 0], marco = r() < 0.5 ? C.blanco : C.oscura, lit = () => r() < 0.7, bal = fl > 1 && r() < 0.85;
  for (let f = 0; f < fl; f++) {
    const y = 1.65 + f * 2.7, n = Math.max(1, Math.floor(w / 3.1)), m = Math.max(1, Math.floor(d / 3.4)), W2 = (f ? ww : w) / 2, D2 = (f ? dd : d) / 2;
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w; if (!(f === 0 && i === n >> 1)) ventana(b, t, r, x, y, D2, 0, cont, marco, lit()); if (i & 1 || n < 3) ventana(b, t, r, x, y, -D2, Math.PI, cont, marco, lit(), false); }
    for (let i = 0; i < m; i++) { const z = ((i + 0.5) / m - 0.5) * d; ventana(b, t, r, W2, y, z, Math.PI / 2, cont, marco, lit(), r() < 0.5); ventana(b, t, r, -W2, y, z, -Math.PI / 2, cont, marco, lit(), r() < 0.5); }
  }
  if (rh > 2.6) ventana(b, t, r, 0, H + rh * 0.34, dd / 2, 0, null, marco, lit());
  // Puerta, umbral, farol y lo que se deja en la entrada.
  const n = Math.max(1, Math.floor(w / 3.1)), px = (((n >> 1) + 0.5) / n - 0.5) * w, fz = d / 2;
  b.mat(K.PIE).box(1.05, 2.1, 0.1, px, 1.12, fz + 0.03, [C.vino, C.verde, C.roble, C.azul][(r() * 4) | 0]).mat(0); t.box(1.35, 0.16, 0.2, px, 2.26, fz + 0.06, C.oscura); for (const s of [-1, 1]) t.box(0.14, 2.2, 0.18, px + s * 0.6, 1.1, fz + 0.05, C.oscura); t.box(0.05, 0.16, 0.06, px + 0.38, 1.1, fz + 0.11, C.oro);
  t.mat(K.PIEDRA).box(1.9, 0.3, 1.1, px, 0.0, fz + 0.55, C.piedra).mat(0); if (r() < 0.65) corona(t, px, 1.65, fz + 0.12); farol(t, px + 0.95, 1.95, fz + 0.32);
  if (bal) { // balcón corrido
    const bw = w * 0.86, by = h1 + 0.12, bz = dd / 2 + 0.55; b.mat(K.TABLA).box(bw, 0.13, 1.15, 0, by, bz, mad); b.mat(K.PIE).box(bw, 0.78, 0.05, 0, by + 0.5, bz + 0.52, mad); for (const s of [-1, 1]) b.box(0.05, 0.78, 1.05, (s * bw) / 2, by + 0.5, bz, mad); b.mat(0).box(bw + 0.1, 0.08, 0.14, 0, by + 0.93, bz + 0.52, C.oscura);
    cojin(t, bw, 0.13, 0.17, 0, by + 0.97, bz + 0.52, 0, 5); for (const s of [-0.42, 0, 0.42]) t.box(0.13, 0.13, 1.1, s * w, by - 0.14, bz, C.oscura); for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * bw * 0.84; t.box(0.8, 0.2, 0.2, x, by + 0.62, bz + 0.65, C.abeto, { sn: 0.9 }); t.box(0.1, 0.12, 0.06, x + 0.2, by + 0.6, bz + 0.77, C.rojo); }
  } else t.mat(K.TABLA).box(2.0, 0.1, 1.2, px, 2.55, fz + 0.6, mad, { rx: 0.18, sn: 1 }).mat(0);
  // Chimenea
  const cx = w * 0.2 * (r() < 0.5 ? 1 : -1), cz = d * (r() * 0.4 - 0.2), cy = y0 + RH * (1 - Math.abs(cx) / hw); b.mat(K.PIEDRA).box(0.8, 2.4, 0.8, cx, cy + 0.7, cz, C.piedra).mat(0); b.box(0.98, 0.1, 0.98, cx, cy + 1.92, cz, C.pizarra); t.cyl(0.13, 0.11, 0.4, 7, cx, cy + 1.96, cz, C.vino); cojin(b, 0.98, 0.26, 0.98, cx, cy + 1.95, cz, 0, 4);
  // Leñera, esquíes en la pared, banco
  if (r() < 0.6) { const s = r() < 0.5 ? 1 : -1, z = d * (r() * 0.3 - 0.15), l = 1.8 + r() * 1.6; b.mat(K.LENA).box(0.5, 1.15, l, s * (w / 2 + 0.36), 0.55, z, C.pino); b.mat(K.TABLA).box(0.95, 0.07, l + 0.4, s * (w / 2 + 0.45), 1.42, z, C.viejo, { rz: -s * 0.22 }).mat(0); cojin(t, 0.95, 0.24, l + 0.35, s * (w / 2 + 0.46), 1.42, z, 0, 5); }
  if (r() < 0.5) for (let i = 0; i < 2 + r() * 4; i++) { const x = px - 1.35 - i * 0.24, q = [C.rojo, C.azul, C.mostaza, C.blanco, C.verde][(r() * 5) | 0]; if (Math.abs(x) < w / 2 - 0.2) for (const e of [-0.05, 0.05]) t.box(0.085, 1.7, 0.03, x + e, 0.95, fz + 0.22, q, { rx: -0.14 }); }
  else if (w > 9) { const x = px - 1.9; t.mat(K.TABLA).box(1.5, 0.07, 0.42, x, 0.5, fz + 0.4, C.pino); t.box(1.5, 0.4, 0.06, x, 0.85, fz + 0.2, C.pino, { rx: -0.12 }).mat(0); for (const s of [-0.6, 0.6]) t.box(0.08, 0.5, 0.36, x + s, 0.24, fz + 0.4, C.oscura); cojin(t, 1.45, 0.09, 0.4, x, 0.53, fz + 0.4, 0, 4); }
  return { H: y0 + RH, cx, cy: cy + 2.4, cz, px, fz };
}

/** Nieve apoyada contra las paredes de una planta rectangular. g(lx, lz) = suelo local. */
function faldon(b, r, w, d, g, door) {
  const s1 = r() * 9, s2 = r() * 9; b.mat(K.NIEVE).grid(84, 7, (u, v) => {
    const a = u * TAU, c = Math.cos(a), s = Math.sin(a), k = Math.min((w / 2) / Math.max(1e-4, Math.abs(c)), (d / 2) / Math.max(1e-4, Math.abs(s))), R = k * (1 + (v * (1.7 + 0.55 * Math.sin(a * 5 + s1) + 0.35 * Math.sin(a * 13 + s2) + 0.16 * Math.sin(a * 31 + s1))) / k), x = c * R, z = s * R;
    let h = 0.42 + 0.26 * Math.sin(a * 3 + s1) + 0.16 * Math.sin(a * 7 + s2); if (door !== null && z > 0) h *= smooth(0.7, 1.7, Math.abs(x - door)); return [x, g(x, z) + Math.max(0.03, h) * Math.pow(1 - v, 1.8) - 0.16 * v * v, z];
  }, C.nieve, { up: [1, 0.6, 0], flat: (u, v) => smooth(0.35, 0.8, v) }).mat(0);
}

function iglesia(b, t, r) {
  const P = K.PIEDRA, s2 = C.piedra2, hw = 5.3, rh = 5.4, y0 = 6.0, L = Math.hypot(hw, rh), an = Math.atan2(rh, hw);
  b.mat(P).box(9.6, 2.6, 17.6, 0, -0.9, -4, C.piedra); b.box(9, 7.6, 17, 0, 3.0, -4, s2); for (const q of [4.5, -12.5]) { const f = q > 0 ? 1 : -1; b.tri([-4.5 * f, 6.7, q], [4.5 * f, 6.7, q], [0, 11.3, q], s2); }
  b.cyl(3.5, 3.5, 6.2, 18, 0, -0.6, -12.6, s2, { cap: false }); b.mat(K.LAJA).cyl(3.95, 0.1, 2.6, 18, 0, 5.5, -12.6, C.pizarra, { sn: 0.95 });
  for (const s of [1, -1]) { b.mat(K.LAJA).box(L, 0.2, 18.2, (s * hw) / 2, y0 + rh / 2, -4, C.pizarra, { rz: -s * an }); b.mat(P); for (const z of [-10.6, -6.6, -2.6, 1.6]) { b.box(0.9, 5.6, 0.9, s * 4.75, 1.8, z, C.piedra, { taper: 0.8, sn: 1 }); } b.mat(0); for (const z of [-8.6, -4.6, -0.5]) { b.push(s * 4.5, 3.9, z, (s * Math.PI) / 2); b.mat(K.VIDRIO).box(0.72, 2.3, 0.05, 0, 0, 0.01, [1.0, 0.55, 0.25], { em: 0.8 }); b.mat(P).box(1.1, 0.24, 0.3, 0, -1.3, 0.1, C.piedra, { sn: 1 }); b.cyl(0.52, 0.52, 0.26, 12, 0, 1.12, -0.1, C.piedra, { rx: Math.PI / 2 }); b.mat(0).cyl(0.36, 0.36, 0.05, 12, 0, 1.12, 0.17, C.luz, { rx: Math.PI / 2, em: 0.6 }); b.pop(); } carambanos(t, r, s * (hw - 0.02), y0 - 0.02, -12.8, 4.9, 1.3); }
  manto(b, hw + 0.06, y0 + 0.1, rh, 9.15, 0.62, 2.2, 18, 16); b.push(0, 0, -4); b.pop();
  // Torre con cuerpo de campanas, reloj, cornisas y chapitel nevado.
  b.mat(P).box(5.4, 2.8, 5.4, 0, -0.9, 6.4, C.piedra); b.box(5, 20.6, 5, 0, 9.4, 6.4, s2); for (const y of [7.6, 13.2, 19.7]) b.box(5.5, 0.34, 5.5, 0, y, 6.4, C.piedra, { sn: 0.7 }); b.mat(0);
  for (let i = 0; i < 4; i++) { b.push(0, 16.4, 6.4, (i * Math.PI) / 2); for (const x of [-0.95, 0.95]) { b.box(1.15, 2.6, 0.08, x, -0.1, 2.5, C.hierro); b.cyl(0.575, 0.575, 0.08, 12, x, 1.2, 2.46, C.hierro, { rx: Math.PI / 2 }); b.box(0.9, 1.6, 0.04, x, -0.4, 2.55, C.luz, { em: 0.35 }); b.cyl(0.42, 0.18, 0.62, 10, x, -0.35, 2.62, C.oro); } b.mat(P).box(0.3, 2.7, 0.3, 0, -0.1, 2.55, C.piedra).mat(0); b.pop(); b.push(0, 10.6, 6.4, (i * Math.PI) / 2); if (i & 1) b.box(0.4, 1.6, 0.06, 0, 0, 2.5, C.hierro); b.pop(); }
  for (const [z, q] of [[8.96, 0], [3.86, Math.PI]]) { b.push(0, 11.3, z, q); b.cyl(1.15, 1.15, 0.1, 24, 0, 0, 0, C.blanco, { rx: Math.PI / 2, em: 0.55 }); b.tube(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * TAU) * 1.15, Math.sin((i / 24) * TAU) * 1.15, 0.08]), 0.08, 5, C.hierro, { closed: true }); b.box(0.09, 0.85, 0.05, 0, 0.36, 0.13, C.hierro); b.box(0.6, 0.09, 0.05, 0.26, 0, 0.13, C.hierro); for (let i = 0; i < 12; i++) b.box(0.05, 0.16, 0.03, Math.sin((i / 12) * TAU) * 0.95, Math.cos((i / 12) * TAU) * 0.95, 0.11, C.hierro, { rz: -(i / 12) * TAU }); b.pop(); }
  b.mat(K.LAJA); for (let i = 0; i < 4; i++) { b.push(0, 19.85, 6.4, (i * Math.PI) / 2); for (let j = 0; j < 3; j++) { const f = (k) => [[2.95, 0], [1.75, 2.6], [0.85, 5.8], [0.05, 9.6]][k], [r0, h0] = f(j), [r1, h1] = f(j + 1); b.quad([-r0, h0, r0], [r0, h0, r0], [r1, h1, r1], [-r1, h1, r1], C.pizarra, 0, j ? 0.35 : 0.8); } b.pop(); } b.mat(0); b.cyl(0.05, 0.04, 1.5, 5, 0, 29.0, 6.4, C.hierro); b.box(0.7, 0.06, 0.06, 0, 30.0, 6.4, C.hierro); b.ball(0.16, 0, 29.3, 6.4, C.oro, { seg: 8 });
  for (let i = 0; i < 4; i++) { t.push(0, 19.85, 6.4, (i * Math.PI) / 2); carambanos(t, r, 2.75, -0.1, -2.6, 2.6, 1.2); t.pop(); }
  // Pórtico
  b.mat(P); for (let k = 0; k < 3; k++) b.cyl(1.62 - k * 0.22, 1.62 - k * 0.22, 0.16, 18, 0, 2.5, 8.86 + 0.16 * (2 - k) - 0.1, k & 1 ? C.piedra : s2, { rx: Math.PI / 2 }); for (const s of [-1, 1]) b.box(0.55, 2.7, 0.55, s * 1.4, 1.2, 9.0, C.piedra); b.box(4.6, 0.3, 2.2, 0, -0.1, 9.7, C.piedra, { sn: 0.6 }); b.mat(K.PIE).box(2.3, 2.6, 0.12, 0, 1.25, 8.96, C.roble).mat(0); b.cyl(1.14, 1.14, 0.1, 16, 0, 2.5, 8.99, C.roble, { rx: Math.PI / 2 }); corona(t, 0, 2.7, 9.2, 0.5); farol(t, 2.1, 2.9, 9.3); farol(t, -2.1, 2.9, 9.3);
}

/** Puesto de mercadillo: mostrador hacia +z. */
function puesto(b, t, r, A, B) {
  b.mat(K.TABLA).box(3.2, 1.0, 0.12, 0, 0.5, 1.0, C.pino); b.box(3.2, 2.4, 0.1, 0, 1.2, -1.0, C.pino); for (const s of [-1, 1]) b.box(0.1, 2.3, 2.0, s * 1.55, 1.15, 0, C.pino); b.box(3.5, 0.08, 0.6, 0, 1.03, 1.15, C.roble).mat(0);
  b.quad([-1.5, 1.05, -0.93], [1.5, 1.05, -0.93], [1.5, 2.3, -0.93], [-1.5, 2.3, -0.93], C.luz, 0.75); t.box(2.6, 0.06, 0.4, 0, 1.75, -0.7, C.roble); for (const s of [-1, 1]) b.box(0.1, 2.5, 0.1, s * 1.6, 1.25, 1.1, C.oscura);
  for (let i = 0; i < 9; i++) { const x = -1.35 + i * 0.335, q = [C.rojo, C.mostaza, C.verde, C.blanco, C.ocre, C.vino][(r() * 6) | 0]; r() < 0.5 ? t.box(0.2, 0.14 + r() * 0.2, 0.22, x, 1.17, 1.05 + r() * 0.15, q) : t.ball(0.1, x, 1.17, 1.08, q, { seg: 6 }); if (i < 8) t.ball(0.085, x + 0.12, 1.87, -0.68, q, { seg: 5 }); }
  for (let i = 0; i < 10; i++) { const x = -1.8 + i * 0.36; b.quad([x, 2.28, 1.95], [x + 0.36, 2.28, 1.95], [x + 0.36, 2.72, 0.95], [x, 2.72, 0.95], i & 1 ? A : B, 0.05); b.quad([x, 2.02, 1.96], [x + 0.36, 2.02, 1.96], [x + 0.36, 2.28, 1.95], [x, 2.28, 1.95], i & 1 ? A : B, 0.05); }
  b.push(0, 0, -0.05); manto(b, 1.95, 2.42, 0.85, 1.35, 0.26, r() * 9, 10, 6); b.pop(); for (const s of [1, -1]) b.box(2.12, 0.1, 2.6, s * 0.97, 2.84, -0.05, C.oscura, { rz: -s * 0.41 });
  for (let i = 0; i < 11; i++) t.box(0.07, 0.09, 0.07, -1.75 + i * 0.35, 1.97, 2.0, [[1, 0.2, 0.1], [1, 0.7, 0.2], [0.3, 0.6, 1], [0.3, 1, 0.4]][i & 3], { em: 2.4 });
}

/** Coche aparcado con nieve encima. */
function coche(b, t, r) {
  const q = [C.rojo, C.azul, C.verde, C.blanco, C.mostaza, C.acero, C.vino][(r() * 7) | 0], v = r() < 0.4;
  b.hull(1.75, 0.95, 4.1, 0, 0.72, 0, q, { rows: 10, seg: 16, e: 0.42, nose: 6 }); b.box(1.5, 0.62, v ? 2.9 : 2.0, 0, 1.36, v ? -0.35 : -0.2, C.hierro, { taper: 0.82 }); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.cyl(0.33, 0.33, 0.22, 12, x * 0.88 + 0.11, 0.33, z * 1.28, C.goma, { rz: Math.PI / 2 });
  cojin(b, 1.42, 0.34, v ? 2.7 : 1.8, 0, 1.64, v ? -0.35 : -0.2, 0, 7); cojin(b, 1.5, 0.2, 1.1, 0, 1.12, 1.35, 0, 5); if (!v) cojin(b, 1.45, 0.18, 0.7, 0, 1.12, -1.6, 0, 4); for (const s of [-0.6, 0.6]) { t.box(0.26, 0.14, 0.05, s, 0.78, 2.04, C.blanco); t.box(0.22, 0.13, 0.05, s, 0.8, -2.04, C.rojo, { em: 0.25 }); }
}
/** Máquina pisapistas: pala delante (+z), cadenas y fresa detrás. */
export function pisapistas(b, t) {
  for (const s of [-1, 1]) { const T = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * TAU, x = Math.cos(a), y = Math.sin(a); T.push([s * 1.62, 0.55 + y * 0.52 + (x > 0 && y < 0 ? 0.06 : 0), Math.sign(x) * Math.pow(Math.abs(x), 0.35) * 2.45]); } for (let i = 0; i < 26; i++) { const p = T[i], q = T[i + 1], a = Math.atan2(q[1] - p[1], q[2] - p[2]); b.box(1.15, 0.10, Math.hypot(q[1] - p[1], q[2] - p[2]) + 0.06, p[0], (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, i & 1 ? C.goma : C.hierro, { rx: -a }); } for (let i = 0; i < 5; i++) b.cyl(0.36, 0.36, 0.5, 12, s * 1.62 + 0.25, 0.52, -1.7 + i * 0.85, C.hierro, { rz: Math.PI / 2 }); }
  b.hull(2.1, 0.9, 5.0, 0, 1.25, -0.1, C.rojo, { rows: 10, seg: 20, e: 0.4, nose: 7 }); b.box(2.5, 0.28, 2.6, 0, 1.45, -1.3, C.rojo); b.box(2.0, 1.35, 1.9, 0, 2.15, 0.65, C.hierro, { taper: 0.84 }); b.box(1.86, 0.14, 1.7, 0, 2.9, 0.6, C.rojo); for (const s of [-1, 1]) b.box(0.09, 1.3, 0.09, s * 0.86, 2.2, 1.5, C.rojo, { rx: -0.09 }); cojin(b, 1.75, 0.16, 1.6, 0, 2.97, 0.6, 0, 5);
  b.mat(0).grid(12, 5, (u, v) => { const x = (u * 2 - 1) * 2.7, a = (v - 0.45) * 1.5; return [x, 0.62 + Math.sin(a) * 0.62, 3.35 + (1 - Math.cos(a)) * 0.45 + Math.pow(Math.abs(u * 2 - 1), 3) * 0.5]; }, C.mostaza, { up: [0, 0, 1] }); b.grid(12, 5, (u, v) => { const x = (u * 2 - 1) * 2.7, a = (v - 0.45) * 1.5; return [x, 0.62 + Math.sin(a) * 0.62, 3.29 + (1 - Math.cos(a)) * 0.45 + Math.pow(Math.abs(u * 2 - 1), 3) * 0.5]; }, C.hierro, { up: [0, 0, -1] }); for (const s of [-0.8, 0.8]) b.bar([s, 0.8, 2.2], [s, 0.6, 3.35], 0.09, C.hierro, 6);
  b.box(4.6, 0.5, 0.7, 0, 0.42, -3.2, C.hierro, { sn: 0.5 }); b.box(4.6, 0.08, 0.7, 0, 0.12, -3.7, C.mostaza, { rx: 0.2 }); for (const s of [-1, 1]) b.bar([s * 0.7, 0.9, -2.3], [s * 0.7, 0.5, -3.1], 0.08, C.acero, 6); for (const s of [-0.7, 0.7]) { t.cyl(0.13, 0.13, 0.1, 10, s, 3.08, 1.35, [1, 0.9, 0.7], { rx: Math.PI / 2, em: 1.6 }); } t.cyl(0.1, 0.08, 0.22, 8, 0, 3.0, -0.1, [1, 0.5, 0.05], { em: 2.2 });
}
function muneco(b, x, y, z, a, k = 1) { b.push(x, y, z, a, 0, 0, k); b.mat(K.NIEVE); b.ball(0.52, 0, 0.42, 0, C.nieve, { seg: 14, sy: 0.92 }); b.ball(0.38, 0, 1.13, 0, C.nieve, { seg: 12 }); b.ball(0.27, 0, 1.67, 0, C.nieve, { seg: 12 }); b.mat(0); b.cyl(0.05, 0.004, 0.3, 6, 0, 1.68, 0.25, rgb(0xe8701a), { rx: Math.PI / 2 }); for (const s of [-0.09, 0.09]) b.ball(0.032, s, 1.76, 0.24, C.hierro, { seg: 5 }); for (const q of [1.0, 1.18, 1.34]) b.ball(0.035, 0, q, 0.36, C.hierro, { seg: 5 }); b.cyl(0.3, 0.3, 0.04, 12, 0, 1.87, 0, C.hierro); b.cyl(0.19, 0.18, 0.32, 12, 0, 1.89, 0, C.hierro); b.tube(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * 0.29, 1.43, Math.sin((i / 12) * TAU) * 0.29]), 0.07, 5, C.rojo, { closed: true }); b.box(0.13, 0.45, 0.05, 0.14, 1.2, 0.36, C.rojo); for (const s of [-1, 1]) b.bar([s * 0.3, 1.25, 0], [s * 0.95, 1.55, 0.1], 0.022, C.oscura, 4); b.pop(); }

/** Luces, bolas y estrella del abeto de la plaza (el árbol lo pone el bosque). */
function adornos(b, t, h) {
  const r = rng(12), lc = [[1, 0.14, 0.08], [1, 0.62, 0.12], [0.12, 0.45, 1], [0.15, 1, 0.3], [1, 0.85, 0.6]];
  // Radio y caída de las puntas de las ramas, como en el modelo del abeto.
  const P = (k, a, q) => { const R = 0.265 * h * Math.pow(1 - k * 0.93, 0.86) * q, y = h * (0.09 + 0.86 * Math.pow(k, 0.92)) - 0.55 * (0.55 + 0.7 * (1 - k)) * R * 0.80; return [Math.cos(a) * R, Math.max(0.35, y), Math.sin(a) * R]; };
  let p = null; for (let i = 0; i < 230; i++) { const k = 0.02 + 0.93 * Math.pow(i / 230, 1.12), q = P(k, k * 74, 0.90 + 0.09 * Math.sin(i * 7.3)); t.box(0.12, 0.12, 0.12, q[0], q[1], q[2], lc[i % 5], { em: 2.6, ry: i }); if (p) t.bar(p, q, 0.012, C.hierro, 3, { cap: false }); p = q; }
  for (let i = 0; i < 64; i++) { const k = 0.03 + 0.86 * (i / 64), q = P(k, i * 2.4, 0.86 + r() * 0.12), c = [C.rojo, C.oro, C.acero][i % 3]; t.ball(0.13 + r() * 0.07, q[0], q[1] - 0.14, q[2], c, { seg: 8 }); }
  b.push(0, h * 1.03, 0); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + Math.PI / 2, f = (w, R) => [Math.cos(w) * R, Math.sin(w) * R, 0]; for (const z of [0.13, -0.13]) { const A = f(a, 0.72), L = f(a + TAU / 10, 0.29), M = f(a - TAU / 10, 0.29), y = [1, 0.75, 0.25]; z > 0 ? (b.tri([0, 0, z], A, L, y, 3), b.tri([0, 0, z], M, A, y, 3)) : (b.tri([0, 0, z], L, A, y, 3), b.tri([0, 0, z], A, M, y, 3)); } } b.pop();
  // Regalos al pie
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + r() * 0.3, R = 1.5 + r() * 1.3, w = 0.4 + r() * 0.5, H = 0.3 + r() * 0.5, c = [C.rojo, C.azul, C.verde, C.mostaza, C.vino][(r() * 5) | 0], x = Math.cos(a) * R, z = Math.sin(a) * R, ry = r() * 3; t.box(w, H, w * 0.8, x, H / 2, z, c, { ry }); t.box(w * 1.02, H * 1.02, 0.08, x, H / 2, z, C.blanco, { ry }); t.box(0.08, H * 1.02, w * 0.82, x, H / 2, z, C.blanco, { ry }); }
}

/** Guirnalda de bombillas entre dos puntos. */
function guirnalda(t, a, b, sag, cols = null) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.round(L / 0.75)), P = (k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k) - sag * 4 * k * (1 - k), lerp(a[2], b[2], k)]; let p = P(0);
  for (let i = 1; i <= n; i++) { const q = P(i / n); if (i % 2 === 0 || i === n) { t.bar(p, q, 0.012, C.hierro, 3, { cap: false }); p = q; } if (i < n) t.box(0.085, 0.13, 0.085, q[0], q[1] - 0.09, q[2], cols ? cols[i % cols.length] : [1, 0.62, 0.26], { em: 2.7 }); }
}

export const CALLES = [[[-355, 2050], [-240, 2095], [-140, 2125], [-40, 2120], [70, 2165]], [[-150, 2125], [-170, 2200], [-230, 2270]], [[-60, 2118], [-40, 2060], [10, 2010]]];
/** Curva suave por los puntos (Catmull-Rom), igual que en el generador del mundo. */
function curva(P, step = 3) { const out = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } } out.push(P[P.length - 1]); return out; }
const ARBOL = ABETO_PLAZA, IGLESIA = [-138, 2085, 0.35];

/** Levanta el pueblo entero dentro de Props. */
export function pueblo(P) {
  const { hf } = P, b = new GeoB(), t = new GeoB(), r = rng(77), roads = CALLES.map((c) => new Track(curva(c))), evita = [[-117, 2112, 29]], DOM = typeof document !== 'undefined', q = {};
  for (const h of hf.world.houses) {
    const y = hf.at(h.x, h.z), S = Math.sin(h.a), Q = Math.cos(h.a), W = (lx, lz) => [h.x + lx * Q + lz * S, h.z - lx * S + lz * Q], g = (lx, lz) => hf.at(...W(lx, lz)) - y;
    b.push(h.x, y, h.z, h.a); t.push(h.x, y, h.z, h.a); const c = casa(b, t, r, h); faldon(b, r, h.w + 0.3, h.d + 0.3, g, c.px); b.pop(); t.pop();
    P._block(h.x, h.z, h.a, h.w + 0.6, h.d + 0.6, y - 2, y + c.H * 0.86); evita.push([...W(c.px, h.d / 2 + 5), 2.6]);
    if (r() < 0.62) { const [x, z] = W(c.cx, c.cz); P.smoke.push([x, y + c.cy, z]); }
    if (r() < 0.8) { const [x, z] = W(c.px, h.d / 2 + 2.6); P.lamps.push([x, z, 0.16, 6]); }
  }
  { const [x, z, a] = IGLESIA, y = hf.at(x, z); b.push(x, y, z, a); t.push(x, y, z, a); iglesia(b, t, r); faldon(b, r, 9.7, 24.5, (lx, lz) => hf.at(x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)) - y, 0); b.pop(); t.pop(); P._block(x + Math.sin(a) * -1.5, z + Math.cos(a) * -1.5, a, 9, 25, y - 2, y + 20); P.lamps.push([x + Math.sin(a) * 13, z + Math.cos(a) * 13, 0.26, 9]); }
  { const [x, z] = ARBOL, y = hf.at(x, z); b.push(x, y, z); t.push(x, y, z); adornos(b, t, ARBOL[2]); b.pop(); t.pop(); P.lamps.push([x, z, 0.30, 11]); }
  // Farolas: una cada 26 m, alternando acera, enlazadas con guirnaldas.
  const pole = (x, z, h = 4.3) => { const y = hf.at(x, z); b.push(x, y, z); b.cyl(0.10, 0.05, h, 7, 0, 0, 0, C.hierro); b.cyl(0.17, 0.12, 0.5, 8, 0, -0.1, 0, C.hierro); for (let i = 0; i < 4; i++) b.bar([0, h - 0.25, 0], [Math.cos(i * 1.571) * 0.24, h + 0.02, Math.sin(i * 1.571) * 0.24], 0.018, C.hierro, 4); b.box(0.34, 0.46, 0.34, 0, h + 0.26, 0, [1, 0.62, 0.28], { em: 2.6, taper: 1.25 }); b.cyl(0.36, 0.06, 0.26, 4, 0, h + 0.5, 0, C.hierro, { ry: Math.PI / 4 }); b.pop(); cojin(b, 0.56, 0.2, 0.56, x, y + h + 0.62, z, 0, 4); P.lamps.push([x, z, 0.34, 8.5]); P.trees.add(x, y, z, 0.1, 4); return [x, y + h, z]; };
  roads.forEach((R, k) => { let prev = null; for (let s = k ? 17 : 8, i = 0; s < R.length - 3; s += 26, i++) { R.at(s, q); const o = i & 1 ? 5.3 : -5.3, p = pole(q.x + q.dz * o, q.z - q.dx * o); if (prev) guirnalda(t, prev, p, 1.0); prev = p; } });
  // Plaza: puestos alrededor del abeto y un techo de luces.
  { const [x, z] = ARBOL, y = hf.at(x, z), pal = [[C.rojo, C.blanco], [C.verde, C.blanco], [C.mostaza, C.vino], [C.azul, C.blanco], [C.rojo, C.mostaza]]; [3.35, 4.05, 4.75, 5.55, 0.02].forEach((a, i) => { const R = 11.2, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R, py = hf.at(px, pz), ry = Math.atan2(x - px, z - pz); if (Math.hypot(px - IGLESIA[0], pz - IGLESIA[1]) < 13) return; b.push(px, py - 0.05, pz, ry); t.push(px, py - 0.05, pz, ry); puesto(b, t, r, ...pal[i]); b.pop(); t.pop(); P._block(px, pz, ry, 3.4, 2.4, py - 1, py + 2.8); P.lamps.push([x + Math.cos(a) * (R - 2.6), z + Math.sin(a) * (R - 2.6), 0.30, 3.6]); });
    for (let i = 0; i < 7; i++) { const a = 0.45 + (i / 7) * TAU, R = 15.5, px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R; if (Math.hypot(px - IGLESIA[0], pz - IGLESIA[1] + 3) < 14) continue; const p = pole(px, pz, 4.8); guirnalda(t, p, [x, y + 10.6, z], 1.6, i & 1 ? null : [[1, 0.2, 0.1], [1, 0.7, 0.2], [0.25, 0.55, 1], [0.25, 1, 0.4]]); }
    // Fuente helada
    { const fx = -157, fz = 2110, fy = hf.at(fx, fz); b.push(fx, fy, fz); b.mat(K.PIEDRA).cyl(2.3, 2.2, 0.8, 20, 0, -0.1, 0, C.piedra).mat(0); b.mat(K.HIELO).cyl(1.95, 1.95, 0.06, 20, 0, 0.68, 0, C.hielo); b.mat(K.PIEDRA).cyl(0.42, 0.3, 1.7, 10, 0, 0.5, 0, C.piedra2); b.cyl(0.5, 1.05, 0.3, 14, 0, 2.05, 0, C.piedra2).mat(0); cojin(b, 1.9, 0.3, 1.9, 0, 2.33, 0, 0, 8); b.mat(K.NIEVE).tube(Array.from({ length: 22 }, (_, i) => [Math.cos((i / 22) * TAU) * 2.12, 0.74, Math.sin((i / 22) * TAU) * 2.12]), 0.2, 6, C.nieve, { closed: true }).mat(0); t.mat(K.HIELO); for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, l = 0.5 + r() * 0.95; t.cyl(0.06 + r() * 0.05, 0.004, l, 5, Math.cos(a) * 0.98, 2.1, Math.sin(a) * 0.98, C.hielo, { rx: Math.PI, cap: false }); } t.mat(0); b.pop(); P.trees.add(fx, fy, fz, 2.2, 2.2); evita.push([fx, fz, 5]); }
    for (const [mx, mz, ma, k] of [[-103.5, 2107.5, -0.6, 1], [-124, 2096, 0.7, 1.15], [-196, 2099, 2.6, 0.9], [-70, 2110, 0.2, 1], [-157, 2160, 1.2, 1.05]]) { muneco(b, mx, hf.at(mx, mz) - 0.05, mz, ma, k); P.trees.add(mx, hf.at(mx, mz), mz, 0.5, 1.6, 1); }
  }
  // Coches arrimados a la acera y la máquina pisapistas al pie de las pistas.
  for (const [k, s, o] of [[0, 34, 3.5], [0, 60, -3.5], [0, 96, 3.5], [0, 122, 3.5], [0, 152, -3.5], [0, 332, 3.5], [0, 372, -3.5], [0, 404, 3.5], [1, 58, 3.4], [1, 116, -3.4], [2, 66, 3.4]]) { const R = roads[k]; if (s > R.length - 8) continue; R.at(s, q); const x = q.x + q.dz * o, z = q.z - q.dx * o, y = hf.at(x, z), a = Math.atan2(q.dx, q.dz) + (o > 0 ? Math.PI : 0); b.push(x, y + 0.02, z, a); t.push(x, y + 0.02, z, a); coche(b, t, r); b.pop(); t.pop(); P._block(x, z, a, 2, 4.3, y - 1, y + 1.7); }
  for (const [x, z, a] of [[-78, 1992, 2.5], [334, 372, -0.7]]) { const y = hf.at(x, z), n = hf.normal(x, z, 3, {}), S = Math.sin(a), Q = Math.cos(a), px = Math.atan2(-(n.x * S + n.z * Q), n.y), pr = Math.atan2(n.x * Q - n.z * S, n.y); b.push(x, y - 0.1, z, a, -px, -pr); t.push(x, y - 0.1, z, a, -px, -pr); pisapistas(b, t); b.pop(); t.pop(); P._block(x, z, a, 5.2, 7.6, y - 1, y + 2.6); }
  // Cercas de madera en las casas sueltas.
  hf.world.houses.slice(52).forEach((h) => { const S = Math.sin(h.a), Q = Math.cos(h.a), ring = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => [u * (h.w / 2 + 4.5), v * (h.d / 2 + 5.5)]); ring.forEach((p0, i) => { const p1 = ring[(i + 1) % 4], n = Math.round(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 2.2); let prev = null; for (let k = 0; k <= n; k++) { const lx = lerp(p0[0], p1[0], k / n), lz = lerp(p0[1], p1[1], k / n); if (i === 0 && Math.abs(lx) < 1.8) { prev = null; continue; } const x = h.x + lx * Q + lz * S, z = h.z - lx * S + lz * Q, y = hf.at(x, z); t.box(0.13, 1.5, 0.13, x, y + 0.35, z, C.viejo, { sn: 1, ry: h.a }); if (prev) for (const e of [0.45, 0.88]) t.bar([prev[0], prev[1] + e, prev[2]], [x, y + e, z], 0.05, C.viejo, 5, { sn: 0.9, cap: false }); prev = [x, y, z]; } }); });
  // Cordones de nieve apartada a los lados de la calle, abiertos en puertas y cruces.
  roads.forEach((R, k) => { for (const sd of [-1, 1]) { const n = Math.ceil(R.length / 0.9), s0 = r() * 50, gap = (x, z) => { let m = 1; for (const [ex, ez, er] of evita) m = Math.min(m, smooth(er, er + 1.6, Math.hypot(x - ex, z - ez))); roads.forEach((o, j) => { if (j !== k) { o.nearest(x, z, -1, 0, q); m = Math.min(m, smooth(4.4, 6.6, Math.abs(q.d))); } }); return m; };
    const col = []; for (let i = 0; i <= n; i++) { const s = (i / n) * R.length; R.at(s, q); const o = (4.15 + 0.35 * Math.sin(s * 0.31 + s0) + 0.2 * Math.sin(s * 0.93)) * sd, x = q.x + q.dz * o, z = q.z - q.dx * o, dx = q.dz * sd, dz = -q.dx * sd; col.push([x, z, dx, dz, gap(x, z) * (0.50 + 0.22 * Math.sin(s * 0.47 + s0 * 2) + 0.16 * Math.sin(s * 1.7 + s0) + 0.10 * Math.sin(s * 3.9)) * smooth(0, 5, s) * smooth(R.length, R.length - 5, s)]); }
    b.mat(K.NIEVE).grid(n, 6, (u, v) => { const f = u * n, i = Math.min(n - 1, Math.floor(f)), w = f - i, A = col[i], B = col[i + 1], x0 = lerp(A[0], B[0], w), z0 = lerp(A[1], B[1], w), e = (v - 0.42) * 2.3, x = x0 + lerp(A[2], B[2], w) * e, z = z0 + lerp(A[3], B[3], w) * e, h = lerp(A[4], B[4], w), pr = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 0.8))), 0.8); return [x, hf.at(x, z) - 0.08 - 0.22 * Math.pow(Math.abs(v * 2 - 1), 3) + h * pr * (1 + 0.15 * Math.sin(u * n * 2.1 + v * 7)) + Math.min(0.08, h) * 0.6, z]; }, C.nieve, { flat: (u, v) => smooth(0.55, 0.95, Math.abs(v * 2 - 1)) }).mat(0); } });
  // Arco de bienvenida
  if (DOM) { const R = roads[0]; for (const [s, txt] of [[22, 'VALDENIEVE'], [R.length - 30, 'BUEN VIAJE']]) { R.at(s, q); const y = hf.at(q.x, q.z), a = Math.atan2(q.dx, q.dz) + (s < 100 ? Math.PI : 0); b.push(q.x, y, q.z, a); for (const sd of [-1, 1]) { b.mat(K.PIEDRA).box(0.9, 1.5, 0.9, sd * 5.2, 0.4, 0, C.piedra).mat(0); b.box(0.36, 5.4, 0.36, sd * 5.2, 2.7, 0, C.oscura); b.bar([sd * 5.2, 3.7, 0], [sd * 3.8, 5.1, 0], 0.11, C.oscura, 6); } b.box(11.6, 0.34, 0.4, 0, 5.3, 0, C.oscura); b.mat(K.TABLA).box(6.6, 1.05, 0.12, 0, 4.45, 0, C.roble).mat(0); cojin(b, 11.4, 0.3, 0.46, 0, 5.46, 0, 0, 8); b.pop(); const g = new THREE.PlaneGeometry(6.2, 0.86), m = signMat(label(txt, { w: 1024, h: 142, bg: '#4a2d1a', fg: '#ffe9c4', k: 0.74 })); for (const f of [0, Math.PI]) { const o = P._add(g, m, false); o.position.set(q.x + Math.sin(a + f) * 0.08, y + 4.45, q.z + Math.cos(a + f) * 0.08); o.rotation.y = a + f; } } }
  P.village = P._add(b.build(), P.solid); P.villageFine = P._add(t.build(), P.solid); P.villageFine.userData.c = new THREE.Vector3(-150, 0, 2110);
  P.group.add(calzada(hf, roads));
}

/** Calzada: nieve pisada y sucia con roderas, fundida con la de alrededor. */
function calzada(hf, roads) {
  const v = [], uv = [], ix = [], q = {}, nv = 10; let k = 0;
  for (const R of roads) { const n = Math.ceil(R.length / 2), o = k; for (let i = 0; i <= n; i++) { const s = (i / n) * R.length; R.at(s, q); for (let j = 0; j <= nv; j++) { const l = (j / nv - 0.5) * 9.6, x = q.x + q.dz * l, z = q.z - q.dx * l; v.push(x, hf.at(x, z) + 0.035, z); uv.push(l, s, R.length); k++; } } for (let i = 0; i < n; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vs: 'in vec3 aL; out vec3 vW, vN, vL; void main(){ vW = position; vN = normal; vL = aL; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fs: LIT + `in vec3 vW, vN, vL;
    void main(){ vec3 n = normalize(vN); if (n.y < 0.0) n = -n; float l = vL.x, d = distance(vW, uCam), nz = texture(uNoiseT, vW.xz * 0.045).r, n2 = texture(uNoiseT, vW.xz * 0.31).g;
      float w = l + (texture(uNoiseT, vec2(vL.y * 0.011, 0.2)).r - 0.5) * 1.6, rut = 0.0; for (int i = 0; i < 4; i++) { float c = float(i) * 1.55 - 2.55 + (i > 1 ? 0.5 : 0.0); rut += exp(-pow((w - c) / 0.17, 2.0)); }
      vec4 t = texture(uSnowT, vW.xz * 0.52), b = texture(uSnowT, vec2(l * 0.9, vL.y * 0.12)); float worn = sat(rut) * smoothstep(0.25, 0.6, nz + 0.12), dirt = smoothstep(0.42, 0.75, nz * 0.7 + n2 * 0.35);
      vec3 a = mix(vec3(0.565, 0.58, 0.605), vec3(0.40, 0.385, 0.37), worn * 0.62 + dirt * 0.22) * (0.90 + 0.18 * t.b);
      n = normalize(n + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 0.55 * (1.0 - smoothstep(20.0, 80.0, d)) + vec3(b.r - 0.5, 0.0, b.g - 0.5) * 0.25);
      float e = smoothstep(4.75, 3.7, abs(l) + (n2 - 0.5) * 1.3) * smoothstep(0.0, 6.0, vL.y) * smoothstep(0.0, 6.0, vL.z - vL.y) * (1.0 - smoothstep(260.0, 700.0, d) * 0.5);
      outColor = finish(applyFog(lit(a, n, vW, 0.3, 0.92, 0.7, 0.10 + worn * 0.25, 0.15), vW), 1.0); outColor.a = e * 0.86; }` }));
  m.renderOrder = 6; return m;
}
