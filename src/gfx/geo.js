// Constructor de mallas low-poly con color por vértice: cajas, cilindros, tejados, tubos, revoluciones.
import { THREE, mat, LIT, CERCA } from './shared.js';
import { rng } from '../core/util.js';
import { PIEZA, LAZO_U, LAZO_V } from './obra.js';

const e = new THREE.Euler(), CERO = [0, 0];
export const rgb = (hex) => { const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]; return c.map((q) => Math.pow(q / 255, 2.2)); };

/** Bloque irregular: esfera recortada por planos, con aristas gastadas y relieve menudo. Vale para piedras y para terrones de nieve. */
export function rockGeometry(seed, detail = 5, { cuts = 10, hard = 0.94, flat = 0.8, bump = 1 } = {}) {
  // Vértices compartidos: así las normales salen suaves y solo los planos marcan arista.
  const src = new THREE.IcosahedronGeometry(1, detail).attributes.position, seen = new Map(), P = [], I = [];
  for (let i = 0; i < src.count; i++) { const a = [src.getX(i), src.getY(i), src.getZ(i)], k = a.map((c) => Math.round(c * 5000)).join(); let j = seen.get(k); if (j === undefined) { seen.set(k, (j = P.length / 3)); P.push(...a); } I.push(j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const p = g.attributes.position, r = rng(seed), q = new THREE.Vector3(), w = new THREE.Vector3(), pl = Array.from({ length: cuts }, () => [new THREE.Vector3(r() - 0.5, r() * 0.8 - 0.3, r() - 0.5).normalize(), 0.52 + r() * 0.3]), o = r() * 50;
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i); w.copy(q); for (const [n, d] of pl) { const t = q.dot(n); if (t > d) q.addScaledVector(n, (d - t) * hard); }
    const k = 1 + bump * (0.045 * Math.sin(w.x * 7 + o) * Math.sin(w.y * 8 + o * 1.7) * Math.sin(w.z * 7.5 + o * 0.6) + 0.022 * Math.sin(w.x * 17 + w.y * 13 + o) * Math.sin(w.z * 19 - w.y * 9)); q.multiplyScalar(k); p.setXYZ(i, q.x, q.y * flat, q.z);
  }
  g.computeVertexNormals(); return g;
}

/** Monta en geometría una malla en crudo (`crudo`, rider/sdf.js). */
export const geometria = ({ i, a }) => { const g = new THREE.BufferGeometry(); for (const k in a) g.setAttribute(k, new THREE.BufferAttribute(...a[k])); g.setIndex(new THREE.BufferAttribute(i, 1)); return g; };
/** Versión de lejos de una malla: junta en uno los vértices que caen en la misma casilla (y la misma zona) y tira los triángulos que se quedan en nada. Con `caras`, además, no mezcla vértices de distinta orientación ni color; `mota`: los triángulos que no llegan a medir eso también sobran. */
export function mengua(g, celda, caras = false, mota = 0) {
  const P = g.attributes.position.array, Z = g.attributes.aZ, N = caras && g.attributes.normal.array, C = caras && g.attributes.aCol.array, I = g.index.array, n = P.length / 3, casa = new Map(), de = new Int32Array(n), S = [], lo = [1e9, 1e9, 1e9];
  for (let i = 0; i < P.length; i++) if (P[i] < lo[i % 3]) lo[i % 3] = P[i];
  const tono = (c) => Math.min(3, Math.floor(Math.sqrt(Math.abs(c)) * 4)), lado = (v) => Math.round(v * 1.2) + 1;
  for (let i = 0; i < n; i++) {
    const o = i * 3; let k = (Math.round((P[o] - lo[0]) / celda) * 16384 + Math.round((P[o + 2] - lo[2]) / celda)) * 8192 + Math.round((P[o + 1] - lo[1]) / celda); k = k * 32 + (Z ? Math.round(Z.getX(i)) : caras ? lado(N[o]) * 9 + lado(N[o + 1]) * 3 + lado(N[o + 2]) : 0); if (caras) k = k * 64 + tono(C[o]) * 16 + tono(C[o + 1]) * 4 + tono(C[o + 2]);
    let j = casa.get(k); if (j === undefined) { casa.set(k, (j = S.length)); S.push([0, 0, 0, 0, -1, 1e9]); }
    de[i] = j; const s = S[j]; s[0] += P[o]; s[1] += P[o + 1]; s[2] += P[o + 2]; s[3]++;
  }
  for (let i = 0; i < n; i++) { const s = S[de[i]], x = P[i * 3] - s[0] / s[3], y = P[i * 3 + 1] - s[1] / s[3], z = P[i * 3 + 2] - s[2] / s[3], d = x * x + y * y + z * z; if (d < s[5]) { s[5] = d; s[4] = i; } } // se queda el más céntrico de cada casilla
  const lejos = (a, b) => { a = S[a][4] * 3; b = S[b][4] * 3; return (P[a] - P[b]) ** 2 + (P[a + 1] - P[b + 1]) ** 2 + (P[a + 2] - P[b + 2]) ** 2 > mota * mota; };
  const ix = [], ya = new Set(), M = S.length; for (let i = 0; i < I.length; i += 3) { let a = de[I[i]], b = de[I[i + 1]], c = de[I[i + 2]]; if (a === b || b === c || a === c || (mota && !lejos(a, b) && !lejos(b, c) && !lejos(c, a))) continue; while (a > b || a > c) [a, b, c] = [b, c, a]; const k = (a * M + b) * M + c; if (!ya.has(k)) { ya.add(k); ix.push(a, b, c); } }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) { const q = g.attributes[k], w = q.itemSize, A = new q.array.constructor(S.length * w); for (let j = 0; j < S.length; j++) for (let e = 0; e < w; e++) A[j * w + e] = q.array[S[j][4] * w + e]; o.setAttribute(k, new THREE.BufferAttribute(A, w, q.normalized)); }
  o.setIndex(ix); return o;
}
/** Varias mallas del mismo material en una, solo con los vértices que usan. El atributo que a alguna le falta queda como lo leería la tarjeta: (0, 0, 0, 1). */
export function funde(...L) {
  const U = L.map((g) => { const m = new Map(); for (const i of g.index.array) if (!m.has(i)) m.set(i, m.size); return m; }), n = U.reduce((s, m) => s + m.size, 0), o = new THREE.BufferGeometry(), I = []; let b = 0;
  for (const k of new Set(L.flatMap((g) => Object.keys(g.attributes)))) {
    const w = L.find((g) => g.attributes[k]).attributes[k].itemSize, A = new Float32Array(n * w); let c = 0;
    L.forEach((g, q) => { const a = g.attributes[k]; for (const [i, j] of U[q]) for (let e = 0; e < w; e++) A[(c + j) * w + e] = a ? a.getComponent(i, e) : e === 3 ? 1 : 0; c += U[q].size; }); o.setAttribute(k, new THREE.BufferAttribute(A, w));
  }
  L.forEach((g, q) => { for (const i of g.index.array) I.push(b + U[q].get(i)); b += U[q].size; }); o.setIndex(I); return o;
}
/** La misma pieza con ficha propia: los vértices se comparten. Mallas con distintas copias de una misma geometría la necesitan, o en cada dibujo hay que volver a describirle todo a la tarjeta. */
export function calca(g) { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); g.boundingSphere || g.computeBoundingSphere(); o.boundingSphere = g.boundingSphere; return o; }
export class GeoB {
  constructor() { this.nv = 0; this.i = []; this.f = []; this.M = new THREE.Matrix4(); this.stack = []; this.k = 0; this.any = false; this._crece(64); }
  /** Sitio para n vértices: p, posición; q, coordenadas y acabado; n, normal; c, color; m, emisión y nieve. Hay `nv` puestos; lo que sobra detrás no cuenta. */
  _crece(n) { this.cabe = n; for (const [k, w, A] of [['p', 3, Float64Array], ['q', 3, Float64Array], ['n', 3, Float32Array], ['c', 3, Float32Array], ['m', 2, Float32Array]]) { const a = new A(n * w); if (this[k]) a.set(this[k]); this[k] = a; } }
  /** Apunta de qué va la pieza que se acaba de poner, para que lote.js sepa sacar de ella versiones más simples: tipo, primer vértice, vueltas y tramos (o cuántos vértices), dibujo de los triángulos y dónde empiezan. */
  _f(t, v, nu, nv = 0, pat = 0, i = this.i.length) { this.f.push(t, v, nu, nv, pat, i, this.i.length - i); return this; }
  /** Acabado de lo que se añada a partir de ahora (ver ACABADO). */
  mat(k) { this.k = k; if (k) this.any = true; return this; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.M.clone());
    this.M.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(e.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)));
    return this;
  }
  pop() { this.M = this.stack.pop(); return this; }
  /** Material por vértice: col lineal [r,g,b]; em emisión; sn cuánta nieve admite encima. */
  vert(x, y, z, nx, ny, nz, col, em = 0, sn = 0, u = 0, w = 0) {
    const M = this.M.elements, a = M[0], b = M[1], c = M[2], d = M[4], e = M[5], f = M[6], g = M[8], h = M[9], i = M[10], X = a * nx + d * ny + g * nz, Y = b * nx + e * ny + h * nz, Z = c * nx + f * ny + i * nz, l = 1 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1);
    if (this.nv === this.cabe) this._crece(this.cabe * 2); const { p, q, n, c: C, m } = this, j = this.nv++, o = j * 3;
    p[o] = a * x + d * y + g * z + M[12]; p[o + 1] = b * x + e * y + h * z + M[13]; p[o + 2] = c * x + f * y + i * z + M[14]; n[o] = X * l; n[o + 1] = Y * l; n[o + 2] = Z * l;
    q[o] = u; q[o + 1] = w; q[o + 2] = this.k; C[o] = col[0]; C[o + 1] = col[1]; C[o + 2] = col[2]; m[j * 2] = em; m[j * 2 + 1] = sn; return j;
  }
  /** Cara plana, antihoraria vista desde fuera. Coordenadas en metros sobre ella: u a lo largo de a→b, v perpendicular. Devuelve el primero de sus vértices. */
  _cara(L, col, em, sn) {
    const [ax, ay, az] = L[0], b = L[1], d = L[L.length - 1], ux = b[0] - ax, uy = b[1] - ay, uz = b[2] - az, wx = d[0] - ax, wy = d[1] - ay, wz = d[2] - az, nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(ux, uy, uz) || 1, X = ux / l, Y = uy / l, Z = uz / l, m = Math.hypot(nx, ny, nz) || 1, U = (ny * Z - nz * Y) / m, V = (nz * X - nx * Z) / m, W = (nx * Y - ny * X) / m, o = this.nv;
    for (const q of L) { const x = q[0] - ax, y = q[1] - ay, z = q[2] - az; this.vert(q[0], q[1], q[2], nx, ny, nz, col, em, sn, x * X + y * Y + z * Z, x * U + y * V + z * W); } return o;
  }
  _quad(a, b, c, d, col, em, sn) { const k = this._cara([a, b, c, d], col, em, sn); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return k; }
  quad(a, b, c, d, col, em, sn) { return this._f(PIEZA.SUELTA, this._quad(a, b, c, d, col, em, sn), 4, 0, 0, this.i.length - 6); }
  tri(a, b, c, col, em, sn) { const k = this._cara([a, b, c], col, em, sn); this.i.push(k, k + 1, k + 2); return this._f(PIEZA.SUELTA, k, 3, 0, 0, this.i.length - 3); }
  box(w, h, d, x, y, z, col, { em = 0, sn = 0, ry = 0, rx = 0, rz = 0, taper = 1 } = {}) {
    this.push(x, y, z, ry, rx, rz); const v0 = this.nv, i0 = this.i.length;
    const a = w / 2, b = h / 2, c = d / 2, t = taper;
    const P = [[-a, -b, c], [a, -b, c], [a * t, b, c * t], [-a * t, b, c * t], [-a, -b, -c], [a, -b, -c], [a * t, b, -c * t], [-a * t, b, -c * t]];
    for (const f of [[0, 1, 2, 3], [5, 4, 7, 6], [1, 5, 6, 2], [4, 0, 3, 7], [3, 2, 6, 7], [4, 5, 1, 0]]) this._quad(P[f[0]], P[f[1]], P[f[2]], P[f[3]], col, em, sn);
    return this.pop()._f(PIEZA.CAJA, v0, 24, 0, 0, i0);
  }
  cyl(r0, r1, h, seg, x, y, z, col, { em = 0, sn = 0, ry = 0, rx = 0, rz = 0, cap = true } = {}) { // eje Y, base en y
    this.push(x, y, z, ry, rx, rz);
    const k = this.nv, sl = (r0 - r1) / h;
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.vert(c * r0, 0, s * r0, c, sl, s, col, em, sn, a * r0, 0); this.vert(c * r1, h, s * r1, c, sl, s, col, em, sn, a * r0, h); }
    for (let j = 0; j < seg; j++) { const a = k + j * 2; this.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } this._f(PIEZA.MALLA, k, seg, 1, LAZO_U, this.i.length - seg * 6);
    if (cap) for (const [yy, r, ny] of [[0, r0, -1], [h, r1, 1]]) {
      if (r < 1e-3) continue;
      const o = this.vert(0, yy, 0, 0, ny, 0, col, em, sn), q = o + 1;
      for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2; this.vert(Math.cos(a) * r, yy, Math.sin(a) * r, 0, ny, 0, col, em, sn); }
      for (let j = 0; j < seg; j++) ny > 0 ? this.i.push(o, q + j + 1, q + j) : this.i.push(o, q + j, q + j + 1); this._f(PIEZA.TAPA, o, seg, 0, ny > 0 ? 1 : 0, this.i.length - seg * 3);
    }
    return this.pop();
  }
  /** Cilindro entre dos puntos. */
  bar(a, b, r, col, seg = 6, opt = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
    this.stack.push(this.M.clone());
    this.M.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    this.cyl(r, opt.r1 ?? r, L, seg, 0, 0, 0, col, opt);
    return this.pop();
  }
  /** Tubo a lo largo de una curva; r y col pueden ser funciones de t (0..1). */
  tube(pts, r, seg, col, { em = 0, sn = 0, closed = false } = {}) {
    const n = pts.length, k = this.nv, T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), P = pts.map((q) => new THREE.Vector3(...q));
    for (let i = 0; i < n; i++) {
      const a = P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; T.subVectors(b, a).normalize();
      if (i === 0) { U.set(0, 0, 1); if (Math.abs(T.z) > 0.9) U.set(1, 0, 0); } U.addScaledVector(T, -U.dot(T)).normalize(); W.crossVectors(T, U);
      const t = i / (n - 1), R = typeof r === 'function' ? r(t) : r, c = typeof col === 'function' ? col(t, i) : col;
      for (let j = 0; j <= seg; j++) { const g = (j / seg) * Math.PI * 2, x = Math.cos(g), y = Math.sin(g), nx = U.x * x + W.x * y, ny = U.y * x + W.y * y, nz = U.z * x + W.z * y; this.vert(P[i].x + nx * R, P[i].y + ny * R, P[i].z + nz * R, nx, ny, nz, c, em, sn); }
    }
    const S = seg + 1, m = closed ? n : n - 1, i0 = this.i.length;
    for (let i = 0; i < m; i++) for (let j = 0; j < seg; j++) { const a = k + i * S + j, b = k + ((i + 1) % n) * S + j; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    return closed ? this._f(PIEZA.SUELTA, k, n * S, 0, 0, i0) : this._f(PIEZA.MALLA, k, m, seg, LAZO_V, i0);
  }
  /** Superficie de revolución; prof = [[r, y], ...]; col puede ser función(j, i). */
  lathe(prof, seg, col, { em = 0, sn = 0 } = {}) {
    const k = this.nv, i0 = this.i.length, R = prof.length, RM = Math.max(...prof.map((q) => q[0]));
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let i = 0; i < R; i++) {
        const p = prof[Math.max(0, i - 1)], q = prof[Math.min(R - 1, i + 1)], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1;
        this.vert(prof[i][0] * c, prof[i][1], prof[i][0] * s, (c * dy) / l, -dr / l, (s * dy) / l, typeof col === 'function' ? col(j, i) : col, em, sn, a * RM, prof[i][1]);
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i + 1 < R; i++) { const a = k + j * R + i, b = a + R; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    return this._f(PIEZA.MALLA, k, seg, R - 1, LAZO_U, i0);
  }
  ball(r, x, y, z, col, { em = 0, sn = 0, sx = 1, sy = 1, sz = 1, seg = 10 } = {}) {
    const k = this.nv, i0 = this.i.length, R = Math.max(4, seg >> 1);
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= R; i++) {
      const a = (j / seg) * Math.PI * 2, b = (i / R) * Math.PI - Math.PI / 2, c = Math.cos(b), n = [Math.cos(a) * c, Math.sin(b), Math.sin(a) * c];
      this.vert(x + n[0] * r * sx, y + n[1] * r * sy, z + n[2] * r * sz, n[0] / sx, n[1] / sy, n[2] / sz, col, em, sn);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < R; i++) { const a = k + j * (R + 1) + i, b = a + R + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    return this._f(PIEZA.MALLA, k, seg, R, LAZO_U, i0);
  }
  /** Bombilla o gota: casquillo arriba y punta redonda abajo, con pocas caras y normales suaves. */
  gota(r, h, x, y, z, col, { em = 0, seg = 5 } = {}) {
    const k = this.nv, i0 = this.i.length, R = [[0.42, 0, 0.25], [1, -0.55, 0.15], [0.62, -0.88, -0.75]], S = seg + 1;
    for (const [q, dy, ny] of R) for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.vert(x + c * q * r, y + dy * h, z + s * q * r, c, ny, s, col, em, 0); } const f = this.vert(x, y - h, z, 0, -1, 0, col, em, 0);
    for (let i = 0; i < 2; i++) for (let j = 0; j < seg; j++) { const a = k + i * S + j, b = a + S; this.i.push(a, a + 1, b, b, a + 1, b + 1); } for (let j = 0; j < seg; j++) this.i.push(k + 2 * S + j, k + 2 * S + j + 1, f);
    return this._f(PIEZA.SUELTA, k, f - k + 1, 0, 0, i0);
  }
  /** Carcasa redondeada (superelipse) alargada en Z; col puede ser función(ny, u) con ny = −1..1 de abajo arriba. */
  hull(w, h, d, x, y, z, col, { em = 0, sn = 0, e = 0.45, rows = 12, seg = 24, nose = 4 } = {}) {
    const k = this.nv, sg = (v, q) => Math.sign(v) * Math.pow(Math.abs(v), q), P = (i, j) => { const t = (i / rows) * 2 - 1, s = Math.pow(Math.max(0, Math.cos((t * Math.PI) / 2)), 0.7), u = Math.sign(t) * Math.pow(Math.max(0, 1 - Math.pow(s, nose)), 1 / nose), a = (j / seg) * Math.PI * 2; return [x + (w / 2) * s * sg(Math.cos(a), e), y + (h / 2) * s * sg(Math.sin(a), e), z + (d / 2) * u]; };
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
      const p = P(i, j), a = P(i, j + 0.35), b = P(i, j - 0.35), c = P(Math.min(rows, i + 0.35), j), q = P(Math.max(0, i - 0.35), j), ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - q[0], vy = c[1] - q[1], vz = c[2] - q[2]; let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; if (Math.hypot(...n) < 1e-9) n = [0, 0, i ? 1 : -1];
      const f = typeof col === 'function' ? col((p[1] - y) / (h / 2), (p[2] - z) / (d / 2)) : col, o = Array.isArray(f[0]) ? f : [f, em, sn]; this.vert(...p, ...n, o[0], o[1] ?? em, o[2] ?? sn, (p[1] - y) / (h / 2), (p[2] - z) / (d / 2));
    }
    const S = seg + 1, i0 = this.i.length; for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = k + i * S + j, b = a + S; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    return this._f(PIEZA.MALLA, k, rows, seg, LAZO_V, i0);
  }
  /** Manto de nieve sobre un casco: lámina gruesa de borde irregular que sigue su curvatura. */
  hullSnow(w, h, d, x, y, z, col, { e = 0.45, nose = 4, half = 1.0, thick = 0.3, seed = 1, rows = 40, seg = 14 } = {}) {
    const sg = (v, q) => Math.sign(v) * Math.pow(Math.abs(v), q), wave = (t, o) => 0.5 + 0.22 * Math.sin(t * 7.3 + seed * 2.1 + o) + 0.17 * Math.sin(t * 17.1 + seed * 5.7 + o * 3.1) + 0.11 * Math.sin(t * 39.7 + seed + o * 7.7), G = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
      const t = ((i / rows) * 2 - 1) * 0.90, c = (j / seg) * 2 - 1, s = Math.pow(Math.cos((t * Math.PI) / 2), 0.7), u = Math.sign(t) * Math.pow(Math.max(0, 1 - Math.pow(s, nose)), 1 / nose), a = Math.PI / 2 + c * half * (0.62 + 0.62 * wave(t * 2, c > 0 ? 0 : 4)), k = Math.pow(Math.max(0, 1 - c * c), 0.42) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs((i / rows) * 2 - 1), 6)), 0.5), f = thick * k - 0.03;
      const ca = Math.cos(a), sa = Math.sin(a); G.push([x + ((w / 2) * s + f) * sg(ca, e), y + ((h / 2) * s + f) * sg(sa, e), z + (d / 2) * u + f * 0.6 * Math.sign(t) * Math.pow(Math.abs(t), 5)]);
    }
    const S = seg + 1, k0 = this.nv, at = (i, j) => G[Math.min(rows, Math.max(0, i)) * S + Math.min(seg, Math.max(0, j))];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) { const p = at(i, j), a = at(i, j + 1), b = at(i, j - 1), c = at(i + 1, j), q = at(i - 1, j), ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - q[0], vy = c[1] - q[1], vz = c[2] - q[2]; this.vert(...p, uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, col); }
    const i0 = this.i.length; for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = k0 + i * S + j, b = a + S; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    return this._f(PIEZA.MALLA, k0, rows, seg, 0, i0);
  }
  /** Paño de pared mirando a +z con color por vértice: som(x, y) oscurece zócalos, aleros y rincones. ys = alturas de corte. */
  pared(x0, x1, ys, z, col, som, nx = 4) {
    const k = this.nv, i0 = this.i.length, m = ys.length, S = nx + 1, X = (i) => { const u = i / nx; return x0 + (x1 - x0) * (nx > 2 ? u + 0.11 * Math.sin(u * Math.PI * 2) * -1 : u); };
    for (let j = 0; j < m; j++) for (let i = 0; i <= nx; i++) { const x = X(i), q = som(x, ys[j]), c = Array.isArray(q) ? q : [q, q, q]; this.vert(x, ys[j], z, 0, 0, 1, [col[0] * c[0], col[1] * c[1], col[2] * c[2]], 0, 0, x - x0, ys[j] - ys[0]); }
    for (let j = 0; j + 1 < m; j++) for (let i = 0; i < nx; i++) { const a = k + j * S + i; this.i.push(a, a + 1, a + S + 1, a, a + S + 1, a + S); }
    return this._f(PIEZA.MALLA, k, m - 1, nx, 2, i0);
  }
  /** Arco de dovelas mirando a +z: corona circular entre r0 y r1, de ángulo a0 a a1, con grosor d hacia atrás. */
  arco(r0, r1, d, x, y, z, col, { a0 = 0, a1 = Math.PI, seg = 12, em = 0, sn = 0, alt = 0 } = {}) {
    const P = (r, a, q) => [x + Math.cos(a) * r, y + Math.sin(a) * r, z - q];
    for (let i = 0; i < seg; i++) { const a = a0 + ((a1 - a0) * i) / seg, b = a0 + ((a1 - a0) * (i + 1)) / seg, c = alt && i & 1 ? [col[0] * alt, col[1] * alt, col[2] * alt] : col; this.quad(P(r1, a, 0), P(r1, b, 0), P(r0, b, 0), P(r0, a, 0), c, em, sn); this.quad(P(r1, a, d), P(r1, b, d), P(r1, b, 0), P(r1, a, 0), c, em, sn); if (r0 > 0.01) this.quad(P(r0, a, 0), P(r0, b, 0), P(r0, b, d), P(r0, a, d), c, em, sn); }
    return this;
  }
  /** Rejilla: fn(u, v) → [x, y, z] con u, v en 0..1. Las normales salen de la propia superficie y miran hacia up. */
  grid(nu, nv, fn, col, { em = 0, sn = 0, up = [0, 1, 0], flat = null, uv = null, red = false } = {}) {
    const k = this.nv, e = 2e-3, S = nv + 1, W = []; if (red) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) W.push(fn(i / nu, j / nv)); // red: la pendiente sale de los vértices vecinos, con una sola cuenta por vértice
    let X = 0, Y = 0, Z = 0; const N = (u, v, i, j) => {
      let a, b, c, d; if (red) { a = W[Math.min(nu, i + 1) * S + j]; b = W[Math.max(0, i - 1) * S + j]; c = W[i * S + Math.min(nv, j + 1)]; d = W[i * S + Math.max(0, j - 1)]; } else { a = fn(Math.min(1, u + e), v); b = fn(Math.max(0, u - e), v); c = fn(u, Math.min(1, v + e)); d = fn(u, Math.max(0, v - e)); }
      const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2], p = c[0] - d[0], q = c[1] - d[1], r = c[2] - d[2]; X = y * r - z * q; Y = z * p - x * r; Z = x * q - y * p;
    };
    N(0.5, 0.5, Math.round(0.5 * nu), Math.round(0.5 * nv)); const s = X * up[0] + Y * up[1] + Z * up[2] < 0 ? -1 : 1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = red ? W[i * S + j] : fn(u, v); N(u, v, i, j); if (Math.hypot(X, Y, Z) < 1e-12) { X = Z = 0; Y = s; }
      if (flat) { const q = Math.hypot(X, Y, Z) || 1, w = flat(u, v, p); X = (X / q) * (1 - w) + 0; Y = (Y / q) * (1 - w) + s * w; Z = (Z / q) * (1 - w) + 0; }
      const w = uv ? uv(p, u, v) : CERO; this.vert(p[0], p[1], p[2], X * s, Y * s, Z * s, typeof col === 'function' ? col(u, v, p) : col, em, sn, w[0], w[1]);
    }
    const i0 = this.i.length; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = k + i * (nv + 1) + j, b = a + nv + 1; if (s > 0) this.i.push(a, b, a + 1, a + 1, b, b + 1); else this.i.push(a, a + 1, b, b, a + 1, b + 1); }
    return this._f(PIEZA.MALLA, k, nu, nv, s > 0 ? 1 : 0, i0);
  }
  build() {
    const g = new THREE.BufferGeometry(), pon = (k, a, w) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a.subarray(0, this.nv * w)), w)); pon('position', this.p, 3); pon('normal', this.n, 3); pon('aCol', this.c, 3); pon('aMat', this.m, 2); if (this.any) pon('aUV', this.q, 3);
    g.setIndex(this.i); g.userData.f = this.f;
    g.computeBoundingSphere();
    return g;
  }
}

/** Tipos de acabado: tablas tumbadas, tablas de pie, mampostería, revoco, nieve mullida, lajas, cristal, leña, hielo, librea de estación, barandilla calada, troncos, hormigón, chapa, esmalte brillante, malla. */
export const ACABADO = { TABLA: 1, PIE: 2, PIEDRA: 3, REVOCO: 4, NIEVE: 5, REVUELTA: 5.3, LAJA: 6, VIDRIO: 7, LENA: 8, HIELO: 9, LIBREA: 10, CALADO: 11, TRONCO: 12, HORMIGON: 13, CHAPA: 14, ESMALTE: 15, MALLA: 16 };
const SURF = /* glsl */ `
  // Relieve a partir de una altura cualquiera (derivadas de pantalla).
  vec3 bump(vec3 n, vec3 p, float h){ vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b); g *= min(1.0, 0.75 * abs(det) / max(length(g), 1e-12)); return normalize(abs(det) * n - g + n * 1e-9); }
  // Terrones amontonados (casquetes de tamaño desigual). x = altura 0..1, yz = su pendiente en unidades de celda.
  vec3 terron(vec2 p){ vec2 i = floor(p), f = p - i, g = vec2(0.0); float b = 1.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec3 h = hash32(i + o); vec2 e = f - o - 0.12 - 0.76 * h.xy; float r = mix(0.34, 0.86, h.z), q = dot(e, e) / (r * r); if (q < b) { b = q; g = -2.0 * e / (r * r); } } return vec3(1.0 - b, g); }
  // Madera vieja: veta fina, nudos y zonas que el sol ha dejado grises. p.x a lo largo de la tabla, p.y a lo ancho, en metros.
  vec3 madera(vec3 a, vec2 p, float id, float gr, vec3 wp, float near){
    float fi = texture(uNoiseT, vec2(p.x * 0.55 + id * 9.1, p.y * 7.0 + id * 3.0)).g, vj = texture(uNoiseT, wp.xz * 0.045 + wp.y * 0.09 + 0.3).r, l = dot(a, vec3(0.3, 0.55, 0.15));
    a = mix(a, vec3(1.06, 1.0, 0.93) * l * 1.15, sat(vj * 1.5 - 0.42) * 0.55); a *= mix(0.84, 1.14, id) * (0.70 + 0.58 * gr) * mix(1.0, 0.74 + 0.52 * fi, near);
    vec2 k = vec2(p.x / 0.85 + id * 13.0, 0.0); float c = floor(k.x), hk = hash12(vec2(c, id * 91.0)); if (hk > 0.62) { vec2 o = vec2((fract(k.x) - 0.5) * 0.85, p.y - mix(0.05, 0.14, hash12(vec2(id * 37.0, c)))); float r = length(o * vec2(0.7, 1.0)); a *= mix(1.0, 0.42 + 0.35 * sin(r * 900.0) * sin(r * 900.0), (1.0 - smoothstep(0.010, 0.022, r)) * near); }
    return a;
  }
  void acabado(inout vec3 a, inout vec3 n, inout float rough, inout float spec, inout float em, inout float ao, vec2 q, float k, vec3 wp, float d){
    float near = 1.0 - smoothstep(25.0, 90.0, d), h = 0.0;
    if (k < 2.5) { // tablas: veta, juntas y tono propio de cada una
      vec2 p = k < 1.5 ? q : q.yx; float w = 0.19, y = p.y / w, i = floor(y), f = y - i, aa = fwidth(y), id = hash12(vec2(i, floor(p.x / 3.4 + hash12(vec2(i, 3.0)) * 5.0)));
      float gr = texture(uNoiseT, vec2(p.x * 0.09 + id * 3.7, p.y * 1.3 + id)).r, gap = smoothstep(0.0, 0.07 + aa, min(f, 1.0 - f)), z = sat(aa * 1.6 - 0.25);
      a = madera(a, vec2(p.x, f * w), id, gr, wp, near) * mix(mix(0.24, 1.0, gap), 0.86, z); h = (gap * 0.014 + gr * 0.005 + 0.006 * (1.0 - f)) * (1.0 - z);
      float tx = p.x / 3.4 + hash12(vec2(i, 3.0)) * 5.0, tj = abs(fract(tx + 0.5) - 0.5) * 3.4; a *= 1.0 - 0.6 * (1.0 - smoothstep(0.004, 0.010 + fwidth(p.x), tj)) * (1.0 - z); // testa de cada tabla
    } else if (k < 3.5) { // piedra vista: hiladas irregulares con mortero claro
      float r = q.y / 0.36 + (texture(uNoiseT, q * 0.09).r - 0.5) * 0.7, i = floor(r), f = r - i, L = 0.52 + 0.35 * hash12(vec2(i, 9.0)), c = q.x / L + hash12(vec2(i, 1.0)) * 7.0 + (texture(uNoiseT, q * 0.21 + 0.4).g - 0.5) * 0.35, j = floor(c), g = c - j;
      float id = hash12(vec2(i, j)), aa = fwidth(r), e = min(min(f, 1.0 - f) * 0.36, min(g, 1.0 - g) * L), st = smoothstep(0.012, 0.045 + aa * 0.3, e), z = sat(aa * 1.3 - 0.2), gr = texture(uRockT, q * 0.45).b;
      vec3 s = a * mix(0.62, 1.30, id) * (0.62 + 0.76 * gr); s = mix(s, s * vec3(1.12, 0.98, 0.82), step(0.72, hash12(vec2(j, i + 4.0)))); a = mix(mix(a * 0.80 + 0.035, s, st), a * 0.92, z); h = (st * 0.035 + gr * 0.012) * (1.0 - z);
    } else if (k < 4.5) { // revoco a la llana: aguas suaves, regueros bajo la lluvia y bajos manchados
      float s = texture(uNoiseT, q * 0.11).r, t = texture(uNoiseT, q * 0.9).g, g = texture(uNoiseT, q * vec2(3.1, 4.3)).r, rg = texture(uNoiseT, vec2(q.x * 0.75, q.y * 0.05)).g; a *= 0.84 + 0.22 * s + 0.08 * t + 0.10 * (g - 0.5) * near; a *= 1.0 - 0.20 * smoothstep(0.55, 0.78, rg); a *= mix(vec3(0.70, 0.66, 0.61), vec3(1.0), smoothstep(-0.1, 1.1, q.y + (s - 0.5) * 1.6)); h = t * 0.006 + g * 0.0022; }
    else if (k < 5.5) { // nieve mullida: proyección desde arriba y, en los costados, de lado para que no se estire
      vec3 an = abs(n); float lado = 1.0 - smoothstep(0.42, 0.78, an.y); bool ex = an.x > an.z; vec2 s2 = ex ? wp.zy : wp.xy; vec4 t = texture(uSnowT, wp.xz * 0.38), u = texture(uSnowT, wp.zx * 1.7), g = texture(uSnowT, wp.xz * 0.105); vec3 d1 = vec3(t.r - 0.5, 0.0, t.g - 0.5) * 0.55 + vec3(u.r - 0.5, 0.0, u.g - 0.5) * 0.30 + vec3(g.r - 0.5, 0.0, g.g - 0.5) * 0.45;
      if (lado > 0.01) { vec4 t2 = texture(uSnowT, s2 * 0.38), u2 = texture(uSnowT, s2.yx * 1.7), g2 = texture(uSnowT, s2 * 0.105); vec2 e = (t2.rg - 0.5) * 0.55 + (u2.gr - 0.5) * 0.30 + (g2.rg - 0.5) * 0.45; d1 = mix(d1, ex ? vec3(0.0, e.y, e.x) : vec3(e.x, e.y, 0.0), lado); t = mix(t, t2, lado); u = mix(u, u2, lado); g = mix(g, g2, lado); }
      float cv = (t.b - 0.45) * 0.7 + (u.b - 0.45) * 0.5 * near + (g.b - 0.45) * 0.5; a = vec3(0.585, 0.61, 0.645) * (a.r / 0.60) * (1.0 + 0.18 * cv); a = mix(a, a * vec3(0.82, 0.95, 1.10), sat(-cv * 1.9)); n = normalize(n + d1 * near); rough = 1.0; spec = 0.0; ao *= 0.80 + 0.26 * t.b;
      float k0 = k > 5.2 ? 1.0 - smoothstep(18.0, 55.0, d) : 0.0; if (k0 > 0.0) { // nieve apartada por la máquina: terrones de dos palmos a tres dedos, amontonados
        float k1 = 1.0 - smoothstep(6.0, 20.0, d); vec2 p = q + (texture(uNoiseT, q * 0.31).rg - 0.5) * 0.22; vec3 A = terron(p / 0.34 + 3.7), B = k1 > 0.0 ? terron(p.yx / 0.115) : vec3(0.0); vec2 g2 = A.yz * 0.15 * k0 + B.zy * 0.12 * k1 * (0.4 + 0.6 * (1.0 - A.x)), e1 = dFdx(q), e2 = dFdy(q);
        vec3 w1 = cross(n, dFdx(wp)), w2 = cross(dFdy(wp), n), tu = w2 * e1.x + w1 * e2.x, tv = w2 * e1.y + w1 * e2.y; n = normalize(n - (tu * g2.x + tv * g2.y) * inversesqrt(max(max(dot(tu, tu), dot(tv, tv)), 1e-12))); // q va desenrollado por la superficie: en los costados no se estira
        float hu = (1.0 - A.x) * k0 * 0.7 + (1.0 - B.x) * k1 * 0.3; ao *= 1.0 - 0.34 * hu; a = mix(a, a * vec3(0.86, 0.96, 1.07), hu * 0.6); } }
    else if (k < 6.5) { vec2 p = q / vec2(0.34, 0.26); float i = floor(p.y), c = p.x + mod(i, 2.0) * 0.5, j = floor(c), f = p.y - i, g = c - j, aa = fwidth(p.y), id = hash12(vec2(i, j)), z = sat(aa * 1.5 - 0.3); a *= mix(mix(0.6, 1.35, id) * smoothstep(0.0, 0.10 + aa, min(g, 1.0 - g)) * mix(0.55, 1.0, smoothstep(0.0, 0.18 + aa, f)), 0.9, z); h = (1.0 - f) * 0.02 * (1.0 - z); }
    else if (k < 7.5) { // cristal: refleja el cielo; dentro hay visillos y luz de hogar
      vec2 p = q; float c = smoothstep(0.30, 0.20, p.x) + smoothstep(0.52, 0.62, p.x), fold = 0.75 + 0.25 * sin(p.x * 95.0); em *= mix(0.55 + 0.75 * smoothstep(0.0, 0.9, p.y), 0.65 * fold, sat(c)); if (near > 0.0) { // habitación detrás del cristal: suelo, techo, paredes y una lámpara
        vec3 V = normalize(wp - uCam), R = normalize(cross(vec3(0.0, 1.0, 0.0), n)), D = vec3(dot(V, R), V.y, max(0.05, -dot(V, n))), o = vec3(q.x - 0.41, q.y - 0.50, 0.0), B = vec3(1.35, 1.20, 2.6), S = vec3(D.x < 0.0 ? -1.0 : 1.0, D.y < 0.0 ? -1.0 : 1.0, 1.0), t3 = (S * B - o) / (abs(D) * S + vec3(1e-4) * S); float th = min(t3.x, min(t3.y, B.z / D.z)); vec3 H = o + D * th, Lp = H - vec3(0.25, 0.75, 1.35);
        float w = 0.42 + 1.05 / (0.55 + dot(Lp, Lp) * 1.3), lp = smoothstep(0.24, 0.10, length(cross(D, vec3(0.25, 0.75, 1.35) - o))); w *= H.y < -1.19 ? 0.50 : H.y > 1.19 ? 1.15 : B.z / D.z <= th + 1e-3 ? (abs(H.x + 0.35) < 0.42 && abs(H.y - 0.2) < 0.3 ? 0.45 : 0.95) : 0.72; em *= mix(1.0, mix(w + lp * 3.0, 0.95, sat(c) * 0.85), near); }
      a = mix(vec3(0.020, 0.024, 0.032), vec3(0.32, 0.30, 0.27) * fold, sat(c) * 0.55); rough = 0.03; spec = 0.95; n = normalize(n + (texture(uNoiseT, q * 0.13 + wp.xz * 0.02).rgb - 0.5) * 0.05);
    } else if (k < 8.5) { vec2 p = q / vec2(0.17, 0.148); float i = floor(p.y); p.x += mod(i, 2.0) * 0.5; vec2 j = vec2(floor(p.x), i), f = fract(p) - 0.5; float id = hash12(j), r = length(f * vec2(1.0, 0.87)), R = 0.40 + 0.08 * id, aa = fwidth(p.x), z = sat(aa * 1.4 - 0.2), in0 = smoothstep(R + aa, R - 0.04, r); a = mix(mix(vec3(0.012), mix(vec3(0.30, 0.19, 0.10), vec3(0.46, 0.33, 0.19), id) * (0.75 + 0.25 * sin(r * 75.0 + id * 9.0)) * mix(0.45, 1.0, smoothstep(R, R - 0.09, r)), in0), vec3(0.19, 0.125, 0.07), z); h = in0 * 0.03 * (1.0 - z); }
    else if (k < 9.5) { float s = texture(uNoiseT, wp.xy * 1.7 + wp.z * 1.1).r, t = texture(uNoiseT, vec2(wp.x + wp.z, wp.y * 0.35) * 3.1).g; a = mix(vec3(0.34, 0.45, 0.53), vec3(0.64, 0.68, 0.72), sat(s * 1.1 + t * 0.5 - 0.35)); rough = 0.14; spec = 0.70; n = normalize(n + (vec3(s, t, 1.0 - s) - 0.5) * 0.22 * near); }
    else if (k < 10.5) { // librea de estación: bandas nítidas, juntas de panel y cristalera corrida; q = altura y largo relativos
      float t = abs(q.y), fy = fwidth(q.x) * 0.8 + 1e-4, ft = fwidth(t) * 0.8 + 1e-4; vec3 W = vec3(0.70, 0.72, 0.75), V = vec3(0.012, 0.017, 0.026), R = a;
#define CORTE(e, x, w) smoothstep((e) - (w), (e) + (w), x)
      a = mix(vec3(0.085, 0.095, 0.11), W, CORTE(-0.62, q.x, fy)); a = mix(a, V, CORTE(-0.40, q.x, fy)); a = mix(a, W, CORTE(0.17, q.x, fy)); a = mix(a, R, CORTE(0.25, q.x, fy)); a = mix(a, W, CORTE(0.60, q.x, fy) * (1.0 - CORTE(0.66, q.x, fy)));
      float vi = CORTE(-0.40, q.x, fy) * (1.0 - CORTE(0.17, q.x, fy)) * (1.0 - CORTE(0.945, t, ft)), fr = CORTE(0.978, t, ft); a = mix(a, W, CORTE(0.945, t, ft)); a = mix(a, V, fr); vi = max(vi, fr);
      float j = abs(fract(q.y * 7.0) - 0.5) / 7.0, fj = fwidth(q.y), ju = 1.0 - smoothstep(0.0012, 0.0012 + fj * 1.2, j); a *= 1.0 - 0.55 * ju * (1.0 - fr) / (1.0 + fj * 260.0); a = mix(a, W * 0.55, vi * ju * (1.0 - fr) * 0.55);
      em *= vi; rough = mix(rough, 0.04, vi); spec = mix(spec, 0.95, vi);
    } else if (k < 11.5) { // barandilla de tablas caladas: corazones y rombos recortados en las juntas
      float w = 0.17, x = q.x / w, i = floor(x), f = x - i, aa = fwidth(x), id = hash12(vec2(i, 5.0)), z = sat(aa * 1.7 - 0.3), gr = texture(uNoiseT, vec2(q.y * 0.09 + id * 3.7, q.x * 1.3)).r; vec2 u = vec2((abs(fract(x + 0.5) - 0.5)) * w, q.y - 0.40);
      float r = min(length(u - vec2(0.0, 0.115)) - 0.036, max(u.x * 1.5 + abs(u.y + 0.02) * 0.62 - 0.060, -0.2)); r = min(r, length(u - vec2(0.0, -0.165)) - 0.028); float px = fwidth(q.y) + 1e-4, ho = (1.0 - smoothstep(-px, px, r)) * (1.0 - z * 0.6), gap = smoothstep(0.0, 0.05 + aa, min(f, 1.0 - f));
      a = madera(a, vec2(q.y, f * w), id, gr, wp, near) * mix(mix(0.30, 1.0, gap), 0.88, z); a = mix(a, vec3(0.010, 0.009, 0.009), ho * 0.93); h = (gap * 0.010 + (1.0 - ho) * 0.012 + gr * 0.004) * (1.0 - z); spec *= 1.0 - ho;
    } else if (k < 12.5) { // troncos: cañas redondas con la junta calafateada
      float w = 0.245, y = q.y / w, i = floor(y), f = y - i, aa = fwidth(y), id = hash12(vec2(i, 7.0)), c = (f - 0.5) * 2.0, pr = sqrt(max(0.0, 1.0 - c * c)), z = sat(aa * 1.7 - 0.3), gr = texture(uNoiseT, vec2(q.x * 0.07 + id * 3.7, f * 0.35 + id)).r;
      a = madera(a, vec2(q.x, f * w), id, gr, wp, near) * mix(mix(0.16, 1.08, smoothstep(0.0, 0.62, pr)) * (0.86 + 0.14 * f), 0.80, z); h = (pr * 0.085 + gr * 0.006) * (1.0 - z);
    } else if (k < 13.5) { // hormigón encofrado
      float s = texture(uNoiseT, q * 0.17).r, t = texture(uNoiseT, q * 1.3).g, rg = texture(uNoiseT, vec2(q.x * 0.6, q.y * 0.06)).g; vec2 e = abs(fract(q / vec2(1.2, 0.6) + 0.5) - 0.5) * vec2(1.2, 0.6); float j = 1.0 - smoothstep(0.003, 0.010 + fwidth(q.y), min(e.x, e.y)); a *= (0.78 + 0.34 * s + 0.10 * (t - 0.5)) * (1.0 - 0.22 * smoothstep(0.52, 0.75, rg)) * (1.0 - 0.35 * j * near); h = (t * 0.003 - j * 0.006); rough = 0.9; spec *= 0.5;
    } else if (k < 14.5) { // chapa pintada con pliegues
      float x = q.x / 0.24, f = abs(fract(x) - 0.5) * 2.0, aa = fwidth(x), z = sat(aa * 1.6 - 0.3), s = texture(uNoiseT, q * 0.21).r; float pl = smoothstep(0.55, 0.75, f); a *= mix(mix(0.80, 1.05, pl), 0.94, z) * (0.88 + 0.22 * s); h = pl * 0.022 * (1.0 - z); rough = 0.42; spec = 0.35;
    } else if (k < 15.5) { // esmalte brillante: carrocerías, bolas de adorno
      float s = texture(uNoiseT, wp.xz * 0.9 + wp.y * 0.7).g; rough = 0.10; spec = 0.62; a *= 0.92 + 0.12 * s;
    } else { // malla de obra: rombos, y por los huecos se ve la nieve
      vec2 u = vec2(q.x + q.y, q.x - q.y) / 0.085, f = abs(fract(u) - 0.5), aa = fwidth(u); float z = sat(max(aa.x, aa.y) * 1.3 - 0.2), t = max(smoothstep(0.30, 0.36 + aa.x, f.x), smoothstep(0.30, 0.36 + aa.y, f.y)), bd = smoothstep(0.030, 0.020, min(q.y, abs(0.62 - q.y))); a = mix(vec3(0.42, 0.44, 0.48) * 0.62, a, mix(max(t, bd), 0.62, z * (1.0 - bd)));
    }
    if (h != 0.0 && near > 0.0) n = bump(n, wp, h * near);
  }
`;

/** Material estándar de objetos: color por vértice, nieve encima, emisión nocturna, instancias opcionales. */
export function propMaterial({ instanced = false, rough = 0.6, spec = 0.25, double = false, above = 2.5, day = 0.0, tint = false, transparent = false, surf = false } = {}) {
  return mat({
    side: double ? THREE.DoubleSide : THREE.FrontSide, transparent,
    uniforms: { uTintC: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 } },
    vs: /* glsl */ `
      in vec3 aCol; in vec2 aMat; ${surf ? 'in vec3 aUV; out vec2 vU; flat out float vK;' : ''}
      ${tint ? 'in vec3 aTint;' : ''}
      out vec3 vC, vN, vW; out vec2 vM;
      void main(){
        mat4 M = modelMatrix${instanced ? ' * instanceMatrix' : ''};
        vec4 w = M * vec4(position, 1.0);
        vW = w.xyz; vN = mat3(M) * normal; vC = aCol${tint ? ' * mix(vec3(1.0), aTint, step(aCol.r, 0.0))' : ''}; vM = aMat;
        ${tint ? 'if (aCol.r < 0.0) vC = aTint * -aCol.r;' : ''}
        ${surf ? 'vU = aUV.xy; vK = aUV.z;' : ''}
        gl_Position = projectionMatrix * viewMatrix * w;${instanced ? ' ' + CERCA : ''}
      }`,
    fs: LIT + (surf ? SURF : '') + /* glsl */ `
      ${surf ? 'in vec2 vU; flat in float vK;' : ''}
      uniform vec3 uTintC; uniform float uFade;
      in vec3 vC, vN, vW; in vec2 vM;
      void main(){
        vec3 n = normalize(vN);
        ${double ? 'if (!gl_FrontFacing) n = -n;' : ''}
        vec3 a = vC * uTintC;
        float s = vM.y * smoothstep(0.35, 0.7, n.y + (texture(uNoiseT, vW.xz * 0.13).g - 0.5) * 0.5);
        a = mix(a, vec3(0.60, 0.62, 0.66), s);
        float ro = mix(${rough.toFixed(2)}, 1.0, s), sp = ${spec.toFixed(2)} * (1.0 - s), em = vM.x, ao = 1.0;
        if (vM.x > 1.2) { a = mix(a, vec3(0.52, 0.51, 0.48), 0.55); ro = 0.12; sp = 0.6; } // bombillas y faroles: cristal claro cuando están apagados
        ${surf ? 'if (vK > 0.5) { vec3 b = vC * uTintC; acabado(b, n, ro, sp, em, ao, vU, vK, vW, distance(vW, uCam)); a = mix(b, vec3(0.60, 0.62, 0.66), s); }' : ''}
        vec3 c = lit(a, n, vW, ${above.toFixed(1)}, ao, ro, sp, ${surf ? '(vK > 4.5 && vK < 5.5) || (vK > 8.5 && vK < 10.5) ? 0.30 : 0.0' : '0.0'});
        c += ${surf ? '(vK > 9.5 && vK < 10.5 ? vec3(1.0, 0.70, 0.38) * (0.35 + 0.65 * sat(0.5 - vU.x)) : vC)' : 'vC'} * em * mix(${day.toFixed(2)}, 1.0, uLuces) * 3.2;
        outColor = finish(applyFog(c, vW), uFade);
      }`,
  });
}
