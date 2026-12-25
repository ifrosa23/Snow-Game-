// El cielo: degradado a brochazos, sol o luna de disco limpio, nubes de pincel y sierras planas, una detrás de otra, en el horizonte.
import { M, programa, usa, puntos } from './gl.js';
import { Matrix4 } from './mates.js';

const VS = /* glsl */ `
uniform mat4 uRayo; out vec3 vD;
void main(){ vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vec4 a = uRayo * vec4(q, 1.0, 1.0); vD = a.xyz / a.w; gl_Position = vec4(q, 1.0, 1.0); }`;
const FS = /* glsl */ `
uniform sampler2D uRuido, uPincel; in vec3 vD;
float azar(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec3 d = normalize(vD); float s = max(0.0, dot(d, uSol.xyz)), y = d.y; vec3 bor = mix(uBru.rgb, uBrs.rgb, s * s * s * s);
  vec3 c = mix(uHor.rgb, uCen.rgb, smoothstep(-0.02, 0.62, y + (texture(uPincel, vec2(atan(d.x, d.z) * 0.95, y * 1.7)).r - 0.5) * 0.10)); c = mix(c, bor, exp(-max(0.0, y) * 13.0) * 0.85);
  float dia = 1.0 - uCen.w, limpio = 1.0 - smoothstep(0.6, 0.9, uHor.w); c += (uBrs.rgb - c) * (0.62 * pow(s, 60.0) + 0.40 * pow(s, 9.0) + 0.22 * pow(s, 2.5)) * limpio * max(dia, 0.25); // resplandor
  if (uCen.w > 0.02 && y > 0.0) { vec2 g = vec2(atan(d.x, d.z) * 40.0, y * 62.0), i = floor(g); float h = azar(i), r = length((fract(g) - 0.5 - (vec2(h, fract(h * 57.0)) - 0.5) * 0.7) * vec2(sqrt(max(0.05, 1.0 - y * y)), 1.0)); c += (1.0 - smoothstep(0.02, 0.075, r)) * step(0.80, h) * uCen.w * limpio * (0.35 + 0.65 * fract(h * 91.0)) * smoothstep(0.02, 0.2, y); }
  if (uCen.w > 0.3 && y > 0.05 && limpio > 0.0) { // aurora: cortinas verdes que cuelgan del norte, con el bajo nítido y la punta deshilachada
    float z = atan(d.x, -d.z), T = uT.x; vec3 au = vec3(0.0); for (int i = 0; i < 2; i++) { float q = float(i), o = texture(uRuido, vec2(z * 0.24 + T * 0.0016 + q * 0.37, 0.31 + q * 0.4 + T * 0.0007)).r, b = 0.13 + 0.10 * q + (o - 0.5) * 0.46, v = (y - b) / (0.30 + 0.16 * q), tr = texture(uPincel, vec2(y * 0.30 + q * 0.5, z * 1.25 + o * 1.3 + T * 0.0025)).r; au += mix(vec3(0.16, 0.92, 0.60), vec3(0.46, 0.30, 0.92), smoothstep(0.05, 0.75, v)) * smoothstep(-0.015, 0.05, v) * exp(-max(v, 0.0) * 3.4) * smoothstep(0.12, 0.80, tr) * (0.75 - 0.25 * q); }
    c += au * smoothstep(0.3, 1.0, uCen.w) * limpio * smoothstep(1.75, 0.35, abs(z)) * 0.80;
  }
  float R = mix(0.99900, 0.99955, uCen.w), f = max(fwidth(s), 1e-6); c = mix(c, mix(vec3(1.0, 0.99, 0.94), vec3(0.93, 0.95, 1.0), uCen.w), smoothstep(R - f, R + f, s) * limpio * smoothstep(0.0, 0.3, uSol.w)); c = mix(c, vec3(1.0), 0.20 * smoothstep(R - 0.0016 - f, R - 0.0016 + f, s) * limpio * dia);
  if (y > 0.01) { // nubes: trazos largos, encendidos por el lado del sol
    vec2 p = d.xz / (y + 0.20), w = uT.yz * uT.x * 0.0004, q = vec2(p.x * 0.9 + p.y * 0.42, p.y * 0.9 - p.x * 0.42); float a = texture(uRuido, p * 0.11 + w).b * 0.66 + texture(uPincel, q * vec2(0.10, 0.26) - w * 0.6).r * 0.34, b = texture(uRuido, (p + uSol.xz * 0.35) * 0.11 + w).b, u = mix(0.72, 0.30, uHor.w), k = smoothstep(u - 0.05, u + 0.09, a) * smoothstep(0.02, 0.14, y);
    vec3 n = mix(mix(uHor.rgb, uSom.rgb, 0.30), mix(uLuz.rgb, uBrs.rgb, 0.35), smoothstep(-0.12, 0.12, a - b + 0.02)); c = mix(c, n, k * mix(0.80, 0.55, uCen.w));
  }
  if (y < 0.12) { // sierras lejanas
    float z = atan(d.x, d.z) / 6.2831853; for (int i = 0; i < 3; i++) { float q = float(i), e = texture(uRuido, vec2(z * (3.0 + q), 0.21 + 0.27 * q)).r * 0.60 + abs(fract(z * (34.0 + 9.0 * q) + texture(uRuido, vec2(z * 5.0, 0.5)).r * 2.0) - 0.5) * 0.32 + texture(uRuido, vec2(z * (9.0 + 3.0 * q), 0.63 + 0.11 * q)).g * 0.22, h = (e - 0.40) * (0.17 - 0.02 * q) - 0.024 * q + 0.018; float v = y - h, F = fwidth(v); vec3 t = mix(bor, uSom.rgb * mix(vec3(0.72, 0.62, 0.90), vec3(1.0), 0.3 * uCen.w), 0.34 + 0.20 * q); t = mix(t, bor, smoothstep(0.02, -0.12, v) * 0.7); c = mix(c, t, smoothstep(F, -F, v) * (1.0 - 0.75 * uHor.w)); }
    c = mix(c, bor, smoothstep(-0.03, -0.12, y));
  }
  sale = vec4(c + (azar(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
const R = new Matrix4();
export class Cielo {
  constructor() { this.P = programa('cielo', VS, FS); this.v = M.gl.createVertexArray(); }
  /** Se pinta al final: solo donde no hay nada delante. */
  pinta(cam) { const { gl } = M, u = usa(this.P); R.copy(cam.matrixWorldInverse); const e = R.elements; e[12] = e[13] = e[14] = 0; R.premultiply(cam.projectionMatrix).invert(); gl.uniformMatrix4fv(u.uRayo, false, R.elements); gl.bindVertexArray(this.v); puntos(3); }
}
