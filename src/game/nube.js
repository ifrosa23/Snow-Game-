// La nube del alud: bolas de coliflor que nacen en el borde, ruedan hacia arriba, se hinchan y se deshacen detrás. Todo macizo y en una sola orden.
import { M, programa, usa, malla, bufer, pinta, LUZ, SUELO } from '../motor/gl.js';
import { rng, smooth, TAU } from '../core/util.js';

const VS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec4 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 a0; layout(location=3) in vec4 a1; out mediump vec3 vN; out mediump float vH; out highp vec3 vP;
void main(){
  float r = a0.w, d = distance(a0.xyz, uCam.xyz); r *= smoothstep(1.3, 3.4, d / max(r, 0.01)); vec3 p = aP.xyz, n = aN; vec2 g = vec2(cos(a1.x), sin(a1.x)), h = vec2(cos(a1.y), sin(a1.y));
  p.xz = vec2(p.x * g.x + p.z * g.y, p.z * g.x - p.x * g.y); n.xz = vec2(n.x * g.x + n.z * g.y, n.z * g.x - n.x * g.y); p.yz = vec2(p.y * h.x - p.z * h.y, p.z * h.x + p.y * h.y); n.yz = vec2(n.y * h.x - n.z * h.y, n.z * h.x + n.y * h.y);
  vP = a0.xyz + p * r * vec3(1.0, 0.86, 1.0); vN = n; vH = aP.w * (0.55 + 0.45 * smoothstep(-0.9, 0.3, p.y)); gl_Position = uVP * vec4(vP, 1.0);
}`;
const FS = LUZ + SUELO + /* glsl */ `
uniform sampler2D uPincel; in mediump vec3 vN; in mediump float vH; in highp vec3 vP;
void main(){ vec3 n = normalize(vN); vec2 b = vec2(texture(uPincel, vec2(vP.x + vP.z * 0.6, vP.y * 1.3) / 15.0).r, texture(uPincel, vec2(vP.z - vP.x * 0.5, vP.y + vP.x * 0.3) / 6.0).r); float bz = b.x * 0.6 + b.y * 0.4; float d = dot(n, uSol.xyz) + (vH - 0.6) * 0.5 + (bz - 0.5) * 0.75, k = smoothstep(0.0, 0.16, d) * (0.88 + 0.12 * smoothstep(0.3, 0.55, d)); vec3 c = tinta(mix(vec3(0.90, 0.92, 1.0), vec3(1.0, 0.995, 0.985), smoothstep(0.35, 0.65, bz)), k * solar(vP) * uSol.w, n.y) * mix(vec3(0.80, 0.88, 0.98), vec3(1.0), smoothstep(0.1, 0.65, vH)); sale = vec4(bruma(c, vP), 1.0); }`;

/** Esfera de triángulos parejos con bultos: sitio, hondura (0 en las rendijas) y normal. */
function coliflor(r) {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((x) => x / l); });
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < 2; k++) { const m = new Map(), medio = (a, b) => { const c = a < b ? a * 1e4 + b : b * 1e4 + a; if (m.has(c)) return m.get(c); const p = V[a].map((x, i) => x + V[b][i]), l = Math.hypot(...p); V.push(p.map((x) => x / l)); m.set(c, V.length - 1); return V.length - 1; }; F = F.flatMap(([a, b, c]) => { const x = medio(a, b), y = medio(b, c), z = medio(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
  const B = Array.from({ length: 17 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 17, a = i * 2.39996 + r() * 0.5, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q, 0.80 + 0.40 * r()]; }), H = [];
  const P = V.map((v) => { let h = 0; for (const b of B) { const d = Math.acos(Math.max(-1, Math.min(1, v[0] * b[0] + v[1] * b[1] + v[2] * b[2]))) / 0.62; if (d < 1) h = Math.max(h, Math.sqrt(1 - d * d) * b[3]); } H.push(Math.min(1, h * 1.05)); return v.map((x) => x * (0.72 + 0.30 * h)); }), N = P.map(() => [0, 0, 0]);
  for (const [a, b, c] of F) { const u = P[b].map((x, i) => x - P[a][i]), w = P[c].map((x, i) => x - P[a][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const i of [a, b, c]) for (let e = 0; e < 3; e++) N[i][e] += n[e]; }
  const D = new Float32Array(P.length * 7); P.forEach((p, i) => { const l = Math.hypot(...N[i]); D.set([...p, H[i], ...N[i].map((x) => x / l)], i * 7); }); return { D, I: new Uint16Array(F.flat()) };
}
let forma = null;
export const calienta = () => programa('alud', VS, FS);

export class Nube {
  constructor(av, n = 176) {
    const { gl } = M, r = rng(31); this.av = av; this.n = 0; this.a = new Float32Array(n * 8); this.L = Array.from({ length: n }, (_, i) => { const ala = i % 8 < 5; return { ala, sd: i & 1 ? 1 : -1, u: ((i * 0.618) % 1) * 0.94 + 0.06 * r(), f: r(), k: 0.7 + 0.6 * r(), g: r() * TAU, j: r() }; });
    if (!forma || forma.gl !== gl) { const c = coliflor(r); forma = { gl, b: bufer(c.D), I: c.I }; } this.b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.a.byteLength, gl.DYNAMIC_DRAW);
    this.v = malla([[0, forma.b, 4, 'FLOAT', false, 28, 0], [1, forma.b, 3, 'FLOAT', false, 28, 16], [2, this.b, 4, 'FLOAT', false, 32, 0, 1], [3, this.b, 4, 'FLOAT', false, 32, 16, 1]], forma.I); this.P = programa('alud', VS, FS);
  }
  reset() { this.n = 0; }
  /** Recoloca todas las bolas según por dónde va el frente. */
  update() {
    const A = this.av, a = this.a, hf = A.W.hf, rise = A.rise; let n = 0; if (!A.on || rise < 0.01) { this.n = 0; return; }
    for (const p of this.L) {
      const f = (p.f + (A.roll / 46) * (0.8 + 0.4 * p.j)) % 1, e = smooth(0, 0.16, f) * (1 - smooth(0.72, 1, f)), q = Math.sqrt(f); let l, s;
      if (p.ala) { const w = A.F * (p.u * 1.04 - 0.02); l = A._lat(w, p.sd) + p.sd * (f * 12 - 0.5 + p.j * 3); s = A.s + w - f * 8; } else { l = A.cen + (p.u * 2 - 1) * A.half * 0.72; s = A.s + A.flank(l) + 2.5 - f * 30; }
      const r = (1.5 + 5.4 * q * p.k) * (0.35 + 0.65 * rise) * e; if (r < 0.12) continue; const [x, z] = A._at(s, l), h = (p.ala ? 8.5 : 12) * p.k * rise * Math.pow(f, 0.8) + r * 0.30, o = n++ * 8; a[o] = x; a[o + 1] = hf.base(x, z) + h; a[o + 2] = z; a[o + 3] = r; a[o + 4] = p.g; a[o + 5] = f * 2.2 + p.j * 6; a[o + 6] = f;
    }
    this.n = n; this.sube = true;
  }
  pinta() { if (!this.n) return; const { gl } = M; if (this.sube) { gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.a, 0, this.n * 8); this.sube = false; } usa(this.P); gl.bindVertexArray(this.v); pinta(forma.I.length, this.n); }
  dispose() { const { gl } = M; gl.deleteBuffer(this.b); gl.deleteVertexArray(this.v); }
}
