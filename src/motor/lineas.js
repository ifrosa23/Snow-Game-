// Líneas del plano: pistas (con flechas que bajan), remontes y rutas, pintadas sobre el terreno. Solo se ven en la vista de montaña y siempre miden lo mismo en la pantalla.
import { M, programa, usa, malla, bufer, pinta, mezcla } from './gl.js';
import { Track } from '../core/util.js';

const DIF = { verde: [0.18, 0.66, 0.38], azul: [0.18, 0.47, 0.90], roja: [0.89, 0.23, 0.20], negra: [0.17, 0.15, 0.24] }, RUTA = [1.0, 0.62, 0.16], CABLE = [0.24, 0.22, 0.34];
const VS = /* glsl */ `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aA; layout(location=2) in vec3 aB; layout(location=3) in vec4 aS; layout(location=4) in vec4 aC; uniform vec4 uRes; out mediump vec3 vC; out highp vec3 vS; flat out highp float vK; out highp float vPx;
void main(){
  vec4 p = uVP * vec4(aP, 1.0), a = uVP * vec4(aA, 1.0), b = uVP * vec4(aB, 1.0); vec2 R = uRes.xy * 0.5, pa = a.xy / max(a.w, 1.0) * R, pb = b.xy / max(b.w, 1.0) * R, d = pb - pa; float l = length(d); d = l > 1e-3 ? d / l : vec2(1.0, 0.0);
  float w = aS.y * uRes.z * mix(1.35, 0.8, smoothstep(700.0, 4200.0, p.w)); p.xy += (vec2(-d.y, d.x) * aS.x + d * aC.w) * (w + 1.0) / R * p.w; p.z -= 0.0006 * p.w; vC = aC.rgb; vS = vec3(aS.x * (w + 1.0) / w, aS.z, w); vK = aS.w; vPx = p.w * uCam.w; gl_Position = p;
}`;
const FS = /* glsl */ `
in mediump vec3 vC; in highp vec3 vS; flat in highp float vK; in highp float vPx;
void main(){
  float x = abs(vS.x), aa = 1.0 / vS.z, a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, x), m = vS.y / max(vPx, 0.05); vec3 c = vC, B = vec3(1.0, 0.98, 0.96);
  if (vK < 0.5) { float q = fract((m + x * vS.z * 1.1) / 34.0 - uT.x * 0.45), ar = smoothstep(0.0, 0.05, q) * smoothstep(0.24, 0.19, q); c = mix(c, B, ar * 0.9 * (1.0 - smoothstep(0.55, 0.62, x))); c = mix(c, B, smoothstep(0.62 - aa, 0.62 + aa, x)); }
  else if (vK < 1.5) { float q = abs(fract(m / 18.0) - 0.5) * 18.0; c = mix(B, c, max(1.0 - smoothstep(0.4 - aa, 0.4 + aa, x), smoothstep(2.6, 1.6, q))); }
  else { float q = abs(fract(m / 15.0 - uT.x * 0.3) - 0.5) * 15.0; a *= smoothstep(5.4, 4.4, q); c = mix(c, B, smoothstep(0.6 - aa, 0.6 + aa, x) * 0.85); }
  sale = vec4(c * a, a);
}`;
export class Lineas {
  constructor(hf) { this.hf = hf; this.v = null; this.P = programa('lineas', VS, FS); }
  _hace() {
    const { hf } = this, D = [], I = []; const strip = (pts, col, w, kind) => { const k = D.length / 17, n = pts.length; let s = 0; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; if (i) s += Math.hypot(p[0] - a[0], p[2] - a[2]); for (const e of [-1, 1]) D.push(...p, ...a, ...b, e, w, s, kind, ...col, i === 0 ? -1 : i === n - 1 ? 1 : 0); if (i) { const o = k + i * 2; I.push(o - 2, o - 1, o, o, o - 1, o + 1); } } };
    const W = hf.world, q = {}, drape = (t, up, st) => { const L = [], n = Math.max(2, Math.round(t.length / st)); for (let i = 0; i <= n; i++) { t.at((i / n) * t.length, q); let y = -1e9; for (const [dx, dz] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) y = Math.max(y, hf.base(q.x + dx, q.z + dz)); L.push([q.x, y + up, q.z]); } return L; };
    for (const id in W.routes) strip(drape(new Track(W.routes[id]), 7, 16), RUTA, 2.6, 2);
    for (const l of W.lifts) { const [x0, z0] = l.from, [x1, z1] = l.to, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 60)); strip(Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n; return [x, hf.base(x, z) + 13, z]; }), CABLE, 2.4, 1); }
    for (const p of W.pistes) strip(drape(new Track(p.pts), 8, 14), DIF[p.dif], 5.2, 0);
    const b = bufer(new Float32Array(D)), P = 68; this.v = malla([[0, b, 3, 'FLOAT', false, P, 0], [1, b, 3, 'FLOAT', false, P, 12], [2, b, 3, 'FLOAT', false, P, 24], [3, b, 4, 'FLOAT', false, P, 36], [4, b, 4, 'FLOAT', false, P, 52]], new Uint32Array(I)); this.n = I.length;
  }
  /** k: píxeles de imagen por píxel de pantalla. */
  pinta(k = 1) { if (!this.v) this._hace(); const { gl } = M, u = usa(this.P); gl.uniform4f(u.uRes, M.w, M.h, k, 0); gl.bindVertexArray(this.v); mezcla('velo'); gl.disable(gl.CULL_FACE); pinta(this.n, 0, 'UNSIGNED_INT'); gl.enable(gl.CULL_FACE); mezcla(''); }
}
