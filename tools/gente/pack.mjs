// Lector del formato MHP1 (cabecera JSON + matrices) en que el paquete npm `ara3d-data` guarda los datos CC0 de MakeHuman.
import fs from 'fs'; import zlib from 'zlib';
const T = { Uint32Array, Float32Array, Uint16Array, Int16Array, Uint8Array, Int32Array, Int8Array };
export function lee(f) {
  const b = zlib.gunzipSync(fs.readFileSync(f)), n = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + n).toString('utf8')), base = 8 + n, A = {};
  for (const a of h.arrays) { const C = T[a.type], off = base + a.offset; A[a.name] = new C(b.buffer.slice(b.byteOffset + off, b.byteOffset + off + a.length * C.BYTES_PER_ELEMENT)); }
  return { meta: h.meta, A };
}
/** Deformaciones: cada una es una lista de vértices con su desplazamiento, guardado, como su índice, por diferencias de 16 bits. */
export class Moldes {
  constructor(f) {
    const { meta, A } = lee(f); this.T = meta.targets; this.idx = A.idx; const n = A.xlo.length, D = (this.D = [new Int16Array(n), new Int16Array(n), new Int16Array(n)]), L = [[A.xlo, A.xhi], [A.ylo, A.yhi], [A.zlo, A.zhi]];
    for (const [s, c] of Object.values(this.T)) for (let e = 0; e < 3; e++) { const [lo, hi] = L[e]; if (!e) for (let i = s + 1; i < s + c; i++) this.idx[i] += this.idx[i - 1]; let a = 0; for (let i = s; i < s + c; i++) { a = (a + (lo[i] | (hi[i] << 8))) & 65535; D[e][i] = (a << 16) >> 16; } }
  }
  /** Suma a P la deformación `n` con peso `w`. */
  suma(P, n, w) { const t = this.T[n]; if (!t) throw new Error('no existe el molde ' + n); if (!w) return; const [s, c, k] = t; for (let i = s; i < s + c; i++) { const v = this.idx[i] * 3; for (let e = 0; e < 3; e++) P[v + e] += this.D[e][i] * k * w; } }
}
/** Coloca una pieza suelta (cejas, pestañas, ojos, pelo) sobre el cuerpo P. */
export function ajusta(px, P) {
  const { refs, weights, offsets } = px.A, n = refs.length / 3, o = new Float32Array(n * 3), S = px.meta.scale.map(([a, b, d], e) => Math.abs(P[a * 3 + e] - P[b * 3 + e]) / d);
  for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) { let s = offsets[i * 3 + e] * S[e]; for (let j = 0; j < 3; j++) s += weights[i * 3 + j] * P[refs[i * 3 + j] * 3 + e]; o[i * 3 + e] = s; }
  return o;
}
