// Cables, cuerdas y guirnaldas: hilos que nunca bajan de un píxel; cuando deberían ser más finos, se van volviendo transparentes en vez de parpadear.
import { M, programa, usa, malla, tira, bufer, mezcla, puntos, LUZ, SUELO } from './gl.js';
const VS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec4 a0; layout(location=1) in vec3 a1; layout(location=2) in vec4 aC; out mediump vec4 vC;
void main(){
  bool f = gl_VertexID > 1; float s = (gl_VertexID & 1) == 0 ? -1.0 : 1.0; vec3 p = f ? a1 : a0.xyz, v = p - uCam.xyz; float d = length(v), r = max(a0.w, uCam.w * d * 0.62), al = min(1.0, a0.w / r * 1.35) * (1.0 - smoothstep(900.0, 1500.0, d));
  p += normalize(cross(a1 - a0.xyz, v) + 1e-6) * r * s; vec3 c = aC.a > 0.5 ? aC.rgb * tinta(vec3(1.0), solar(p) * uSol.w * 0.75, 0.6) : mix(tinta(aC.rgb, 0.6, 0.5), aC.rgb, uLuz.w); vC = vec4(bruma(c, p) * al, al); gl_Position = al < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : uVP * vec4(p, 1.0);
}`;
export class Hilos {
  constructor() { this.D = []; this.C = []; this.v = null; }
  /** Une los puntos P con un hilo de radio r. luz: se enciende de noche. */
  tira(P, r, col = 0x22262c, luz = false) { for (let i = 0; i + 1 < P.length; i++) { this.D.push(...P[i], r, ...P[i + 1]); this.C.push((col >> 16) & 255, (col >> 8) & 255, col & 255, luz ? 0 : 255); } return this; }
  /** Hilo que cuelga entre dos puntos. */
  cuelga(a, b, baja, r, col, n = 7, luz = false) { const P = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - baja * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); } this.tira(P, r, col, luz); return P; }
  cierra() { this.n = this.C.length / 4; if (this.n) { const b = bufer(new Float32Array(this.D)), c = bufer(new Uint8Array(this.C)); this.v = malla([[0, b, 4, 'FLOAT', false, 28, 0, 1], [1, b, 3, 'FLOAT', false, 28, 16, 1], [2, c, 4, 'UNSIGNED_BYTE', true, 4, 0, 1]]); } this.P = programa('hilo', VS, 'in mediump vec4 vC; void main(){ sale = vC; }'); this.D = this.C = null; return this; }
  pinta() { if (!this.v) return; const { gl } = M; usa(this.P); gl.bindVertexArray(this.v); mezcla('velo'); gl.disable(gl.CULL_FACE); puntos(4, this.n, 'TRIANGLE_STRIP'); gl.enable(gl.CULL_FACE); mezcla(''); }
  fuera() { if (this.v) tira(this.v); this.v = null; }
}
