// El mar de nubes: un manto que llena el valle hasta el horizonte. Se deshilacha donde toca la ladera, y sus lomos se encienden por el lado del sol.
import { M, programa, usa, puntos, mezcla, LUZ, SUELO } from './gl.js';
const A = 60, S = 72, Y = 1570; // anillos, gajos y altura
const RUIDO = 'float lomo(vec2 p){ vec2 q = p + uT.x * vec2(2.6, 1.1); float a = texture(uRuido, q / 5200.0).r, b = texture(uRuido, q / 2300.0 + 0.3).g, c = texture(uRuido, q / 820.0 + 0.6).r; return a * 0.42 + (1.0 - abs(b * 2.0 - 1.0) * 1.3) * 0.22 + (1.0 - abs(c * 2.0 - 1.0) * 1.5) * 0.12; }';
const VS = `uniform sampler2D uRuido; out highp vec3 vP; ${RUIDO}
void main(){ int c = gl_VertexID % 6, q = gl_VertexID / 6, a = q % ${S}, r = q / ${S}; if (c == 1 || c == 2 || c == 4) a++; if (c == 2 || c == 4 || c == 5) r++; float R = pow(float(r) / ${A}.0, 2.4) * 15000.0 + 6.0, g = (float(a) + 0.5 * float(r & 1)) * ${(Math.PI * 2 / S).toFixed(6)};
  vec2 p = uCam.xz + vec2(cos(g), sin(g)) * R; vP = vec3(p.x, ${Y}.0 + (lomo(p) - 0.46) * 420.0, p.y); gl_Position = uVP * vec4(vP, 1.0); }`;
const FS = LUZ + SUELO + `uniform sampler2D uRuido; uniform vec4 uK; in highp vec3 vP; ${RUIDO}
void main(){ vec2 p = vP.xz; float d = distance(vP, uCam.xyz), h = lomo(p), e = 26.0 + d * 0.012; vec2 s = normalize(uSol.xz + 1e-4); float hs = lomo(p + s * e * 3.0), hx = lomo(p + vec2(e, 0.0)), hz = lomo(p + vec2(0.0, e)), dt = texture(uRuido, p / 210.0 + uT.x * 0.004).r - 0.5; vec3 n = normalize(vec3((h - hx) * 760.0 / e, 1.0, (h - hz) * 760.0 / e));
  vec2 b = abs(p); float fue = smoothstep(3700.0, 4060.0, max(b.x, b.y)), hue = mix(vP.y - alto(clamp(p, -4050.0, 4050.0)), 200.0, fue), al = smoothstep(-20.0, 170.0, hue + dt * 170.0) * smoothstep(25.0, 260.0, d) * uK.x;
  float k = clamp(dia(n) * (1.0 - smoothstep(0.0, 0.16, hs - h) * 0.75) + dt * 0.12, 0.0, 1.0) * uSol.w, tr = max(0.0, dot((vP - uCam.xyz) / d, uSol.xyz)); vec3 c = tinta(vec3(0.95, 0.965, 0.985), k, n.y) * (0.72 + 0.46 * smoothstep(0.32, 0.62, h)) + uBrs.rgb * tr * tr * tr * tr * 0.30 * uSol.w; c = bruma(c, vP); sale = vec4(c * al, al); }`;
export class Mar {
  constructor() { this.P = programa('mar', VS, FS); this.v = M.gl.createVertexArray(); }
  pinta(L, cam) { const k = L.w.sea * (1 - L.under); if (k < 0.02 || cam.position.y < Y - 30) return; const { gl } = M, u = usa(this.P); gl.uniform4f(u.uK, k, 0, 0, 0); mezcla('velo'); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.v); puntos(A * S * 6); gl.enable(gl.CULL_FACE); mezcla(''); }
}
