// La montaña: cuadros de 16 × 16 casillas, finos cerca y grandes lejos, que se funden unos con otros sin que se note. Una sola orden de dibujo.
// Todo va a pinceladas: la nieve a brochazos, la roca tallada en facetas con trazos hacia abajo, y entre una y otra la tierra y la hierba seca, con el borde roto de una brocha sin pintura.
import { M, programa, usa, textura, bufer, malla, pinta, pon, LUZ, NIEVE, SUELO } from './gl.js';
import { ANCHO, ALTO, HUECO } from './relieve.js';
import { rng } from '../core/util.js';

const O = -4094, G = 16, L = 8, MAX = 420; // esquina del mapa, casillas por cuadro, niveles (casillas de 1 a 128 m) y cuadros como mucho
const VS = /* glsl */ `
layout(location=0) in vec2 aG; layout(location=1) in vec4 aN; // casilla dentro del cuadro; esquina, tamaño de casilla y nivel
out highp vec3 vP;
void main(){
  float c = aN.z; int l = int(aN.w); vec2 g = aG, w = aN.xy + g * c; float d = length(vec3(w.x - uCam.x, uVer.w, w.y - uCam.z)), m = clamp((d / (uCal.w * c) - 0.70) / 0.25, 0.0, 1.0), h;
  vec2 im = mod(g, 2.0); ivec2 q = ivec2(round((w - OX) / c)), o = ivec2(im);
  if (l < 2) { vec2 v = w - im * c * m; w = v; h = liso(v); if (l == 1 && m > 0.0) h = mix(h, nudo((q - o) / 2, 0), m); }
  else { h = nudo(q, l - 2); if (m > 0.0 && im.x + im.y > 0.5) { ivec2 p = im.x > 0.5 && im.y > 0.5 ? ivec2(1, -1) : o; h = mix(h, 0.5 * (nudo(q + p, l - 2) + nudo(q - p, l - 2)), m); } }
  vP = vec3(w.x, h, w.y); gl_Position = uVP * vec4(vP, 1.0);
}`;
const FS = /* glsl */ `
uniform highp sampler2D uMapa, uSolar; uniform sampler2D uRuido; uniform highp sampler2D uPista; in highp vec3 vP;
#ifdef PIEZA
in highp vec4 vF, vG;
#endif
vec2 cuesta(vec2 e){ e = e * 2.0 - 1.0; return 4.0 * e * abs(e); }
float azar(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Una faceta de roca: triángulos de lado s, torcidos para que no parezcan una rejilla. xy: pendiente; z: roca; w: azar de cada una.
vec4 faceta(vec2 p, float s, float niv){
  vec2 t = vec2(sin(p.y * 0.61 / s + p.x * 0.23 / s), sin(p.x * 0.53 / s - p.y * 0.31 / s)) * 0.62 * s, g = (p + t) / s, i = floor(g), f = g - i; float par = mod(i.x + i.y, 2.0);
  vec2 c = i + (par < 0.5 ? (f.x + f.y > 1.0 ? vec2(0.67) : vec2(0.33)) : (f.x > f.y ? vec2(0.67, 0.33) : vec2(0.33, 0.67))); vec3 m = textureLod(uMapa, (c * s - t) / 8192.0 + 0.5, niv).rgb; return vec4(cuesta(m.rg), m.b * 2.0 - 1.0, azar(c * 3.7));
}
void main(){
  vec2 p = vP.xz, uv = p / 8192.0 + 0.5, giro = 1.0 - 2.0 * step(4096.0, abs(p)); vec3 v = vP - uCam.xyz, m = texture(uMapa, uv).rgb; float d = length(v), tipo = m.b * 2.0 - 1.0; vec2 s = cuesta(m.rg) * giro;
  #ifdef PIEZA
  s += vF.zw; tipo = 0.0;
  #endif
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); vec2 so = texture(uSolar, uv).rg; float sol = mix(so.r, so.g, uSom.w), pen = length(s);
  vec4 r = texture(uRuido, p / 96.0), r2 = texture(uRuido, p / 700.0 + 0.3); vec2 z = texture(uPista, uv).rg, br = brocha(p); float g = smoothstep(0.35, 0.6, z.x), lejo = smoothstep(60.0, 260.0, d); br.y = mix(br.y, 0.5, lejo);
  float pin = (br.x - 0.5) * (0.55 + 0.45 * lejo) + (br.y - 0.5) * 0.7;
  // Nieve: dunas del viento. Solo tuercen hacia dónde mira la nieve, así que salen con la luz y la sombra del momento.
  vec2 S = uSol.xz / max(0.2, length(uSol.xz)), q0 = vec2(p.x * 0.82 + p.y * 0.57, p.y * 0.82 - p.x * 0.57), w0 = vec2(S.x * 0.82 + S.y * 0.57, S.y * 0.82 - S.x * 0.57); { vec2 e = w0 * vec2(3.0) / vec2(150.0, 62.0), b = q0 / vec2(150.0, 62.0); n = normalize(n + vec3(S.x, 0.0, S.y) * ((texture(uRuido, b - e).r - texture(uRuido, b + e).r) * 1.7 * (1.0 - smoothstep(300.0, 1400.0, d))) * (1.0 - 0.55 * g) * step(tipo, 0.6)); }
  float k = diap(n, pin * (1.0 - 0.45 * g)), bos = max(0.0, -tipo); vec3 a = nieve(br);
  k *= 1.0 - smoothstep(0.25, 0.75, bos) * (0.35 + 0.4 * smoothstep(0.45, 0.60, r.b)) * smoothstep(uCal.z * 0.05, uCal.z * 0.22, d); // el bosque da sombra al suelo
  // Pista pisada: cepillada a lo largo, con el costado de cada pasada de la máquina apenas marcado. Y destellos en la nieve.
  if (g > 0.02 && d < 170.0 && abs(z.y) < 60.0) { float f = fwidth(z.y), t = texture(uPincel, vec2(z.y / 5.0 + (br.x - 0.5) * 0.10, 0.37)).g, l = abs(fract(z.y * 1.6) - 0.5), pas = abs(fract(z.y / 5.5) - 0.5) * 5.5, gas = smoothstep(0.60, 0.36, br.x); a *= 1.0 - g * vec3(0.085, 0.075, 0.026) * ((smoothstep(0.62, 0.40, t + (br.y - 0.5) * 0.7) * 0.75) * (1.0 - smoothstep(0.10, 0.5, f)) + smoothstep(0.32 + f * 1.6, 0.18 - f * 1.6, l) * gas * 0.45 * (1.0 - smoothstep(0.03, 0.10, f)) + (1.0 - smoothstep(0.02 + 0.10 * br.y, 0.08 + 0.14 * br.y + f, pas)) * 0.45 * (1.0 - smoothstep(60.0, 170.0, d))); }
  float bri = 0.0; if (d < 46.0 && tipo < 0.5) { vec2 c = p * 11.0, i = floor(c); float h = azar(i); vec2 o = fract(c) - 0.5 - (vec2(h * 57.0, h * 131.0) - floor(vec2(h * 57.0, h * 131.0)) - 0.5) * 0.6; bri = step(0.92, h) * smoothstep(0.80, 1.0, sin(h * 90.0 + dot(v / d, vec3(61.0, 47.0, 53.0)))) * smoothstep(0.09 + d * 0.007, 0.02 + d * 0.003, length(o)) * (1.0 - smoothstep(16.0, 46.0, d)); }
  // El lago helado: hielo azul con nieve a rodales, como lo pisa la física.
  { vec2 e = p - vec2(770.0, 2300.0); e = vec2(e.x * 0.99281 + e.y * 0.11971, e.y * 0.99281 - e.x * 0.11971) / vec2(250.0, 135.0); float hi = (1.0 - smoothstep(0.90, 0.96, length(e))) * step(abs(vP.y - 1046.0), 0.4); if (hi > 0.0) { float nv = smoothstep(0.46, 0.56, r.r + (r2.g - 0.5) * 0.5 + pin * 0.25); vec2 c = abs(fract(p / 26.0 + vec2(sin(p.y * 0.11), sin(p.x * 0.09)) * 0.35) - 0.5); float gr = 1.0 - smoothstep(0.004, 0.012 + uCam.w * d / 26.0, min(c.x, c.y)); a = mix(a, mix(mix(vec3(0.42, 0.60, 0.78), vec3(0.62, 0.80, 0.90), br.x) + 0.16 * gr, a, nv), hi); tipo = max(tipo, -0.05); g = max(g, hi); } }
  #ifdef PIEZA
  { float u = vF.x, w = abs(vF.y), L = vG.x, W = vG.y, q; if (L < 0.0) q = min(0.21 - abs(w - W - 0.05), min(u - 12.0, -L - 8.0 - u)); else { q = max(min(0.19 - abs(u - L + 0.32), W - w), min(0.13 - abs(w - W + 0.24), min(L - u, u - 0.3 * L))); if (vG.z > 0.0) q = max(q, min(0.17 - abs(u - L - vG.z), W - w)); } q += (br.y - 0.5) * 0.12; float e = max(0.02, fwidth(vF.x) + fwidth(vF.y)); a = mix(a, vec3(0.24, 0.42, 0.90), smoothstep(-e, e, q) * smoothstep(0.02, 0.2, vG.w) * 0.85); }
  #else
  // Tierra y hierba seca donde la nieve es poca: cuestas bajas, claros del bosque y alrededor de la roca.
  float ti = texture(uPincel, p / 31.0).b, tl = texture(uPincel, p / 210.0 + 0.4).b, ro = max(tipo, 0.0), rag = (ti - 0.5) * mix(0.5, 0.16, lejo) + (tl - 0.5) * 0.42, baja = 1.0 - smoothstep(1250.0, 1900.0, vP.y);
  float cal = (pen - 0.62) * 0.62 + (ro - 0.10) * 0.55 * smoothstep(0.02, 0.2, ro) + bos * 0.24 + baja * 0.17 + rag - g * 1.2 - 0.40, fw = fwidth(cal) * 0.8 + 0.012;
  float roq = ro * 0.62 + (pen - 0.80) * 0.62 + rag * 0.55 - g - 0.27;
  if (cal > -0.05 || roq > -0.05) {
    float co = smoothstep(0.42, 0.62, br.y * 0.55 + ti * 0.45), he = smoothstep(0.48, 0.60, tl * 0.5 + ti * 0.5) * baja; vec3 c = mix(mix(vec3(0.40, 0.31, 0.35), vec3(0.55, 0.45, 0.45), co), mix(vec3(0.60, 0.33, 0.22), vec3(0.78, 0.53, 0.30), co), he); float ma = smoothstep(-fw, fw, cal);
    c = mix(c, c * vec3(0.62, 0.60, 0.70), smoothstep(0.2, 0.6, bos)); a = mix(a, c, ma); k = mix(k, k * (0.72 + 0.28 * co), ma); bri *= 1.0 - ma;
    if (roq > -0.05) {
      bool le = d > 900.0; float we = le ? smoothstep(1000.0, 2400.0, d) : 0.30 + 0.70 * smoothstep(200.0, 620.0, d); vec4 A = le ? faceta(p + 17.0, 44.0, 3.0) : faceta(p, 13.0, 1.0), B = le ? faceta(p, 125.0, 4.5) : faceta(p + 17.0, 44.0, 3.0); A.xy = mix(A.xy, B.xy, we) * giro; float az1 = mix(A.w, B.w, we); A.xy += (vec2(az1, fract(az1 * 7.3)) - 0.5) * 1.3; // de lejos, facetas mayores; y cada una, un poco a su aire
      vec3 N = normalize(vec3(-A.x, 0.62, -A.y)); vec2 cu = normalize(A.xy + 1e-4), q = vec2(dot(p, vec2(-cu.y, cu.x)) + az1 * 60.0, dot(p, cu) * 0.6 + vP.y); float px = uCam.w * d, lo = max(1.6, log2(max(1.0, px * 80.0))), t1 = mix(textureLod(uPincel, q / vec2(19.0, 40.0), lo).g, 0.5, 0.9 * smoothstep(0.05, 0.26, px)), t2 = mix(textureLod(uPincel, q / vec2(7.4, 13.0), lo + 1.6).g, 0.5, max(lejo, smoothstep(0.012, 0.05, px))); // los trazos bajan por cada faceta y de lejos se quedan en planos limpios
      float tr = t1 * 0.58 + t2 * 0.42, ds = dot(N, uSol.xyz), K = diap(N, (tr - 0.5) * 0.7); vec3 e = mix(vec3(0.36, 0.27, 0.36), vec3(0.76, 0.62, 0.58), smoothstep(0.10, 0.90, tr * 0.72 + az1 * 0.28)) * (0.66 + 0.42 * smoothstep(-0.2, 0.9, ds) + 0.22 * az1); e = mix(e, vec3(0.88, 0.75, 0.68), smoothstep(0.74, 0.82, t1) * 0.5);
      float R = smoothstep(-fw, fw, roq), rep = smoothstep(0.76, 0.81, N.y + (ti - 0.5) * 0.30 + (t1 - 0.5) * 0.12) * smoothstep(0.34, 0.60, pen); // repisas con nieve
      a = mix(a, mix(e, nieve(br), rep), R); k = mix(k, K, R); n = mix(n, N, R * 0.8); bri *= 1.0 - R;
    }
  }
  #endif
  float lej = smoothstep(uCal.z * 0.55, uCal.z * 0.95, d) * smoothstep(0.18, 0.42, bos + (r.b - 0.5) * 0.5 + (r2.r - 0.5) * 0.35 + (texture(uPincel, p / 90.0).b - 0.5) * 0.30); if (lej > 0.0) { vec2 T = p / 15.0 + vec2(sin(p.y * 0.021), cos(p.x * 0.017)), I = floor(T), F = fract(T); float h = azar(I), fi = (1.0 - smoothstep(0.10, 0.5, uCam.w * d / 15.0)); a = mix(a, hoja(mix(0.5, h, fi), smoothstep(0.50, 0.70, r2.g + (h - 0.5) * 0.3 * fi), 0.30 + 0.35 * step(F.x + 0.6 * F.y, 0.8) * fi + 0.12), lej * 0.94); } // y donde ya no se dibujan árboles, su color
  sale = vec4(bruma(tinta(a, k * sol * uSol.w, n.y) + uLuz.rgb * bri * (0.18 + 0.6 * k * sol), vP), 1.0);
}`;

/** Saltos y half-pipe: su malla exacta, con la misma nieve que el suelo. aF: metros a lo largo y a lo ancho, y pendiente que añade; aG: rampa (o −largo, si es un pipe), medio ancho, vuelo y altura. */
const PVS = 'layout(location=0) in vec3 aP; layout(location=1) in vec4 aF; layout(location=2) in vec4 aG; out highp vec3 vP; out highp vec4 vF, vG; void main(){ vP = aP; vF = aF; vG = aG; gl_Position = uVP * vec4(aP, 1.0); }';

/** Ruido que se repite sin costura: r y g, ondas; b, manchas; a, grano. */
function ruido(n = 256) {
  const r = rng(99), D = new Uint8Array(n * n * 4), capa = (k) => { const R = Float32Array.from({ length: k * k }, r); return (x, y) => { x *= k; y *= k; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = (j % k) * k, b = ((j + 1) % k) * k, c = i % k, d = (i + 1) % k; return (R[a + c] * (1 - u) + R[a + d] * u) * (1 - v) + (R[b + c] * (1 - u) + R[b + d] * u) * v; }; };
  const oct = (k) => { const L = [capa(k), capa(k * 2), capa(k * 4), capa(k * 8)]; return (x, y) => L[0](x, y) * 0.5 + L[1](x, y) * 0.26 + L[2](x, y) * 0.15 + L[3](x, y) * 0.09; }, A = oct(5), B = oct(6), C = oct(9);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const x = i / n, y = j / n; D[k] = A(x, y) * 255; D[k + 1] = B(x, y) * 255; D[k + 2] = C(x, y) * 255; D[k + 3] = r() * 255; } return D;
}

export class Suelo {
  /** hf: el mapa; R: lo que da `relieve`. */
  constructor(hf, R) {
    this.hf = hf; this.cotas = R.cotas; this.K = 72; // casillas de cada nivel hasta el siguiente: cuantas más, más finas de lejos
    textura('uAlt', ANCHO, ALTO, 'R16UI', 'RED_INTEGER', 'UNSIGNED_SHORT', R.alt, { filtro: 'NEAREST', borde: 'CLAMP_TO_EDGE' }); textura('uCrudo', 2048, 2048, 'R16UI', 'RED_INTEGER', 'UNSIGNED_SHORT', hf.q, { filtro: 'NEAREST', borde: 'CLAMP_TO_EDGE' });
    textura('uMapa', 2048, 2048, 'RGB10_A2', 'RGBA', 'UNSIGNED_INT_2_10_10_10_REV', R.mapa, { mips: true, borde: 'MIRRORED_REPEAT', ani: 4 }); textura('uPista', 1024, 1024, 'RG16F', 'RG', 'HALF_FLOAT', R.pista, { borde: 'CLAMP_TO_EDGE' });
    textura('uRuido', 256, 256, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', ruido(), { mips: true });
    const g = new Uint8Array((G + 1) * (G + 1) * 2), ix = []; for (let j = 0, k = 0; j <= G; j++) for (let i = 0; i <= G; i++) { g[k++] = i; g[k++] = j; }
    // La diagonal va siempre igual que en el nivel siguiente, para que al fundirse casen.
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
    this.n = ix.length; this.D = new Float32Array(MAX * 4); this.B = bufer(this.D, 'DYNAMIC_DRAW'); this.vao = malla([[0, bufer(g), 2, 'UNSIGNED_BYTE'], [1, this.B, 4, 'FLOAT', false, 16, 0, 1]], new Uint16Array(ix)); this.P = programa('suelo', SUELO + VS, LUZ + NIEVE + FS); this.F = new Float32Array(20);
  }
  /** Los cinco lados de la pirámide que ve la cámara. */
  planos(vp) { const e = vp.elements, F = this.F, f = (o, s, k) => { const a = e[3] + s * e[k], b = e[7] + s * e[4 + k], c = e[11] + s * e[8 + k], d = e[15] + s * e[12 + k], l = 1 / Math.hypot(a, b, c); F[o] = a * l; F[o + 1] = b * l; F[o + 2] = c * l; F[o + 3] = d * l; }; f(0, 1, 0); f(4, -1, 0); f(8, 1, 1); f(12, -1, 1); f(16, 1, 2); }
  /** ¿Asoma por la imagen una caja? */
  ve(x0, y0, z0, x1, y1, z1) { const F = this.F; for (let o = 0; o < 20; o += 4) if (F[o] * (F[o] > 0 ? x1 : x0) + F[o + 1] * (F[o + 1] > 0 ? y1 : y0) + F[o + 2] * (F[o + 2] > 0 ? z1 : z0) + F[o + 3] < 0) return false; return true; }
  _baja(l, i, j) {
    const c = 1 << l, w = G * c, x = O + i * w, z = O + j * w, t = Math.max(0, l - 2), C = this.cotas[t], s = l < 2 ? 2 - l : 0; let a = i >> s, b = j >> s; const n = C.n; a = a < 0 ? -1 - a : a >= n ? 2 * n - 1 - a : a; b = b < 0 ? -1 - b : b >= n ? 2 * n - 1 - b : b; const k = Math.min(n - 1, Math.max(0, b)) * n + Math.min(n - 1, Math.max(0, a)), m = this.hf.min;
    if (!this.ve(x, m + C.lo[k], z, x + w, m + C.hi[k], z + w)) return;
    if (l) { const dx = Math.max(x - this.x, 0, this.x - x - w), dz = Math.max(z - this.z, 0, this.z - z - w), R = this.K * c * 0.5; if (dx * dx + dz * dz + this.a * this.a < R * R) { this._baja(l - 1, i * 2, j * 2); this._baja(l - 1, i * 2 + 1, j * 2); this._baja(l - 1, i * 2, j * 2 + 1); this._baja(l - 1, i * 2 + 1, j * 2 + 1); return; } }
    if (this.c < MAX) { const D = this.D, o = this.c++ * 4; D[o] = x; D[o + 1] = z; D[o + 2] = c; D[o + 3] = l; }
  }
  /** Elige los cuadros que tocan para esta cámara. */
  prepara(cam) { this.planos(cam.vp); const p = cam.position; this.x = p.x; this.z = p.z; this.a = Math.max(0, p.y - this.hf.base(p.x, p.z)); this.c = 0; for (let j = -2; j < 6; j++) for (let i = -2; i < 6; i++) this._baja(L - 1, i, j); }
  pinta() { const { gl } = M; usa(this.P); gl.bindBuffer(gl.ARRAY_BUFFER, this.B); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.D, 0, this.c * 4); gl.bindVertexArray(this.vao); pinta(this.n, this.c); }
  /** L: [{ P, F, G, I, lejos }] trozos de nieve esculpida. */
  modulos(L) {
    let n = 0, m = 0; for (const o of L) { n += o.P.length / 3; m += o.I.length; } const D = new Float32Array(n * 11), I = new Uint32Array(m); let v = 0, k = 0; this.mod = [];
    for (const o of L) { const v0 = v, k0 = k, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < o.P.length / 3; i++, v++) { for (let e = 0; e < 3; e++) { const q = o.P[i * 3 + e]; D[v * 11 + e] = q; if (q < a[e]) a[e] = q; if (q > b[e]) b[e] = q; } for (let e = 0; e < 4; e++) { D[v * 11 + 3 + e] = o.F[i * 4 + e]; D[v * 11 + 7 + e] = o.G[i * 4 + e]; } } for (const i of o.I) I[k++] = i + v0; this.mod.push({ a, b, d: k0, n: k - k0 }); }
    const B = bufer(D); this.mv = malla([[0, B, 3, 'FLOAT', false, 44, 0], [1, B, 4, 'FLOAT', false, 44, 12], [2, B, 4, 'FLOAT', false, 44, 28]], I); this.MP = programa('modulo', PVS, LUZ + NIEVE + FS, { PIEZA: 1 });
  }
  pintaModulos() { if (!this.mv) return; let u = 0; for (const o of this.mod) { const x = Math.max(o.a[0] - this.x, 0, this.x - o.b[0]), z = Math.max(o.a[2] - this.z, 0, this.z - o.b[2]); if (x * x + z * z > 1.7e6 || !this.ve(o.a[0], o.a[1], o.a[2], o.b[0], o.b[1], o.b[2])) continue; if (!u++) { usa(this.MP); M.gl.bindVertexArray(this.mv); M.gl.disable(M.gl.CULL_FACE); M.gl.enable(M.gl.POLYGON_OFFSET_FILL); M.gl.polygonOffset(-1, -2); } pinta(o.n, 0, 'UNSIGNED_INT', o.d * 4); } if (u) { M.gl.enable(M.gl.CULL_FACE); M.gl.disable(M.gl.POLYGON_OFFSET_FILL); } }
}
