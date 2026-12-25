// Obra quieta: todo lo que comparte material vive en los mismos búferes y va a la tarjeta en una sola llamada. En cada fotograma se dicta qué tramos de la lista de triángulos se dibujan:
// solo lo que asoma, y cada trozo con el detalle justo para que lo que le falta no llegue a verse. Las versiones simples salen de las propias piezas (GeoB apunta cuáles son) y comparten sus vértices.
import { THREE, gemelo } from './shared.js';
import { encarga } from '../core/taller.js';
import { obra, DETALLE, NIV } from './obra.js';
import { depthMaterial, SHADOW_NEAR, SHADOW_FAR } from './shadows.js';
import { vista } from './vista.js';

const PUENTE = 240; // entre dos tramos casi seguidos sale más barato dibujar lo que hay en medio que partir
const F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere();

/** Hace que una malla se dibuje por tramos: _multiDrawStarts (en bytes), _multiDrawCounts y _multiDrawCount. */
export function porTramos(o, max = 1) {
  o.isBatchedMesh = true; o._multiDrawInstances = o._matricesTexture = o._indirectTexture = o._colorsTexture = o.colorTexture = null; o._multiDrawStarts = new Int32Array(max); o._multiDrawCounts = new Int32Array(max); o._multiDrawCount = max === 1 ? 1 : 0;
  if (max === 1) o._multiDrawCounts[0] = o.geometry.index.count; return o;
}
let honda = null; const sombraLote = () => (honda ||= gemelo(depthMaterial(), {}, { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }));

export class Lote {
  /** lado: metros de las casillas en que se reparte lo que se va añadiendo. */
  constructor(material, { lado = 32, sombra = true } = {}) {
    this.lado = lado; this.G = []; this.P = []; this.act = []; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(3, 3)); g.setIndex([0, 0, 0]);
    const crea = (m, capa, max) => { const o = porTramos(new THREE.Mesh(g, m), max); o.frustumCulled = false; if (capa) { o.layers.set(capa); o.onBeforeRender = (r, s, c) => this._sombra(o, c, capa === SHADOW_FAR); } return o; };
    this.o = crea(material, 0, 2); this.mallas = sombra ? [this.o, crea(sombraLote(), SHADOW_NEAR, 2), crea(sombraLote(), SHADOW_FAR, 2)] : [this.o];
  }
  /** g: obra con los vértices ya en su sitio. lejos, baja: hasta dónde se ve, en general y en calidad baja. Devuelve sus vértices, por si algo los ha de mover (varas.js). */
  pon(g, { lejos = 1e9, baja = lejos, sombra = true } = {}) {
    const v = { A: null, i: 0, array: g.attributes.position.array, addUpdateRange(i, n) { this.A.addUpdateRange(this.i + i, n); }, set needsUpdate(k) { this.A.needsUpdate = k; } }; this.G.push({ g, v, lejos, baja, sombra }); return v;
  }
  /** Con todo puesto: junta los búferes y saca las versiones de cada trozo (obra.js), si se puede en otro núcleo. */
  monta() {
    const D = this.G.map(({ g, lejos, baja, sombra }) => { const at = {}; for (const k in g.attributes) at[k] = [g.attributes[k].array, g.attributes[k].itemSize]; return { at, I: g.index.array, f: Int32Array.from(g.userData.f || []), lejos, baja, sombra }; });
    encarga(50, (r) => this._recibe(r), 'obra', obra, D, this.lado); return this;
  }
  _recibe({ at, v0, ix, P }) {
    const g = new THREE.BufferGeometry(); for (const k in at) { const [a, w, uno, media] = at[k], q = new THREE.BufferAttribute(a, w, uno); q.isFloat16BufferAttribute = media; g.setAttribute(k, q); if (k !== 'position') q.onUpload(libera); } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.index.onUpload(libera); // ya están en la tarjeta
    this.G.forEach(({ v }, i) => { const n = v.array.length; v.A = g.attributes.position; v.i = v0[i] * 3; v.array = v.A.array.subarray(v.i, v.i + n); }); this.G = null; this.P = P;
    for (const o of this.mallas) { o.geometry.dispose(); porTramos(o, P.length + 1)._multiDrawCount = 0; o.geometry = g; }
  }

  /** Lo que hay al alcance de la vista y con qué detalle: cambia con la distancia, así que basta con mirarlo cada par de metros. */
  mira(cam, baja) {
    const A = this.act; A.length = 0; for (const p of this.P) {
      const d = Math.hypot(cam.x - p.x, cam.y - p.y, cam.z - p.z) - p.r; if (d > (baja ? p.baja : p.lejos)) continue;
      let n = 0; while (n < NIV - 1 && DETALLE[n + 1] <= vista.k * d) n++; p.n = n; if (p.c[n]) A.push(p);
    }
    A.sort((a, b) => a.s[a.n] - b.s[b.n]);
  }
  /** En cada fotograma: solo lo que asoma por el cuadro. Devuelve si se ha encendido o apagado del todo. */
  corta() { const o = this.o, v = o.visible; o._multiDrawCount = 0; this.fin = -1; for (const p of this.act) if (vista.asoma(p.x, p.y, p.z, p.r)) this._tramo(o, p.s[p.n], p.c[p.n]); return (o.visible = o._multiDrawCount > 0) !== v; }
  _tramo(o, s, c) { const S = o._multiDrawStarts, C = o._multiDrawCounts, m = o._multiDrawCount, h = s - this.fin; if (m && h >= 0 && h < PUENTE) C[m - 1] += h + c; else { S[m] = s * 4; C[m] = c; o._multiDrawCount++; } this.fin = s + c; }
  _sombra(o, cam, amplia) {
    F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); o._multiDrawCount = 0; this.fin = -1; const n = amplia ? 3 : vista.tol > 0.9 ? 1 : 0;
    for (const p of this.P) if (p.sombra && p.c[n]) { S.center.set(p.x, p.y, p.z); S.radius = p.r; if (F.intersectsSphere(S)) this._tramo(o, p.s[n], p.c[n]); }
  }
}
function libera() { this.array = null; }
