// Obra quieta: todo lo que comparte material vive en los mismos búferes y va a la tarjeta en una sola llamada. En cada fotograma se dicta qué tramos de la lista de triángulos se dibujan:
// solo lo que asoma, y cada trozo con el detalle justo para que lo que le falta no llegue a verse. Las versiones simples salen de las propias piezas (GeoB apunta cuáles son) y comparten sus vértices.
import { THREE, gemelo } from './shared.js';
import { PIEZA, LAZO_U, LAZO_V } from './geo.js';
import { depthMaterial, SHADOW_NEAR, SHADOW_FAR } from './shadows.js';
import { vista } from './vista.js';

const DETALLE = [0, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2], NIV = DETALLE.length; // metros de menos que se le consienten a cada versión
const PASO = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 48, 64, 96], PUENTE = 240; // PUENTE: entre dos tramos casi seguidos sale más barato dibujar lo que hay en medio que partir
const LUZ = 0.5, GIRO = 0.04; // lo que cuenta como metros un cambio de color y uno de orientación
const F = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Sphere(), lo = [0, 0, 0], hi = [0, 0, 0];

/** Hace que una malla se dibuje por tramos: _multiDrawStarts (en bytes), _multiDrawCounts y _multiDrawCount. */
export function porTramos(o, max = 1) {
  o.isBatchedMesh = true; o._multiDrawInstances = o._matricesTexture = o._indirectTexture = o._colorsTexture = o.colorTexture = null; o._multiDrawStarts = new Int32Array(max); o._multiDrawCounts = new Int32Array(max); o._multiDrawCount = max === 1 ? 1 : 0;
  if (max === 1) o._multiDrawCounts[0] = o.geometry.index.count; return o;
}
let honda = null; const sombraLote = () => (honda ||= gemelo(depthMaterial(), {}, { colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }));

/** Error (m) de quedarse con uno de cada `s` vértices de una rejilla a lo largo (o a lo ancho, `w`). */
function falla(A, v, nu, nv, s, w) {
  const { P, N, C } = A, T = nv + 1, n = w ? nv : nu, m = w ? nu : nv, st = (w ? 1 : T) * 3, so = (w ? T : 1) * 3, salto = Math.max(1, m >> 2); let e = 0;
  for (let j = 0; j <= m; j += salto) for (let a = 0; a < n; a += s) {
    const b = Math.min(n, a + s), p = v * 3 + a * st + j * so, q = v * 3 + b * st + j * so, dx = P[q] - P[p], dy = P[q + 1] - P[p + 1], dz = P[q + 2] - P[p + 2], l = dx * dx + dy * dy + dz * dz;
    for (let k = p + st; k < q; k += st) {
      const x = P[k] - P[p], y = P[k + 1] - P[p + 1], z = P[k + 2] - P[p + 2], t = l > 1e-9 ? Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / l)) : 0;
      let d = Math.sqrt((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2) + GIRO * (Math.abs(N[k] - N[p] - (N[q] - N[p]) * t) + Math.abs(N[k + 1] - N[p + 1] - (N[q + 1] - N[p + 1]) * t) + Math.abs(N[k + 2] - N[p + 2] - (N[q + 2] - N[p + 2]) * t));
      if (C) d += LUZ * Math.abs(C[k + 1] - C[p + 1] - (C[q + 1] - C[p + 1]) * t); if (d > e) e = d;
    }
  }
  return e;
}
/** Paso con que se recorre la rejilla en cada versión. */
function pasos(A, v, nu, nv, w, out) {
  const n = w ? nv : nu; out.fill(1); let l = 1; for (const s of PASO) { if (s > 1) { if (s >= n) break; const e = falla(A, v, nu, nv, s, w); while (l < NIV && DETALLE[l] * 0.55 < e) l++; if (l === NIV) return; for (let k = l; k < NIV; k++) out[k] = s; } }
  const e = n > 1 ? falla(A, v, nu, nv, n, w) : 9; for (let k = l; k < NIV; k++) if (DETALLE[k] * 0.55 >= e) out[k] = n;
}
const su = new Int32Array(NIV), sv = new Int32Array(NIV);

/** Normal, color y acabado de cada vértice, en la mitad de sitio o menos: con eso basta, y es lo que la tarjeta tiene que leer en cada dibujo. */
function encoge(k, a, w) {
  if (k === 'position' || k === 'aUV' || k === 'uv') return new THREE.BufferAttribute(a, w);
  const n = a.length / w, W = w === 3 ? 4 : w, media = k === 'aMat', T = media ? Uint16Array : k === 'normal' ? Int8Array : Uint16Array, m = k === 'normal' ? 127 : 65535, o = new T(n * W), F = THREE.DataUtils.toHalfFloat;
  for (let i = 0, p = 0; i < n; i++) for (let e = 0; e < w; e++, p++) o[i * W + e] = media ? F(a[p]) : Math.round(a[p] * m);
  const q = new THREE.BufferAttribute(o, W, !media); q.isFloat16BufferAttribute = media; return q;
}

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
  /** Con todo puesto: junta los búferes y saca las versiones de cada trozo. */
  monta() {
    const { G, lado } = this, nombres = Object.keys(G[0].g.attributes), g = new THREE.BufferGeometry(), casas = new Map(); let nv = 0; for (const q of G) for (const k in q.g.attributes) if (!nombres.includes(k)) nombres.push(k);
    for (const q of G) { q.v0 = nv; nv += q.g.attributes.position.count; } const de = {}; for (const k of nombres) { const w = G.find((q) => q.g.attributes[k]).g.attributes[k].itemSize, a = (de[k] = new Float32Array(nv * w)); for (const q of G) if (q.g.attributes[k]) a.set(q.g.attributes[k].array, q.v0 * w); g.setAttribute(k, encoge(k, a, w)); }
    const A = { P: de.position, N: de.normal, C: de.aCol };
    for (const q of G) {
      q.v.A = g.attributes.position; q.v.i = q.v0 * 3; q.v.array = de.position.subarray(q.v.i, q.v.i + q.g.attributes.position.array.length); const I = q.g.index.array, f = q.g.userData.f || []; let i = 0; q.g.userData.f = null;
      const suelta = (a, b) => { let m = 1e9, n = 0; for (let k = a; k < b; k++) { if (I[k] < m) m = I[k]; if (I[k] > n) n = I[k]; } this._parte(A, casas, q, I, PIEZA.SUELTA, m, n - m + 1, 0, 0, a, b - a); }; // lo que se añadió a mano, sin apuntar
      for (let k = 0; k < f.length; k += 7) { if (f[k + 5] > i) suelta(i, f[k + 5]); this._parte(A, casas, q, I, f[k], f[k + 1], f[k + 2], f[k + 3], f[k + 4], f[k + 5], f[k + 6]); i = f[k + 5] + f[k + 6]; } if (i < I.length) suelta(i, I.length);
    }
    this.P = [...casas.values()].sort((a, b) => a.o - b.o); let n = 0; for (const { L } of this.P) { let u = L[0]; n += u.length; for (let l = 1; l < NIV; l++) if (L[l].length > 0.88 * u.length) L[l] = null; else n += (u = L[l]).length; } // la versión que apenas ahorra no merece sitio
    const ix = new Uint32Array(n); n = 0; for (let l = 0; l < NIV; l++) for (const p of this.P) { const L = p.L[l]; if (L) { p.s[l] = n; p.c[l] = L.length; ix.set(L, n); n += L.length; } else { p.s[l] = p.s[l - 1]; p.c[l] = p.c[l - 1]; } }
    for (const p of this.P) { p.L = null; p.r = 0; const c = p.caja; p.x = (c[0] + c[3]) / 2; p.y = (c[1] + c[4]) / 2; p.z = (c[2] + c[5]) / 2; p.r = Math.hypot(c[3] - c[0], c[4] - c[1], c[5] - c[2]) / 2; }
    g.setIndex(new THREE.BufferAttribute(ix, 1)); for (const o of this.mallas) { o.geometry.dispose(); porTramos(o, this.P.length + 1)._multiDrawCount = 0; o.geometry = g; } this.G = null;
    for (const k in g.attributes) if (k !== 'position') g.attributes[k].onUpload(libera); g.index.onUpload(libera); return this; // ya están en la tarjeta
  }
  _parte(A, casas, q, I, tipo, v, a, b, pat, i0, n) {
    const P = A.P, w = q.v0, V = v + w, nv = tipo === PIEZA.MALLA ? (a + 1) * (b + 1) : tipo === PIEZA.TAPA ? a + 2 : a; for (let k = 0; k < 3; k++) { let m = 1e9, x = -1e9; for (let i = V * 3 + k, e = (V + nv) * 3; i < e; i += 3) { const y = P[i]; if (y < m) m = y; if (y > x) x = y; } lo[k] = m; hi[k] = x; }
    const cx = Math.floor((lo[0] + hi[0]) / 2 / this.lado), cz = Math.floor((lo[2] + hi[2]) / 2 / this.lado), clave = `${cx},${cz},${q.lejos},${q.baja},${q.sombra}`; let p = casas.get(clave); if (!p) casas.set(clave, (p = { o: morton(cx + 512, cz + 512), L: Array.from({ length: NIV }, () => []), s: new Int32Array(NIV), c: new Int32Array(NIV), caja: [...lo, ...hi], lejos: q.lejos, baja: q.baja, sombra: q.sombra, x: 0, y: 0, z: 0, r: 0, n: 0 }));
    const c = p.caja; for (let k = 0; k < 3; k++) { if (lo[k] < c[k]) c[k] = lo[k]; if (hi[k] > c[k + 3]) c[k + 3] = hi[k]; }
    const L = p.L, todo = (l) => { const o = L[l]; for (let i = i0; i < i0 + n; i++) o.push(I[i] + w); }; todo(0);
    // Largo y grueso de la pieza: por debajo de lo que se consiente, sobra.
    const lado = (i, j) => Math.hypot(P[(V + i) * 3] - P[(V + j) * 3], P[(V + i) * 3 + 1] - P[(V + j) * 3 + 1], P[(V + i) * 3 + 2] - P[(V + j) * 3 + 2]); let g1 = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), g2 = g1;
    if (tipo === PIEZA.CAJA || (tipo === PIEZA.SUELTA && a < 5)) { const e = [lado(0, 1), lado(1, 2), tipo === PIEZA.CAJA ? lado(8, 9) : 0].sort((x, y) => y - x); g1 = e[0]; g2 = e[1]; }
    if (tipo === PIEZA.CAJA || tipo === PIEZA.SUELTA) { for (let l = 1; l < NIV; l++) if (g1 > 0.7 * DETALLE[l] && g2 > 0.3 * DETALLE[l]) todo(l); return; }
    if (tipo === PIEZA.TAPA) { const r = V + 1; for (let l = 1, s = 1; l < NIV; l++) { while ((s + 1) * 3 <= a && g1 * (1 - Math.cos((Math.PI * (s + 1)) / a)) < DETALLE[l]) s++; if (g1 > 0.7 * DETALLE[l]) for (let j = 0; j < a; j += s) { const k = Math.min(a, j + s); if (pat) L[l].push(V, r + k, r + j); else L[l].push(V, r + j, r + k); } } return; }
    const T = b + 1, lu = pat & LAZO_U, lv = pat & LAZO_V, k = pat & 3; pasos(A, V, a, b, 0, su); pasos(A, V, a, b, 1, sv);
    if (lu || lv) { const m = lu ? a : b, h = lu ? T : 1, j = lu ? Math.floor(b / 2) : Math.floor(a / 2) * T; g2 = Math.max(lado(j, j + (m >> 1) * h), lado(0, (m >> 1) * h)); } // grueso del tubo
    for (let l = 1; l < NIV; l++) {
      if (g1 < 0.7 * DETALLE[l] || g2 < 0.3 * DETALLE[l]) continue; const o = L[l]; if (lu) su[l] = Math.min(su[l], Math.ceil(a / 3)); if (lv) sv[l] = Math.min(sv[l], Math.ceil(b / 3));
      for (let i = 0; i < a; i += su[l]) for (let j = 0; j < b; j += sv[l]) { const e = V + i * T + j, f = V + Math.min(a, i + su[l]) * T + j, d = Math.min(b, j + sv[l]) - j; if (k === 1) o.push(e, f, e + d, e + d, f, f + d); else if (k) o.push(e, e + d, f + d, e, f + d, f); else o.push(e, e + d, f, f, e + d, f + d); }
    }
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
/** Orden de casillas en el que las vecinas quedan seguidas. */
function morton(x, z) { let o = 0; for (let b = 0; b < 11; b++) o |= ((x >> b) & 1) << (2 * b) | ((z >> b) & 1) << (2 * b + 1); return o; }
