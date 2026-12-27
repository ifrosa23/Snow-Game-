// Lo que pasa en el cristal por el que se mira: pegotes de nieve que resbalan y se derriten, escarcha en los bordes y rayas de velocidad. Con el cristal limpio no se dibuja nada.
import { M, programa, usa, malla, puntos, mezcla } from './gl.js';
import { clamp, damp } from '../core/util.js';

const MAX = 40, R = Math.random;
const VS = /* glsl */ `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; uniform vec4 uL; out mediump vec4 vC; out highp vec3 vQ;
void main(){ vec2 q = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, gl_VertexID > 1 ? 1.0 : -1.0); vQ = vec3(q, aB.w); float c = cos(aB.z), s = sin(aB.z); vec2 e = q * aA.z * vec2(1.0, aA.w); e = vec2(e.x * c - e.y * s, e.x * s + e.y * c); vC = vec4(mix(uSom.rgb * 1.15, uLuz.rgb, 0.55) * vec3(0.97, 0.98, 1.0), aB.x); if (aB.y > 0.5) vC.rgb = vec3(1.0, 0.99, 0.97); vQ.z += aB.y > 0.5 ? 100.0 : 0.0; gl_Position = vec4(aA.xy + e / vec2(uL.x, 1.0), 0.0, 1.0); }`;
const FS = /* glsl */ `
uniform sampler2D uPincel; in mediump vec4 vC; in highp vec3 vQ;
void main(){ float a; if (vQ.z > 90.0) a = (1.0 - abs(vQ.x)) * smoothstep(-1.0, 0.2, vQ.y) * smoothstep(1.0, 0.7, vQ.y); else { float r = length(vQ.xy) + (texture(uPincel, vQ.xy * 0.16 + vQ.z).b - 0.5) * 0.95; a = smoothstep(0.72, 0.52, r); } a *= vC.a; sale = vec4(vC.rgb * a, a); }`;
// El marco: ocho tiras de los bordes hacia dentro. Lleva la escarcha o, al rebobinar, un velo violeta.
const MVS = /* glsl */ `
uniform vec4 uL, uC; out mediump float vA; out highp vec2 vQ;
void main(){ int l = gl_VertexID / 6, k = gl_VertexID % 6; int c = k == 0 ? 0 : k == 1 || k == 3 ? 1 : k == 2 || k == 5 ? 2 : 3; if (k == 4) c = 3; vec2 P[4] = vec2[4](vec2(-1.0, -1.0), vec2(1.0, -1.0), vec2(1.0, 1.0), vec2(-1.0, 1.0)); vec2 e = P[(l + (c & 1)) & 3]; float d = c > 1 ? uL.y : 0.0; vA = c > 1 ? 0.0 : 1.0; vec2 p = e * (1.0 - d * vec2(1.0 / uL.x, 1.0)); vQ = p * vec2(uL.x, 1.0); gl_Position = vec4(p, 0.0, 1.0); }`;
const MFS = 'uniform sampler2D uPincel; uniform vec4 uC; uniform vec4 uL; in mediump float vA; in highp vec2 vQ; void main(){ float a = mix(vA * vA, smoothstep(0.35, 0.75, vA * 1.1 + (texture(uPincel, vQ * 0.42).b - 0.5) * 0.7) * 0.8, uL.z) * uC.a; sale = vec4(uC.rgb * a, a); }';

// Destello: con el sol en el cuadro, la luz se derrama por la imagen, saca rayos y deja un rosario de reflejos hacia el lado contrario.
const DVS = 'out highp vec2 vQ; uniform vec4 uL; void main(){ vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vQ = q * vec2(uL.x, 1.0); gl_Position = vec4(q, 0.0, 1.0); }';
const DFS = /* glsl */ `
uniform vec4 uL, uC; in highp vec2 vQ;
float disco(vec2 q, float r, float b){ return smoothstep(r, r * (1.0 - b), length(q)); }
void main(){
  vec2 s = uC.xy * vec2(uL.x, 1.0), q = vQ - s; float r = length(q), a = atan(q.y, q.x), f = 0.34 * exp(-r * 2.1) + 0.42 * exp(-r * 9.0), ra = pow(abs(cos(a * 3.0 + 0.4)), 60.0) * 0.5 + pow(abs(cos(a * 4.0 + 1.9)), 90.0) * 0.35 + pow(abs(cos(a * 7.0 + 0.9)), 30.0) * 0.16; f += ra * exp(-r * 3.6) * 0.55;
  vec3 c = mix(uBrs.rgb, vec3(1.0, 0.80, 0.78), 0.62) * f; vec2 e = -s; // reflejos de la lente
  c += vec3(0.10, 0.16, 0.20) * disco(vQ - e * 0.42, 0.16, 0.25) * 0.30 + vec3(0.24, 0.12, 0.05) * disco(vQ - e * 0.78, 0.075, 0.4) * 0.34 + vec3(0.07, 0.16, 0.12) * disco(vQ + e * 0.36, 0.055, 0.5) * 0.45; float ar = length(vQ - e * 1.15); c += vec3(smoothstep(0.03, 0.0, abs(ar - 0.42)), smoothstep(0.03, 0.0, abs(ar - 0.40)), smoothstep(0.03, 0.0, abs(ar - 0.38))) * 0.035;
  sale = vec4(c * uC.z, 0.0);
}`;

export class Lente {
  constructor() { const { gl } = M; this.on = 1; this.g = []; this.pol = 0; this.vel = 0; this.asp = 2; this.D = new Float32Array(MAX * 8); this.b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, this.D.byteLength, gl.DYNAMIC_DRAW); this.v = malla([[0, this.b, 4, 'FLOAT', false, 32, 0, 1], [1, this.b, 4, 'FLOAT', false, 32, 16, 1]]); this.w = gl.createVertexArray(); this.P = programa('lente', VS, FS); this.Q = programa('marco', MVS, MFS); this.S = programa('destello', DVS, DFS); this.des = [0, 0, 0]; this.vin = 0; this.n = 0; }
  limpia() { this.g.length = 0; this.pol = 0; }
  _pega(k, side, spread) { if (this.g.length >= MAX - 14) this.g.shift(); const l = R() < 0.5 ? -1 : 1, x = clamp(side * 0.7 + (R() * 2 - 1) * (0.35 + 0.65 * spread), -1, 1), y = R() * 2 - 1, d = Math.hypot(x, y * 0.8); const z = d < 0.45 ? 0.5 : 1; this.g.push({ x: d < 0.3 ? x + l * 0.45 : x, y, r: (0.012 + 0.045 * R() * R()) * k * z, e: 0.8 + R() * 0.6, a: R() * 6.28, s: R(), t: 0, T: 0.8 + R() * 1.6 }); }
  /** Pegotes de golpe. side: −1 izquierda, 1 derecha; spread: cuánto se reparten. */
  salpica(n, k = 1, side = 0, spread = 0.6) { if (this.on) for (let i = 0; i < n; i++) this._pega(k * 1.2, side, spread); }
  update(dt, { sp = 0, nieva = 0, pol = 0, lado = 0, turbo = 0 } = {}) {
    this.pol += dt * (this.on ? pol * 9 + nieva * 2.6 * clamp(0.3 + sp / 20) : 0); while (this.pol > 1) { this.pol--; this._pega(0.8, lado, 0.9); }
    const G = this.g; for (let i = G.length - 1; i >= 0; i--) { const g = G[i]; g.t += dt; if (g.t > g.T) { G.splice(i, 1); continue; } const k = g.t / g.T, d = Math.hypot(g.x, g.y) || 1, v = sp * 0.010 * k; g.x += (g.x / d) * v * dt * 3; g.y += ((g.y / d) * v * 3 - 0.05 * k) * dt; }
    this.vel = damp(this.vel, this.on ? clamp((sp - 21) / 26) * 0.75 + turbo * 0.6 : 0, 5, dt); this.tv = (this.tv || 0) + dt;
  }
  /** escarcha: 0..1; atras: cuánto se está rebobinando. */
  pinta(asp, escarcha = 0, atras = 0) {
    const { gl } = M, D = this.D; let n = 0; for (const g of this.g) { const k = g.t / g.T, a = Math.min(1, g.t * 14) * (1 - k * k); D.set([g.x, g.y, g.r * (1 - 0.45 * k), g.e + k * 0.5, a * 0.92, 0, g.a, g.s], n++ * 8); }
    if (this.vel > 0.03) for (let i = 0; i < 12 && n < MAX; i++) { const t = (this.tv * (2.2 + (i % 3) * 0.5) + i * 0.377) % 1, q = Math.floor(this.tv * (2.2 + (i % 3) * 0.5) + i * 0.377), z = Math.sin(q * 91.7 + i * 47.3) * 43758.5, a = (z - Math.floor(z)) * 6.283, r = 0.95 + 0.55 * t; D.set([Math.sin(a) * r, Math.cos(a) * r * 0.95, 0.0032, 46 + 40 * t, 0.42 * Math.min(1, this.vel) * Math.sin(Math.PI * t), 1, -Math.atan2(Math.sin(a) * asp, Math.cos(a)), 0], n++ * 8); }
    const [sx, sy, sk] = this.des; if (!n && escarcha < 0.02 && atras < 0.02 && sk < 0.01 && !this.vin) return; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    if (sk > 0.01) { mezcla('luz'); const u = usa(this.S); gl.uniform4f(u.uL, asp, 0, 0, 0); gl.uniform4f(u.uC, sx, sy, sk, 0); gl.bindVertexArray(this.w); puntos(3); } mezcla('velo');
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 8); const u = usa(this.P); gl.uniform4f(u.uL, asp, 0, 0, 0); gl.bindVertexArray(this.v); puntos(4, n, 'TRIANGLE_STRIP'); }
    const marco = (hondo, borde, r, g, b, a) => { const u = usa(this.Q); gl.uniform4f(u.uL, asp, hondo, borde, 0); gl.uniform4f(u.uC, r, g, b, a); gl.bindVertexArray(this.w); puntos(24); }; if (this.vin) marco(0.95, 0, 0.02, 0.03, 0.07, this.vin); if (escarcha > 0.02) marco(0.15 + 0.75 * escarcha, 1, 0.90, 0.94, 1.0, Math.min(1, escarcha * 1.6)); if (atras > 0.02) marco(0.75, 0, 0.42, 0.30, 0.72, 0.75 * atras);
    mezcla(''); gl.enable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST);
  }
}
