// Todo lo construido: pueblo de Valdenieve, remontes, snowpark, raíles, rocas, globos, farolas y balizas de pista.
import { Forma, T1, T2, luz, brilla, matiz } from '../motor/forma.js';
import { Piezas, Obra } from '../motor/piezas.js';
import { Letras, Rotulos } from '../motor/letras.js';
import { Hilos } from '../motor/hilos.js';
import { Focos } from '../motor/focos.js';
import { Bultos } from '../motor/bultos.js';
import { Vector3, Matrix4, Quaternion, Euler } from '../motor/mates.js';
import { rng, hash2, clamp, lerp, TAU, Track, smooth } from '../core/util.js';
import { HALF, CALLES, curva, canal, lomo, borde } from './height.js';
import { pueblo, ventana, C, NIEVE } from './pueblo.js';
import { sopla, V as VI } from './viento.js';
import { trazaCable } from './cable.js';
import { kit } from './course.js';

export const ROJO = 0xe23b30, AMARILLO = 0xffc52e, AZUL = 0x2d7de0, ACERO = 0xa3b0bb, HIERRO = 0x4a545f, HORMIGON = 0xb9b7b3, NEGRO = 0x23272e, NARANJA = 0xff7a2a, VERDE = 0x2fae62;
/** 0xrrggbb → como lo quiere la tarjeta en cada copia. */
export const tinte = (c) => (0xff000000 | ((c & 255) << 16) | (c & 0xff00) | ((c >> 16) & 255)) >>> 0;
const V3 = new Vector3(), M4 = new Matrix4(), QT = new Quaternion(), ESI = new Euler(0, 0, 0, 'YXZ'), UNO = new Vector3(1, 1, 1);
export const SUELO = -4.47, BARRA = 0.86, ANILLA = [0.52, 1.76, 0.75]; // de la cabina: de la pinza del cable al suelo; del suelo al pasamanos; el asidero de delante

/** Una piedra de n lados con nieve en lo que mira arriba. */
export function piedra(r, n = 7, m = 4, nieve = 0.55) { const f = new Forma(), R = Array.from({ length: m + 1 }, () => Array.from({ length: n }, () => 0.72 + 0.5 * r())), p = (j, i) => { i %= n; const a = -Math.PI / 2 + (j / m) * Math.PI, g = ((i + (j & 1) * 0.5) / n) * TAU, k = j === 0 || j === m ? 0.85 : R[j][i], c = Math.cos(a) * k; return [Math.sin(g) * c, Math.sin(a) * k * 0.8, Math.cos(g) * c]; }, col = (Q) => { const u = Q[1].map((v, i) => v - Q[0][i]), w = Q[2].map((v, i) => v - Q[0][i]), x = u[1] * w[2] - u[2] * w[1], y = u[2] * w[0] - u[0] * w[2], z = u[0] * w[1] - u[1] * w[0]; return y / Math.hypot(x, y, z) > nieve ? NIEVE : matiz(0x8d818c, 0.88 + 0.24 * r()); }; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (const Q of j === 0 ? [[p(0, i), p(1, i + 1), p(1, i)]] : j === m - 1 ? [[p(j, i), p(j, i + 1), p(m, i)]] : [[p(j, i), p(j, i + 1), p(j + 1, i)], [p(j, i + 1), p(j + 1, i + 1), p(j + 1, i)]]) f.cara(Q, col(Q)); return f; }
function silla(fina) { // cuatro plazas; el asiento, a la altura de siempre: ahí se sientan
  const f = new Forma(), n = fina ? 6 : 4; f.caja(0.22, 0.16, 0.42, 0.05, 0.06, 0, HIERRO).tubo([[0.1, 0.05, 0], [0.2, -0.45, 0], [0.12, -0.95, -0.04], [0, -1.64, -0.38]], 0.045, ACERO, n).tubo([[-1.02, -2.52, -0.2], [-1.0, -1.8, -0.37], [-0.88, -1.66, -0.4], [0.88, -1.66, -0.4], [1.0, -1.8, -0.37], [1.02, -2.52, -0.2]], 0.036, ACERO, 4).caja(2.06, 0.07, 0.5, 0, -2.56, 0.05, NEGRO);
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.505; f.caja(0.47, 0.09, 0.5, x, -2.5, 0.06, 0x3a4350, { ax: 0.92, az: 0.92 }).caja(0.47, 0.62, 0.09, x, -2.14, -0.26, ROJO, { rx: -0.2, ax: 0.94 }); }
  f.tubo([[-1.0, -1.92, -0.34], [-0.98, -2.02, 0.3], [-0.84, -2.06, 0.44], [0.84, -2.06, 0.44], [0.98, -2.02, 0.3], [1.0, -1.92, -0.34]], 0.026, AMARILLO, n); for (const x of [-0.5, 0.5]) f.tubo([[x, -2.06, 0.44], [x, -2.5, 0.6], [x, -2.98, 0.52]], 0.02, ACERO, 4).caja(0.62, 0.04, 0.08, x, -2.99, 0.52, ACERO); return f.caja(1.9, 0.08, 0.13, 0, -1.6, -0.4, NIEVE, { ax: 0.96, az: 0.5 });
}
function cabina(dentro) { // cristal arriba, librea abajo; por dentro, sin cristales y con pasamanos
  const f = new Forma(), y0 = SUELO, a = 1.24, b = 1.55, S = (y, k) => [[-a * k, y, b * k * 0.72], [-a * k * 0.72, y, b * k], [a * k * 0.72, y, b * k], [a * k, y, b * k * 0.72], [a * k, y, -b * k * 0.72], [a * k * 0.72, y, -b * k], [-a * k * 0.72, y, -b * k], [-a * k, y, -b * k * 0.72]].reverse(), N = [[y0 - 0.12, 0.86], [y0 + 0.05, 0.97], [y0 + 0.92, 1.0], [y0 + 2.0, 0.95], [y0 + 2.28, 0.8]].map(([y, k]) => S(y, k)), an = (i, col) => { for (let k = 0; k < 8; k++) { const q = (k + 1) % 8, Q = [N[i][q], N[i][k], N[i + 1][k], N[i + 1][q]]; f.lamina(Q, col, matiz(col, 0.8)); } };
  f.caja(0.34, 0.3, 0.9, 0, 0.02, 0, HIERRO).tubo([[0, 0, 0], [0.1, -0.9, 0], [0, -2.1, 0]], 0.09, HIERRO, 5); an(0, ROJO); an(1, ROJO); an(3, matiz(ROJO, 1.08)); if (!dentro) an(2, luz(0x4a6a86)); for (let k = 0; k < 8; k++) f.barra(N[2][k], N[3][k], 0.045, NEGRO, 4, { tapas: false }); f.lamina([...N[0]].reverse(), HIERRO, 0x59636e).lamina(N[4], ROJO, 0xe9e2d4).caja(1.6, 0.2, 2.0, 0, y0 + 2.42, 0, NIEVE, { ax: 0.8, az: 0.85, sin: 'b' });
  if (dentro) { for (const s of [-1, 1]) f.barra([s * 1.06, y0 + BARRA, -1.05], [s * 1.06, y0 + BARRA, 1.05], 0.025, AMARILLO, 6).barra([-0.8, y0 + BARRA, s * 1.38], [0.8, y0 + BARRA, s * 1.38], 0.025, AMARILLO, 6); for (const [x, z] of [[ANILLA[0], ANILLA[2]], [-ANILLA[0], -ANILLA[2]]]) f.barra([x, y0 + 2.26, z], [x, y0 + ANILLA[1] + 0.12, z], 0.012, NEGRO, 4).torno([[0.075, 0], [0.075, 0.03]], 8, AMARILLO, { x, y: y0 + ANILLA[1], z }); }
  else for (const s of [-1, 1]) for (let i = 0; i < 3; i++) f.caja(0.06, 1.5, 0.12, s * 1.34, y0 + 0.95, -0.4 + i * 0.4, [AZUL, AMARILLO, 0xf5efe2][i]); return f;
}
function globo(n = 16) { const f = new Forma(), pf = []; for (let i = 0; i <= 9; i++) { const t = i / 9, a = t * Math.PI * 0.86 + 0.02; pf.push([Math.sin(a) * 9.2 * (t > 0.5 ? 1 - Math.pow((t - 0.5) * 2, 2.2) * 0.22 : 1), 26 + Math.cos(a) * 10.2]); } pf.reverse(); f.torno(pf, n, (j, i) => ((i >> 1) & 1 ^ (j > 3 && j < 6 ? 1 : 0) ? T1 : T2)); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) f.barra([x, 2, z], [x * 2.4, 17, z * 2.4], 0.035, NEGRO, 3, { tapas: false }); f.caja(2.4, 1.3, 2.4, 0, 0.65, 0, 0xa0693c).caja(2.6, 0.18, 2.6, 0, 1.34, 0, 0x5b3524).torno([[0.25, 3.0], [0.2, 3.6]], 6, ACERO).torno([[0.22, 3.6], [0.3, 4.1], [0.01, 5.4]], 5, brilla(0xffa53a)); return f; }

export class Props {
  constructor(hf, trees, letras = new Letras()) {
    this.hf = hf; this.trees = trees; this.letras = letras; this.obra = new Obra(); this.rotulos = new Rotulos(); this.hilos = new Hilos(); this.focos = new Focos(hf); this.bultos = new Bultos(hf); this.cosas = new Piezas(1500); this.quietas = new Piezas(900);
    this.boxes = []; this.lamps = []; this.puertas = []; this.terrones = []; this.humos = []; this.rails = []; this.fijos = []; this.varas = []; this.p = new Vector3(1e9, 0, 0); // boxes: colisiones orientadas {x,z,a,w,d,y0,y1}
    kit(this.cosas); pueblo(this); this._lifts(); this._features(); this._rails(); this._rocks(); this._balloons(); this._markers();
  }
  _block(x, z, a, w, d, y0, y1) { this.boxes.push({ x, z, s: Math.sin(a), c: Math.cos(a), w: w / 2, d: d / 2, y0, y1, r: Math.hypot(w, d) / 2 }); }
  /** Algo quieto que se repite: pieza, matriz, colores, hasta dónde se ve y desde dónde va la forma sencilla. */
  fija(id, m, c1 = -1, c2 = -1, lejos = 380, baja = 60) { this.fijos.push({ id, m, c1, c2, r: lejos, baja, x: m.elements[12], z: m.elements[14] }); }

  _lifts() {
    const { hf } = this; this.lifts = []; this.cosas.mete('silla', silla(true), silla(false)).mete('cabina', cabina(false)).mete('cabinaDentro', cabina(true), null, { sombra: false });
    const station = (x, z, a, big, name) => {
      const y = hf.at(x, z), w = big ? 10.5 : 7.4, d = big ? 19 : 15.5, h = big ? 4.6 : 3.2, yc = big ? 6.4 : 5.5, f = new Forma().pon(x, y, z, a), S = Math.sin(a), Q = Math.cos(a), W = (u, v) => [x + u * Q + v * S, z - u * S + v * Q];
      f.caja(w * 0.9, 1.7, d * 0.98, 0, -0.62, 0, [HORMIGON, 0xe6eaf2]).caja(w * 0.82, 0.03, 0.18, 0, 0.25, d * 0.3, AMARILLO); for (const s of [-1, 1]) f.caja(1.5, yc - h * 0.3, 1.1, 0, (yc - h * 0.3) / 2, s * d * 0.26, HORMIGON, { ax: 0.72, az: 0.72 });
      // Carcasa: tres cuerpos facetados, el de en medio más ancho, con su nieve
      const pf = [[-0.5, -0.32], [-0.38, -0.5], [0.38, -0.5], [0.5, -0.32], [0.5, 0.2], [0.34, 0.5], [-0.34, 0.5], [-0.5, 0.2]], cu = [[-0.5, 0.62, 0.7], [-0.4, 0.94, 0.95], [0.4, 0.94, 0.95], [0.5, 0.62, 0.7]].map(([t, k, j]) => pf.map(([u, v]) => [u * w * k, yc + v * h * j, t * d])); for (let i = 0; i < 3; i++) for (let k = 0; k < 8; k++) { const q = (k + 1) % 8; f.cara([cu[i][k], cu[i][q], cu[i + 1][q], cu[i + 1][k]].reverse(), k === 3 || k === 7 ? 0xf7f3ea : k === 1 ? HIERRO : k === 5 ? NIEVE : ROJO); } f.cara(cu[3], matiz(ROJO, 0.92)).cara([...cu[0]].reverse(), matiz(ROJO, 0.92)); f.caja(w * 0.62, 0.4, d * 0.78, 0, yc + h * 0.52, 0, NIEVE, { ax: 0.88, az: 0.94, sin: 'b' });
      const wr = big ? 3.4 : 2.7, wy = yc - h * 0.5 - 0.35; f.torno([[wr, wy], [wr, wy + 0.22]], 18, AMARILLO, { z: -d * 0.2 }).torno([[0.5, wy - 0.15], [0.5, wy + 0.6]], 8, ACERO, { z: -d * 0.2 }); for (const s of [-1, 1]) f.caja(0.16, 0.2, d * 0.8, s * wr, wy + 0.3, 0.2, ACERO);
      if (big) for (const s of [-1, 1]) { f.caja(0.24, yc - h * 0.4, d * 0.7, s * w * 0.43, (yc - h * 0.4) / 2, 0, C.roble); for (let i = 0; i < 4; i++) ventana(f, s * (w * 0.43 + 0.11), 2.1, (i - 1.5) * 2.8, (s * Math.PI) / 2, 1.5, 1.4); }
      // Caseta, vallas de la cola y esquís apoyados
      const cx = -(w * 0.5 + 2.1), cz = d * 0.12; f.pon(cx, 0, cz).caja(3.2, 1.4, 3.8, 0, -0.2, 0, C.piedra).caja(3, 2.3, 3.6, 0, 1.6, 0, C.roble, { sin: 'ab' }).caja(3.9, 0.18, 4.6, 0, 2.82, 0, C.oscura).caja(3.8, 0.4, 4.5, 0, 3.1, 0, NIEVE, { ax: 0.86, az: 0.88, sin: 'b' }).caja(0.95, 2, 0.08, -0.75, 1.3, 1.83, ROJO); ventana(f, 1.5, 1.8, 0, Math.PI / 2, 2.2, 1.0, { nieve: false }); ventana(f, 0.75, 1.8, 1.8, 0, 1.1, 1.0, { nieve: false }); f.quita();
      for (let i = 0; i < 4; i++) { const px = (i - 1.5) * 1.9, q = i & 1 ? AZUL : NARANJA; for (let k = 0; k < 3; k++) f.barra([px, -0.4, d * 0.5 + 0.4 + k * 2.55], [px, 1.18, d * 0.5 + 0.4 + k * 2.55], 0.045, ACERO, 4); f.lamina([[px, 0.36, d * 0.5 + 0.4], [px, 0.36, d * 0.5 + 5.5], [px, 1.05, d * 0.5 + 5.5], [px, 1.05, d * 0.5 + 0.4]], q); }
      const rx = w * 0.5 + 1.7, rz = -d * 0.05; f.barra([rx, 0.95, rz - 2.4], [rx, 0.95, rz + 2.4], 0.05, ACERO, 5); for (const q of [-2.3, 2.3]) f.barra([rx, -0.3, rz + q], [rx, 0.95, rz + q], 0.05, ACERO, 4); for (let i = 0; i < 9; i++) { const s = i & 1 ? 1 : -1; f.caja(0.03, 1.7, 0.09, rx + s * 0.24, 0.75, rz - 2 + i * 0.5, [ROJO, AZUL, AMARILLO, 0xf5efe2, VERDE][i % 5], { rz: s * 0.24 }); }
      // Plano de pistas
      const bx = w * 0.5 + 4.4, bz = d * 0.36, [px, pz] = W(bx, bz); f.pon(bx, 0, bz, 0.5).caja(4.9, 3.3, 0.12, 0, 2.35, -0.1, C.oscura).caja(5.2, 0.3, 0.7, 0, 4.12, 0, NIEVE, { ax: 0.97, az: 0.5, sin: 'b' }); for (const s of [-1, 1]) f.caja(0.22, 4.4, 0.22, s * 2.12, 1.45, -0.26, C.oscura); f.quita(); this.rotulos.placa(px, y + 2.35, pz, a + 0.5, 4.6, 3, (this.plano ||= this._plano()));
      const e = this.obra.mete(f, { lejos: 3000 }); void e; { const L = [], P = (u, h, v) => { const [X, Z] = W(u, v); return [X, y + h, Z]; }; for (const u of [-0.47, 0.47]) for (const v of [-0.48, 0.48]) L.push(P(u * w, yc - h * 0.5, v * d), P(u * w, yc + h * 0.5, v * d)); this.bultos.mete(L); this.bultos.casa(...[W(cx, cz)[0], y, W(cx, cz)[1]], a, 3.6, 4.2, 2.9, 3.3, -0.5); }
      if (name) { const t = this.letras.pon(name.toUpperCase(), { w: 512, h: 48, bg: '#f7f3ea', fg: '#c62a22', k: 0.8 }); for (const s of [1, -1]) { const [X, Z] = W(s * (w * 0.47 + 0.05), 0); this.rotulos.placa(X, y + yc - h * 0.06, Z, a + (s * Math.PI) / 2, d * 0.62, h * 0.40, t); } }
      this.lamps.push([x, z, 0.8, 13, { h: 3.2, halo: 0 }]); for (const s of [-1, 1]) { const [X, Z] = W(0, s * (d * 0.5 + 5)), [hx, hz] = W(0, s * d * 0.51); this.lamps.push([X, Z, 0.8, 13, { h: yc, hx, hz, halo: 1 }]); }
      this._block(x, z, a, w * 0.72, d * 0.86, y - 2, y + yc - h * 0.4); this._block(...W(cx, cz), a, 3.2, 3.8, y - 2, y + 3.2); this._block(px, pz, a + 0.5, 5, 0.5, y - 2, y + 4); return y;
    };
    for (const l of hf.world.lifts) {
      const [x0, z0] = l.from, [x1, z1] = l.to, L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), cab = l.kind === 'cabina', dx = (x1 - x0) / L, dz = (z1 - z0) / L, off = cab ? 3.4 : 2.7, ya = station(x0, z0, a + Math.PI, cab, l.name), yb = station(x1, z1, a, false, l.name);
      const eje = (t) => hf.at(x0 + dx * t, z0 + dz * t), suelo = (t) => { let m = -1e9; for (const o of [-off - 1, -off + 1, off - 1, off + 1]) m = Math.max(m, hf.at(x0 + dx * t + dz * o, z0 + dz * t - dx * o)); return m; };
      const { pts, postes, cable } = trazaCable(suelo, eje, L, ya + 5.6, yb + 5.6, { libre: cab ? 11 : 7.2, vano: cab ? 210 : 88, comba: cab ? 0.045 : 0.035, altos: cab ? [15, 19, 24, 30, 38] : [8.5, 10, 12, 14.5, 18, 22], caro: (t) => 4 * hf.mask(x0 + dx * t, z0 + dz * t, 1) });
      for (const [i, { s, alto: hp }] of postes.entries()) {
        const x = x0 + dx * s, z = z0 + dz * s, y = hf.at(x, z), R0 = cab ? 0.8 : 0.42, f = new Forma().pon(x, y, z, a); f.barra([0, -2, 0], [0, hp + 0.7, 0], R0 * (hp > 13 ? 1.2 : 1), ACERO, 8, { r1: R0 * 0.62, parte: 3 }).torno([[R0 * 2.1, -0.9], [R0 * 1.9, 0.35], [R0 * 1.2, 0.55]], 8, (j) => (j ? NIEVE : HORMIGON)).caja(off * 2 + 1.4, 0.45, 0.55, 0, hp + 0.55, 0, ACERO).caja(off * 2 + 1.3, 0.2, 0.5, 0, hp + 0.87, 0, NIEVE, { ax: 0.98, az: 0.6, sin: 'b' });
        for (const e of [-1, 1]) f.caja(0.14, 0.28, 3.0, e * (off - 0.16), hp - 0.12, 0, AMARILLO).caja(0.10, 0.5, 0.14, e * (off - 0.16), hp + 0.2, 0, HIERRO).caja(0.55, 0.05, 3, e * (off + 0.58), hp + 0.36, 0, HIERRO); f.caja(0.5, 0.5, 0.04, 0, 2.2, R0 * 0.98, i & 1 ? ROJO : AZUL); this.obra.mete(f, { lejos: 2600, sombra: 1 }); this.trees.add(x, y, z, cab ? 0.8 : 0.42, hp);
      }
      const S = Math.sin(a), Q = Math.cos(a); for (const sd of [-1, 1]) { const P = []; for (let i = 1; i < pts.length; i++) { const m = Math.ceil((pts[i][0] - pts[i - 1][0]) / 18); for (let k = i > 1 ? 1 : 0; k <= m; k++) { const s = lerp(pts[i - 1][0], pts[i][0], k / m); P.push([x0 + S * s + Q * off * sd, cable(s), z0 + Q * s - S * off * sd]); } } this.hilos.tira(P, cab ? 0.055 : 0.035); }
      this.lifts.push({ ...l, x0, z0, a, L, c: [Math.min(x0, x1) - 8, Math.min(ya, yb) - 30, Math.min(z0, z1) - 8, Math.max(x0, x1) + 8, Math.max(ya, yb) + 70, Math.max(z0, z1) + 8], cable, postes, off, cab, ya, yb, n: Math.round((L * 2) / (cab ? 420 : 24)) });
    }
  }
  /** Plano de pistas dibujado a partir de la propia montaña. */
  _plano() {
    const { hf } = this; return this.letras.dibuja(384, 250, (g, W, H) => {
      const I = g.createImageData(W, H), X = (i) => -2900 + (i / W) * 6200, Z = (j) => -2250 + (j / H) * 6200 * (H / W) * 1.55; for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const x = X(i), z = Z(j), e = 16, gx = hf.base(x + e, z) - hf.base(x - e, z), gz = hf.base(x, z + e) - hf.base(x, z - e), l = 1 / Math.hypot(gx, 2 * e, gz), d = clamp((gx * 0.6 + 2 * e * 0.62 + gz * 0.5) * l) > 0.55, f = hf.mask(x, z, 2) > 0.35, c = f ? (d ? [104, 168, 140] : [70, 130, 124]) : d ? [246, 248, 254] : [186, 204, 238]; for (const a of [0, 1]) for (const b of [0, 1]) { const k = ((j + a) * W + i + b) * 4; I.data[k] = c[0]; I.data[k + 1] = c[1]; I.data[k + 2] = c[2]; I.data[k + 3] = 255; } }
      g.putImageData(I, 0, 0); const P = (p) => [((p[0] + 2900) / 6200) * W, ((p[1] + 2250) / (6200 * (H / W) * 1.55)) * H], line = (pts, col, w, dash = []) => { g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => { const [x, y] = P(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
      g.lineJoin = g.lineCap = 'round'; for (const k in hf.world.routes) line(hf.world.routes[k], '#e07a1c', 1.3, [3, 3]); for (const l of hf.world.lifts) line([l.from, l.to], '#15181d', 1.8); for (const p of hf.world.pistes) { line(p.pts, '#ffffff', 4.6); line(p.pts, { verde: '#1f9d4d', azul: '#1c6fd0', roja: '#d8232a', negra: '#0b0d11' }[p.dif], 2.8); }
      g.fillStyle = '#12283f'; g.fillRect(0, 0, W, 28); g.fillStyle = '#ffcc33'; g.font = 'italic 800 21px "Barlow Condensed", sans-serif'; g.textBaseline = 'middle'; g.fillText('VALDENIEVE', 10, 15); g.fillStyle = '#fff'; g.font = '700 14px "Barlow Condensed", sans-serif'; g.textAlign = 'right'; g.fillText('PLANO DE PISTAS', W - 10, 15);
    });
  }
  /** Saltos y half-pipe: la superficie esculpida, con puntos justo donde quiebra. */
  _features() {
    const { hf } = this, E = 0.2, Z = new Map();
    for (const f of hf.features) {
      const pipe = f.t === 'pipe', U = (u) => { u = clamp(u, 0.001, f.len - 0.001); return pipe ? [smooth(0, 14, u), 1 - smooth(f.len - 10, f.len, u)] : [lomo(f, u)]; }, Cn = (v) => (pipe ? canal(f, Math.abs(v)) : Math.abs(v)), H = pipe ? (u, v) => v * u[0] * u[1] : (u, v) => borde(f, u[0], v), paso = pipe ? 2.2 : 1.1, us = [], vs = [];
      { const q = [0, ...(pipe ? [14, f.len - 10] : [f.Lr - 0.03, f.Lr + 0.03, f.Lr + (f.T || 0)]), f.len].filter((u, i, A) => u >= 0 && u <= f.len && (!i || u > A[i - 1] + 0.01)); for (let i = 0; i + 1 < q.length; i++) { const n = Math.max(1, Math.round((q[i + 1] - q[i]) / paso)); for (let k = 0; k < n; k++) us.push(lerp(q[i], q[i + 1], k / n)); } us.push(f.len); }
      { const n = Math.ceil((f.hw * 2) / (pipe ? 0.8 : 0.9)); for (let j = 0; j <= n; j++) vs.push((j / n - 0.5) * 2 * f.hw); }
      const k = Math.floor(f.x / 160) * 4096 + Math.floor(f.z / 160); if (!Z.has(k)) Z.set(k, { P: [], F: [], G: [], I: [] }); const { P, F, G, I } = Z.get(k), V = vs.map((v) => [v, Cn(v), Cn(v + E), Cn(v - E)]), m = vs.length, v0 = P.length / 3;
      us.forEach((u, i) => { const u0 = U(u), u1 = U(u + E), u2 = U(u - E); for (const [v, c0, c1, c2] of V) { const x = f.x + f.sa * u + f.ca * v, z = f.z + f.ca * u - f.sa * v, up = H(u0, c0), a = (H(u1, c0) - H(u2, c0)) / (2 * E), b = (H(u0, c1) - H(u0, c2)) / (2 * E); P.push(x, hf.at(x, z) + (up > 0.02 ? 0.02 : -0.12), z); F.push(u, v, f.sa * a + f.ca * b, f.ca * a - f.sa * b); G.push(pipe ? -f.len : f.Lr, f.W / 2, f.t === 'mesa' ? f.T : 0, up); } if (i) for (let j = 0; j + 1 < m; j++) { const a = v0 + (i - 1) * m + j, b = a + m; if (Math.max(G[a * 4 + 3], G[a * 4 + 7], G[b * 4 + 3], G[b * 4 + 7]) < 0.01) continue; I.push(a, b, a + 1, a + 1, b, b + 1); } });
    }
    this.modulos = [...Z.values()];
  }
  _rails() {
    const { hf } = this; for (const r of hf.world.rails) {
      const f = new Forma(), y0 = hf.at(r.x0, r.z0) + r.h0, y1 = hf.at(r.x1, r.z1) + r.h1, A = [r.x0, y0, r.z0], B = [r.x1, y1, r.z1], L = Math.hypot(r.x1 - r.x0, y1 - y0, r.z1 - r.z0), a = Math.atan2(r.x1 - r.x0, r.z1 - r.z0), p = Math.asin((y1 - y0) / L);
      if (r.k === 'tubo') f.barra(A, B, 0.1, AMARILLO, 8, { suave: true }); else if (r.k === 'tronco') f.barra([r.x0, y0 - 0.22, r.z0], [r.x1, y1 - 0.22, r.z1], 0.26, C.roble, 8); else f.pon((r.x0 + r.x1) / 2, (y0 + y1) / 2 - 0.12, (r.z0 + r.z1) / 2, a, -p).caja(0.62, 0.22, L, 0, 0, 0, AZUL).caja(0.66, 0.05, L, 0, 0.1, 0, 0xf5f7fa).quita();
      for (const t of [0.12, 0.5, 0.88]) { const x = lerp(r.x0, r.x1, t), z = lerp(r.z0, r.z1, t), y = lerp(y0, y1, t); f.caja(0.13, y - hf.at(x, z) + 1, 0.13, x, (y + hf.at(x, z) - 1) / 2 - 0.08, z, HIERRO, { ry: a }); } this.obra.mete(f, { lejos: 700, sombra: 1 }); this.rails.push({ a: new Vector3(...A), b: new Vector3(...B), len: L, k: r.k });
    }
  }
  _rocks() {
    const { hf } = this, KD = 3, G = 1024, r = rng(5), e = new Euler(), q = new Quaternion(), s = new Vector3(); for (let k = 0; k < KD; k++) this.quietas.mete('roca' + k, piedra(r, 8, 5), piedra(r, 6, 4)); this.rockCount = 0;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const h = hash2(i + 333, j - 91); if (h > 0.045) continue; const x = -HALF + (i + hash2(i, j + 5)) * 8, z = -HALF + (j + hash2(i + 5, j)) * 8, k = ((j * 2 + 1) * 2048 + i * 2 + 1) * 4, ro = hf.masks[k] / 255, gr = hf.masks[k + 1] / 255, tr = hf.masks[k + 2] / 255, p = (ro > 0.08 && ro < 0.85 ? 0.9 : 0) + tr * 0.10;
      if (gr > 0.05 || h > 0.045 * p || this._nearRoute(x, z)) continue; const n = hf.normal(x, z, 3, {}); if (n.y < 0.62) continue; const t = 0.7 + Math.pow(hash2(i * 7, j * 3), 2.4) * 4.2, y = hf.at(x, z) - t * 0.22, g = hash2(i * 2, j) * TAU; this.trees.add(x, y, z, t * 0.62, t * 0.75, 1); this.rockCount++;
      this.fija('roca' + ((hash2(i, j * 9) * KD) | 0), new Matrix4().compose(V3.set(x, y + t * 0.25, z), q.setFromEuler(e.set((hash2(i, j) - 0.5) * 0.5, g, (hash2(j, i) - 0.5) * 0.5)), s.set(t, t * 0.9, t)), -1, -1, 220 + t * 90, 40 + t * 16);
    }
  }
  _nearRoute(x, z) { if (!this._rg) { this._rg = new Set(); const { routes, pistes } = this.hf.world, all = [...Object.values(routes), ...pistes.map((p) => p.pts)]; for (const l of all) for (const [a, b] of l) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) this._rg.add((Math.floor(a / 8) + i) * 4096 + Math.floor(b / 8) + j); } return this._rg.has(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); }
  /** Donde no crece nada: casas, calles, estaciones, plaza y trazado de las rutas. */
  ocupado(x, z) {
    if (!this._oc) { const o = (this._oc = new Set()), W = this.hf.world, put = (a, b, r) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) o.add((Math.floor(a / 9) + i) * 4096 + Math.floor(b / 9) + j); }; for (const h of W.houses) put(h.x ?? h[0], h.z ?? h[1], 1); for (const l of W.lifts) { put(...l.from, 2); put(...l.to, 2); } }
    if (!this._ca) { const o = (this._ca = new Set()); for (const c of CALLES) for (const [a, b] of curva(c, 2)) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) o.add((Math.floor(a / 3.5) + i) * 8192 + Math.floor(b / 3.5) + j); }
    return Math.hypot(x + 112, z - 2104) < 74 || this._ca.has(Math.floor(x / 3.5) * 8192 + Math.floor(z / 3.5)) || this._nearRoute(x, z) || this._oc.has(Math.floor(x / 9) * 4096 + Math.floor(z / 9));
  }
  _balloons() {
    this.cosas.mete('globo', globo(16), globo(12), { sombra: false });
    this.balloons = [{ id: 'g1', name: 'Globo del Eco', x: 1700, z: -650, up: 330, c: [0xe8332b, 0xffc21a] }, { id: 'g2', name: 'Globo del Circo', x: -1180, z: -120, up: 420, c: [0x2d7de0, 0xf2f4f5] }, { id: 'g3', name: 'Globo del Lago', x: -80, z: 1400, up: 330, c: [0xff7a2a, 0x7a3ad6] }, { id: 'g4', name: 'Globo del Lobo', x: -2300, z: 900, up: 360, c: [0x2fae62, 0xf2f4f5] }, { id: 'g5', name: 'Globo del Norte', x: 420, z: -2700, up: 560, c: [0xe02f86, 0xffc21a] }].map((s) => ({ ...s, y: this.hf.at(s.x, s.z) + s.up, deck: 1.05, M: new Matrix4(), dy: 0 }));
  }
  _markers() {
    const { hf } = this, dif = { verde: VERDE, azul: AZUL, roja: ROJO, negra: 0x2a2e35 }, e = new Euler(), q = new Quaternion(), b = new Forma(); b.barra([0, -0.3, 0], [0, 2.0, 0], 0.045, T2, 5).pon(0, 1.72, 0.05, 0, Math.PI / 2).torno([[0.29, 0], [0.29, 0.05]], 10, 0xf7f9fc).torno([[0.24, 0.045], [0.24, 0.07]], 10, T1).quita().bola(0.08, 0, 2.04, 0, NIEVE, 5, 3); this.quietas.mete('baliza', b);
    for (const p of hf.world.pistes) {
      const t = new Track(p.pts), o = {}; let i = 0; for (let s = 40; s < t.length - 30; s += 58, i++) {
        t.at(s, o); const a = Math.atan2(o.dx, o.dz); for (const sd of [-1, 1]) { const x = o.x + o.dz * sd * (p.w / 2 + 1.5), z = o.z - o.dx * sd * (p.w / 2 + 1.5); this.fija('baliza', new Matrix4().compose(V3.set(x, hf.at(x, z), z), q.setFromEuler(e.set(0, a + Math.PI, 0)), UNO), tinte(dif[p.dif]), tinte(sd > 0 ? NARANJA : 0x2a2e35), 520); }
        if (p.id === 'directa' || p.id === 'tobogan') { const sd = i & 1 ? 1 : -1, x = o.x + o.dz * sd * (p.w / 2 + 4), z = o.z - o.dx * sd * (p.w / 2 + 4); this._foco(x, z, o.x + o.dz * sd * p.w * 0.10, o.z - o.dx * sd * p.w * 0.10, 12.5, 3, 0.9, 21); this.trees.add(x, hf.at(x, z), z, 0.18, 10); }
      }
    }
    const P = hf.world.park, L = Math.hypot(P.to[0] - P.from[0], P.to[1] - P.from[1]), dx = (P.to[0] - P.from[0]) / L, dz = (P.to[1] - P.from[1]) / L; for (let s = 20; s < L; s += 62) for (const sd of [-1, 1]) { const x = P.from[0] + dx * s + dz * sd * 62, z = P.from[1] + dz * s - dx * sd * 62; this._foco(x, z, x - dz * sd * 27, z + dx * sd * 27, 15, 4, 1, 28); this.trees.add(x, hf.at(x, z), z, 0.2, 12); }
  }
  /** Poste de iluminación que mira a (tx, tz), el centro del charco de luz que deja en la nieve. */
  _foco(x, z, tx, tz, h, n, I, R) {
    const y = this.hf.at(x, z), f = new Forma().pon(x, y, z, Math.atan2(tx - x, tz - z)); f.barra([0, -0.8, 0], [0, h, 0], 0.17, HIERRO, 6, { r1: 0.09 }).torno([[0.36, -0.4], [0.34, 0.25]], 7, HORMIGON).caja(n * 0.78 + 0.1, 0.1, 0.12, 0, h, 0.12, HIERRO); for (let i = 0; i < n; i++) f.pon((i - (n - 1) / 2) * 0.78, h, 0.36, 0, 0.7).caja(0.62, 0.46, 0.2, 0, 0, 0, NEGRO).caja(0.52, 0.38, 0.03, 0, 0, 0.11, luz(0xeaf4ff)).quita(); this.obra.mete(f, { lejos: 900, sombra: 1 });
    this.lamps.push([tx, tz, I, R, { h: h + y - this.hf.at(x, z), hx: x, hz: z, col: [0.86, 0.90, 1], halo: 1.7 }]);
  }
  /** Ya no se añade nada más: todo a la tarjeta. */
  cierra(suelo) { this.obra.cierra(); this.rotulos.cierra(); this.hilos.cierra(); this.cosas.cierra(); this.quietas.cierra(); this.bultos.cierra(); suelo.modulos(this.modulos); this.modulos = null; for (const [x, z, I, R, o] of this.lamps) this.focos.pon(x, z, I, R, o); this.focos.cierra(); this.letras.sube(); this.rejilla = new Map(); for (const f of this.fijos) { const k = Math.floor(f.x / 128) * 4096 + Math.floor(f.z / 128); if (!this.rejilla.has(k)) this.rejilla.set(k, []); this.rejilla.get(k).push(f); } }

  /** Por dónde va la silla (o cabina) i de un remonte: deja el sitio en V3 y devuelve si sube. l.mas: metros que lleva de más el cable cuando viaja en él quien juega. */
  _sitio(l, i, time) { const S = Math.sin(l.a), C = Math.cos(l.a), T = l.L * 2, d = ((i / l.n) * T + time * (l.cab ? 7 : 3.2) + (l.mas || 0)) % T, up = d < l.L, sd = up ? l.off : -l.off, t = up ? d : T - d; V3.set(l.x0 + S * t + C * sd, l.cable(t), l.z0 + C * t - S * sd); return up; }
  /** Su matriz, en M4: la racha las ladea y las deja columpiándose. */
  _cuelga(l, i, time, up) { const S = Math.sin(l.a), C = Math.cos(l.a), wv = Math.min(17, sopla(V3.x, V3.z)), tr = ((VI.x * C - VI.z * S) / (Math.hypot(VI.x, VI.z) + 0.01)) * (up ? 1 : -1), v = l.yo === i ? l.vaiven || 0 : 0; return M4.compose(V3, QT.setFromEuler(ESI.set(Math.sin(time * 1.1 + i) * (0.014 + wv * 0.004) + v, l.a + (up ? 0 : Math.PI), tr * wv * 0.007 + Math.sin(time * 1.45 + i * 2.3) * (0.004 + wv * 0.0055))), UNO); }
  silla(l, i, time, M) { return M.copy(this._cuelga(l, i, time, this._sitio(l, i, time))); }
  /** Lo que se mueve o se repite, para esta imagen. */
  update(time, cam, suelo) {
    const c = cam.position, K = this.cosas;
    for (const l of this.lifts) { if (!suelo.ve(...l.c)) continue; for (let i = 0; i < l.n; i++) { const up = this._sitio(l, i, time), d = Math.hypot(V3.x - c.x, V3.y - c.y, V3.z - c.z); if (l.yo !== i && (d > (l.cab ? 3500 : 1300) || !suelo.ve(V3.x - 2, V3.y - 5, V3.z - 2, V3.x + 2, V3.y + 1, V3.z + 2))) continue; this._cuelga(l, i, time, up); K.copia(l.cab ? (l.yo === i && l.dentro ? 'cabinaDentro' : 'cabina') : 'silla', M4, -1, -1, d > 60 && l.yo !== i, 1, d < 160); if (up && !l.cab && l.yo !== i && this.viaja) this.viaja(M4, l, i); } }
    for (const b of this.balloons) { const w = time * 0.21 + b.x; b.dy = Math.sin(w) * 1.6; b.M.compose(V3.set(b.x, b.y + b.dy, b.z), QT.setFromEuler(ESI.set(Math.sin(w * 1.3) * 0.015, w * 0.06, Math.cos(w * 1.1) * 0.015)), UNO); if (suelo.ve(b.x - 10, b.y - 3, b.z - 10, b.x + 10, b.y + 38, b.z + 10)) K.copia('globo', b.M, (b.t1 ||= tinte(b.c[0])), (b.t2 ||= tinte(b.c[1])), Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) > 400); }
    if (this.p.distanceToSquared(c) > 196) { this.p.copy(c); const Q = this.quietas, L = []; Q.empieza(); const i0 = Math.floor((c.x - 520) / 128), i1 = Math.floor((c.x + 520) / 128), j0 = Math.floor((c.z - 520) / 128), j1 = Math.floor((c.z + 520) / 128); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const F = this.rejilla.get(i * 4096 + j); if (F) for (const f of F) { const d = Math.hypot(f.x - c.x, f.z - c.z); if (d < f.r) L.push([d, f]); } } if (L.length > 440) L.sort((a, b) => a[0] - b[0]).length = 440; for (const [d, f] of L) Q.copia(f.id, f.m, f.c1, f.c2, d > f.baja, 1, d < 130); Q.manda(); }
  }
  pinta(cam, suelo) { this.obra.pinta(cam, suelo); this.quietas.pinta(); this.cosas.pinta(); this.rotulos.pinta(); suelo.pintaModulos(); }
  sombras(cam, suelo) { this.bultos.pinta(); this.obra.sombras(cam, suelo); this.quietas.sombras(); this.cosas.sombras(); }

  /** Colisión con casas y estaciones: empuja hacia fuera y devuelve la normal. */
  hitBox(x, y, z, rad, out) {
    for (const b of this.boxes) {
      const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > b.r + rad || Math.abs(dz) > b.r + rad || y > b.y1 || y < b.y0) continue;
      const u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, pu = b.w + rad - Math.abs(u), pv = b.d + rad - Math.abs(v); if (pu <= 0 || pv <= 0) continue;
      let nu = 0, nv = 0, d; if (pu < pv) { nu = Math.sign(u) || 1; d = pu; } else { nv = Math.sign(v) || 1; d = pv; } out.nx = nu * b.c + nv * b.s; out.nz = -nu * b.s + nv * b.c; out.d = d; return true;
    }
    return false;
  }
}
