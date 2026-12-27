// El cielo: degradado suave, sol que deslumbra (o luna), velos y cúmulos encendidos por el lado del sol, y sierras nevadas que se pierden en el aire.
import { M, programa, usa, puntos } from './gl.js';
import { Matrix4 } from './mates.js';

const VS = /* glsl */ `
uniform mat4 uRayo; out vec3 vD;
void main(){ vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vec4 a = uRayo * vec4(q, 1.0, 1.0); vD = a.xyz / a.w; gl_Position = vec4(q, 1.0, 1.0); }`;
const FS = /* glsl */ `
uniform sampler2D uRuido, uPincel, uRoca; in vec3 vD;
float azar(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float manto(vec2 p){ return texture(uRuido, p).r * 0.60 + texture(uRuido, p * 2.7 + 0.3).g * 0.27 + texture(uRuido, p * 7.3 + 0.7).b * 0.13; }
void main(){
  vec3 d = normalize(vD); float s = max(0.0, dot(d, uSol.xyz)), y = d.y, s2 = s * s, s4 = s2 * s2; vec3 bor = mix(uBru.rgb, uBrs.rgb, s4);
  float dia = 1.0 - uCen.w, limpio = 1.0 - smoothstep(0.6, 0.9, uHor.w), h = max(0.0, y); vec3 c = mix(uHor.rgb, uCen.rgb, 1.0 - exp(-h * 3.4)); c = mix(c, bor, exp(-h * 9.0) * 0.80);
  c = mix(c, uCen.rgb * 0.80, smoothstep(0.35, 1.0, y) * 0.7); // arriba del todo, más hondo
  vec3 luz = mix(uBrs.rgb, vec3(1.0, 0.94, 0.90), 0.45); float hal = 0.70 * pow(s, 900.0) + 0.26 * pow(s, 90.0) + 0.24 * pow(s, 14.0) + 0.16 * s4; c += (luz - c * 0.45) * hal * limpio * max(dia, 0.18); // el resplandor crece sin escalones hasta el sol
  if (uCen.w > 0.02 && y > 0.0) { vec2 g = vec2(atan(d.x, d.z) * 40.0, y * 62.0), i = floor(g); float h = azar(i), r = length((fract(g) - 0.5 - (vec2(h, fract(h * 57.0)) - 0.5) * 0.7) * vec2(sqrt(max(0.05, 1.0 - y * y)), 1.0)); c += (1.0 - smoothstep(0.01, 0.07, r)) * step(0.72, h) * uCen.w * limpio * (0.15 + 0.85 * fract(h * 91.0) * fract(h * 91.0)) * smoothstep(0.02, 0.2, y); }
  if (uCen.w > 0.3 && y > 0.05 && limpio > 0.0) { // aurora: cortinas verdes que cuelgan del norte
    float z = atan(d.x, -d.z), T = uT.x; vec3 au = vec3(0.0); for (int i = 0; i < 2; i++) { float q = float(i), o = texture(uRuido, vec2(z * 0.24 + T * 0.0016 + q * 0.37, 0.31 + q * 0.4 + T * 0.0007)).r, b = 0.13 + 0.10 * q + (o - 0.5) * 0.46, v = (y - b) / (0.30 + 0.16 * q), tr = texture(uRuido, vec2(z * 1.1 + o * 1.3 + T * 0.0025, y * 0.10 + q * 0.5)).g; au += mix(vec3(0.16, 0.92, 0.60), vec3(0.46, 0.30, 0.92), smoothstep(0.05, 0.75, v)) * smoothstep(-0.015, 0.08, v) * exp(-max(v, 0.0) * 3.4) * smoothstep(0.25, 0.75, tr) * (0.75 - 0.25 * q); }
    c += au * smoothstep(0.3, 1.0, uCen.w) * limpio * smoothstep(1.75, 0.35, abs(z)) * 0.62;
  }
  { float R = mix(0.99972, 0.99962, uCen.w), f = max(fwidth(s), 4e-5); c = mix(c, mix(vec3(1.0, 0.99, 0.94), vec3(0.93, 0.95, 1.0) * (0.86 + 0.14 * texture(uRuido, d.xy * 9.0).r), uCen.w), smoothstep(R - f * 1.5, R + f, s) * limpio * smoothstep(0.0, 0.3, uSol.w)); }
  if (y > 0.01) { // nubes: velos altos y cúmulos deshilachados, encendidos por el lado del sol y gruesos por debajo
    vec2 p = d.xz / (y + 0.16), w = uT.yz * uT.x * 0.0003; float a = manto(p * 0.060 + w), a2 = manto((p + uSol.xz * 0.55) * 0.060 + w), u = mix(0.63, 0.30, uHor.w), k = smoothstep(u, u + 0.20, a) * smoothstep(0.015, 0.16, y), gr = smoothstep(u + 0.06, u + 0.34, a);
    vec3 som = mix(mix(uHor.rgb, uSom.rgb, 0.45), uBru.rgb, 0.25), cla = mix(uLuz.rgb, uBrs.rgb, 0.45) * mix(0.94, 1.0, dia), n = mix(cla, som, clamp(gr * 0.75 + (a2 - a) * 3.2 + 0.10, 0.0, 1.0)); n += luz * s4 * s4 * 0.35 * (1.0 - gr) * limpio; c = mix(c, min(n, vec3(1.0)), k * mix(0.86, 0.55, uCen.w));
    float ci = smoothstep(0.50, 0.80, texture(uRuido, vec2(p.x * 0.032 + p.y * 0.012, p.y * 0.115 - p.x * 0.03) + w * 0.5).g) * smoothstep(0.06, 0.3, y) * (1.0 - k) * limpio; c = mix(c, cla, ci * 0.26 * max(dia, 0.3));
  }
  if (y < 0.10) { // sierras lejanas: nevadas, con su cara al sol y su cara en sombra, cada fila más comida por el aire
    float z = atan(d.x, d.z) / 6.2831853, lad = clamp(dot(normalize(d.xz), vec2(uSol.z, -uSol.x)) * 0.5 + 0.5, 0.0, 1.0);
    for (int i = 0; i < 3; i++) {
      float q = float(i), e0 = texture(uRuido, vec2(z * (4.0 + q), 0.21 + 0.27 * q)).r, x = z * (31.0 + 11.0 * q) + e0 * 2.4, r1 = 1.0 - abs(fract(x) - 0.5) * 2.0, r2 = 1.0 - abs(fract(x * 2.63 + 0.31 * q) - 0.5) * 2.0, gr = texture(uRuido, vec2(z * (17.0 + 5.0 * q), 0.63 + 0.11 * q)).g - 0.5, hh = ((e0 - 0.42) * 1.05 + r1 * r1 * (0.08 + 0.42 * e0 * e0) + r2 * 0.06 + gr * 0.18) * (0.120 - 0.010 * q) - 0.024 * q + 0.016, v = hh - y, F = fwidth(v) + 1e-5; if (v < -F) continue;
      vec4 T = texture(uRoca, vec2(z * (26.0 + 8.0 * q), y * (4.2 + q) + q * 0.3)); float cara = clamp((T.x - 0.5) * 3.4 * (lad * 2.0 - 1.0) + (T.y - 0.5) * 1.6 + 0.55, 0.0, 1.0), roc = smoothstep(0.47, 0.30, T.b + v * -0.7 + gr * 0.2);
      vec3 t = mix(vec3(0.93, 0.95, 0.98), vec3(0.22, 0.20, 0.21), roc * 0.75) * mix(uSom.rgb * 0.95, uLuz.rgb * 0.92, cara * uSol.w); t = mix(t, bor, 0.50 + 0.15 * q); t = mix(t, bor, smoothstep(0.0, 0.10, v) * 0.85); c = mix(c, t, smoothstep(-F, F, v) * (1.0 - 0.75 * smoothstep(0.35, 1.0, uHor.w)));
    }
    c = mix(c, bor, smoothstep(-0.02, -0.10, y));
  }
  sale = vec4(c + (azar(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;
const R = new Matrix4();
export class Cielo {
  constructor() { this.P = programa('cielo', VS, FS); this.v = M.gl.createVertexArray(); }
  /** Se pinta al final: solo donde no hay nada delante. */
  pinta(cam) { const { gl } = M, u = usa(this.P); R.copy(cam.matrixWorldInverse); const e = R.elements; e[12] = e[13] = e[14] = 0; R.premultiply(cam.projectionMatrix).invert(); gl.uniformMatrix4fv(u.uRayo, false, R.elements); gl.bindVertexArray(this.v); puntos(3); }
}
