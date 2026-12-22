// Qué entra en cuadro: tronco de visión de la cámara y cajas de las dos sombras. Lo consultan bosque, matas, gente y remontes para no mandar a la tarjeta lo que no se va a ver.
import { THREE } from './shared.js';

const M = new THREE.Matrix4(), LEJOS = 100;

export const vista = {
  P: new Float64Array(16), // planos de los cuatro lados de este fotograma: normal hacia dentro y distancia
  Q: new Float64Array(16), // los mismos, congelados: las listas de copias se rehacen al cambiar `rev`, no en cada fotograma
  x: 0, y: 0, z: 0, rev: 0, holgura: 6,
  sombra: [0, 1].map(() => ({ on: false, r: 0, X: new THREE.Vector3(), Y: new THREE.Vector3(), cx: 0, cy: 0 })), // ejes de cada caja, medio lado y centro
  cerca: { cx: 0, cy: 0, r: 0, rev: 0 }, // la nítida, congelada igual que Q

  /** Toma el encuadre de la cámara. */
  mira(cam) {
    const P = this.P, Q = this.Q, e = M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, c = cam.position; let giro = 0;
    for (let k = 0; k < 4; k++) {
      const s = k & 1 ? -1 : 1, a = k >> 1, o = k * 4, x = e[3] + s * e[a], y = e[7] + s * e[4 + a], z = e[11] + s * e[8 + a], w = e[15] + s * e[12 + a], l = 1 / Math.sqrt(x * x + y * y + z * z);
      P[o] = x * l; P[o + 1] = y * l; P[o + 2] = z * l; P[o + 3] = w * l; giro = Math.max(giro, Math.hypot(P[o] - Q[o], P[o + 1] - Q[o + 1], P[o + 2] - Q[o + 2]));
    }
    // A menos de LEJOS metros nada puede haberse movido respecto a los bordes más que esto.
    if (giro * LEJOS + Math.hypot(c.x - this.x, c.y - this.y, c.z - this.z) > this.holgura) { Q.set(P); this.x = c.x; this.y = c.y; this.z = c.z; this.rev++; }
  },
  /** Coloca la caja de una cascada: centro, ejes y medio lado. */
  caja(i, c, X, Y, r) {
    const s = this.sombra[i], n = this.cerca; s.on = true; s.r = r; s.X.copy(X); s.Y.copy(Y); s.cx = c.dot(X); s.cy = c.dot(Y);
    if (i === 0 && (n.r !== r || Math.abs(s.cx - n.cx) + Math.abs(s.cy - n.cy) > 3)) { n.cx = s.cx; n.cy = s.cy; n.r = r; n.rev++; }
  },
  /** ¿Asoma la esfera por el cuadro? */
  ve(x, y, z, R, P = this.P) { for (let o = 0; o < 16; o += 4) if (P[o] * x + P[o + 1] * y + P[o + 2] * z + P[o + 3] < -R) return false; return true; },
  /** ¿Cae la esfera en la caja de sombra i? */
  sombrea(i, x, y, z, R) { const s = this.sombra[i], X = s.X, Y = s.Y; return s.on && Math.abs(X.x * x + X.y * y + X.z * z - s.cx) < s.r + R && Math.abs(Y.x * x + Y.y * y + Y.z * z - s.cy) < s.r + R; },
};

/** Copias instanciadas de una planta (aP: sitio y tamaño; aR: azar): se apuntan todas las de alrededor y solo van al dibujo las que asoman por el cuadro y, a la sombra nítida, las que caen en su caja. */
export class Copias {
  /** cy, R: altura del centro y radio de la esfera que envuelve la pieza, por unidad de tamaño. */
  constructor(geo, material, sombra, max, capa, { cy = 0.5, R = 0.58, orden = 2 } = {}) {
    this.max = max; this.cy = cy; this.R = R; this.n = 0; this.p = new Float32Array(max * 4); this.r = new Float32Array(max * 2); this.rev = this.revS = -1;
    const crea = (m) => {
      const g = new THREE.InstancedBufferGeometry(); for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]); g.setIndex(geo.index); g.instanceCount = 0;
      for (const [k, n] of [['aP', 4], ['aR', 2]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage));
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; return o;
    };
    this.o = crea(material); this.o.renderOrder = orden; this.s = sombra ? crea(sombra) : null; if (this.s) this.s.layers.set(capa);
    this.mallas = this.s ? [this.o, this.s] : [this.o];
  }
  pon(x, y, z, h, a, b) { const i = this.n; if (i >= this.max) return; this.n++; const p = this.p, r = this.r; p[i * 4] = x; p[i * 4 + 1] = y; p[i * 4 + 2] = z; p[i * 4 + 3] = h; r[i * 2] = a; r[i * 2 + 1] = b; }
  /** Vuelve a empezar la lista. */
  vacia() { this.n = 0; this.rev = this.revS = -1; }
  _pasa(m, dentro) {
    const g = m.geometry, a = g.attributes.aP, b = g.attributes.aR, A = a.array, B = b.array, p = this.p, r = this.r; let k = 0;
    for (let i = 0; i < this.n; i++) { const o = i * 4, h = p[o + 3]; if (!dentro(p[o], p[o + 1] + this.cy * h, p[o + 2], this.R * h)) continue; const q = k * 4; A[q] = p[o]; A[q + 1] = p[o + 1]; A[q + 2] = p[o + 2]; A[q + 3] = h; B[k * 2] = r[i * 2]; B[k * 2 + 1] = r[i * 2 + 1]; k++; }
    g.instanceCount = k; m.visible = k > 0; if (!k) return;
    a.clearUpdateRanges(); a.addUpdateRange(0, k * 4); a.needsUpdate = true; b.clearUpdateRanges(); b.addUpdateRange(0, k * 2); b.needsUpdate = true;
  }
  corta() {
    if (this.rev !== vista.rev) { this.rev = vista.rev; this._pasa(this.o, enCuadro); }
    if (this.s && this.revS !== vista.cerca.rev) { this.revS = vista.cerca.rev; this._pasa(this.s, enSombra); }
  }
}
const enCuadro = (x, y, z, R) => vista.ve(x, y, z, R + vista.holgura, vista.Q);
export const enSombra = (x, y, z, R) => { const s = vista.sombra[0], n = vista.cerca, X = s.X, Y = s.Y; return s.on && Math.abs(X.x * x + X.y * y + X.z * z - n.cx) < n.r + R + 3 && Math.abs(Y.x * x + Y.y * y + Y.z * z - n.cy) < n.r + R + 3; };

/** Sombra nítida de lo que no se mueve: del grupo cuelgan, en cada momento, solo los trozos que caen en su caja. */
export class Cercanas {
  constructor() { this.grupo = new THREE.Group(); this.m = []; this.rev = -1; }
  pon(geo, material, capa) { const m = new THREE.Mesh(geo, material); m.layers.set(capa); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false; this.m.push(m); }
  corta() {
    if (this.rev === vista.cerca.rev) return; this.rev = vista.cerca.rev; const H = this.grupo.children; H.length = 0;
    for (const m of this.m) { const s = m.geometry.boundingSphere, c = s.center; if (enSombra(c.x, c.y, c.z, s.radius)) H.push(m); }
  }
}

/** Lo que no se mueve calcula sus matrices una vez y no se vuelve a recorrer en cada pasada. */
export function quieto(o) { o.updateMatrixWorld(true); o.updateMatrixWorld = () => {}; return o; }
