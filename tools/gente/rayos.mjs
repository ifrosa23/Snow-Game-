// Rayos contra una malla, con cajas jerárquicas: oclusión y grosor.
const PILA = new Int32Array(256);
export class Rayos {
  constructor(P, T) {
    const n = T.length / 3; this.P = P; this.T = T; this.o = Uint32Array.from({ length: n }, (_, i) => i); this.c = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) this.c[i * 3 + e] = (P[T[i * 3] * 3 + e] + P[T[i * 3 + 1] * 3 + e] + P[T[i * 3 + 2] * 3 + e]) / 3;
    this.caja = []; this.nodo = []; this._hace(0, n); this.caja = Float64Array.from(this.caja); this.nodo = Int32Array.from(this.nodo);
  }
  _hace(a, b) {
    const i = this.nodo.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; this.nodo.push(0, 0, 0); this.caja.push(0, 0, 0, 0, 0, 0);
    for (let k = a; k < b; k++) for (let j = 0; j < 3; j++) { const v = this.T[this.o[k] * 3 + j] * 3; for (let e = 0; e < 3; e++) { const x = this.P[v + e]; if (x < lo[e]) lo[e] = x; if (x > hi[e]) hi[e] = x; } }
    for (let e = 0; e < 3; e++) { this.caja[i * 6 + e] = lo[e]; this.caja[i * 6 + 3 + e] = hi[e]; }
    if (b - a <= 6) { this.nodo[i * 3] = -1; this.nodo[i * 3 + 1] = a; this.nodo[i * 3 + 2] = b; return i; }
    const d = hi.map((v, e) => v - lo[e]), e = d.indexOf(Math.max(...d)), s = this.o.subarray(a, b); s.sort((p, q) => this.c[p * 3 + e] - this.c[q * 3 + e]); const m = (a + b) >> 1, l = this._hace(a, m), r = this._hace(m, b); this.nodo[i * 3] = l; this.nodo[i * 3 + 1] = r; return i;
  }
  /** Distancia al primer choque (o tope). `cara`: -1 solo caras vistas por detrás, 1 solo por delante, 0 todas. */
  tira(x, y, z, dx, dy, dz, tope, cara = 0) {
    const { P, T, caja, nodo, o } = this, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz, pila = PILA; let t = tope, np = 1; pila[0] = 0;
    while (np) {
      const i = pila[--np], c = i * 6; let a = (caja[c] - x) * ix, b = (caja[c + 3] - x) * ix, t0 = Math.min(a, b), t1 = Math.max(a, b); a = (caja[c + 1] - y) * iy; b = (caja[c + 4] - y) * iy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); a = (caja[c + 2] - z) * iz; b = (caja[c + 5] - z) * iz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); if (t1 < Math.max(t0, 0) || t0 > t) continue;
      const l = nodo[i * 3]; if (l >= 0) { pila[np++] = l; pila[np++] = nodo[i * 3 + 1]; continue; }
      for (let k = nodo[i * 3 + 1]; k < nodo[i * 3 + 2]; k++) {
        const q = o[k] * 3, A = T[q] * 3, Bb = T[q + 1] * 3, C = T[q + 2] * 3, ax = P[A], ay = P[A + 1], az = P[A + 2], e1x = P[Bb] - ax, e1y = P[Bb + 1] - ay, e1z = P[Bb + 2] - az, e2x = P[C] - ax, e2y = P[C + 1] - ay, e2z = P[C + 2] - az;
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-14 || (cara && det * cara < 0)) continue; const inv = 1 / det, tx = x - ax, ty = y - ay, tz = z - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue; const h = (e2x * qx + e2y * qy + e2z * qz) * inv; if (h > 1e-6 && h < t) t = h;
      }
    }
    return t;
  }
}
/** Direcciones repartidas por la semiesfera, más densas hacia la normal. */
const NR = +(process.env.RAYOS || 64); // con pocos rayos, para probar
export const ABANICO = Array.from({ length: NR }, (_, i) => { const u = (i + 0.5) / NR, a = i * 2.399963, r = Math.sqrt(u); return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]; });
