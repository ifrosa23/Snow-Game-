// Luces de la noche: el charco que deja cada farola en la nieve y su resplandor. Todo sumado encima de lo pintado, en dos órdenes de dibujo.
import { M, programa, usa, malla, tira, bufer, mezcla, pegado, pinta, puntos, LUZ, SUELO } from './gl.js';
const VS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec2 aG; layout(location=1) in vec4 a0; layout(location=2) in vec4 a1; out mediump vec3 vC; out highp vec2 vQ;
void main(){ vec3 c = vec3(a0.x, 0.0, a0.y); c.y = uCam.y; float d = distance(c.xz, uCam.xz), k = uLuz.w * a0.w * (1.0 - smoothstep(420.0, 760.0, d)); if (k < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec2 p = a0.xy + aG * a0.z; float y = d < 90.0 ? liso(p) : alto(p); vec3 w = vec3(p.x, y + 0.05 + d * 0.0015, p.y); vQ = aG; vC = a1.rgb * k * (1.0 - smoothstep(0.0, 1.0, 1.0 - exp(-distance(w, uCam.xyz) * uBru.w))); gl_Position = uVP * vec4(w, 1.0); }`;
const HVS = LUZ + /* glsl */ `
layout(location=1) in vec4 a0; layout(location=2) in vec4 a1; layout(location=3) in vec4 a2; out mediump vec3 vC; out mediump vec2 vQ;
void main(){ vec3 c = a2.xyz; float d = distance(c, uCam.xyz), r = max(a2.w, uCam.w * d * 1.7), k = uLuz.w * step(0.01, a2.w) * min(1.0, a2.w / r + 0.25) * exp(-d * uBru.w * 1.2); if (k < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec2 q = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, gl_VertexID > 1 ? 1.0 : -1.0); vQ = q; vC = a1.rgb * k; vec3 p = c + (uDer.xyz * q.x + uArr.xyz * q.y) * r + normalize(uCam.xyz - c) * 0.25; gl_Position = uVP * vec4(p, 1.0); }`;
export class Focos {
  constructor(hf) { this.hf = hf; this.L = []; this.D = []; }
  /** (x, z): centro del charco; I, fuerza; R, radio. h: altura de la lámpara, que está en (hx, hz); col: color; halo: radio del resplandor (0: sin él). */
  pon(x, z, I, R, { h = 4, hx = x, hz = z, col = [1, 0.72, 0.38], halo = 0.8 } = {}) { this.L.push([x, z, R, I, h, hx, hz, col, halo]); }
  cierra() {
    const D = new Float32Array(this.L.length * 12); this.L.forEach(([x, z, R, I, h, hx, hz, c, ha], i) => D.set([x, z, R, I * 0.62, c[0], c[1], c[2], 0, hx, this.hf.at(hx, hz) + h, hz, ha], i * 12)); this.n = this.L.length; const g = [], ix = [], G = 6; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) g.push((i / G) * 2 - 1, (j / G) * 2 - 1); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i; ix.push(a, a + G + 1, a + 1, a + 1, a + G + 1, a + G + 2); }
    if (this.v) tira(this.v); const b = bufer(D); this.v = malla([[0, bufer(new Float32Array(g)), 2], [1, b, 4, 'FLOAT', false, 48, 0, 1], [2, b, 4, 'FLOAT', false, 48, 16, 1], [3, b, 4, 'FLOAT', false, 48, 32, 1]], new Uint16Array(ix)); this.ni = ix.length;
    this.P = programa('charco', VS, 'in mediump vec3 vC; in highp vec2 vQ; void main(){ float r = dot(vQ, vQ), a = max(0.0, 1.0 - r); sale = vec4(vC * a * a, 0.0); }'); this.H = programa('halo', HVS, 'in mediump vec3 vC; in mediump vec2 vQ; void main(){ float r = length(vQ), a = max(0.0, 1.0 - r); sale = vec4(vC * (a * a * 0.55 + smoothstep(0.24, 0.12, r)), 0.0); }');
    this.R = new Map(); for (const l of this.L) { const k = Math.floor(l[0] / 32) * 4096 + Math.floor(l[1] / 32); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = k + i * 4096 + j; if (!this.R.has(q)) this.R.set(q, []); this.R.get(q).push(l); } }
  }
  /** Cuánta luz de farola llega a alguien, 0..1. */
  en(x, z) { const L = this.R?.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); let s = 0; if (L) for (const l of L) { const r = ((x - l[0]) ** 2 + (z - l[1]) ** 2) / (l[2] * l[2]); if (r < 1) s += l[3] * (1 - r); } return Math.min(1, s); }
  pinta(luces) { if (luces < 0.02 || !this.n) return; const { gl } = M; mezcla('luz'); pegado(2); usa(this.P); gl.bindVertexArray(this.v); pinta(this.ni, this.n); pegado(0); }
  halos(luces) { if (luces < 0.02 || !this.n) return; const { gl } = M; mezcla('luz'); usa(this.H); gl.bindVertexArray(this.v); gl.disable(gl.CULL_FACE); puntos(4, this.n, 'TRIANGLE_STRIP'); gl.enable(gl.CULL_FACE); mezcla(''); }
}
