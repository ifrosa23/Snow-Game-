// Lo menudo del suelo alrededor de quien juega: hierba seca que asoma, ramitas y piedras sueltas. Cada mata sale de su casilla y siempre está en el mismo sitio; las levanta la tarjeta, sin guardar nada.
import { M, programa, usa, puntos, LUZ, SUELO } from './gl.js';
const N = 52, P = 2.7, K = 21; // casillas por lado, metros de cada una y vértices de cada mata
const VS = LUZ + SUELO + /* glsl */ `
uniform vec4 uG; uniform sampler2D uPincel, uRuido; uniform highp sampler2D uPista; out mediump vec3 vC;
float azar(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vec2 c = uG.xy + vec2(float(gl_InstanceID % ${N}), float(gl_InstanceID / ${N})); float h = azar(c + 7.0), h2 = azar(c * 1.7 + 31.0), h3 = azar(c * 0.6 + 77.0); vec2 p = (c + vec2(h2, h3)) * ${P.toFixed(1)}; float d = distance(p, uCam.xz), R = ${(N * P * 0.5).toFixed(1)}; if (d > R) return;
  vec3 m = terreno(p); float pen = length(m.xy), ro = max(m.z, 0.0), bos = max(-m.z, 0.0), y = alto(p), g = smoothstep(0.2, 0.5, textureLod(uPista, p / 8192.0 + 0.5, 0.0).r); if (g > 0.1 || pen > 1.5) return;
  float ti = textureLod(uPincel, p / 31.0, 3.0).b, tl = textureLod(uPincel, p / 210.0 + 0.4, 1.0).b, baja = 1.0 - smoothstep(1250.0, 1900.0, y), cal = (pen - 0.62) * 0.62 + (ro - 0.10) * 0.55 * smoothstep(0.02, 0.2, ro) + bos * 0.24 + baja * 0.17 + (ti - 0.5) * 0.5 + (tl - 0.5) * 0.42 - 0.40; if (h > smoothstep(-0.26, 0.10, cal) * 0.80 + 0.008) return;
  float s = (0.55 + 0.75 * h2) * (1.0 - smoothstep(0.75, 1.0, d / R)); int k = gl_VertexID / 3, e = gl_VertexID % 3; float f = float(k), a = f * 1.0472 + h3 * 6.28, tipo = fract(h * 57.0 + h2); vec3 v, n, col; vec2 u = vec2(cos(a), sin(a)); float so = uT.y * uT.y + uT.z * uT.z;
  if (tipo > 0.80 || baja < 0.15) { // piedra: un tocón de tres caras, torcido, con su nieve encima
    int c = k == 6 ? e : (k & 1) == 0 ? (e == 2 ? k / 2 : k / 2 + e) : (e == 0 ? (k - 1) / 2 : (k - 1) / 2 + 1), ar = k == 6 ? 1 : (k & 1) == 0 ? (e == 2 ? 1 : 0) : (e == 1 ? 0 : 1); c = c % 3; float ca = float(c), aa = h3 * 6.28 + ca * 2.094 + (azar(vec2(ca, h)) - 0.5) * 1.1, ra = (0.65 + 0.6 * azar(vec2(ca + 3.0, h2))) * (ar == 1 ? 0.62 : 1.0); v = vec3(cos(aa) * ra, ar == 1 ? 0.22 + 0.42 * azar(vec2(ca + 5.0, h3)) : -0.35, sin(aa) * ra) * 0.36;
    float ac = h3 * 6.28 + (float(k / 2) + 0.5) * 2.094; n = k == 6 ? vec3(0.0, 1.0, 0.0) : normalize(vec3(cos(ac), 0.55, sin(ac))); col = k == 6 && h2 > 0.35 ? vec3(0.93, 0.95, 0.98) : mix(vec3(0.20, 0.18, 0.18), vec3(0.40, 0.36, 0.33), h3); s *= 0.55 + 0.9 * h2 * h2; }
  else { float ra = step(tipo, 0.28), al = (0.45 + 0.5 * azar(vec2(f, h2))) * mix(1.0, 1.5, ra), in_ = 0.25 + 0.55 * azar(vec2(h3, f)); vec2 l = vec2(-u.y, u.x) * mix(0.055, 0.03, ra); v = e == 0 ? vec3(l.x, -0.05, l.y) : e == 1 ? vec3(-l.x, -0.05, -l.y) : vec3(u.x * in_, 1.0, u.y * in_) * al; if (e == 2) v.xz += (uT.yz * 0.012 + 0.03 * sin(uT.x * 3.0 + p.x + f)) * al; n = normalize(vec3(u.x * 0.4, 1.0, u.y * 0.4)); col = mix(mix(vec3(0.46, 0.33, 0.19), vec3(0.72, 0.57, 0.33), h2), vec3(0.27, 0.20, 0.17), ra) * (e == 2 ? 1.15 : 0.62); }
  vec3 w = vec3(p.x + v.x * s, 0.0, p.y + v.z * s); w.y = (d < 40.0 ? liso(p) : y) + dot(m.xy, v.xz * s) + v.y * s; vC = bruma(tinta(col, dia(n) * solar(w) * uSol.w, n.y), w); gl_Position = uVP * vec4(w, 1.0);
}`;
export class Matas {
  constructor() { this.P = programa('matas', VS, 'in mediump vec3 vC; void main(){ sale = vec4(vC, 1.0); }'); this.v = M.gl.createVertexArray(); this.on = true; }
  pinta(cam, suelo) { if (!this.on || suelo.a > 60) return; const { gl } = M, u = usa(this.P), p = cam.position; gl.uniform4f(u.uG, Math.floor(p.x / P) - N / 2, Math.floor(p.z / P) - N / 2, 0, 0); gl.bindVertexArray(this.v); gl.disable(gl.CULL_FACE); puntos(K, N * N); gl.enable(gl.CULL_FACE); }
}
