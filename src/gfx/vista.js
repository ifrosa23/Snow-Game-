// Qué entra en cuadro: tronco de visión de la cámara y cajas de las dos sombras. Lo consultan bosque, matas, gente y remontes para no mandar a la tarjeta lo que no se va a ver.
import { THREE } from './shared.js';

const M = new THREE.Matrix4(), V = new THREE.Vector3(), LEJOS = 100, TAU = Math.PI * 2;
// Perfil del monte: de la cámara salen RUMBOS rayos sobre el mapa de alturas y en cada uno se guarda, a cada distancia, la pendiente más alta que ya ha tapado el suelo.
const RUMBOS = 96, PASOS = 60, CERCA = 26, RAZON = 1.092, LN = 1 / Math.log(RAZON), D = Float32Array.from({ length: PASOS }, (_, k) => CERCA * RAZON ** k), H = new Float32Array(RUMBOS * PASOS);

export const vista = {
  P: new Float64Array(16), // planos de los cuatro lados de este fotograma: normal hacia dentro y distancia
  Q: new Float64Array(16), // los mismos, congelados: las listas de copias se rehacen al cambiar `rev`, no en cada fotograma
  x: 0, y: 0, z: 0, rev: 0, holgura: 6,
  sombra: [0, 1].map(() => ({ on: false, r: 0, X: new THREE.Vector3(), Y: new THREE.Vector3(), cx: 0, cy: 0 })), // ejes de cada caja, medio lado y centro
  cerca: { cx: 0, cy: 0, r: 0, rev: 0 }, // la nítida, congelada igual que Q
  suelo: null, monte: { on: false, x: 1e9, y: 0, z: 0, a: 0, ancho: 0 }, // mapa de alturas y, del perfil del monte, desde dónde se sacó y qué rumbos abarca
  alto: 720, tol: 1, k: 0.001, // alto de la imagen, píxeles de error que se le consienten a lo simplificado y lo que eso son metros por cada metro de distancia

  /** Toma el encuadre de la cámara. */
  mira(cam) {
    const P = this.P, Q = this.Q, e = M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, c = cam.position; let giro = 0;
    for (let k = 0; k < 4; k++) {
      const s = k & 1 ? -1 : 1, a = k >> 1, o = k * 4, x = e[3] + s * e[a], y = e[7] + s * e[4 + a], z = e[11] + s * e[8 + a], w = e[15] + s * e[12 + a], l = 1 / Math.sqrt(x * x + y * y + z * z);
      P[o] = x * l; P[o + 1] = y * l; P[o + 2] = z * l; P[o + 3] = w * l; giro = Math.max(giro, Math.hypot(P[o] - Q[o], P[o + 1] - Q[o + 1], P[o + 2] - Q[o + 2]));
    }
    // A menos de LEJOS metros nada puede haberse movido respecto a los bordes más que esto.
    if (giro * LEJOS + Math.hypot(c.x - this.x, c.y - this.y, c.z - this.z) > this.holgura) { Q.set(P); this.x = c.x; this.y = c.y; this.z = c.z; this.rev++; }
    this.k = this.tol * 2 * Math.tan((cam.fov * Math.PI) / 360) / this.alto; if (this.suelo) this._monte(cam);
  },
  /** Rehace el perfil del monte si la cámara se ha movido o mira a donde no llegaba. */
  _monte(cam) {
    const m = this.monte, c = cam.position, { q: h, min: h0, esc: he } = this.suelo, N = 2048, ty = Math.tan((cam.fov * Math.PI) / 360) * 1.04, tx = ty * cam.aspect; let a0 = 9, a1 = -9, r0 = 0;
    for (let k = 0; k < 5; k++) { // rumbos que caben en el cuadro: el del centro y los de las cuatro esquinas
      V.set(k ? (k & 1 ? tx : -tx) : 0, k ? (k > 2 ? ty : -ty) : 0, -1).transformDirection(cam.matrixWorld); if (V.x * V.x + V.z * V.z < 0.05) { m.on = false; return; } // mirando a plomo no hay horizonte que valga
      let a = Math.atan2(V.x, V.z); if (k) { a -= r0; a -= TAU * Math.round(a / TAU); } else { r0 = a; a = 0; } if (a < a0) a0 = a; if (a > a1) a1 = a;
    }
    if (a1 - a0 > 3.6) { m.on = false; return; } a0 += r0; const an = a1 + r0 - a0; let q = a0 - m.a; q -= TAU * Math.floor(q / TAU);
    if (m.on && q + an <= m.ancho && Math.abs(c.x - m.x) + Math.abs(c.z - m.z) < 1.4 && Math.abs(c.y - m.y) < 0.5) return;
    m.on = true; m.x = c.x; m.y = c.y; m.z = c.z; m.a = a0 - 0.12; m.ancho = an + 0.24; const ojo = c.y + 1.2;
    for (let i = 0, o = 0; i < RUMBOS; i++, o += PASOS) {
      const a = m.a + (i / (RUMBOS - 1)) * m.ancho, s = Math.sin(a) / 4, w = Math.cos(a) / 4, x0 = c.x / 4 + 1023.5, z0 = c.z / 4 + 1023.5; let t = -9;
      for (let k = 0; k < PASOS; k++) {
        const d = D[k], x = x0 + s * d, z = z0 + w * d; if (x >= 0 && z >= 0 && x < N - 1 && z < N - 1) { const u = x | 0, v = z | 0, e = v * N + u, f = x - u, g = z - v, y = h0 + he * ((h[e] * (1 - f) + h[e + 1] * f) * (1 - g) + (h[e + N] * (1 - f) + h[e + N + 1] * f) * g), p = (y - ojo) / d - 0.007; if (p > t) t = p; } // algo por debajo de lo que mide: la malla lejana recorta las crestas
        H[o + k] = t;
      }
    }
  },
  /** ¿Queda entero detrás del monte algo que está en (x, z), abarca R metros a la redonda y llega hasta la altura `alto`? */
  tapa(x, z, R, alto) {
    const m = this.monte; if (!m.on) return false; const dx = x - m.x, dz = z - m.z, q = Math.sqrt(dx * dx + dz * dz), d = q - R; if (d < CERCA * 1.1) return false;
    const y = alto - m.y, s = y > 0 ? y / d : y / (q + R), k = Math.min(PASOS - 1, (Math.log(d / CERCA) * LN) | 0), f = (RUMBOS - 1) / m.ancho, w = R / d; let a = Math.atan2(dx, dz) - m.a; a -= TAU * Math.floor(a / TAU); if (a > TAU - w) a -= TAU;
    const i0 = Math.max(0, Math.floor((a - w) * f)), i1 = Math.min(RUMBOS - 1, Math.ceil((a + w) * f)); for (let i = i0, o = i0 * PASOS + k; i <= i1; i++, o += PASOS) if (H[o] < s) return false; return i0 <= i1; // lo que cae fuera de los rumbos mirados ya lo descarta el cuadro
  },
  /** ¿Se ve la esfera? Dentro del cuadro y sin un monte delante. */
  asoma(x, y, z, R) { return this.ve(x, y, z, R) && !this.tapa(x, z, R, y + R); },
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

/** Lo que no se mueve calcula sus matrices una vez y no se vuelve a recorrer en cada pasada. */
export function quieto(o) { o.updateMatrixWorld(true); o.updateMatrixWorld = () => {}; return o; }
