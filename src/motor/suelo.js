// La montaña: cuadros de 16 × 16 casillas, finos cerca y grandes lejos, que se funden unos con otros sin que se note. Una sola orden de dibujo.
// La nieve es lisa y de pocos tonos; la roca va en facetas planas que no cambian de sitio al acercarse.
import { M, programa, usa, textura, bufer, malla, pinta, pon, LUZ, SUELO } from './gl.js';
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
vec2 cuesta(vec2 e){ e = e * 2.0 - 1.0; return 4.0 * e * abs(e); }
float azar(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Una faceta de roca: triángulos de lado s, torcidos para que no parezcan una rejilla. xy: pendiente; z: roca; w: azar de cada una.
vec4 faceta(vec2 p, float s, float niv){
  vec2 t = vec2(sin(p.y * 0.61 / s + p.x * 0.23 / s), sin(p.x * 0.53 / s - p.y * 0.31 / s)) * 0.62 * s, g = (p + t) / s, i = floor(g), f = g - i; float par = mod(i.x + i.y, 2.0);
  vec2 c = i + (par < 0.5 ? (f.x + f.y > 1.0 ? vec2(0.67) : vec2(0.33)) : (f.x > f.y ? vec2(0.67, 0.33) : vec2(0.33, 0.67))); vec3 m = textureLod(uMapa, (c * s - t) / 8192.0 + 0.5, niv).rgb; return vec4(cuesta(m.rg), m.b * 2.0 - 1.0, azar(c * 3.7));
}
void main(){
  vec2 p = vP.xz, uv = p / 8192.0 + 0.5, giro = 1.0 - 2.0 * step(4096.0, abs(p)); vec3 v = vP - uCam.xyz, m = texture(uMapa, uv).rgb; float d = length(v), tipo = m.b * 2.0 - 1.0; vec2 s = cuesta(m.rg) * giro;
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); vec2 so = texture(uSolar, uv).rg; float sol = mix(so.r, so.g, uSom.w), pen = length(s);
  vec4 r = texture(uRuido, p / 96.0), r2 = texture(uRuido, p / 700.0 + 0.3);
  // Nieve: un pelo de ondulación del viento, para que un prado no sea un cartón.
  n = normalize(n + vec3(r.r - 0.5, 0.0, r.g - 0.5) * (0.10 + 0.10 * r2.b) * (1.0 - smoothstep(150.0, 900.0, d)));
  float k = dia(n), bos = max(0.0, -tipo); vec3 a = vec3(0.985, 0.99, 1.0);
  k *= 1.0 - smoothstep(0.25, 0.75, bos) * (0.35 + 0.4 * smoothstep(0.45, 0.60, r.b)) * smoothstep(uCal.z * 0.05, uCal.z * 0.22, d); // el bosque da sombra al suelo
  float lej = smoothstep(uCal.z * 0.55, uCal.z * 0.95, d) * smoothstep(0.18, 0.42, bos + (r.b - 0.5) * 0.5 + (r2.r - 0.5) * 0.35); a = mix(a, uHor.w * vec3(0.0) + vec3(0.20, 0.33, 0.38), lej * 0.86); // y donde ya no se dibujan árboles, su color
  // De cerca: rizos del viento en la nieve virgen y rayado de la máquina en la pisada, dos tonos y nada más.
  if (d < 170.0 && tipo < 0.5) {
    vec2 z = texture(uPista, uv).rg; float g = smoothstep(0.35, 0.6, z.x), f = fwidth(z.y), l = abs(fract(z.y * 1.6) - 0.5), pas = abs(fract(z.y / 5.5) - 0.5) * 5.5;
    float ray = (smoothstep(0.30, 0.30 - f * 1.6 - 0.02, l) - 0.5) * 0.085 * (1.0 - smoothstep(0.10, 0.30, f)) - 0.10 * (1.0 - smoothstep(0.05, 0.13 + f, pas)) * (1.0 - smoothstep(60.0, 160.0, d));
    vec2 q = vec2(p.x * 0.82 + p.y * 0.57, p.y * 0.82 - p.x * 0.57); float o = texture(uRuido, vec2(q.x / 46.0, q.y / 9.0)).g, u = fwidth(o) + 0.004, riz = smoothstep(0.60, 0.60 + u + 0.015, o) - smoothstep(0.66, 0.66 + u + 0.05, o);
    a *= 1.0 + mix(-0.075 * riz * (1.0 - smoothstep(40.0, 150.0, d)), ray, g);
  }
  // Roca.
  float q = max(tipo, 0.0) + (pen - 0.95) * 0.9;
  if (q > 0.08) {
    vec4 A = faceta(p, 11.0, 1.0); float w = smoothstep(260.0, 620.0, d); if (w > 0.0) { vec4 B = faceta(p + 17.0, 42.0, 3.0); A = mix(A, B, w); } A.xy *= giro; float P = length(A.xy); // de lejos, facetas mayores
    float roca = step(0.60, max(A.z, 0.0) * 0.55 + (P - 0.62) * 0.72 + (A.w - 0.5) * 0.34);
    vec3 N = normalize(vec3(-A.x, 1.0, -A.y)); float K = dia(N), es = fract(vP.y / 120.0 + (r2.r - 0.5) * 2.4 + 0.25 * A.w); vec3 c = mix(vec3(0.50, 0.45, 0.50), vec3(0.62, 0.54, 0.54), step(0.45, es)); c = mix(c, vec3(0.43, 0.39, 0.47), step(0.80, es)) * (0.88 + 0.24 * A.w);
    a = mix(a, c, roca); k = mix(k, K, roca * 0.95 + 0.05); n = mix(n, N, roca);
  }
  sale = vec4(bruma(tinta(a, k * sol * uSol.w, n.y), vP), 1.0);
}`;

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
    this.n = ix.length; this.D = new Float32Array(MAX * 4); this.B = bufer(this.D, 'DYNAMIC_DRAW'); this.vao = malla([[0, bufer(g), 2, 'UNSIGNED_BYTE'], [1, this.B, 4, 'FLOAT', false, 16, 0, 1]], new Uint16Array(ix)); this.P = programa('suelo', SUELO + VS, LUZ + FS); this.F = new Float32Array(20);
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
}


