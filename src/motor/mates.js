// Vectores, giros y matrices del juego. Mismos nombres y mismo sentido que en three.js, y nada más de lo que se usa.
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { this.x = this.y = this.z = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addScalar(s) { this.x += s; this.y += s; this.z += s; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this; }
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  cross(v) { return this.crossVectors(this, v); }
  crossVectors(a, b) { const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z; this.x = ay * bz - az * by; this.y = az * bx - ax * bz; this.z = ax * by - ay * bx; return this; }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  length() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
  setLength(l) { return this.normalize().multiplyScalar(l); }
  clampLength(a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); }
  distanceToSquared(v) { const x = this.x - v.x, y = this.y - v.y, z = this.z - v.z; return x * x + y * y + z * z; }
  distanceTo(v) { return Math.sqrt(this.distanceToSquared(v)); }
  angleTo(v) { const d = Math.sqrt(this.lengthSq() * v.lengthSq()); return d === 0 ? Math.PI / 2 : Math.acos(Math.max(-1, Math.min(1, this.dot(v) / d))); }
  lerp(v, k) { this.x += (v.x - this.x) * k; this.y += (v.y - this.y) * k; this.z += (v.z - this.z) * k; return this; }
  lerpVectors(a, b, k) { this.x = a.x + (b.x - a.x) * k; this.y = a.y + (b.y - a.y) * k; this.z = a.z + (b.z - a.z) * k; return this; }
  projectOnVector(v) { const d = v.lengthSq(), k = d ? this.dot(v) / d : 0; return this.copy(v).multiplyScalar(k); }
  projectOnPlane(n) { const k = this.dot(n) / (n.lengthSq() || 1); return this.addScaledVector(n, -k); }
  reflect(n) { return this.addScaledVector(n, -2 * this.dot(n)); }
  applyQuaternion(q) {
    const x = this.x, y = this.y, z = this.z, a = q.x, b = q.y, c = q.z, w = q.w, u = 2 * (b * z - c * y), v = 2 * (c * x - a * z), t = 2 * (a * y - b * x);
    this.x = x + w * u + b * t - c * v; this.y = y + w * v + c * u - a * t; this.z = z + w * t + a * v - b * u; return this;
  }
  applyMatrix4(m) {
    const e = m.elements, x = this.x, y = this.y, z = this.z, w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w; return this;
  }
  transformDirection(m) { const e = m.elements, x = this.x, y = this.y, z = this.z; return this.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z).normalize(); }
  setFromMatrixPosition(m) { const e = m.elements; return this.set(e[12], e[13], e[14]); }
  setFromMatrixColumn(m, i) { const e = m.elements; return this.set(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]); }
  /** De metros a pantalla (−1..1) con una cámara, y al revés. */
  project(c) { return this.applyMatrix4(c.matrixWorldInverse).applyMatrix4(c.projectionMatrix); }
  unproject(c) { return this.applyMatrix4(c.projectionMatrixInverse).applyMatrix4(c.matrixWorld); }
  fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; return this; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; return a; }
  equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z; }
}

/** Tres giros seguidos. El orden dice cuál se aplica primero por la derecha: 'YXZ' = Y · X · Z. */
export class Euler { constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this.set(x, y, z, order); } set(x, y, z, order = this.order) { this.x = x; this.y = y; this.z = z; this.order = order; return this; } }

export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  identity() { return this.set(0, 0, 0, 1); }
  copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  setFromAxisAngle(a, r) { const s = Math.sin(r / 2); return this.set(a.x * s, a.y * s, a.z * s, Math.cos(r / 2)); }
  setFromEuler(e) {
    const a = Math.cos(e.x / 2), b = Math.cos(e.y / 2), c = Math.cos(e.z / 2), d = Math.sin(e.x / 2), f = Math.sin(e.y / 2), g = Math.sin(e.z / 2);
    switch (e.order) {
      case 'YXZ': return this.set(d * b * c + a * f * g, a * f * c - d * b * g, a * b * g - d * f * c, a * b * c + d * f * g);
      case 'ZXY': return this.set(d * b * c - a * f * g, a * f * c + d * b * g, a * b * g + d * f * c, a * b * c - d * f * g);
      case 'ZYX': return this.set(d * b * c - a * f * g, a * f * c + d * b * g, a * b * g - d * f * c, a * b * c + d * f * g);
      case 'YZX': return this.set(d * b * c + a * f * g, a * f * c + d * b * g, a * b * g - d * f * c, a * b * c - d * f * g);
      case 'XZY': return this.set(d * b * c - a * f * g, a * f * c - d * b * g, a * b * g + d * f * c, a * b * c + d * f * g);
      default: return this.set(d * b * c + a * f * g, a * f * c - d * b * g, a * b * g + d * f * c, a * b * c - d * f * g);
    }
  }
  setFromRotationMatrix(m) {
    const e = m.elements, a = e[0], b = e[4], c = e[8], d = e[1], f = e[5], g = e[9], h = e[2], i = e[6], j = e[10], t = a + f + j;
    if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); return this.set((i - g) * s, (c - h) * s, (d - b) * s, 0.25 / s); }
    if (a > f && a > j) { const s = 2 * Math.sqrt(1 + a - f - j); return this.set(0.25 * s, (b + d) / s, (c + h) / s, (i - g) / s); }
    if (f > j) { const s = 2 * Math.sqrt(1 + f - a - j); return this.set((b + d) / s, 0.25 * s, (g + i) / s, (c - h) / s); }
    const s = 2 * Math.sqrt(1 + j - a - f); return this.set((c + h) / s, (g + i) / s, 0.25 * s, (d - b) / s);
  }
  /** Giro más corto entre dos direcciones unitarias. */
  setFromUnitVectors(a, b) {
    let r = a.dot(b) + 1; if (r < 1e-8) { r = 0; if (Math.abs(a.x) > Math.abs(a.z)) this.set(-a.y, a.x, 0, r); else this.set(0, -a.z, a.y, r); } else this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r);
    return this.normalize();
  }
  dot(q) { return this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w; }
  angleTo(q) { return 2 * Math.acos(Math.abs(Math.max(-1, Math.min(1, this.dot(q))))); }
  invert() { return this.conjugate(); }
  conjugate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  length() { return Math.sqrt(this.dot(this)); }
  normalize() { const l = this.length(); if (l === 0) return this.identity(); const k = 1 / l; this.x *= k; this.y *= k; this.z *= k; this.w *= k; return this; }
  multiply(q) { return this.multiplyQuaternions(this, q); }
  premultiply(q) { return this.multiplyQuaternions(q, this); }
  multiplyQuaternions(p, q) {
    const a = p.x, b = p.y, c = p.z, d = p.w, x = q.x, y = q.y, z = q.z, w = q.w;
    this.x = a * w + d * x + b * z - c * y; this.y = b * w + d * y + c * x - a * z; this.z = c * w + d * z + a * y - b * x; this.w = d * w - a * x - b * y - c * z; return this;
  }
  slerp(q, k) {
    if (k <= 0) return this; if (k >= 1) return this.copy(q);
    let x = q.x, y = q.y, z = q.z, w = q.w, c = this.dot(q); if (c < 0) { x = -x; y = -y; z = -z; w = -w; c = -c; }
    let a = 1 - k, b = k; if (c < 0.9995) { const t = Math.acos(c), s = Math.sin(t); a = Math.sin(a * t) / s; b = Math.sin(b * t) / s; }
    this.x = this.x * a + x * b; this.y = this.y * a + y * b; this.z = this.z * a + z * b; this.w = this.w * a + w * b; return c < 0.9995 ? this : this.normalize();
  }
  slerpQuaternions(a, b, k) { return this.copy(a).slerp(b, k); }
  rotateTowards(q, s) { const a = this.angleTo(q); return a === 0 ? this : this.slerp(q, Math.min(1, s / a)); }
  fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; this.w = a[o + 3]; return this; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; return a; }
  equals(q) { return q.x === this.x && q.y === this.y && q.z === this.z && q.w === this.w; }
}

/** 4 × 4 por columnas. */
export class Matrix4 {
  constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  identity() { const e = this.elements; e.fill(0); e[0] = e[5] = e[10] = e[15] = 1; return this; }
  copy(m) { const a = this.elements, b = m.elements; for (let i = 0; i < 16; i++) a[i] = b[i]; return this; }
  clone() { return new Matrix4().copy(this); }
  compose(p, q, s) {
    const e = this.elements, { x, y, z, w } = q, X = x + x, Y = y + y, Z = z + z, xx = x * X, xy = x * Y, xz = x * Z, yy = y * Y, yz = y * Z, zz = z * Z, wx = w * X, wy = w * Y, wz = w * Z;
    e[0] = (1 - yy - zz) * s.x; e[1] = (xy + wz) * s.x; e[2] = (xz - wy) * s.x; e[3] = 0; e[4] = (xy - wz) * s.y; e[5] = (1 - xx - zz) * s.y; e[6] = (yz + wx) * s.y; e[7] = 0;
    e[8] = (xz + wy) * s.z; e[9] = (yz - wx) * s.z; e[10] = (1 - xx - yy) * s.z; e[11] = 0; e[12] = p.x; e[13] = p.y; e[14] = p.z; e[15] = 1; return this;
  }
  makeRotationFromQuaternion(q) { return this.compose(CERO, q, UNO); }
  makeBasis(a, b, c) { const e = this.elements; e[0] = a.x; e[1] = a.y; e[2] = a.z; e[3] = 0; e[4] = b.x; e[5] = b.y; e[6] = b.z; e[7] = 0; e[8] = c.x; e[9] = c.y; e[10] = c.z; e[11] = 0; e[12] = e[13] = e[14] = 0; e[15] = 1; return this; }
  makeTranslation(x, y, z) { this.identity(); return this.setPosition(x, y, z); }
  makeScale(x, y, z) { this.identity(); const e = this.elements; e[0] = x; e[5] = y; e[10] = z; return this; }
  makeRotationY(a) { this.identity(); const e = this.elements, c = Math.cos(a), s = Math.sin(a); e[0] = c; e[2] = -s; e[8] = s; e[10] = c; return this; }
  setPosition(x, y, z) { const e = this.elements; if (x instanceof Vector3) { e[12] = x.x; e[13] = x.y; e[14] = x.z; } else { e[12] = x; e[13] = y; e[14] = z; } return this; }
  scale(v) { const e = this.elements; for (let i = 0; i < 4; i++) { e[i] *= v.x; e[4 + i] *= v.y; e[8 + i] *= v.z; } return this; }
  multiply(m) { return this.multiplyMatrices(this, m); }
  premultiply(m) { return this.multiplyMatrices(m, this); }
  multiplyMatrices(A, B) {
    const a = A.elements, b = B.elements, e = this.elements, a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3], a4 = a[4], a5 = a[5], a6 = a[6], a7 = a[7], a8 = a[8], a9 = a[9], b0 = a[10], b1 = a[11], b2 = a[12], b3 = a[13], b4 = a[14], b5 = a[15];
    for (let i = 0; i < 16; i += 4) { const x = b[i], y = b[i + 1], z = b[i + 2], w = b[i + 3]; e[i] = a0 * x + a4 * y + a8 * z + b2 * w; e[i + 1] = a1 * x + a5 * y + a9 * z + b3 * w; e[i + 2] = a2 * x + a6 * y + b0 * z + b4 * w; e[i + 3] = a3 * x + a7 * y + b1 * z + b5 * w; } return this;
  }
  invert() {
    const e = this.elements, [a, b, c, d, f, g, h, i, j, k, l, m, n, o, p, q] = e, t = a * g - b * f, u = a * h - c * f, v = a * i - d * f, w = b * h - c * g, x = b * i - d * g, y = c * i - d * h, z = j * o - k * n, A = j * p - l * n, B = j * q - m * n, C = k * p - l * o, D = k * q - m * o, E = l * q - m * p;
    const T = t * E - u * D + v * C + w * B - x * A + y * z; if (!T) { e.fill(0); return this; } const r = 1 / T;
    e[0] = (g * E - h * D + i * C) * r; e[1] = (c * D - b * E - d * C) * r; e[2] = (o * y - p * x + q * w) * r; e[3] = (l * x - k * y - m * w) * r; e[4] = (h * B - f * E - i * A) * r; e[5] = (a * E - c * B + d * A) * r; e[6] = (p * v - n * y - q * u) * r; e[7] = (j * y - l * v + m * u) * r;
    e[8] = (f * D - g * B + i * z) * r; e[9] = (b * B - a * D - d * z) * r; e[10] = (n * x - o * v + q * t) * r; e[11] = (k * v - j * x - m * t) * r; e[12] = (g * A - f * C - h * z) * r; e[13] = (a * C - b * A + c * z) * r; e[14] = (o * u - n * w - p * t) * r; e[15] = (j * w - k * u + l * t) * r; return this;
  }
  /** Mira desde `a` hacia `b` (como un objeto cuya espalda es +z). */
  lookAt(a, b, up) {
    const z = _z.subVectors(a, b); if (z.lengthSq() === 0) z.z = 1; z.normalize(); let x = _x.crossVectors(up, z); if (x.lengthSq() === 0) { if (Math.abs(up.z) === 1) z.x += 1e-4; else z.z += 1e-4; z.normalize(); x.crossVectors(up, z); } x.normalize();
    const y = _y.crossVectors(z, x), e = this.elements; e[0] = x.x; e[1] = x.y; e[2] = x.z; e[4] = y.x; e[5] = y.y; e[6] = y.z; e[8] = z.x; e[9] = z.y; e[10] = z.z; return this;
  }
  decompose(p, q, s) {
    const e = this.elements, a = Math.hypot(e[0], e[1], e[2]), b = Math.hypot(e[4], e[5], e[6]), c = Math.hypot(e[8], e[9], e[10]); p.set(e[12], e[13], e[14]);
    const m = _m.copy(this), f = m.elements; for (let i = 0; i < 3; i++) { f[i] /= a; f[4 + i] /= b; f[8 + i] /= c; } q.setFromRotationMatrix(m); s.set(a, b, c); return this;
  }
  fromArray(a, o = 0) { for (let i = 0; i < 16; i++) this.elements[i] = a[o + i]; return this; }
  toArray(a = [], o = 0) { for (let i = 0; i < 16; i++) a[o + i] = this.elements[i]; return a; }
}
const _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), CERO = new Vector3(), UNO = new Vector3(1, 1, 1), _m = new Matrix4();

/** Cámara en perspectiva: `position`, `quaternion`, `up`, `fov` (grados, de alto). */
export class Camara {
  constructor(fov, aspect, near, far) {
    this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; this.view = null; this.position = new Vector3(); this.quaternion = new Quaternion(); this.up = new Vector3(0, 1, 0); this.scale = new Vector3(1, 1, 1);
    this.matrixWorld = new Matrix4(); this.matrixWorldInverse = new Matrix4(); this.projectionMatrix = new Matrix4(); this.projectionMatrixInverse = new Matrix4(); this.vp = new Matrix4(); this.updateProjectionMatrix();
  }
  lookAt(x, y, z) { const t = x instanceof Vector3 ? x : _t.set(x, y, z); this.quaternion.setFromRotationMatrix(_m.identity().lookAt(this.position, t, this.up)); }
  /** Inclina hacia su propia derecha. */
  rotateX(a) { const s = Math.sin(a / 2); this.quaternion.multiply(_q.set(s, 0, 0, Math.cos(a / 2))); }
  setViewOffset(w, h, x, y) { this.view = { enabled: true, x: x / w, y: y / h }; this.updateProjectionMatrix(); }
  clearViewOffset() { if (this.view) this.view.enabled = false; this.updateProjectionMatrix(); }
  updateProjectionMatrix() {
    const n = this.near, f = this.far, t = Math.tan((this.fov * Math.PI) / 360), e = this.projectionMatrix.elements, v = this.view?.enabled ? this.view : null; e.fill(0);
    e[0] = 1 / (t * this.aspect); e[5] = 1 / t; e[8] = v ? 2 * v.x : 0; e[9] = v ? -2 * v.y : 0; e[10] = -(f + n) / (f - n); e[11] = -1; e[14] = (-2 * f * n) / (f - n); this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
  updateMatrixWorld() { this.matrixWorld.compose(this.position, this.quaternion, this.scale); this.matrixWorldInverse.copy(this.matrixWorld).invert(); this.vp.multiplyMatrices(this.projectionMatrix, this.matrixWorldInverse); }
  getWorldDirection(v) { return v.set(0, 0, -1).applyQuaternion(this.quaternion); }
}
const _t = new Vector3(), _q = new Quaternion();
