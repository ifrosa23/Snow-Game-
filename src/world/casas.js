// Casas de montaña y enseres de la calle: muros con zócalo, ventanas con marco y contraventanas, balcones calados, aleros tallados y nieve.
// b = cuerpo (se ve siempre), t = piezas finas (hasta 640 m), d = detalle de cerca (solo en calidad media o más).
import { THREE } from '../gfx/shared.js';
import { GeoB, propMaterial, ACABADO as K, rgb } from '../gfx/geo.js';
import { clamp, lerp, rng, TAU } from '../core/util.js';
import { luces, conLumbre, FAROL } from './luces.js';

export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const C = {
  piedra: rgb(0x9a938a), piedra2: rgb(0xa89c8c), cal: rgb(0xe2d6bf), ocre: rgb(0xcfa873), rosa: rgb(0xcf9f86), pino: rgb(0x94643c), roble: rgb(0x6e4a2f), viejo: rgb(0x5a4a3b), oscura: rgb(0x35271d), pizarra: rgb(0x3a4048), nieve: [0.60, 0.62, 0.66],
  luz: [1.0, 0.58, 0.22], hielo: [0.42, 0.56, 0.68], hierro: rgb(0x1b1d21), acero: rgb(0x9aa4ad), rojo: rgb(0xb3231f), verde: rgb(0x255c40), azul: rgb(0x27508a), mostaza: rgb(0xd99a1c), blanco: rgb(0xe9ebec), abeto: rgb(0x1f4a30), oro: rgb(0xe0a72a), goma: rgb(0x121315), vino: rgb(0x6f1f2b), hormigon: rgb(0x9b9c9a), claro: rgb(0xb98a58),
};
const MURO = [[C.piedra, K.PIEDRA, C.pino], [C.cal, K.REVOCO, C.roble], [C.piedra2, K.PIEDRA, C.viejo], [C.viejo, K.TRONCO, C.viejo], [C.ocre, K.REVOCO, C.pino], [C.rosa, K.REVOCO, C.roble]];
const por = (c, k) => [c[0] * k, c[1] * k, c[2] * k], CRISTAL = [0.21, 0.115, 0.043]; // vidrio de farol encendido: lo que brilla de verdad es la bombilla de dentro

/** Manto de nieve de un tejado a dos aguas: grueso, desigual, redondo en los bordes y algo descolgado en el alero. */
export function manto(b, hw, y0, rh, hd, th, seed, nu = 18, nv = 14) {
  const sp = (w) => Math.sign(w) * (1 - Math.pow(1 - Math.abs(w), 2.1)), sq = (w) => Math.sign(w) * (1 - Math.pow(1 - Math.abs(w), 2.7));
  b.mat(K.NIEVE).grid(nu, nv, (u, v) => {
    const x = sp(u * 2 - 1), z = sq(v * 2 - 1), ax = Math.abs(x), az = Math.abs(z), Z = z * hd, e = Math.sqrt(Math.max(0, 1 - Math.pow(ax, 9))) * Math.pow(Math.max(0, 1 - Math.pow(az, 22)), 0.36), sd = Math.sign(x) * 1.7 + seed;
    const on = 0.5 + 0.5 * Math.sin(Z * 1.15 + sd * 3.1) * Math.sin(Z * 0.43 + sd), al = smooth(0.80, 1, ax), T = th * e * (0.84 + 0.20 * Math.sin(x * 3.6 + seed) * Math.sin(z * 3.1 + seed * 2.3) + 0.16 * on * smooth(0.2, 0.8, ax) - 0.12 * smooth(0.25, 0, ax));
    return [x * (hw + al * (0.02 + 0.13 * on)), y0 + rh * (1 - Math.sqrt(ax * ax + 0.0012)) + T - al * (0.10 + 0.12 * on), Z + Math.sign(z) * smooth(0.9, 1, az) * 0.06 * Math.sin(x * 9 + seed)];
  }, C.nieve).mat(0);
}
/** Cojín de nieve sobre algo rectangular. */
export function cojin(b, w, h, d, x, y, z, ry = 0, n = 6) {
  b.push(x, y, z, ry); const f = (q) => Math.sign(q) * (1 - Math.pow(1 - Math.abs(q), 1.8));
  b.mat(K.NIEVE).grid(n, n, (u, v) => { const X = f(u * 2 - 1), Z = f(v * 2 - 1); return [X * w / 2, h * Math.sqrt(Math.max(0, (1 - Math.pow(Math.abs(X), 4)) * (1 - Math.pow(Math.abs(Z), 4)))), Z * d / 2]; }, C.nieve).mat(0); b.pop();
}
/** Capuchón redondo de nieve. */
export function gorro(b, R, h, x, y, z, seg = 9) { b.push(x, y, z); b.mat(K.NIEVE).lathe([[0, h], [R * 0.45, h * 0.90], [R * 0.80, h * 0.58], [R, h * 0.16], [R * 0.94, -h * 0.10], [R * 0.6, -h * 0.05]].reverse(), seg, C.nieve).mat(0); b.pop(); }
export function carambanos(t, r, x, y, z0, z1, k = 1) {
  t.mat(K.HIELO); for (let z = z0; z < z1; z += 0.14 + r() * 0.40) { if (r() < 0.16) { z += r() * 1.3; continue; } const l = (0.10 + Math.pow(r(), 3) * 0.95) * k; t.cyl(0.016 + l * 0.030, 0.002, l, 5, x, y, z, C.hielo, { rx: Math.PI, cap: false }); } t.mat(0);
}
/** Ramas de abeto en una jardinera: penachos, bayas y nieve. */
function ramas(d, r, w, x, y, z) {
  const n = Math.max(6, Math.round(w / 0.07)); for (let i = 0; i < n; i++) { const X = x + ((i + 0.5) / n - 0.5) * w, k = 0.7 + r() * 0.5; d.cyl(0.042 * k, 0.003, 0.21 * k, 4, X, y, z + (r() - 0.5) * 0.06, por(C.abeto, 0.7 + r() * 0.7), { rx: 0.35 + (r() - 0.3) * 1.9, rz: (r() - 0.5) * 1.5, cap: false, sn: 0.5 }); if (r() < 0.42) d.ball(0.022, X + 0.03, y + 0.07 + r() * 0.07, z + 0.08, C.rojo, { seg: 4 }); }
}
/** Piezas que se repiten (marcos, contraventanas, nieve de alféizar…): una malla por tipo y solo las copias que hay cerca de la cámara. */
export class Enjambre {
  constructor(lejos, baja, dibuja) { this.lejos = lejos; this.baja = baja; this.g = new GeoB(); dibuja(this.g); this.M = []; this.T = []; this.L = []; this.at = null; }
  /** t: color; q: seña de la ventana que la alumbra (casa, ventana y clase). */
  add(M, t, q = [-1, 0, 0]) { this.M.push(...M.elements); this.T.push(t[0], t[1], t[2]); this.L.push(...q); }
  monta(P) {
    const g = this.g.build(), n = this.M.length / 16, m = (this.mesh = new THREE.InstancedMesh(g, (P.piezas ||= conLumbre(propMaterial({ instanced: true, tint: true, surf: true, rough: 0.8, spec: 0.12 }))), Math.max(1, n))); this.g = null; this.M = new Float32Array(this.M); this.T = new Float32Array(this.T); this.L = new Float32Array(this.L);
    const at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3); g.setAttribute(k, a); return a; }; this.tint = at('aTint'); this.luz = at('aLuz'); m.frustumCulled = false; m.count = 0; m.visible = false; P.group.add(m);
    const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 12; i < this.M.length; i += 16) b.expandByPoint(v.fromArray(this.M, i)); b.getCenter(v); this.cen = new THREE.Vector4(v.x, v.y, v.z, b.isEmpty() ? 0 : b.max.distanceTo(v)); // la bola que las contiene a todas
  }
  /** Devuelve si ha tenido que rehacer la lista. */
  update(cam, hq) {
    const R = hq ? this.lejos : this.baja, a = this.at; if (a && a[3] === R && Math.hypot(cam.x - a[0], cam.y - a[1], cam.z - a[2]) < 5) return false; this.at = [cam.x, cam.y, cam.z, R];
    const c = this.cen, fuera = !R || Math.hypot(cam.x - c.x, cam.y - c.y, cam.z - c.z) > c.w + R; if (fuera && !this.mesh.count) return false;
    const M = this.M, T = this.T, L = this.L, A = this.mesh.instanceMatrix.array, B = this.tint.array, C = this.luz.array; let k = 0; if (!fuera) for (let i = 0, n = M.length / 16; i < n; i++) { const o = i * 16; if (Math.hypot(M[o + 12] - cam.x, M[o + 13] - cam.y, M[o + 14] - cam.z) > R) continue; for (let j = 0; j < 16; j++) A[k * 16 + j] = M[o + j]; for (let j = 0; j < 3; j++) { B[k * 3 + j] = T[i * 3 + j]; C[k * 3 + j] = L[i * 3 + j]; } k++; }
    if (!k && !this.mesh.count) return false; this.mesh.count = k; this.mesh.visible = k > 0; if (k) for (const [q, w] of [[this.mesh.instanceMatrix, 16], [this.tint, 3], [this.luz, 3]]) { q.clearUpdateRanges(); q.addUpdateRange(0, k * w); q.needsUpdate = true; } return true;
  }
}
/** Juego de piezas de ventana. TI = color que pone cada copia. */
export function piezasVentana() {
  const TI = (k) => [-k, 0, 0], r = rng(9), cerco = (km) => (g) => { const c = km ? C.piedra2 : TI(1); g.mat(km ? K.PIEDRA : 0).box(1.24, 0.10, 0.27, 0, -0.655, 0.10, km ? C.piedra : TI(1)).mat(km ? K.HORMIGON : 0); for (const s of [-1, 1]) g.box(0.10, 1.26, 0.15, s * 0.535, 0.0, 0.07, c); g.box(1.34, 0.17, 0.17, 0, 0.69, 0.08, c); g.mat(0).box(1.46, 0.045, 0.24, 0, 0.795, 0.11, km ? por(c, 0.72) : TI(0.72)); };
  return {
    marco: new Enjambre(170, 110, (g) => { for (const s of [-1, 1]) { g.box(0.10, 1.2, 0.09, s * 0.44, 0, 0.045, TI(1)); g.box(0.98, 0.09, 0.09, 0, s * 0.555, 0.045, TI(1)); } g.box(0.05, 1.04, 0.05, 0, 0, 0.05, TI(1)); g.box(0.82, 0.035, 0.04, 0, 0.17, 0.05, TI(1)); }),
    piedra: new Enjambre(130, 85, cerco(true)), madera: new Enjambre(130, 85, cerco(false)),
    hojas: new Enjambre(280, 200, (g) => { g.mat(K.PIE); for (const s of [-1, 1]) g.box(0.44, 1.14, 0.045, s * 0.755, 0, 0.04, TI(1)); }),
    herraje: new Enjambre(85, 0, (g) => { for (const s of [-1, 1]) { const X = s * 0.755; for (const e of [-0.36, 0.36]) { g.box(0.40, 0.085, 0.03, X, e, 0.076, TI(0.8)); g.box(0.20, 0.028, 0.012, X - s * 0.13, e, 0.097, C.hierro); } g.box(0.075, 0.70, 0.026, X, 0, 0.074, TI(0.8), { rz: s * 0.44 }); g.quad([X, 0.44, 0.0635], [X + 0.045, 0.495, 0.0635], [X, 0.55, 0.0635], [X - 0.045, 0.495, 0.0635], C.hierro); } }),
    nieve: new Enjambre(165, 110, (g) => { cojin(g, 1.16, 0.13, 0.23, 0, -0.61, 0.115, 0, 4); cojin(g, 1.44, 0.085, 0.22, 0, 0.815, 0.11, 0, 4); }),
    flores: new Enjambre(95, 0, (g) => { g.mat(K.PIE).box(1.0, 0.19, 0.2, 0, -0.60, 0.34, TI(1)).mat(0); for (const s of [-0.36, 0.36]) g.box(0.05, 0.05, 0.3, s, -0.72, 0.20, C.hierro); ramas(g, r, 0.94, 0, -0.52, 0.34); }),
    vidrios: luces.vidrios,
    jardinera: new Enjambre(110, 0, (g) => { g.mat(K.PIE).box(1.15, 0.20, 0.22, 0, 0, 0, TI(1)).mat(0); g.box(1.05, 0.10, 0.17, 0, 0.12, 0, C.abeto, { sn: 0.6 }); ramas(g, r, 1.1, 0, 0.10, 0); }),
  };
}
/** Ventana: todo son copias. El cristal, con su cuarto detrás, va con los demás del valle; marco, cerco, contraventanas, herrajes, nieve y jardinera son piezas de V, y saben de qué ventana les llega la luz. az: su azar; clase: 0 vivienda, 1 encendida siempre que haya luces. */
export function ventana(b, V, x, y, z, ry, { cont = null, marco = C.blanco, az = 0, clase = 0, nieve = true, piedra = false, flores = false, mad = C.roble } = {}) {
  b.push(x, y, z, ry); const M = b.M, q = V.vidrios.add(M, 0.82, 1.04, az, clase);
  V.marco.add(M, marco, q); (piedra ? V.piedra : V.madera).add(M, mad, q); if (nieve) V.nieve.add(M, mad, q); if (cont) { V.hojas.add(M, cont, q); V.herraje.add(M, cont, q); } if (flores) V.flores.add(M, mad, q); b.pop();
}
/** Corona de abeto con lazo. */
export function corona(t, x, y, z, R = 0.3) { t.push(x, y, z); t.tube(Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * TAU) * R, Math.sin((i / 12) * TAU) * R, 0]), 0.075, 5, C.abeto, { closed: true, sn: 0.4 }); for (let i = 0; i < 7; i++) t.ball(0.036, Math.cos(i * 0.9 + 0.5) * R, Math.sin(i * 0.9 + 0.5) * R, 0.07, C.rojo, { seg: 5 }); for (const s of [-1, 1]) { t.box(0.15, 0.09, 0.05, s * 0.075, -R + 0.01, 0.09, C.rojo, { rz: s * 0.35 }); t.box(0.05, 0.19, 0.03, s * 0.05, -R - 0.12, 0.09, C.rojo, { rz: s * 0.28 }); } t.pop(); }
/** Farol de pared: brazo curvo, cristales con armazón, tapa y nieve. */
export function farol(b, x, y, z) {
  b.bar([x, y + 0.30, z - 0.32], [x, y + 0.36, z - 0.10], 0.018, C.hierro, 5); b.bar([x, y + 0.36, z - 0.10], [x, y + 0.22, z], 0.016, C.hierro, 5); b.box(0.08, 0.22, 0.03, x, y + 0.26, z - 0.32, C.hierro);
  b.cyl(0.062, 0.092, 0.22, 6, x, y - 0.11, z, CRISTAL, { em: 1.21 }); luces.en(b.M, x, y - 0.01, z, 0.030, [1, 0.58, 0.24], { tipo: FAROL, fza: 6, halo: 0.75, px: 1.0 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a); b.bar([x + c * 0.066, y - 0.12, z + s * 0.066], [x + c * 0.097, y + 0.12, z + s * 0.097], 0.008, C.hierro, 3, { cap: false }); } b.cyl(0.078, 0.07, 0.03, 6, x, y - 0.14, z, C.hierro); b.cyl(0.135, 0.02, 0.11, 6, x, y + 0.11, z, C.hierro); gorro(b, 0.125, 0.10, x, y + 0.155, z, 7);
}
/** Farola de calle: poste con basa y escalerilla, linterna acristalada y sombrero de nieve. */
export function farola(b, t, h) {
  b.push(0, 0, 0); b.lathe([[0.19, -0.3], [0.19, 0.16], [0.13, 0.24], [0.15, 0.32], [0.085, 0.50], [0.066, h * 0.5], [0.056, h - 0.12], [0.11, h - 0.04], [0.05, h]], 8, C.hierro); b.pop();
  t.bar([-0.32, h - 0.42, 0], [0.32, h - 0.42, 0], 0.017, C.hierro, 5); for (const s of [-1, 1]) t.ball(0.030, s * 0.32, h - 0.42, 0, C.hierro, { seg: 5 });
  b.cyl(0.125, 0.205, 0.44, 6, 0, h + 0.05, 0, CRISTAL, { em: 1.21 }); luces.en(b.M, 0, h + 0.27, 0, 0.055, [1, 0.62, 0.28], { tipo: FAROL, fza: 9, halo: 1.5, px: 1.3 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = Math.cos(a), s = Math.sin(a); t.bar([c * 0.13, h + 0.03, s * 0.13], [c * 0.213, h + 0.51, s * 0.213], 0.013, C.hierro, 4, { cap: false }); } b.cyl(0.15, 0.14, 0.05, 6, 0, h, 0, C.hierro);
  b.push(0, h + 0.49, 0); b.lathe([[0.245, 0], [0.25, 0.03], [0.12, 0.15], [0.07, 0.24], [0.055, 0.30]], 6, C.hierro); b.pop(); gorro(b, 0.235, 0.20, 0, h + 0.56, 0, 9);
}

/** Un par de esquís o una tabla, de pie y apoyados hacia −z. */
export function esquis(t, r, x, z, gy = 0) {
  const c = [C.rojo, C.azul, C.mostaza, C.blanco, C.verde, C.hierro][(r() * 6) | 0], c2 = [C.blanco, C.hierro, C.mostaza, C.rojo][(r() * 4) | 0], tab = r() < 0.28; t.push(x, gy, z, (r() - 0.5) * 0.25, -0.15 - r() * 0.04, (r() - 0.5) * 0.10); t.mat(K.ESMALTE);
  if (tab) { t.grid(4, 12, (u, v) => { const e = -Math.cos(v * Math.PI), k = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(e), 7))), q = 0.86 + 0.14 * e * e; return [(u - 0.5) * 0.29 * k * q, (e + 1) * 0.775, 0.05 * Math.pow(Math.abs(e), 6) + 0.012]; }, (u, v) => (Math.abs(v - 0.5) < 0.18 ? c2 : c), { up: [0, 0, 1] }); t.mat(0); for (const y of [0.52, 1.0]) t.box(0.20, 0.16, 0.10, 0, y, 0.07, C.hierro, { taper: 0.75 }); } else {
    const l = 1.62 + r() * 0.2; for (const e of [-0.056, 0.056]) t.grid(2, 9, (u, v) => { const q = Math.max(0, v - 0.86) / 0.14; return [e + (u - 0.5) * (0.088 - 0.012 * Math.sin(v * Math.PI)) * (1 - q * q * 0.75), v * l, 0.018 + 0.10 * q * q]; }, (u, v) => (v > 0.62 && v < 0.80 ? c2 : v > 0.95 ? c2 : c), { up: [0, 0, 1] });
    t.mat(0); for (const e of [-0.056, 0.056]) { t.box(0.062, 0.12, 0.055, e, l * 0.38, 0.045, C.hierro); t.box(0.062, 0.09, 0.075, e, l * 0.55, 0.055, C.hierro); } for (const e of [-0.15, 0.16]) { t.bar([e, 0.02, 0.0], [e * 0.9, 1.16, 0.02], 0.009, C.acero, 4); t.bar([e * 0.9, 1.05, 0.02], [e * 0.9, 1.22, 0.02], 0.016, C.goma, 5); t.cyl(0.045, 0.02, 0.012, 7, e, 0.10, 0, c, {}); }
  }
  t.mat(0).pop();
}
/** Trineo de madera de dos patines. */
export function trineo(t, x, y, z, ry, rx = 0) {
  t.push(x, y, z, ry, rx); for (const s of [-1, 1]) { t.tube([[s * 0.19, 0.02, -0.5], [s * 0.19, 0.02, 0.3], [s * 0.19, 0.06, 0.46], [s * 0.19, 0.20, 0.56], [s * 0.17, 0.31, 0.50]], 0.016, 5, C.claro); for (const q of [-0.36, 0.02, 0.3]) t.bar([s * 0.19, 0.03, q], [s * 0.15, 0.24, q], 0.013, C.claro, 4); } for (let i = 0; i < 5; i++) t.box(0.06, 0.016, 0.92, (i - 2) * 0.078, 0.25, -0.06, C.claro); t.bar([-0.2, 0.31, 0.50], [0.2, 0.31, 0.50], 0.015, C.claro, 5); t.pop();
}
export function pala(t, x, z, ry) { t.push(x, 0, z, ry, -0.2); t.bar([0, 0.4, 0], [0, 1.35, 0], 0.017, C.claro, 5); t.bar([-0.07, 1.36, 0], [0.07, 1.36, 0], 0.016, C.hierro, 5); t.grid(4, 3, (u, v) => [(u - 0.5) * 0.44, 0.42 - v * 0.42, 0.05 * Math.pow(Math.abs(u * 2 - 1), 2) + 0.04 * v], C.rojo, { up: [0, 0, 1] }); t.pop(); }
export function barril(t, x, y, z, k = 1) { t.push(x, y, z, 0, 0, 0, k); t.mat(0).lathe([[0.27, 0], [0.31, 0.22], [0.33, 0.42], [0.31, 0.62], [0.27, 0.84], [0.24, 0.82], [0, 0.81]], 12, (j) => (j & 1 ? C.roble : por(C.roble, 0.75))); for (const [q, R] of [[0.10, 0.297], [0.27, 0.322], [0.57, 0.322], [0.74, 0.297]]) t.cyl(R, R, 0.045, 12, 0, q - 0.02, 0, C.hierro, { cap: false }); t.pop(); gorro(t, 0.27 * k, 0.17 * k, x, y + 0.83 * k, z); }
export function banco(t, x, y, z, ry, w = 1.6) { t.push(x, y, z, ry); for (let i = 0; i < 3; i++) t.mat(K.TABLA).box(w, 0.045, 0.12, 0, 0.46, -0.13 + i * 0.135, C.claro); for (let i = 0; i < 2; i++) t.box(w, 0.12, 0.035, 0, 0.66 + i * 0.17, -0.235 - i * 0.03, C.claro, { rx: -0.16 }); t.mat(0); for (const s of [-1, 1]) { t.box(0.06, 0.46, 0.40, s * (w / 2 - 0.16), 0.22, 0, C.hierro); t.box(0.06, 0.50, 0.05, s * (w / 2 - 0.16), 0.68, -0.27, C.hierro, { rx: -0.16 }); } cojin(t, w * 0.97, 0.13, 0.42, 0, 0.485, 0.02, 0, 6); cojin(t, w * 0.97, 0.06, 0.07, 0, 0.915, -0.29, 0, 3); t.pop(); }

/** Escaparate de una tienda: luna grande con su género detrás, zócalo de cuarterones, montantes, repisa y toldo a rayas con nieve. W: ancho; A y B: colores del toldo. */
function escaparate(b, t, V, x, z, W, az, A, B) {
  b.push(x, 1.40, z); t.push(x, 1.40, z); V.vidrios.add(b.M, W, 1.46, az, 3, 0.045);
  b.mat(K.PIE).box(W + 0.24, 0.52, 0.09, 0, -1.09, 0.04, por(A, 0.62)).mat(0); b.box(W + 0.36, 0.09, 0.26, 0, -0.79, 0.10, C.claro); b.box(W + 0.30, 0.16, 0.15, 0, 0.82, 0.07, C.oscura); for (const s of [-1, 1]) b.box(0.14, 1.66, 0.15, s * (W / 2 + 0.07), 0.02, 0.07, C.oscura);
  for (const k of [-1 / 6, 1 / 6]) t.box(0.05, 1.46, 0.07, k * W, 0, 0.06, C.oscura); t.box(W, 0.045, 0.07, 0, 0.42, 0.06, C.oscura); cojin(t, W * 0.92, 0.07, 0.16, 0, -0.745, 0.16, 0, 5);
  const n = Math.max(6, Math.round(W / 0.30)), X = W + 0.34, P = (v) => [1.24 - 0.44 * v - 0.04 * Math.sin(Math.PI * v), 0.14 + 0.92 * v];
  for (let i = 0; i < n; i++) { const x0 = (i / n - 0.5) * X, x1 = ((i + 1) / n - 0.5) * X, q = i & 1 ? A : B, o = por(q, 0.55); for (let j = 0; j < 2; j++) { const [y0, z0] = P(j / 2), [y1, z1] = P((j + 1) / 2); b.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0], q, 0, 0.4).quad([x1, y1 - 0.01, z1], [x0, y1 - 0.01, z1], [x0, y0 - 0.01, z0], [x1, y0 - 0.01, z0], o, 0.05); }
    const [y, zz] = P(1); b.quad([x0, y - 0.17, zz + 0.005], [x1, y - 0.17, zz + 0.005], [x1, y, zz], [x0, y, zz], q).quad([x1, y - 0.17, zz], [x0, y - 0.17, zz], [x0, y, zz - 0.005], [x1, y, zz - 0.005], o, 0.05); }
  for (const s of [-1, 1]) t.bar([s * X * 0.48, 0.66, 0.12], [s * X * 0.48, 0.80, 1.02], 0.016, C.hierro, 5); t.push(0, 1.10, 0.52, 0, 0.44); cojin(t, X * 0.98, 0.12, 0.80, 0, 0, 0, 0, 6); t.pop(); b.pop(); t.pop();
}

/** Una casa. Local: fachada en +z, cumbrera a lo largo de z. tienda: [toldo, toldo] si los bajos son un comercio. */
export function casa(b, t, d, V, r, { w, d: fo, f: fl, c, tienda = null }) {
  const [col, kind, mad] = MURO[c % MURO.length], log = kind === K.TRONCO, h1 = 2.75, H = fl * 2.7 + 0.75, rh = w * 0.46, o = 0.95, of = 1.05, hw = w / 2 + o, y0 = H - (o * rh) / (w / 2), RH = rh + (o * rh) / (w / 2), seed = r() * 9, D = fo, bal = fl > 1 && r() < 0.85;
  b.mat(K.PIEDRA).box(w + 0.3, 3.0, D + 0.3, 0, -0.95, 0, C.piedra, { sn: 0.3 });
  // Muros con los rincones a oscuras: zócalo húmedo, sombra del alero y del balcón.
  const up = fl > 1 && !log, vu = up ? 0.11 : 0, ww = w + vu * 2, dd = D + vu * 2, top = up ? h1 : H, som = (lado, y) => { let k = lerp(0.70, 1, smooth(0.05, 1.0, y)) * lerp(lado ? 0.50 : 0.72, 1, smooth(0.0, lado ? 1.9 : 1.2, H - y)); if (!lado && bal) k *= y < h1 + 0.1 ? lerp(0.52, 1, smooth(0, 1.35, h1 - y)) : lerp(0.72, 1, smooth(0, 0.9, y - h1)); else if (up && y < h1) k *= lerp(0.80, 1, smooth(0, 0.45, h1 - y)); return k; };
  for (let q = 0; q < 4; q++) {
    const sd = q & 1; b.push(0, 0, 0, (q * Math.PI) / 2); const L = sd ? D / 2 : w / 2, z = sd ? w / 2 : D / 2, f = q === 0 ? 0 : sd ? 1 : 2, sv = (x, y) => (f === 2 ? lerp(0.72, 1, smooth(0.05, 1.0, y)) * lerp(0.72, 1, smooth(0, 1.2, H - y)) : som(f === 1, y)) * (0.90 + 0.10 * smooth(L, L - 0.9, Math.abs(x)));
    b.mat(kind).pared(-L, L, [0.05, 0.30, 0.85, 1.55, Math.min(2.2, top - 0.5), top - 0.28, top], z, col, sv);
    if (up) b.mat(K.TABLA).pared(-L - vu, L + vu, [h1 - 0.02, h1 + 0.35, h1 + 1.0, (h1 + H) / 2 + 0.3, H - 0.8, H - 0.25, H], z + vu, mad, sv); b.pop();
  }
  b.mat(0);
  if (up) { b.box(ww + 0.12, 0.2, dd + 0.12, 0, h1, 0, C.oscura); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box(0.24, H - h1, 0.24, (x * ww) / 2, (H + h1) / 2, (z * dd) / 2, C.oscura); }
  // Hastiales: tabla de pie, más oscura junto al tejado.
  { const z = dd / 2, x = ww / 2, R = (rh * x) / (w / 2); for (const s of [1, -1]) b.mat(K.PIE).grid(6, 5, (u, v) => [lerp(-x, x, u) * (1 - v), H + R * v, s * z], (u, v) => por(mad, lerp(0.55, 0.98, smooth(0, 0.5, (1 - Math.abs(u * 2 - 1)) * (1 - v * 0.8)))), { up: [0, 0, s], uv: (p) => [p[0] * s + 20, p[1]] }); b.mat(0); }
  // Tejado: losa, entablado por debajo, pares a la vista, tabla de remate y nieve.
  const L = Math.hypot(hw, RH), an = Math.atan2(RH, hw), DT = D + 2 * of;
  for (const s of [1, -1]) {
    b.mat(K.LAJA).box(L, 0.16, DT + 0.30, (s * hw) / 2, y0 + RH / 2 + 0.06, 0, C.pizarra, { rz: -s * an }); { const x0 = s * (hw - 0.05), x1 = s * (hw + 0.17), z = DT / 2 + 0.12; b.mat(K.NIEVE).quad(s > 0 ? [x0, y0 - 0.02, -z] : [x1, y0 - 0.07, -z], s > 0 ? [x1, y0 - 0.07, -z] : [x0, y0 - 0.02, -z], s > 0 ? [x1, y0 - 0.07, z] : [x0, y0 - 0.02, z], s > 0 ? [x0, y0 - 0.02, z] : [x1, y0 - 0.07, z], C.nieve); } b.mat(K.TABLA).push((s * hw) / 2 - s * 0.05, y0 + RH / 2 - 0.035, 0, 0, 0, -s * an).quad([-L / 2, 0, -DT / 2 + 0.03], [L / 2, 0, -DT / 2 + 0.03], [L / 2, 0, DT / 2 - 0.03], [-L / 2, 0, DT / 2 - 0.03], por(C.roble, 0.55)).pop(); b.mat(0);
    for (const q of [1, -1]) b.box(L, 0.30, 0.07, (s * hw) / 2 + s * 0.02, y0 + RH / 2 - 0.02, q * (DT / 2 + 0.02), C.roble, { rz: -s * an });
    for (let z = -D / 2 + 0.3; z <= D / 2; z += 0.95) t.box(o + 0.5, 0.16, 0.12, s * (w / 2 + o * 0.42), y0 + ((o * 0.58) * RH) / hw - 0.12, z, C.oscura, { rz: -s * an });
    t.box(0.12, 0.13, DT - 0.1, s * (hw - 0.02), y0 - 0.03, 0, por(C.acero, 0.45)); // canalón
    carambanos(t, r, s * (hw - 0.02), y0 - 0.05, -DT / 2 + 0.2, DT / 2 - 0.2, 0.5 + r() * 0.9);
    // Remate tallado bajo la tabla del hastial, delante.
    d.push((s * hw) / 2 + s * 0.02, y0 + RH / 2 - 0.02, DT / 2 + 0.055, 0, 0, -s * an); { const n = Math.floor(L / 0.23); for (let i = 0; i < n; i++) { const a = -L / 2 + (i / n) * L, e = L / n, m = a + e / 2, y1 = -0.145, y2 = -0.25; for (const f of [1, -1]) { const A = [a + 0.012, y1, 0.012 * f], B = [a + e - 0.012, y1, 0.012 * f], P = [m + e * 0.30, y2 + 0.03, 0.012 * f], Q = [m, y2, 0.012 * f], S = [m - e * 0.30, y2 + 0.03, 0.012 * f]; if (f > 0) d.quad(A, S, P, B, C.roble).tri(S, Q, P, C.roble); else d.quad(B, P, S, A, C.roble).tri(P, Q, S, C.roble); } } } d.pop();
    d.push((s * hw) / 2 + s * 0.02, y0 + RH / 2 - 0.02, DT / 2 + 0.07, 0, 0, -s * an).box(L, 0.055, 0.04, 0, 0.10, 0, por(C.roble, 1.35)).box(L, 0.045, 0.035, 0, -0.10, 0, por(C.roble, 0.7)).pop();
  }
  // Correas que sostienen el vuelo y sus jabalcones tallados.
  for (const [x, q] of [[0, 1], [0.5, 1], [-0.5, 1], [0, -1]]) { const y = y0 + RH * (1 - Math.abs(x)) - 0.22, X = x * hw; t.box(0.18, 0.2, 1.5, X, y, q * (D / 2 + 0.5), C.oscura); if (q > 0) { const zf = dd / 2; d.bar([X, y - 1.0, zf + 0.04], [X, y - 0.10, zf + 0.82], 0.055, C.oscura, 5); d.box(0.13, 1.15, 0.12, X, y - 0.62, zf + 0.06, C.oscura); d.box(0.19, 0.11, 0.05, X, y - 0.02, D / 2 + 1.27, C.roble); } }
  manto(b, hw + 0.06, y0 + 0.10, RH, DT / 2 + 0.17, 0.44 + r() * 0.26, seed);
  // Troncos cruzados en las esquinas o sillares.
  if (log) { for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < Math.floor((H - 0.1) / 0.245); i++) { const y = 0.05 + (i + 0.5) * 0.245, q = por(C.viejo, 0.85 + ((i * 7 + x * 3 + z) % 5) * 0.07); i & 1 ? d.cyl(0.115, 0.115, 0.34, 7, x * (w / 2) - (x > 0 ? 0.02 : 0.32), y, z * (D / 2 - 0.10), q, { rz: -Math.PI / 2 }) : d.cyl(0.115, 0.115, 0.34, 7, x * (w / 2 - 0.10), y, z * (D / 2) - (z > 0 ? 0.02 : 0.32), q, { rx: Math.PI / 2 }); } }
  else for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 0; i < 6; i++) { const y = 0.30 + i * 0.44, g = i & 1; d.mat(kind === K.PIEDRA ? K.PIEDRA : K.HORMIGON).box(g ? 0.62 : 0.38, 0.40, g ? 0.38 : 0.62, x * (w / 2 - (g ? 0.27 : 0.15)), y, z * (D / 2 - (g ? 0.15 : 0.27)), por(kind === K.PIEDRA ? C.piedra2 : C.piedra2, 0.9 + ((i * 3 + x + z) % 3) * 0.08)); } d.mat(0);
  // Huecos
  const cont = [C.vino, C.verde, C.azul, C.roble, null][(r() * 5) | 0], marco = r() < 0.6 ? C.blanco : C.oscura, az = () => r(), n = Math.max(1, Math.floor(w / 3.1)), m = Math.max(1, Math.floor(D / 3.4));
  for (let f = 0; f < fl; f++) {
    const y = 1.65 + f * 2.7, W2 = (f ? ww : w) / 2, D2 = (f ? dd : D) / 2, pi = !f && !log, op = (nieve, flores = false) => ({ cont, marco, az: az(), nieve, piedra: pi, flores, mad: f || log ? C.oscura : C.roble });
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w; if (!(f === 0 && i === n >> 1)) { const o = op(true, !f && r() < 0.6); if (tienda && !f) escaparate(b, t, V, x, D2, Math.min(2.5, w / n - 0.62), o.az, ...tienda); else ventana(b, V, x, y, D2, 0, o); } if (i & 1 || n < 3) ventana(b, V, x, y, -D2, Math.PI, op(false)); }
    for (let i = 0; i < m; i++) { const z = ((i + 0.5) / m - 0.5) * D; ventana(b, V, W2, y, z, Math.PI / 2, op(r() < 0.6)); ventana(b, V, -W2, y, z, -Math.PI / 2, op(r() < 0.6)); }
  }
  if (rh > 2.6) ventana(b, V, 0, H + rh * 0.34, dd / 2, 0, { marco, az: az(), mad: C.oscura });
  // Puerta de cuarterones con cristal, umbral, farol y lo que se deja en la entrada.
  const px = (((n >> 1) + 0.5) / n - 0.5) * w, fz = D / 2, pc = [C.vino, C.verde, C.roble, C.azul][(r() * 4) | 0];
  b.mat(K.PIE).box(1.05, 2.1, 0.1, px, 1.12, fz + 0.03, pc).mat(0); t.box(1.42, 0.18, 0.26, px, 2.27, fz + 0.09, C.oscura); for (const s of [-1, 1]) t.box(0.16, 2.2, 0.24, px + s * 0.61, 1.1, fz + 0.08, C.oscura); t.ball(0.035, px + 0.40, 1.08, fz + 0.12, C.oro, { seg: 6 }); t.box(0.05, 0.17, 0.02, px + 0.40, 1.08, fz + 0.085, C.oro);
  b.push(px, 1.72, fz + 0.09); V.vidrios.add(b.M, 0.6, 0.5, px * 0.37, 2, -0.034); b.pop();
  { const q = por(pc, 0.72), z = fz + 0.095; for (const s of [-1, 1]) { d.box(0.055, 0.62, 0.05, px + s * 0.325, 1.72, z, q); d.box(0.70, 0.055, 0.05, px, 1.72 + s * 0.275, z, q); d.box(0.36, 0.62, 0.035, px + s * 0.235, 0.98, z - 0.005, por(pc, 1.18)); d.box(0.26, 0.50, 0.03, px + s * 0.235, 0.98, z + 0.012, pc); d.box(0.30, 0.04, 0.012, px - 0.36, 1.12 + s * 0.78, z + 0.02, C.hierro); } d.box(0.022, 0.5, 0.03, px, 1.72, z, q); d.box(0.6, 0.022, 0.03, px, 1.72, z, q); d.box(1.0, 0.20, 0.04, px, 0.20, z, q); }
  t.mat(K.PIEDRA).box(2.1, 0.30, 1.25, px, 0.0, fz + 0.62, C.piedra).box(2.5, 0.22, 0.5, px, -0.11, fz + 1.42, C.piedra2).mat(0); for (const s of [-1, 1]) cojin(t, 0.62, 0.20, 1.1, px + s * 0.78, 0.13, fz + 0.66, 0, 5); if (r() < 0.65) corona(t, px, 1.60, fz + 0.16, 0.27); farol(t, px + 0.98, 1.95, fz + 0.32);
  if (bal) { // balcón corrido de tablas caladas
    const bw = w * 0.86, by = h1 + 0.12, bz = dd / 2 + 0.55, cl = por(mad, 1.12); b.mat(K.TABLA).box(bw, 0.13, 1.15, 0, by, bz, mad); b.push(0, by + 0.11, bz + 0.52); b.mat(K.CALADO).quad([-bw / 2, 0, 0.025], [bw / 2, 0, 0.025], [bw / 2, 0.80, 0.025], [-bw / 2, 0.80, 0.025], cl).quad([bw / 2, 0, -0.025], [-bw / 2, 0, -0.025], [-bw / 2, 0.80, -0.025], [bw / 2, 0.80, -0.025], por(cl, 0.6)); b.pop();
    for (const s of [-1, 1]) { b.push((s * bw) / 2, by + 0.11, bz, (s * Math.PI) / 2); b.quad([-0.52, 0, 0.02], [0.52, 0, 0.02], [0.52, 0.80, 0.02], [-0.52, 0.80, 0.02], cl).quad([0.52, 0, -0.02], [-0.52, 0, -0.02], [-0.52, 0.80, -0.02], [0.52, 0.80, -0.02], por(cl, 0.6)); b.pop(); }
    b.mat(0).box(bw + 0.14, 0.085, 0.16, 0, by + 0.95, bz + 0.52, C.oscura); b.box(bw + 0.06, 0.10, 0.10, 0, by + 0.09, bz + 0.52, C.oscura); for (const s of [-1, 1]) b.box(0.10, 0.08, 1.05, (s * bw) / 2, by + 0.95, bz, C.oscura);
    cojin(t, bw + 0.08, 0.15, 0.20, 0, by + 0.985, bz + 0.52, 0, 7); for (const s of [-0.42, 0, 0.42]) t.box(0.13, 0.15, 1.2, s * w, by - 0.14, bz - 0.02, C.oscura);
    for (const s of [-0.42, 0, 0.42]) { if (Math.abs(s * w - px) > 0.95) d.bar([s * w, by - 0.95, dd / 2 + 0.03], [s * w, by - 0.18, bz + 0.38], 0.05, C.oscura, 5); d.box(0.16, 0.12, 0.05, s * w, by - 0.14, bz + 0.60, C.roble); } const np = Math.max(2, Math.round(bw / 2.4)); for (let i = 0; i <= np; i++) { const x = (i / np - 0.5) * bw; d.box(0.12, 1.02, 0.13, x, by + 0.46, bz + 0.52, C.oscura); d.ball(0.07, x, by + 1.12, bz + 0.52, C.oscura, { seg: 6, sy: 0.9 }); }
    const nj = Math.max(2, Math.round(bw / 2.2)); for (let i = 0; i < nj; i++) { const x = ((i + 0.5) / nj - 0.5) * bw; b.push(x, by + 0.72, bz + 0.68); V.jardinera.add(b.M, por(mad, 0.8)); b.pop(); }
  } else { t.mat(K.TABLA).box(2.1, 0.09, 1.3, px, 2.62, fz + 0.62, mad, { rx: 0.18, sn: 0 }).mat(0); t.push(px, 2.66, fz + 0.62, 0, 0.18); cojin(t, 2.12, 0.20, 1.3, 0, 0.02, 0, 0, 7); t.pop(); for (const s of [-1, 1]) { t.bar([px + s * 0.88, 1.95, fz + 0.03], [px + s * 0.88, 2.50, fz + 0.95], 0.045, C.oscura, 5); t.box(0.10, 0.85, 0.09, px + s * 0.88, 2.28, fz + 0.05, C.oscura); } }
  // Chimenea con sombrerete de losa.
  const cx = w * 0.2 * (r() < 0.5 ? 1 : -1), cz = D * (r() * 0.4 - 0.2), cy = y0 + RH * (1 - Math.abs(cx) / hw); b.mat(K.PIEDRA).box(0.8, 2.3, 0.8, cx, cy + 0.65, cz, C.piedra); b.box(0.96, 0.16, 0.96, cx, cy + 1.84, cz, C.piedra2).mat(0); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) t.mat(K.PIEDRA).box(0.17, 0.26, 0.17, cx + x * 0.31, cy + 2.04, cz + z * 0.31, C.piedra).mat(0); b.mat(K.LAJA).box(1.06, 0.075, 1.06, cx, cy + 2.20, cz, C.pizarra).mat(0); cojin(b, 1.04, 0.28, 1.04, cx, cy + 2.235, cz, 0, 5); b.box(0.42, 0.24, 0.42, cx, cy + 2.02, cz, C.hierro);
  // Leñera, esquís en la pared, banco, trineo, pala y tonel.
  if (r() < 0.6) { const s = r() < 0.5 ? 1 : -1, z = D * (r() * 0.3 - 0.15), l = 1.8 + r() * 1.6; b.mat(K.LENA).box(0.5, 1.15, l, s * (w / 2 + 0.36), 0.55, z, C.pino); b.mat(K.TABLA).box(0.95, 0.07, l + 0.4, s * (w / 2 + 0.45), 1.42, z, C.viejo, { rz: -s * 0.22 }).mat(0); for (const q of [-1, 1]) t.box(0.09, 1.45, 0.09, s * (w / 2 + 0.66), 0.62, z + q * (l / 2 + 0.06), C.oscura); cojin(t, 1.0, 0.27, l + 0.40, s * (w / 2 + 0.46), 1.43, z, 0, 6);
    for (let i = 0; i < 9; i++) d.cyl(0.065 + r() * 0.02, 0.065, 0.10 + r() * 0.12, 7, s * (w / 2 + 0.58), 0.15 + r() * 0.92, z + (r() - 0.5) * l * 0.92, C.claro, { rz: -s * Math.PI / 2 }); }
  const lib = (x) => Math.abs(x) < w / 2 - 0.3; let ex = px - 1.55; if (r() < 0.62) { const k = 1 + ((r() * 3.4) | 0); for (let i = 0; i < k; i++, ex -= 0.42) if (lib(ex)) esquis(t, r, ex, fz + 0.32, 0.06); } if (r() < 0.55 && ex - 1.2 > -w / 2) { banco(t, ex - 1.0, 0.0, fz + 0.50, 0); ex -= 2.1; } if (r() < 0.45 && lib(ex)) barril(t, ex, 0.0, fz + 0.42, 0.9 + r() * 0.2);
  let dx = px + 1.55; if (r() < 0.5 && lib(dx)) { pala(d, dx, fz + 0.36, (r() - 0.5) * 0.4); dx += 0.55; } if (r() < 0.4 && lib(dx + 0.2)) trineo(d, dx + 0.1, 0.62, fz + 0.30, 0, -Math.PI / 2 + 0.16);
  return { H: y0 + RH, cx, cy: cy + 2.5, cz, px, fz };
}
