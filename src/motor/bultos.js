// Sombras de lo grande (casas, iglesia, estaciones): el contorno de cada edificio echado sobre el terreno en tiras que siguen el relieve. Se rehace, uno por imagen, cuando el sol se mueve.
import { M, programa, usa, malla, mezcla, pegado, LUZ, NIEVE, SUELO } from './gl.js';
const A = 10, B = 4, V = (A + 1) * (B + 1);
const VS = LUZ + SUELO + 'layout(location=0) in vec3 aP; out mediump vec4 vC; out highp vec2 vQ; void main(){ vec3 p = aP; float d = distance(p, uCam.xyz); p.y += 0.05 + d * 0.0014; float k = solar(p) * uSol.w * (1.0 - smoothstep(500.0, 700.0, d)); vC = vec4(bruma(uSom.rgb, p), 1.0 - smoothstep(0.3, 0.7, k)); vQ = p.xz; gl_Position = k < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : uVP * vec4(p, 1.0); }';
export class Bultos {
  constructor(hf) { this.hf = hf; this.L = []; this.i = 0; this.s = [9, 9, 9]; this.pend = 0; }
  /** pts: esquinas del bulto [x, y, z]. */
  mete(pts) { this.L.push({ P: pts, x: pts[0][0], z: pts[0][2] }); }
  /** Un edificio de planta w × d girado a, con aleros a la altura e y cumbrera (a lo largo) a la altura c. */
  casa(x, y, z, a, w, d, e, c, y0 = 0) { const S = Math.sin(a), C = Math.cos(a), W = (u, h, v) => [x + u * C + v * S, y + h, z - u * S + v * C]; this.mete([[-w, e, -d], [w, e, -d], [w, e, d], [-w, e, d], [-w, y0, -d], [w, y0, -d], [w, y0, d], [-w, y0, d], [0, c, -d], [0, c, d]].map(([u, h, v]) => W(u / (h === c && u === 0 ? 1 : 2), h, v / 2))); }
  cierra() {
    const { gl } = M, n = this.L.length, ix = []; this.D = new Float32Array(n * V * 3); for (let k = 0; k < n; k++) for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = k * V + i * (B + 1) + j, b = a + B + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } this.b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.D.byteLength, gl.DYNAMIC_DRAW); this.v = malla([[0, this.b, 3]], new Uint16Array(ix)); this.n = ix.length; this.P = programa('bulto', VS, NIEVE + 'in mediump vec4 vC; in highp vec2 vQ; void main(){ sale = vec4(mix(vC.rgb * nieve(brocha(vQ)), vec3(1.0), vC.a), 1.0); }');
  }
  _haz(k, s) {
    const { hf, D } = this, o = this.L[k], l = Math.hypot(s.x, s.z), dx = -s.x / l, dz = -s.z / l, t = l / Math.max(0.12, s.y), Q = []; // t: metros de sombra por metro de alto
    for (const [x, y, z] of o.P) { let e = 0; for (let i = 0; i < 4; i++) e = Math.min(80, Math.max(0, (y - hf.base(x + dx * e, z + dz * e)) * t)); const X = x + dx * e - o.x, Z = z + dz * e - o.z; Q.push([X * dx + Z * dz, Z * dx - X * dz]); }
    Q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), media = (R) => { const H = []; for (const p of R) { while (H.length > 1 && cr(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } return H; }, lo = media(Q), hi = media([...Q].reverse()).reverse(), en = (H, u) => { for (let i = 0; i + 1 < H.length; i++) if (u <= H[i + 1][0] || i + 2 === H.length) { const a = H[i], b = H[i + 1], q = b[0] - a[0]; return q < 1e-6 ? a[1] : a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (u - a[0]) / q)); } return 0; }, u0 = Q[0][0], u1 = Q[Q.length - 1][0];
    let c = k * V * 3; for (let i = 0; i <= A; i++) { const u = u0 + ((u1 - u0) * i) / A, a = en(lo, u + (i ? 0 : 1e-4)), b = en(hi, u + (i ? 0 : 1e-4)); for (let j = 0; j <= B; j++) { const v = a + ((b - a) * j) / B, x = o.x + u * dx - v * dz, z = o.z + u * dz + v * dx; D[c++] = x; D[c++] = hf.at(x, z); D[c++] = z; } }
  }
  update(s, todo = false) {
    if (!this.L.length || s.y < 0.02) return; const q = this.s; if (Math.abs(q[0] - s.x) + Math.abs(q[1] - s.y) + Math.abs(q[2] - s.z) > 0.012) { q[0] = s.x; q[1] = s.y; q[2] = s.z; this.o = s.clone ? s.clone() : { ...s }; if (!this.pend) this.i = 0; this.pend = this.L.length; } if (!this.pend) return;
    const n = todo ? this.pend : Math.min(this.pend, 3), { gl } = M; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); for (let i = 0; i < n; i++) { this._haz(this.i, this.o); gl.bufferSubData(gl.ARRAY_BUFFER, this.i * V * 12, this.D, this.i * V * 3, V * 3); this.i = (this.i + 1) % this.L.length; this.pend--; }
  }
  pinta() { if (!this.n) return; const { gl } = M; usa(this.P); mezcla('sombra'); pegado(2); gl.bindVertexArray(this.v); gl.disable(gl.CULL_FACE); M.dibujos++; M.tris += this.n / 3; gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_SHORT, 0); gl.enable(gl.CULL_FACE); pegado(0); mezcla(''); }
}
