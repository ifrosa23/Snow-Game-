// Todo lo construido: pueblo de Valdenieve, remontes, snowpark, raíles, rocas, globos, farolas y balizas de pista.
import { THREE, U, mat, poda, LIT } from '../gfx/shared.js';
import { PIEZA, LAZO_U } from '../gfx/obra.js';
import { GeoB, propMaterial, rgb, rockGeometry, calca, ACABADO as K } from '../gfx/geo.js';
import { castShadow, SHADOW_LAYER, SHADOW_NEAR, SHADOW_FAR, depthInst } from '../gfx/shadows.js';
import { vista, enSombra, quieto } from '../gfx/vista.js';
import { Lote } from '../gfx/lote.js';
import { GROUND_GLSL } from './terrain.js';
import { rng, hash2, clamp, lerp, TAU, Track, smooth } from '../core/util.js';
import { label, signMat } from './course.js';
import { Focos } from '../gfx/focos.js';
import { HALF, SIZE, CALLES, curva, canal, lomo, borde } from './height.js';
import { pueblo } from './pueblo.js';
import { sopla } from './viento.js';
import { Cables } from './cables.js';
import { trazaCable } from './cable.js';
import { cojin, gorro, ventana, farol, esquis, banco, carambanos } from './casas.js';

const COL = {
  stone: rgb(0x8d8781), stone2: rgb(0x9c9286), cream: rgb(0xd8c7a6), wood: rgb(0x7a4a2b), dark: rgb(0x3b2519), slate: rgb(0x2f343c),
  snow: [0.60, 0.62, 0.66], glass: rgb(0x26313c), warm: [1.0, 0.56, 0.2], steel: rgb(0x9aa4ad), steelD: rgb(0x4a525a), red: rgb(0xd8232a), yellow: rgb(0xffc21a), blue: rgb(0x1f6fd6), green: rgb(0x2fa84f), black: rgb(0x17191c), white: rgb(0xf2f4f5), orange: rgb(0xff6a13), concrete: rgb(0xa3a5a4), rubber: rgb(0x121315),
};
export { COL };
/** Lo que viaja de pie en el portaesquís de una cabina: un par de esquís, suela con suela, o una tabla. */
function portaesqui(b, x, y, z, i, s) {
  const tabla = i === 2, c = [[COL.blue, COL.white], [COL.orange, COL.black], [COL.yellow, COL.dark], [COL.green, COL.white]][i];
  // Perfil de abajo arriba: altura, ancho y cuánto se separa de la pared; las puntas, redondas.
  const N = 7, punta = (h, H, w, o, e) => Array.from({ length: N }, (_, k) => { const u = 1 - k / N, v = 1 - u * u * 0.985; return [H + (h - H) * u, w * Math.pow(v, e), o * u * u]; });
  const F = tabla ? [...punta(0, 0.20, 0.275, 0.052, 0.5), [0.20, 0.275, 0], [0.62, 0.250, 0], [0.90, 0.250, 0], [1.32, 0.275, 0], ...punta(1.52, 1.32, 0.275, 0.052, 0.5).reverse()] : [[0, 0.075, 0], [0.12, 0.098, 0], [0.70, 0.074, 0], [1.28, 0.098, 0], [1.44, 0.106, 0], ...punta(1.65, 1.44, 0.106, 0.075, 0.62).reverse()];
  for (const l of tabla ? [s] : [1, -1]) {
    for (let k = 0; k < F.length - 1; k++) { const [h, w, o] = F[k], [H, W, P] = F[k + 1], m = (h + H) / 2, q = tabla ? (m > 0.62 && m < 0.90 ? COL.red : m > 0.20 && m < 1.32 ? c[1] : c[0]) : m < 0.12 || m > 1.585 || (m > 1.28 && m < 1.44) ? c[1] : c[0]; if (H - h < 1e-4) continue; for (const e of [0.004, 0.018]) { const X = x + l * (o + e), Y = x + l * (P + e), f = l * (e > 0.01 ? 1 : -1), A = [X, y + h, z + (w / 2) * f], B = [X, y + h, z - (w / 2) * f], C = [Y, y + H, z - (W / 2) * f], D = [Y, y + H, z + (W / 2) * f]; b.quad(A, B, C, D, e > 0.01 ? q : tabla && m > 0.20 && m < 1.32 ? COL.yellow : COL.black); } }
    for (const h of tabla ? [0.50, 1.02] : [0.52, 0.80]) b.box(tabla ? 0.10 : 0.055, tabla ? 0.13 : 0.10, tabla ? 0.17 : 0.062, x + l * (tabla ? 0.066 : 0.045), y + h, z, COL.black);
  }
}
const DOM = typeof document !== 'undefined'; // las herramientas de Node cargan el mundo sin rótulos

/** Añade a una malla de copias la matriz que hay en M desde i. */
const pega = (m, M, i) => { const A = m.instanceMatrix.array, o = m.count++ * 16; for (let q = 0; q < 16; q++) A[o + q] = M[i + q]; };
const M4 = new THREE.Matrix4(), QT = new THREE.Quaternion(), V3 = new THREE.Vector3(), UNO = new THREE.Vector3(1, 1, 1), EU = new THREE.Euler(), ESI = new THREE.Euler(0, 0, 0, 'YXZ');

/** Discos de baliza: el color de la pista, su nombre y un número que baja hasta el 1 según te acercas al final. */
function discos() {
  const N = 13, C = 104, R = 0.3, S = 22, p = [], n = [], u = [], c = [], ix = [], f = [], cells = new Map(), corto = { directa: 'DIRECTA', ibice: 'ÍBICE', bosque: 'UROGALLO', tobogan: 'TOBOGÁN', loma: 'LOMA', umbria: 'UMBRÍA' }, v = new THREE.Vector3();
  return {
    put(b, col, piste, num, h) {
      const key = piste.id + num; if (!cells.has(key)) cells.set(key, [cells.size, corto[piste.id] || '', num]); const id = cells.get(key)[0], cx = id % N, cy = (id / N) | 0, z = -0.075, y = 1.85, back = 0.03;
      b.push(0, y, 0, 0, 0, (h - 0.5) * 0.10); // ninguna queda clavada del todo recta
      const o = p.length / 3, put = (x, yy, U, V) => { v.set(x, yy, z).applyMatrix4(b.M); p.push(v.x, v.y, v.z); v.set(0, 0, -1).transformDirection(b.M); n.push(v.x, v.y, v.z); u.push((cx + U) / N, (cy + V) / N); c.push(...col); };
      put(0, 0, 0.5, 0.5); for (let k = 0; k <= S; k++) { const a = (k / S) * TAU, x = Math.cos(a), yy = Math.sin(a); put(x * R, yy * R, 0.5 - x * 0.48, 0.5 - yy * 0.48); } for (let k = 0; k < S; k++) ix.push(o, o + 2 + k, o + 1 + k); f.push(PIEZA.TAPA, o, S, 0, 1, ix.length - S * 3, S * 3);
      b.cyl(R, R, back, S, 0, 0, z, col, { rx: Math.PI / 2, cap: false }); const g = COL.steelD, m = b.vert(0, 0, z + back, 0, 0, 1, g); for (let k = 0; k <= S; k++) { const a = (k / S) * TAU; b.vert(Math.cos(a) * R, Math.sin(a) * R, z + back, 0, 0, 1, g); } for (let k = 0; k < S; k++) b.i.push(m, m + 1 + k, m + 2 + k); b._f(PIEZA.TAPA, m, S, 0, 0, b.i.length - S * 3);
      const w = 0.45 + 0.5 * h, P = Array.from({ length: 7 }, (_, k) => { const a = Math.PI / 2 + (k / 6 - 0.5) * 2 * w; return [Math.cos(a) * (R + 0.012), Math.sin(a) * (R + 0.012), z + back / 2]; }); b.tube(P, (t) => 0.006 + 0.034 * Math.sin(Math.PI * t) * (0.7 + 0.6 * h), 6, COL.snow); // la nieve que se queda arriba
      b.pop();
    },
    mesh(props) {
      const W = N * C, cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, W, W); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = C * 0.05;
      for (const [id, txt, num] of cells.values()) { const x = ((id % N) + 0.5) * C, y = (((id / N) | 0) + 0.5) * C; g.beginPath(); g.arc(x, y, C * 0.435, 0, TAU); g.stroke(); g.font = `700 ${(C * 0.165) | 0}px "Barlow Condensed", sans-serif`; g.fillText(txt, x, y - C * 0.225, C * 0.62); g.font = `italic 800 ${(C * 0.54) | 0}px "Barlow Condensed", sans-serif`; g.fillText(num, x - C * 0.01, y + C * 0.12); }
      const d = g.getImageData(0, 0, W, W).data, r = new Uint8Array(W * W); for (let k = 0; k < r.length; k++) r[k] = d[k * 4]; const t = new THREE.DataTexture(r, W, W, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true;
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); q.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3)); q.setIndex(ix); q.userData.f = f;
      // Color de esmalte, más el rebote de la nieve soleada de delante.
      props.jalones.push(props._fija(q, mat({
        uniforms: { uTex: { value: t } }, vs: 'in vec3 aC; out vec2 vUv; out vec3 vW, vN, vC; void main(){ vUv = uv; vC = aC; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fs: LIT + 'uniform sampler2D uTex; in vec2 vUv; in vec3 vW, vN, vC; void main(){ vec3 a = mix(vC, vec3(0.86, 0.88, 0.90), texture(uTex, vUv).r); vec3 c = lit(a, normalize(vN), vW, 1.8, 1.0, 0.45, 0.25, 0.15) + a * (uSunCol * mountainSun(vW.xz, 1.8) * 0.15 + uNight * 0.05); outColor = finish(applyFog(c, vW), 1.0); }',
      }), { lejos: 1400, sombra: false }));
    },
  };
}

export class Props {
  constructor(hf, trees, late = false) {
    this.hf = hf; this.trees = trees; this.rockNear = 420;
    this.group = new THREE.Group(); this.lotes = new Map(); this.jalones = []; this.visto = new THREE.Vector3(1e9, 0, 0); this.turno = 0;
    this.solid = propMaterial({ rough: 0.8, spec: 0.12, surf: true });
    this.shiny = propMaterial({ rough: 0.35, spec: 0.5 });
    this.boxes = []; // colisiones orientadas {x,z,a,w,d,y0,y1}
    this.lamps = []; this.focos = new Focos(hf); // [x, z, fuerza, radio, { h, hx, hz, col, foco }]: las sencillas se apuntan aquí y los focos con poste, en `_foco`
    this.puertas = []; this.terrones = [];
    this.rails = []; this.cables = new Cables();
    pueblo(this); this._lifts(); this._features(); this._rails(); this._rocks(); this._balloons(); this._markers();
    this.clases = Object.values(this.piezasV || {}); for (const c of this.clases) c.monta(this);
    if (!late) this._bakeLamps();
  }
  _add(g, m, shadow = true) { const o = new THREE.Mesh(g, m); if (shadow) castShadow(o); this.group.add(o); return o; }
  /** Obra quieta con los vértices ya en su sitio: se junta con lo demás del mismo material (lote.js). */
  _fija(g, m, opt) { let L = this.lotes.get(m); if (!L) { this.lotes.set(m, (L = new Lote(m, opt))); this.group.add(...L.mallas); } return L.pon(g, opt); }
  _block(x, z, a, w, d, y0, y1) { this.boxes.push({ x, z, s: Math.sin(a), c: Math.cos(a), w: w / 2, d: d / 2, y0, y1, r: Math.hypot(w, d) / 2 }); }

  _lifts() {
    const { hf } = this, b = new GeoB(), tramos = new Map(), tramo = (x, z) => { const k = `${Math.floor(x / 220)},${Math.floor(z / 220)}`; if (!tramos.has(k)) tramos.set(k, { g: new GeoB(), x: (Math.floor(x / 220) + 0.5) * 220, z: (Math.floor(z / 220) + 0.5) * 220 }); return tramos.get(k).g; };
    // Las piezas menudas van aparte, por estación o por tramo de línea, y solo se dibujan de cerca.
    const menudo = (g, lejos, baja) => this._fija(g.build(), this.solid, { lejos, baja });
    this.lifts = []; const V = this.piezasV;
    // Estación moderna: carcasa redondeada sobre pilares, polea a la vista, caseta, vallas, esquíes apoyados y plano de pistas.
    const station = (x, z, a, big, name, r) => {
      const y = hf.at(x, z), w = big ? 10.5 : 7.4, d = big ? 19 : 15.5, h = big ? 5.2 : 3.5, yc = big ? 6.4 : 5.5, f = new GeoB();
      b.push(x, y, z, a); f.push(x, y, z, a);
      b.mat(K.HORMIGON).box(w * 0.9, 1.6, d * 0.98, 0, -0.62, 0, COL.concrete, { sn: 0.75 }).mat(0); for (const q of [0.30, -0.34]) f.box(w * 0.82, 0.02, 0.16, 0, 0.185, d * q, COL.yellow);
      b.mat(K.LIBREA).hull(w, h, d, 0, yc, 0, COL.red, { rows: 30, seg: 48, e: 0.5, em: big ? 0.16 : 0.05 }).mat(K.NIEVE).hullSnow(w, h, d, 0, yc, 0, COL.snow, { e: 0.5, half: 0.86, thick: big ? 0.46 : 0.34, seed: x * 0.01 + z * 0.03 }).mat(0);
      for (const sz of [-1, 1]) { b.mat(K.HORMIGON).box(1.5, yc - h * 0.3, 1.1, 0, (yc - h * 0.3) / 2, sz * d * 0.26, COL.concrete, { taper: 0.72 }).box(2.6, 0.5, 1.9, 0, 0.35, sz * d * 0.26, COL.concrete, { sn: 0.6 }).mat(0); for (const sx of [-1, 1]) for (const q of [-0.7, 0.7]) f.cyl(0.05, 0.05, 0.09, 6, sx * 1.12, 0.6, sz * d * 0.26 + q, COL.steelD); f.box(0.62, 1.5, 0.06, 0, 1.75, sz * d * 0.26 + 0.55, COL.steel); f.box(0.10, 0.06, 0.05, 0.2, 1.75, sz * d * 0.26 + 0.60, COL.black); }
      // Mecánica a la vista: polea con radios, cable, carriles y tren de neumáticos.
      const wr = big ? 3.4 : 2.7, wy = yc - h * 0.5 - 0.32, zc = -d * 0.2; b.cyl(wr, wr, 0.2, 32, 0, wy, zc, COL.yellow, { cap: false }); b.cyl(wr - 0.24, wr - 0.24, 0.2, 32, 0, wy, zc, COL.steelD, { cap: false }); b.cyl(0.5, 0.5, 0.7, 14, 0, wy - 0.1, zc, COL.steel); for (let i = 0; i < 8; i++) { const c = Math.cos(i * 0.785), q = Math.sin(i * 0.785); b.bar([c * 0.4, wy + 0.1, zc + q * 0.4], [c * (wr - 0.1), wy + 0.1, zc + q * (wr - 0.1)], 0.075, COL.steelD, 5); }
      b.push(0, wy, zc, 0, -Math.PI / 2).arco(wr - 0.24, wr, 0.0, 0, 0, 0.2, COL.yellow, { a1: TAU, seg: 32 }).pop().push(0, wy, zc, 0, Math.PI / 2).arco(wr - 0.24, wr, 0.0, 0, 0, 0, COL.yellow, { a1: TAU, seg: 32 }).pop();
      for (const s of [-1, 1]) { b.box(0.14, 0.18, d * 0.80, s * wr, wy + 0.30, 0.2, COL.steel); for (let i = 0; i < 16; i++) { const q = lerp(-d * 0.36, d * 0.39, i / 15); f.cyl(0.18, 0.18, 0.11, 10, s * (wr - 0.10) + 0.055, wy + 0.06, q, COL.rubber, { rz: Math.PI / 2 }); f.cyl(0.08, 0.08, 0.125, 7, s * (wr - 0.10) + 0.062, wy + 0.06, q, COL.steel, { rz: Math.PI / 2 }); } }
      if (big) for (const sx of [-1, 1]) { b.mat(K.PIE).box(0.22, yc - h * 0.42, d * 0.7, sx * w * 0.43, (yc - h * 0.42) / 2, 0, COL.wood).mat(0); for (let i = 0; i < 5; i++) ventana(b, V, sx * (w * 0.43 + 0.11), 2.0, (i - 2) * 2.35, (sx * Math.PI) / 2, { marco: COL.white, clase: 1, mad: COL.dark }); }
      // Caseta de control: zócalo, tablas, ventanas con marco, puerta, alero y nieve encima.
      const cx = -(w * 0.5 + 2.1), cz = d * 0.12; b.push(cx, 0, cz); f.push(cx, 0, cz); b.mat(K.PIEDRA).box(3.2, 1.2, 3.8, 0, -0.18, 0, COL.stone2).mat(K.TABLA).box(3, 2.35, 3.6, 0, 1.55, 0, COL.wood).mat(0); for (const [q, e] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box(0.17, 2.4, 0.17, q * 1.5, 1.55, e * 1.8, COL.dark); b.mat(K.LAJA).box(4.0, 0.16, 4.7, 0, 2.80, 0.05, COL.slate, { rx: 0.05 }).mat(0); for (let i = 0; i < 6; i++) f.box(0.10, 0.12, 4.5, -1.6 + i * 0.64, 2.69, 0.05, COL.dark, { rx: 0.05 }); b.push(0, 2.87, 0.05, 0, 0.05); cojin(b, 4.05, 0.46, 4.75, 0, 0, 0, 0, 9); b.pop(); carambanos(f, r, 2.0, 2.76, -2.1, 2.1, 0.5);
      for (const q of [-0.85, 0.85]) ventana(b, V, 1.5, 1.72, q, Math.PI / 2, { marco: COL.white, clase: 1, mad: COL.dark }); ventana(b, V, 0.72, 1.72, 1.8, 0, { marco: COL.white, clase: 1, mad: COL.dark, nieve: true }); ventana(b, V, 0, 1.72, -1.8, Math.PI, { marco: COL.white, clase: 1, mad: COL.dark, nieve: false }); b.mat(K.PIE).box(0.88, 1.98, 0.08, -0.72, 1.30, 1.83, COL.red).mat(0); for (const s of [-1, 1]) f.box(0.12, 2.08, 0.16, -0.72 + s * 0.50, 1.32, 1.86, COL.dark); f.box(1.2, 0.14, 0.18, -0.72, 2.38, 1.86, COL.dark); f.ball(0.035, -0.42, 1.28, 1.90, COL.yellow, { seg: 6 }); b.mat(K.PIEDRA).box(1.3, 0.3, 0.8, -0.72, 0.18, 2.2, COL.stone).mat(0); farol(f, 0.02, 2.05, 2.14); b.cyl(0.09, 0.09, 0.9, 8, -0.9, 2.8, -1.1, COL.steelD); b.cyl(0.17, 0.05, 0.12, 8, -0.9, 3.72, -1.1, COL.steelD); gorro(b, 0.15, 0.10, -0.9, 3.80, -1.1, 7); banco(f, -2.0, 0, 0.0, -Math.PI / 2, 1.5); b.pop(); f.pop();
      // Pasillos de espera: tubos con nieve encima y redes de colores.
      for (let i = 0; i < 4; i++) { const px = (i - 1.5) * 1.9, zz = d * 0.5, q = i & 1 ? COL.blue : COL.orange; for (let k = 0; k < 4; k++) { b.cyl(0.035, 0.035, 1.18, 6, px, 0, zz + 0.4 + k * 1.7, COL.steel, { cap: false }); f.box(0.24, 0.05, 0.24, px, 0.06, zz + 0.4 + k * 1.7, COL.steelD); gorro(f, 0.075, 0.08, px, 1.18, zz + 0.4 + k * 1.7, 6); } b.bar([px, 1.12, zz + 0.35], [px, 1.12, zz + 5.55], 0.03, COL.steel, 6); b.mat(K.MALLA).quad([px + 0.012, 0.36, zz + 5.5], [px + 0.012, 0.36, zz + 0.4], [px + 0.012, 0.98, zz + 0.4], [px + 0.012, 0.98, zz + 5.5], q).quad([px - 0.012, 0.36, zz + 0.4], [px - 0.012, 0.36, zz + 5.5], [px - 0.012, 0.98, zz + 5.5], [px - 0.012, 0.98, zz + 0.4], q).mat(0); }
      // Esquíes y tablas apoyados en su barra.
      const rx = w * 0.5 + 1.7, rz = -d * 0.05; b.bar([rx, 0.92, rz - 2.4], [rx, 0.92, rz + 2.4], 0.04, COL.steel, 7); for (const q of [-2.3, 2.3]) for (const e of [-0.42, 0.42]) b.bar([rx + e, -0.1, rz + q], [rx, 0.94, rz + q], 0.032, COL.steel, 6); for (let i = 0; i < 9; i++) { const zz = rz - 2 + i * 0.5, sd = i & 1 ? 1 : -1; f.push(rx + sd * 0.22, 0, zz, (sd * Math.PI) / 2); esquis(f, r, 0, 0, 0.02); f.pop(); }
      b.pop(); f.pop(); menudo(f, 230, 140);
      const S = Math.sin(a), C = Math.cos(a), put = (g, m, lx, ly, lz, ry) => { const o = this._add(g, m); o.position.set(x + lx * C + lz * S, y + ly, z - lx * S + lz * C); o.rotation.y = a + ry; return o; };
      if (name && DOM) { const t = signMat(label(name.toUpperCase(), { w: 1024, h: 96, bg: '#0d1420', fg: '#ffffff', k: 0.72 })), g = new THREE.PlaneGeometry(d * 0.62, d * 0.058); for (const s of [1, -1]) put(g, t, s * (w / 2 + 0.16), yc + h * 0.3, 0, s * Math.PI / 2); }
      // Plano de pistas
      const bx = w * 0.5 + 4.4, bz = d * 0.36; if (DOM) { this.planoMat ||= signMat(this._plano()); put(new THREE.PlaneGeometry(4.6, 3), this.planoMat, bx, 2.35, bz, 0.5); } const fr = new GeoB(); fr.push(x + bx * C + bz * S, y + 2.35, z - bx * S + bz * C, a + 0.5).mat(K.TABLA).box(4.9, 3.3, 0.10, 0, 0, -0.1, COL.wood).mat(0); for (const s of [-1, 1]) { fr.box(5.0, 0.13, 0.17, 0, s * 1.58, -0.06, COL.dark); fr.box(0.13, 3.2, 0.17, s * 2.38, 0, -0.06, COL.dark); fr.box(0.22, 4.4, 0.22, s * 2.12, -0.9, -0.24, COL.dark); fr.bar([s * 2.56, 0.95, -0.2], [s * 2.56, 1.70, 0.44], 0.05, COL.dark, 5); fr.box(0.62, 0.12, 0.12, s * 2.38, 1.0, -0.22, COL.dark); fr.push(0, 1.93, s * 0.24 + 0.02, 0, s * 0.42).mat(K.LAJA).box(5.5, 0.07, 0.86, 0, 0, 0, COL.slate).mat(0).pop(); gorro(fr, 0.5, 0.32, s * 2.12, -2.38, -0.2, 9); } fr.push(0, 1.98, 0.02); cojin(fr, 5.5, 0.34, 1.5, 0, -0.10, 0, 0, 9); fr.pop(); this._fija(fr.build(), this.solid);
      this.lamps.push([x, z, 0.75, 15, { h: 3.4 }]); for (const s of [-1, 1]) this.lamps.push([x + S * s * (d * 0.5 + 5), z + C * s * (d * 0.5 + 5), 0.5, 15, { h: yc + h * 0.30, hx: x + S * s * d * 0.52, hz: z + C * s * d * 0.52, foco: true }]);
      this._block(x, z, a, w * 0.72, d * 0.86, y - 2, y + yc - h * 0.4); this._block(x + cx * C + cz * S, z - cx * S + cz * C, a, 3.2, 3.8, y - 2, y + 3.2); this._block(x + bx * C + bz * S, z - bx * S + bz * C, a + 0.5, 5, 0.5, y - 2, y + 4);
      return y;
    };
    const sr = rng(31);
    for (const l of hf.world.lifts) {
      const [x0, z0] = l.from, [x1, z1] = l.to, L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), cab = l.kind === 'cabina', dx = (x1 - x0) / L, dz = (z1 - z0) / L;
      const off = cab ? 3.4 : 2.7, ya = station(x0, z0, a + Math.PI, cab, l.name, sr), yb = station(x1, z1, a, false, l.name, sr);
      const eje = (t) => hf.at(x0 + dx * t, z0 + dz * t), suelo = (t) => { let m = -1e9; for (const o of [-off - 1, -off + 1, off - 1, off + 1]) m = Math.max(m, hf.at(x0 + dx * t + dz * o, z0 + dz * t - dx * o)); return m; };
      const { pts, postes, cable } = trazaCable(suelo, eje, L, ya + 5.6, yb + 5.6, { libre: cab ? 11 : 7.2, vano: cab ? 210 : 88, comba: cab ? 0.045 : 0.035, altos: cab ? [15, 19, 24, 30, 38] : [8.5, 10, 12, 14.5, 18, 22], caro: (t) => 4 * hf.mask(x0 + dx * t, z0 + dz * t, 1) });
      for (const [i, { s, alto: hp }] of postes.entries()) {
        const x = x0 + dx * s, z = z0 + dz * s, y = hf.at(x, z);
        b.push(x, y, z, a);
        b.cyl((cab ? 0.85 : 0.42) * (hp > 13 ? 1.2 : 1), cab ? 0.5 : 0.3, hp + 2.6, 12, 0, -2, 0, COL.steel); b.box(off + 0.6, 0.42, 0.5, off / 2 + 0.2, hp + 0.55, 0, COL.steel, { sn: 1 }); b.box(off + 0.6, 0.42, 0.5, -off / 2 - 0.2, hp + 0.55, 0, COL.steel, { sn: 1 });
        for (const s2 of [-1, 1]) b.box(0.12, 0.26, 3.0, s2 * (off - 0.16), hp - 0.18, 0, COL.yellow);
        b.pop();
        // De cerca: zapata, bridas, escalera con aros, pasarela y poleas.
        const f = tramo(x, z), R0 = cab ? 0.78 : 0.42; f.push(x, y, z, a); f.mat(K.HORMIGON).cyl(R0 * 2.1, R0 * 1.9, 1.3, 10, 0, -0.9, 0, COL.concrete).mat(0); gorro(f, R0 * 2.0, 0.26, 0, 0.36, 0, 12); f.cyl(R0 * 1.42, R0 * 1.42, 0.09, 12, 0, 0.62, 0, COL.steelD); for (let k = 0; k < 8; k++) f.cyl(0.035, 0.035, 0.10, 5, Math.cos(k * 0.785) * R0 * 1.22, 0.70, Math.sin(k * 0.785) * R0 * 1.22, COL.steelD); f.cyl(R0 * 1.12, R0 * 1.12, 0.10, 12, 0, hp * 0.5, 0, COL.steelD);
        { const rr = R0 + 0.20; for (const e of [-0.2, 0.2]) f.bar([e, 1.8, rr], [e, hp + 0.7, rr - 0.12], 0.02, COL.steelD, 4); for (let q = 2.0; q < hp + 0.6; q += 0.42) f.box(0.40, 0.03, 0.03, 0, q, rr - 0.12 * (q / hp), COL.steelD); f.box(0.42, 0.42, 0.03, 0, 1.55, R0 + 0.03, COL.white); f.box(0.34, 0.13, 0.035, 0, 1.63, R0 + 0.035, i & 1 ? COL.red : COL.blue); }
        for (const s2 of [-1, 1]) { for (let k = 0; k < 8; k++) { const q = -1.36 + k * 0.389; f.cyl(0.17, 0.17, 0.11, 10, s2 * off + 0.055, hp - 0.21, q, COL.rubber, { rz: Math.PI / 2 }); f.cyl(0.10, 0.10, 0.13, 7, s2 * off + 0.065, hp - 0.21, q, COL.steel, { rz: Math.PI / 2 }); } for (const q of [-1.1, 1.1]) f.box(0.08, 0.66, 0.12, s2 * (off - 0.20), hp + 0.10, q * 0.2, COL.steelD); f.box(0.05, 0.05, 3.1, s2 * (off + 0.85), hp + 1.30, 0, COL.steelD); f.box(0.55, 0.04, 3.1, s2 * (off + 0.58), hp + 0.34, 0, COL.steelD, { sn: 0.8 }); for (const q of [-1.5, 0, 1.5]) f.box(0.05, 0.98, 0.05, s2 * (off + 0.85), hp + 0.82, q, COL.steelD); } cojin(f, off * 2 + 1.2, 0.20, 0.52, 0, hp + 0.75, 0, 0, 8); f.pop();
        this.trees.add(x, y, z, cab ? 0.8 : 0.42, hp);
      }
      for (const sd of [-1, 1]) {
        const cortes = [0], P = []; for (let i = 1; i < pts.length; i++) { const m = Math.ceil((pts[i][0] - pts[i - 1][0]) / 9); for (let k = 1; k <= m; k++) cortes.push(lerp(pts[i - 1][0], pts[i][0], k / m)); }
        for (const s of cortes) P.push([x0 + Math.sin(a) * s + Math.cos(a) * off * sd, cable(s), z0 + Math.cos(a) * s - Math.sin(a) * off * sd]);
        this.cables.tira(P, cab ? 0.055 : 0.035);
      }
      this.lifts.push({ ...l, x0, z0, a, L, c: [x0 + (Math.sin(a) * L) / 2, (ya + yb) / 2, z0 + (Math.cos(a) * L) / 2, Math.hypot(L, yb - ya) / 2 + 60], cable, postes, off, cab, ya, yb, n: Math.round((L * 2) / (cab ? 420 : 24)) });
    }
    this._fija(b.build(), this.solid); for (const n of tramos.values()) menudo(n.g, 270, 170);
    this.group.add(this.cables.build());
    // Sillas y cabinas en movimiento: las sillas cercanas usan un modelo con cojines, barra y reposapiés.
    const c = new GeoB();
    c.box(0.09, 2.5, 0.09, 0, -1.2, 0, COL.steelD); c.box(2.1, 0.1, 0.55, 0, -2.5, 0.12, COL.black, { sn: 0.6 }); c.box(2.1, 0.62, 0.08, 0, -2.12, -0.17, COL.red, { rx: 0.16 }); c.box(2.2, 0.06, 0.06, 0, -2.0, 0.5, COL.steel); c.box(0.06, 0.06, 0.7, 1.05, -2.0, 0.15, COL.steel); c.box(0.06, 0.06, 0.7, -1.05, -2.0, 0.15, COL.steel);
    const g = new GeoB(); // silla de cuatro plazas
    g.box(0.24, 0.15, 0.40, 0.06, 0.08, 0, COL.steelD); g.tube([[0.10, 0.06, 0], [0.19, -0.02, 0], [0.20, -0.5, 0], [0.13, -0.92, -0.04], [0.02, -1.28, -0.14], [0, -1.62, -0.36]], 0.042, 8, COL.steel); g.tube([[-1.02, -2.52, -0.20], [-1.02, -1.86, -0.36], [-0.90, -1.66, -0.40], [0.90, -1.66, -0.40], [1.02, -1.86, -0.36], [1.02, -2.52, -0.20]], 0.036, 7, COL.steel); g.box(2.06, 0.05, 0.08, 0, -2.56, -0.16, COL.steelD); g.box(2.06, 0.05, 0.06, 0, -2.56, 0.26, COL.steelD);
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.505, cj = (w, h, d, y, z, rx, c) => { const q = (v) => Math.sign(v) * (1 - Math.pow(1 - Math.abs(v), 1.9)); g.push(x, y, z, 0, rx).grid(6, 6, (u, v) => { const X = q(u * 2 - 1), Z = q(v * 2 - 1); return [X * w / 2, h * Math.pow(Math.max(0, (1 - X ** 6) * (1 - Z ** 6)), 0.4), Z * d / 2]; }, c); g.quad([-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2], COL.black).pop(); }; cj(0.48, 0.10, 0.50, -2.54, 0.05, 0.06, COL.black); cj(0.48, 0.09, 0.62, -2.16, -0.27, Math.PI / 2 - 0.22, COL.red); g.push(x, -2.16, -0.275, 0, -0.22).quad([0.24, -0.31, -0.005], [-0.24, -0.31, -0.005], [-0.24, 0.31, -0.005], [0.24, 0.31, -0.005], COL.steelD).pop(); if (i) g.bar([x - 0.2525, -2.42, -0.16], [x - 0.2525, -2.24, 0.16], 0.022, COL.steelD, 5); }
    { const m = [[1.0, -1.92, -0.34], [1.0, -1.95, -0.12], [1.0, -1.98, 0.10], [0.99, -2.005, 0.22], [0.975, -2.03, 0.33], [0.955, -2.05, 0.40], [0.91, -2.06, 0.435], [0.84, -2.06, 0.44]], l = []; for (let i = 0; i < 14; i++) l.push([-0.72 + (i * 1.44) / 13, -2.06, 0.44]); g.tube([...m.map(([x, y, z]) => [-x, y, z]), ...l, ...m.reverse()], 0.024, 10, COL.yellow); } // en tramos cortos: quien va sentado la tiene a dos palmos de los ojos
    for (const x of [-0.5, 0.5]) { g.tube([[x, -2.06, 0.44], [x, -2.5, 0.60], [x, -2.98, 0.52]], 0.018, 6, COL.steel); g.box(0.62, 0.035, 0.07, x, -2.99, 0.52, COL.steel); } g.mat(K.NIEVE); cojin(g, 1.96, 0.05, 0.10, 0, -1.63, -0.40, 0, 5);
    const k = new GeoB(); // cabina acristalada con la librea de las estaciones
    k.tube([[0, 0.05, 0], [0, -0.7, 0], [0.0, -1.5, -0.06], [0, -2.1, 0]], 0.075, 8, COL.steelD); k.box(0.34, 0.34, 0.9, 0, 0.02, 0, COL.steelD); k.box(1.1, 0.10, 1.5, 0, -2.08, 0, COL.steelD); k.mat(K.LIBREA).hull(2.55, 2.55, 3.3, 0, -3.35, 0, COL.red, { rows: 18, seg: 32, e: 0.42, nose: 5, em: 0.10 }).mat(0); cojin(k, 1.9, 0.22, 2.6, 0, -2.16, 0, 0, 7); for (const s of [-1, 1]) { k.box(0.10, 0.55, 1.5, s * 1.32, -3.98, 0, COL.steelD); k.box(0.02, 2.0, 0.03, s * 1.275, -3.35, 0, COL.black); for (let i = 0; i < 4; i++) portaesqui(k, s * 1.375, -4.16, -0.55 + i * 0.36, s > 0 ? i : 3 - i, s); }
    const total = (cab) => this.lifts.filter((l) => l.cab === cab).reduce((s, l) => s + l.n, 0);
    const im = (this.copia = propMaterial({ instanced: true, rough: 0.5, spec: 0.3, above: 9, surf: true }));
    const make = (g, n) => [[im, 0], [depthInst(), SHADOW_LAYER]].map(([mt, capa]) => { const m = new THREE.InstancedMesh(g, mt, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = m.visible = false; m.layers.set(capa); this.group.add(m); return m; });
    c.mat(0); for (const q of [c, g, k]) q.any = true;
    this.sillas = [make(c.build(), total(false)), make(g.build(), 48), make(k.build(), total(true))]; // lejos, cerca y cabinas; cada una con su lista de sombra
  }

  /** Plano de pistas dibujado a partir de la propia montaña. */
  _plano() {
    const W = 512, H = 334, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), I = g.createImageData(W, H), hf = this.hf, X = (i) => -2900 + (i / W) * 6200, Z = (j) => -2250 + (j / H) * 6200 * (H / W) * 1.55;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X(i), z = Z(j), e = 12, gx = hf.base(x + e, z) - hf.base(x - e, z), gz = hf.base(x, z + e) - hf.base(x, z - e), l = 1 / Math.hypot(gx, 2 * e, gz), d = clamp((-gx * -0.6 + 2 * e * 0.62 - gz * -0.5) * l), f = hf.mask(x, z, 2) > 0.35, k = (j * W + i) * 4, y = clamp((hf.base(x, z) - 1000) / 2200); I.data[k] = (f ? 60 : 150 + y * 40) + d * (f ? 60 : 85); I.data[k + 1] = (f ? 96 : 176 + y * 30) + d * (f ? 60 : 62); I.data[k + 2] = (f ? 84 : 214) + d * 40; I.data[k + 3] = 255; }
    g.putImageData(I, 0, 0); const P = (p) => [((p[0] + 2900) / 6200) * W, ((p[1] + 2250) / (6200 * (H / W) * 1.55)) * H], line = (pts, col, w, dash = []) => { g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    g.lineJoin = g.lineCap = 'round'; for (const k in hf.world.routes) line(hf.world.routes[k], '#e07a1c', 1.6, [4, 4]); for (const l of hf.world.lifts) line([l.from, l.to], '#15181d', 2.2); for (const p of hf.world.pistes) { line(p.pts, '#ffffff', 6); line(p.pts, { verde: '#1f9d4d', azul: '#1c6fd0', roja: '#d8232a', negra: '#0b0d11' }[p.dif], 3.6); }
    g.fillStyle = '#0d1420'; g.fillRect(0, 0, W, 34); g.fillStyle = '#ffcc00'; g.font = 'italic 800 25px "Barlow Condensed", sans-serif'; g.textBaseline = 'middle'; g.fillText('VALDENIEVE', 12, 18); g.fillStyle = '#fff'; g.font = '700 18px "Barlow Condensed", sans-serif'; g.textAlign = 'right'; g.fillText('PLANO DE PISTAS', W - 12, 18);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
  }

  _features() {
    // Saltos y half-pipe: rejilla que copia la superficie esculpida; tinte azul en los labios.
    // aF = largo y ancho dentro del módulo (m) y pendiente que añade; aG = rampa (o -largo, si es un pipe), medio ancho, vuelo y altura.
    const { hf } = this;
    this.snowMat = mat({
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, uniforms: { uTrailC: U.uTrailC },
      vs: 'in vec4 aF, aG; out vec3 vW; out vec4 vF, vG; void main(){ vW = position; vF = aF; vG = aG; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fs: GROUND_GLSL + `in vec3 vW; in vec4 vF, vG;
      void main(){ vec2 uv = vW.xz / 8192.0 + 0.5; vec4 m = texture(uMaskT, uv); m.r = 0.0; m.b = 0.0;
        // Donde el módulo nace del suelo se pinta igual que el suelo, surcos incluidos: así no se ve dónde empieza.
        vec3 c = shadeGround(vW, texture(uSlopeT, uv).rg + vF.zw, m, smoothstep(0.03, 0.45, vG.w));
        // Rayas de tinte alimentario echadas a pistola: borde a la medida del píxel, algo de salpicadura y calvas por donde pasan los cantos.
        float u = vF.x, v = abs(vF.y), L = vG.x, w = vG.y, s; // s = metros hacia dentro de la raya
        if (L < 0.0) s = min(0.19 - abs(v - w - 0.05), min(u - 12.0, -L - 8.0 - u));
        else { s = max(min(0.17 - abs(u - L + 0.30), w - v), min(0.12 - abs(v - w + 0.24), min(L - u, u - 0.3 * L))); if (vG.z > 0.0) s = max(s, min(0.15 - abs(u - L - vG.z), w - v)); }
        float tn = texture(uNoiseT, vW.xz * 0.23 + vW.y * 0.31).r, tf = texture(uNoiseT, vW.zx * 1.9 + vW.y * 1.3).g, e = max(0.035, 0.7 * max(length(vec2(dFdx(vF.x), dFdy(vF.x))), length(vec2(dFdx(vF.y), dFdy(vF.y)))));
        c *= mix(vec3(1.0), vec3(0.09, 0.40, 1.0), smoothstep(-e, e, s + (tf - 0.5) * 0.10) * mix(0.62, 1.0, smoothstep(0.30, 0.60, tn)) + 0.14 * smoothstep(-0.55, 0.0, s) * tf);
        outColor = finish(applyFog(c, vW), 1.0); }`,
    });
    const zonas = new Map(), E = 0.2; this.saltos = []; this.snowMat.side = THREE.DoubleSide;
    for (const f of hf.features) {
      const k = Math.floor(f.x / 200) * 4096 + Math.floor(f.z / 200), pipe = f.t === 'pipe'; if (!zonas.has(k)) zonas.set(k, { n: 0, L: [], I: [[], [], []] });
      const nu = Math.ceil(f.len / (pipe ? 1.2 : 0.5)), nv = Math.ceil((f.hw * 2) / (pipe ? 0.55 : 0.5)), z = zonas.get(k); z.L.push([f, nu, nv, z.n]); z.n += (nu + 1) * (nv + 1);
    }
    for (const { n, L, I } of zonas.values()) {
      const P = new Float32Array(n * 3), F = new Float32Array(n * 4), G = new Float32Array(n * 4);
      for (const [f, nu, nv, v0] of L) {
        // A lo largo el perfil es uno y a lo ancho otro: cada uno se calcula una vez, en el punto y a un palmo a cada lado, y no en todos los vértices.
        const pipe = f.t === 'pipe', U = (u) => { u = clamp(u, 0.001, f.len - 0.001); return pipe ? [smooth(0, 14, u), 1 - smooth(f.len - 10, f.len, u)] : [lomo(f, u)]; }, C = (v) => (pipe ? canal(f, Math.abs(v)) : Math.abs(v)), H = pipe ? (u, v) => v * u[0] * u[1] : (u, v) => borde(f, u[0], v);
        const V = Array.from({ length: nv + 1 }, (_, j) => { const v = (j / nv - 0.5) * 2 * f.hw; return [v, C(v), C(v + E), C(v - E)]; });
        for (let i = 0, k = v0; i <= nu; i++) {
          const u = (i / nu) * f.len, u0 = U(u), u1 = U(u + E), u2 = U(u - E);
          for (let j = 0; j <= nv; j++, k++) {
            const [v, v0, v1, v2] = V[j], x = f.x + f.sa * u + f.ca * v, z = f.z + f.ca * u - f.sa * v, up = H(u0, v0), a = (H(u1, v0) - H(u2, v0)) / (2 * E), b = (H(u0, v1) - H(u0, v2)) / (2 * E), o = k * 4;
            P[k * 3] = x; P[k * 3 + 1] = hf.at(x, z) + (up > 0.02 ? 0.012 : -0.06); P[k * 3 + 2] = z; F[o] = u; F[o + 1] = v; F[o + 2] = f.sa * a + f.ca * b; F[o + 3] = f.ca * a - f.sa * b;
            G[o] = pipe ? -f.len : f.Lr; G[o + 1] = f.W / 2; G[o + 2] = f.t === 'mesa' ? f.T : 0; G[o + 3] = up;
          }
        }
        [1, 2, 4].forEach((e, n) => { for (let i = 0; i < nu; i += e) for (let j = 0; j < nv; j += e) { const i1 = Math.min(nu, i + e), j1 = Math.min(nv, j + e), a = v0 + i * (nv + 1) + j, b = v0 + i1 * (nv + 1) + j, c = v0 + i * (nv + 1) + j1; I[n].push(a, b, c, c, b, v0 + i1 * (nv + 1) + j1); } }); // de lejos, uno de cada dos o cuatro puntos
      }
      const A = { position: new THREE.BufferAttribute(P, 3), aF: new THREE.BufferAttribute(F, 4), aG: new THREE.BufferAttribute(G, 4) }, g = I.map((ix) => { const o = new THREE.BufferGeometry(); for (const k in A) o.setAttribute(k, A[k]); o.setIndex(ix); return o; }); g[0].computeBoundingSphere(); g[1].boundingSphere = g[0].boundingSphere.clone(); g[2].boundingSphere = g[0].boundingSphere.clone();
      const m = new THREE.Mesh(g[0], this.snowMat), s = g[0].boundingSphere; m.renderOrder = 4; this.group.add(m); this.saltos.push({ m, g, c: s.center, r: s.radius });
    }
  }

  _rails() {
    const { hf } = this, b = new GeoB();
    for (const r of hf.world.rails) {
      const y0 = hf.at(r.x0, r.z0) + r.h0, y1 = hf.at(r.x1, r.z1) + r.h1, A = [r.x0, y0, r.z0], B = [r.x1, y1, r.z1], L = Math.hypot(r.x1 - r.x0, y1 - y0, r.z1 - r.z0), a = Math.atan2(r.x1 - r.x0, r.z1 - r.z0), p = Math.asin((y1 - y0) / L);
      if (r.k === 'tubo') { b.bar(A, B, 0.09, COL.yellow, 8); }
      else if (r.k === 'tronco') b.bar([r.x0, y0 - 0.22, r.z0], [r.x1, y1 - 0.22, r.z1], 0.24, COL.wood, 9, { sn: 0.4 });
      else { b.push((r.x0 + r.x1) / 2, (y0 + y1) / 2 - 0.12, (r.z0 + r.z1) / 2, a, -p); b.box(0.62, 0.22, L, 0, 0, 0, COL.blue); b.box(0.66, 0.05, L, 0, 0.1, 0, COL.white); b.pop(); }
      for (const t of [0.12, 0.5, 0.88]) { const x = lerp(r.x0, r.x1, t), z = lerp(r.z0, r.z1, t), y = lerp(y0, y1, t); b.box(0.12, y - hf.at(x, z) + 1, 0.12, x, (y + hf.at(x, z) - 1) / 2 - 0.08, z, COL.steelD, { ry: a }); }
      this.rails.push({ a: new THREE.Vector3(...A), b: new THREE.Vector3(...B), len: L, k: r.k });
    }
    this._fija(b.build(), this.shiny);
  }

  _rocks() {
    const { hf } = this, kinds = 3, lists = Array.from({ length: kinds }, () => new Map());
    const M = 1024;
    this.rockCount = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const h = hash2(i + 333, j - 91);
      if (h > 0.045) continue;
      const x = -HALF + (i + hash2(i, j + 5)) * 8, z = -HALF + (j + hash2(i + 5, j)) * 8, k = ((j * 2 + 1) * 2048 + i * 2 + 1) * 4;
      const ro = hf.masks[k] / 255, gr = hf.masks[k + 1] / 255, tr = hf.masks[k + 2] / 255;
      const p = (ro > 0.08 && ro < 0.85 ? 0.9 : 0) + tr * 0.10;
      if (gr > 0.05 || h > 0.045 * p) continue;
      if (this._nearRoute(x, z)) continue;
      const n = hf.normal(x, z, 3, {}); if (n.y < 0.62) continue;
      const s = 0.7 + Math.pow(hash2(i * 7, j * 3), 2.4) * 4.2, c = Math.floor((x + HALF) / 512) * 100 + Math.floor((z + HALF) / 512), kd = (hash2(i, j * 9) * kinds) | 0;
      if (!lists[kd].has(c)) lists[kd].set(c, []);
      const y = hf.at(x, z) - s * 0.22;
      lists[kd].get(c).push([x, y, z, s, hash2(i * 2, j) * TAU]);
      this.trees.add(x, y, z, s * 0.62, s * 0.75, 1); this.rockCount++;
    }
    const rm = mat({
      vs: 'out vec3 vW, vN; out float vL; void main(){ vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * normal; vL = position.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fs: LIT + `in vec3 vW, vN; in float vL;
      void main(){ vec3 n = normalize(vN); vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
        vec4 t = texture(uRockT, vW.zy * 0.21) * w.x + texture(uRockT, vW.xz * 0.21) * w.y + texture(uRockT, vW.xy * 0.21) * w.z;
        vec3 n2 = normalize(n + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 0.9);
        vec3 a = mix(vec3(0.055, 0.055, 0.064), vec3(0.27, 0.245, 0.225), clamp(t.b * 1.9 - 0.5, 0.0, 1.0));
        vec4 t4 = texture(uRockT, vW.zy * 0.83) * w.x + texture(uRockT, vW.xz * 0.83) * w.y + texture(uRockT, vW.xy * 0.83) * w.z; n2 = normalize(n2 + vec3(t4.r - 0.5, 0.0, t4.g - 0.5) * 0.7); a *= 0.62 + 0.80 * t4.b;
        float s = smoothstep(0.36, 0.56, n.y + (t.a - 0.5) * 0.5 + (t4.a - 0.5) * 0.22); s = max(s, smoothstep(0.05, -0.28, vL + (t.a - 0.5) * 0.5) * smoothstep(-0.35, 0.25, n.y)); a = mix(a, vec3(0.585, 0.605, 0.64), s);
        outColor = finish(applyFog(lit(a, mix(n2, n, s), vW, 0.6, 0.6 + 0.4 * smoothstep(-0.3, 0.6, vL), 0.9, 0.05, 0.0), vW), 1.0); }`,
    });
    this.rockMat = rm; const dm = depthInst(), q = new THREE.Quaternion(), e = new THREE.Euler(), mm = new THREE.Matrix4(), v = new THREE.Vector3();
    this.rockMeshes = []; this.rocas = [];
    for (let k = 0; k < kinds; k++) {
      const g = rockGeometry(k + 40), lo = rockGeometry(k + 40, 2), cerca = { m: new THREE.InstancedMesh(g, dm, 96), l: [] }; cerca.m.frustumCulled = false; cerca.m.layers.set(SHADOW_NEAR); this.rocas.push(cerca); this.group.add(cerca.m); // lo: la misma piedra con la cuarta parte de triángulos, para lejos
      for (const [c, l] of lists[k]) {
        const gc = calca(g), m = new THREE.InstancedMesh(gc, rm, l.length), s = new THREE.InstancedMesh(gc, dm, l.length);
        const cl = []; l.forEach((o, i) => { e.set((hash2(i, k) - 0.5) * 0.5, o[4], (hash2(k, i) - 0.5) * 0.5); q.setFromEuler(e); mm.compose(v.set(o[0], o[1] + o[3] * 0.25, o[2]), q, new THREE.Vector3(o[3], o[3] * 0.85, o[3])); m.setMatrixAt(i, mm); cl.push([o[0], o[1], o[2], o[3], i * 16]); });
        m.computeBoundingSphere(); cerca.l.push([m.boundingSphere, m.instanceMatrix.array, cl]); s.instanceMatrix = m.instanceMatrix; s.boundingSphere = m.boundingSphere; s.layers.set(SHADOW_FAR);
        this.group.add(m, s); this.rockMeshes.push([m, s, gc, calca(lo), (((c / 100) | 0) + 0.5) * 512 - HALF, ((c % 100) + 0.5) * 512 - HALF]);
      }
    }
  }
  /** Piedras sueltas del primer plano: put(i, celda) coloca, count(n) decide cuántas se ven. */
  pebbles(max) {
    const m = new THREE.InstancedMesh(rockGeometry(77, 3), this.rockMat, max), s = new THREE.InstancedMesh(m.geometry, depthInst(), max), q = new THREE.Quaternion(), e = new THREE.Euler(), mm = new THREE.Matrix4(), p = new THREE.Vector3(), k = new THREE.Vector3();
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.instanceMatrix = m.instanceMatrix; m.frustumCulled = s.frustumCulled = false; s.layers.set(SHADOW_NEAR); m.count = s.count = 0;
    return { meshes: [m, s], put: (i, c) => { const h = c[4]; q.setFromEuler(e.set((c[6] - 0.5) * 0.9, c[5] * TAU, (c[5] - 0.5) * 0.8)); mm.compose(p.set(c[1], c[2] - h * 0.10, c[3]), q, k.set(h * (0.9 + 0.5 * c[6]), h * 0.62, h)); m.setMatrixAt(i, mm); }, count: (n) => { m.count = s.count = n; m.visible = s.visible = n > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; } };
  }
  _nearRoute(x, z) {
    if (!this._rg) {
      this._rg = new Set();
      const { routes, pistes } = this.hf.world, all = [...Object.values(routes), ...pistes.map((p) => p.pts)];
      for (const l of all) for (const [a, b] of l) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) this._rg.add((Math.floor(a / 8) + i) * 4096 + Math.floor(b / 8) + j);
    }
    return this._rg.has(Math.floor(x / 8) * 4096 + Math.floor(z / 8));
  }

  /** Donde no crecen matas: casas, calles, estaciones, plaza y trazado de las rutas. */
  ocupado(x, z) {
    if (!this._oc) { const o = (this._oc = new Set()), W = this.hf.world, put = (a, b, r) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) o.add((Math.floor(a / 9) + i) * 4096 + Math.floor(b / 9) + j); }; for (const h of W.houses) put(h.x ?? h[0], h.z ?? h[1], 1); for (const l of W.lifts) { put(...l.from, 2); put(...l.to, 2); } }
    if (!this._ca) { const o = (this._ca = new Set()); for (const c of CALLES) for (const [a, b] of curva(c, 2)) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) o.add((Math.floor(a / 3.5) + i) * 8192 + Math.floor(b / 3.5) + j); }
    return Math.hypot(x + 112, z - 2104) < 74 || this._ca.has(Math.floor(x / 3.5) * 8192 + Math.floor(z / 3.5)) || this._nearRoute(x, z) || this._oc.has(Math.floor(x / 9) * 4096 + Math.floor(z / 9));
  }

  _balloons() {
    this.balloons = []; this.vivos = new THREE.Group(); // lo único de aquí que se mueve entero
    const spots = [
      { id: 'g1', name: 'Globo del Eco', x: 1700, z: -650, up: 330, c: [0xe8332b, 0xffc21a] }, { id: 'g2', name: 'Globo del Circo', x: -1180, z: -120, up: 420, c: [0x1f6fd6, 0xf2f4f5] },
      { id: 'g3', name: 'Globo del Lago', x: -80, z: 1400, up: 330, c: [0xff6a13, 0x7a2bd6] }, { id: 'g4', name: 'Globo del Lobo', x: -2300, z: 900, up: 360, c: [0x2fa84f, 0xf2f4f5] },
      { id: 'g5', name: 'Globo del Norte', x: 420, z: -2700, up: 560, c: [0xd61f7a, 0xffc21a] },
    ];
    for (const s of spots) {
      const b = new GeoB(), A = rgb(s.c[0]), B = rgb(s.c[1]), pf = [];
      for (let i = 0; i <= 18; i++) { const t = i / 18, a = t * Math.PI * 0.86 + 0.02; pf.push([Math.sin(a) * 9.2 * (t > 0.5 ? 1 - Math.pow((t - 0.5) * 2, 2.2) * 0.22 : 1), 26 + Math.cos(a) * 10.2]); }
      pf.reverse();
      b.lathe(pf, 32, (j, i) => ((j >> 1) & 1 ^ (i > 8 && i < 12 ? 1 : 0) ? A : B), { em: 0.09, sn: 0 });
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.bar([x * 1.0, 2.0, z * 1.0], [x * 2.6, 17.2, z * 2.6], 0.03, COL.black, 3);
      b.box(2.4, 1.3, 2.4, 0, 0.65, 0, COL.wood); b.box(2.55, 0.16, 2.55, 0, 1.32, 0, COL.dark); b.box(2.1, 0.1, 2.1, 0, 1.0, 0, COL.dark);
      b.cyl(0.25, 0.18, 0.6, 8, 0, 3.1, 0, COL.steel); b.cyl(0.16, 0.01, 1.5, 6, 0, 3.7, 0, [1, 0.45, 0.1], { em: 4 });
      const m = new THREE.Mesh(b.build(), propMaterial({ rough: 0.7, spec: 0.12, double: true, above: 300 })), y = this.hf.at(s.x, s.z) + s.up;
      m.position.set(s.x, y, s.z); this.vivos.add(m);
      this.balloons.push({ ...s, y, mesh: m, deck: 1.05 });
    }
  }

  _markers() {
    // Balizas de pista (discos de color cada 60 m a ambos lados) y luces nocturnas en dos pistas.
    const { hf } = this, dif = { verde: COL.green, azul: COL.blue, roja: COL.red, negra: COL.black }, b = new GeoB(), lb = new GeoB(), D = discos();
    for (const p of hf.world.pistes) {
      const t = new Track(p.pts);
      let i = 0;
      for (let s = 40; s < t.length - 30; s += 58, i++) {
        const q = t.at(s), a = Math.atan2(q.dx, q.dz);
        for (const sd of [-1, 1]) {
          const x = q.x + q.dz * sd * (p.w / 2 + 1.5), z = q.z - q.dx * sd * (p.w / 2 + 1.5), y = hf.at(x, z);
          b.push(x, y, z, a);
          b.cyl(0.035, 0.03, 2.3, 6, 0, -0.2, 0, sd > 0 ? COL.orange : COL.black); D.put(b, dif[p.dif], p, Math.floor((t.length - 30 - s) / 58) + 1, hash2(i, sd + p.w));
          b.pop();
        }
        if ((p.id === 'directa' || p.id === 'tobogan') && i % 1 === 0) {
          const sd = i & 1 ? 1 : -1, x = q.x + q.dz * sd * (p.w / 2 + 4), z = q.z - q.dx * sd * (p.w / 2 + 4), y = hf.at(x, z);
          this._foco(lb, x, z, q.x + q.dz * sd * p.w * 0.10, q.z - q.dx * sd * p.w * 0.10, 12.5, 3, 0.62, 20); this.trees.add(x, y, z, 0.18, 10);
        }
      }
    }
    // Focos del snowpark.
    const P = hf.world.park, L = Math.hypot(P.to[0] - P.from[0], P.to[1] - P.from[1]), dx = (P.to[0] - P.from[0]) / L, dz = (P.to[1] - P.from[1]) / L;
    for (let s = 20, i = 0; s < L; s += 62, i++) for (const sd of [-1, 1]) {
      const x = P.from[0] + dx * s + dz * sd * 62, z = P.from[1] + dz * s - dx * sd * 62, y = hf.at(x, z);
      this._foco(lb, x, z, x - dz * sd * 27, z + dx * sd * 27, 15, 4, 0.70, 27); this.trees.add(x, y, z, 0.2, 12);
    }
    this.jalones.push(this._fija(b.build(), this.solid, { lejos: 1400, sombra: false })); this._fija(lb.build(), this.shiny);
    if (DOM) D.mesh(this);
  }

  /** Ya no se añade nada más: se congela lo que no se mueve. */
  cierra() { for (const l of this.lotes.values()) l.monta(); quieto(this.group); }

  /** Poste de iluminación: fuste cónico atornillado a su zapata, cruceta y `n` proyectores con visera que miran a (tx, tz), el centro del charco de luz que dejan en la nieve. */
  _foco(b, x, z, tx, tz, h, n, I, R) {
    const y = this.hf.at(x, z), ca = Math.min(1.05, Math.atan2(h + y - this.hf.at(tx, tz), Math.hypot(tx - x, tz - z))); b.push(x, y, z, Math.atan2(tx - x, tz - z));
    b.cyl(0.34, 0.34, 1.05, 10, 0, -0.8, 0, COL.concrete); b.cyl(0.30, 0.30, 0.05, 10, 0, 0.25, 0, COL.steelD); b.cyl(0.17, 0.085, h + 0.1, 10, 0, 0.28, 0, COL.steel); b.box(0.26, 0.44, 0.12, 0, 1.5, 0.17, COL.steelD); // caja de conexiones
    b.box(n * 0.78 + 0.1, 0.10, 0.10, 0, h, 0.12, COL.steelD); for (const s of [-1, 1]) b.bar([0, h - 0.9, 0.06], [s * n * 0.30, h, 0.12], 0.022, COL.steelD, 5);
    for (let i = 0; i < n; i++) {
      const q = (i - (n - 1) / 2) * 0.78; b.bar([q, h, 0.12], [q, h + 0.06, 0.30], 0.03, COL.steelD, 5); b.push(q, h + 0.04, 0.36, -q * 0.10, ca); // cabeza inclinada hacia la nieve
      b.box(0.60, 0.46, 0.20, 0, 0, 0, COL.black, { taper: 1 }); for (let k = 0; k < 5; k++) b.box(0.52, 0.035, 0.10, 0, -0.18 + k * 0.09, -0.14, COL.steelD); b.box(0.54, 0.40, 0.02, 0, 0, 0.105, [0.90, 0.96, 1], { em: 7 }); b.box(0.64, 0.02, 0.26, 0, 0.24, 0.20, COL.black); b.pop();
    }
    b.pop(); this.focos.pon(tx, tz, I, R, { h: h + 0.05, hx: x, hz: z, foco: true });
  }
  /** Con todo ya puesto se hornea la luz de la noche y se cuelgan los destellos. */
  _bakeLamps() {
    for (const [x, z, I, R, o] of this.lamps) { const v = Math.hypot(x + 150, z - 2120) < 520; this.focos.pon(x, z, I * (v ? 0.95 : 1), R * (v ? 0.66 : 0.85), { h: R > 7 ? 4.1 : 2.7, ...o }); } // en el pueblo, charcos pequeños que dejan rincones azules entre farola y farola
    this.focos.hornea(); this.group.add(this.focos.destellos()); }

  /** Por dónde va la silla (o cabina) i de un remonte: deja el sitio en V3 y devuelve si sube. l.mas: metros que lleva de más el cable cuando viaja en él quien juega. */
  _sitio(l, i, time) { const S = Math.sin(l.a), C = Math.cos(l.a), T = l.L * 2, d = ((i / l.n) * T + time * (l.cab ? 7 : 3.2) + (l.mas || 0)) % T, up = d < l.L, sd = up ? l.off : -l.off, t = up ? d : T - d; V3.set(l.x0 + S * t + C * sd, l.cable(t), l.z0 + C * t - S * sd); return up; }
  /** Su matriz, en M4: la racha las ladea y las deja columpiándose. */
  _cuelga(l, i, time, up) { const S = Math.sin(l.a), C = Math.cos(l.a), wv = Math.min(17, sopla(V3.x, V3.z)), W = U.uWind.value, tr = ((W.x * C - W.y * S) / (Math.hypot(W.x, W.y) + 0.01)) * (up ? 1 : -1), v = l.yo === i ? l.vaiven || 0 : 0; return M4.compose(V3, QT.setFromEuler(ESI.set(Math.sin(time * 1.1 + i) * (0.014 + wv * 0.004) + v, l.a + (up ? 0 : Math.PI), tr * wv * 0.007 + Math.sin(time * 1.45 + i * 2.3) * (0.004 + wv * 0.0055))), UNO); }
  /** Matriz de la silla en la que va alguien (game/silla.js). */
  silla(l, i, time, M) { return M.copy(this._cuelga(l, i, time, this._sitio(l, i, time))); }

  /** Sillas de un remonte que se ven o dan sombra. Cada una guarda su sitio y su matriz, que se calculan más de tarde en tarde cuanto más lejos está: entre una vez y otra no llega a moverse medio píxel. Al subirse alguien o saltar el cable de un plano a otro, todas a la vez. */
  _remonte(l, time, cam) {
    const q = (l.q ||= { P: new Float32Array(l.n * 4), M: new Float32Array(l.n * 16), t: new Uint8Array(l.n), up: new Uint8Array(l.n), hay: new Uint8Array(l.n), v: 0, yo: -1, mas: 0 }), { P, M, t, up, hay } = q, mas = l.mas || 0, k = l.cab ? 0.0043 : 0.0094, [lejos, cerca, cabinas] = this.sillas, hq = cam && this.rockNear > 0, todo = !cam || q.v !== this.pasada - 1 || q.yo !== l.yo || Math.abs(mas - q.mas) > 2; q.v = this.pasada; q.yo = l.yo; q.mas = mas;
    for (let i = 0; i < l.n; i++) {
      const o = i * 4; if (todo || t[i] < 2) { up[i] = this._sitio(l, i, time) ? 1 : 0; P[o] = V3.x; P[o + 1] = V3.y; P[o + 2] = V3.z; const d = (P[o + 3] = cam ? Math.hypot(V3.x - cam.x, V3.y - cam.y, V3.z - cam.z) : 0), n = l.yo === i ? 1 : clamp(Math.floor(d * k), 1, 6); t[i] = todo ? 1 + (i % n) : n; hay[i] = 0; } else t[i]--;
      const x = P[o], y = P[o + 1] - 2.5, z = P[o + 2], ve = !cam || vista.ve(x, y, z, 4), so = vista.sombrea(0, x, y, z, 4) || vista.sombrea(1, x, y, z, 4); if (!ve && !so) continue;
      const m = i * 16; if (!hay[i]) { hay[i] = 1; V3.set(x, P[o + 1], z); this._cuelga(l, i, time, up[i]).toArray(M, m); }
      const s = l.cab ? cabinas : l.yo === i || (hq && P[o + 3] < 85 && cerca[0].count < 48 && cerca[1].count < 48) ? cerca : lejos; if (ve) pega(s[0], M, m); if (so && !(l.dentro && l.yo === i)) pega(s[1], M, m); if (up[i] && !l.cab && l.yo !== i && this.viaja) this.viaja(M4.fromArray(M, m), l, i); // quien sube sentado: gente.js
    }
  }
  update(time, cam) {
    this.pasada = (this.pasada || 0) + 1; for (const s of this.sillas) s[0].count = s[1].count = 0; let cambia = false;
    for (const l of this.lifts) { const [cx, cy, cz, cr] = l.c; if (!cam || vista.ve(cx, cy, cz, cr) || vista.sombrea(0, cx, cy, cz, cr) || vista.sombrea(1, cx, cy, cz, cr)) this._remonte(l, time, cam); }
    for (const s of this.sillas) for (const m of s) { const v = m.count > 0; if (m.visible !== v) { m.visible = v; cambia = true; } if (v) { const a = m.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, m.count * 16); a.needsUpdate = true; } }
    for (const b of this.balloons) { const w = time * 0.21 + b.x; b.mesh.position.y = b.y + Math.sin(w) * 1.6; b.mesh.rotation.set(Math.sin(w * 1.3) * 0.015, w * 0.06, Math.cos(w * 1.1) * 0.015); }
    if (!cam) return;
    if (this.rocaRev !== vista.cerca.rev) { this.rocaRev = vista.cerca.rev; cambia = true; for (const r of this.rocas) { const a = r.m.instanceMatrix; r.m.count = 0; for (const [e, M, l] of r.l) if (enSombra(e.center.x, e.center.y, e.center.z, e.radius)) for (const [x, y, z, s, i] of l) if (r.m.count < 96 && enSombra(x, y, z, s * 1.4)) pega(r.m, M, i); if ((r.m.visible = r.m.count > 0)) { a.clearUpdateRanges(); a.addUpdateRange(0, r.m.count * 16); a.needsUpdate = true; } } }
    // Lo que depende de la distancia se mira cada par de metros; las piezas de ventana, de una clase en una para que no caigan todas en el mismo fotograma.
    const hq = this.rockNear > 0, V = this.visto, salto = V.distanceToSquared(cam), quieta = salto < 4 && V.n === this.rockNear && Math.abs(V.k - vista.k) < 0.04 * V.k, W = this.clases;
    for (const l of this.lotes.values()) { if (!quieta) l.mira(cam, !hq); if (l.corta()) cambia = true; }
    for (let i = 0; i < W.length; i++) { this.turno = (this.turno + 1) % W.length; if (W[this.turno].update(cam, hq)) { cambia = true; if (salto < 900) break; } }
    if (!quieta) {
      V.copy(cam).n = this.rockNear; V.k = vista.k; cambia = true;
      for (const s of this.saltos) { const d = Math.hypot(s.c.x - cam.x, s.c.y - cam.y, s.c.z - cam.z) - s.r, g = s.g[d < 120 ? 0 : d < 420 ? 1 : 2]; if (s.m.geometry !== g) s.m.geometry = g; }
      for (const [a, b, hi, lo, x, z] of this.rockMeshes) { const d = Math.hypot(x - cam.x, z - cam.z), g = d < this.rockNear ? hi : lo; a.visible = d < 1150; b.visible = d < 620; if (a.geometry !== g) a.geometry = b.geometry = g; }
    }
    if (cambia) poda(this.group);
  }

  /** Colisión con casas y estaciones: empuja hacia fuera y devuelve la normal. */
  hitBox(x, y, z, rad, out) {
    for (const b of this.boxes) {
      const dx = x - b.x, dz = z - b.z;
      if (Math.abs(dx) > b.r + rad || Math.abs(dz) > b.r + rad || y > b.y1 || y < b.y0) continue;
      const u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, pu = b.w + rad - Math.abs(u), pv = b.d + rad - Math.abs(v);
      if (pu <= 0 || pv <= 0) continue;
      let nu = 0, nv = 0, d;
      if (pu < pv) { nu = Math.sign(u) || 1; d = pu; } else { nv = Math.sign(v) || 1; d = pv; }
      out.nx = nu * b.c + nv * b.s; out.nz = -nu * b.s + nv * b.c; out.d = d;
      return true;
    }
    return false;
  }
}
