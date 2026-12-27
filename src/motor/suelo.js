// La montaña: cuadros de 16 × 16 casillas, finos cerca y grandes lejos, que se funden unos con otros sin que se note. Una sola orden de dibujo.
// La nieve es lisa y suave, con ondas de viento que se leen por la luz; la roca, bancos y grietas con nieve en las repisas; y en lo bajo asoman tierra y matojo.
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
uniform highp sampler2D uMapa, uSolar; uniform sampler2D uRuido, uRoca; uniform highp sampler2D uPista; in highp vec3 vP;
#ifdef PIEZA
in highp vec4 vF, vG;
#endif
vec2 cuesta(vec2 e){ e = e * 2.0 - 1.0; return 4.0 * e * abs(e); }
float azar(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 inc(vec4 t){ return t.xy * 2.0 - 1.0; }
void main(){
  vec2 p = vP.xz, uv = p / 8192.0 + 0.5, giro = 1.0 - 2.0 * step(4096.0, abs(p)); vec3 v = vP - uCam.xyz, m = texture(uMapa, uv).rgb; float d = length(v), tipo = m.b * 2.0 - 1.0; vec2 s = cuesta(m.rg) * giro;
  #ifdef PIEZA
  s += vF.zw; tipo = 0.0;
  #endif
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), V = v / d; vec2 so = texture(uSolar, uv).rg; float sol = mix(so.r, so.g, uSom.w), pen = length(s), px = uCam.w * d;
  vec4 r = texture(uRuido, p / 96.0), r2 = texture(uRuido, p / 700.0 + 0.3); vec2 z = texture(uPista, uv).rg, br = brocha(p); float g = smoothstep(0.35, 0.6, z.x), lejo = smoothstep(60.0, 260.0, d), virgen = 1.0 - 0.80 * g;
  // Nieve: lomos anchos que deja el viento, ondas que peina y grano. Todo tuerce hacia dónde mira la nieve, así que sale con la luz de cada hora.
  vec2 W = vec2(0.86, 0.51), q0 = vec2(dot(p, W), dot(p, vec2(-W.y, W.x))), re = vec2(0.0); if (tipo < 0.62) {
    vec2 o1 = inc(texture(uNieve, q0 / vec2(210.0, 260.0))) * 0.34 + inc(texture(uNieve, q0 / 47.0 + 0.37)) * 0.26 * (1.0 - smoothstep(500.0, 1500.0, d)); re = o1 * mix(1.0, 0.45, g);
    if (d < 170.0) re += (inc(texture(uNieve, q0 / 9.5 + r.rg * 0.12)) * 0.24 + inc(texture(uNieve, q0.yx / 2.3)) * 0.10 * (1.0 - smoothstep(20.0, 60.0, d))) * (1.0 - smoothstep(70.0, 170.0, d)) * virgen; re *= mix(0.42, 1.25, smoothstep(0.02, 0.45, uSol.y)); n = normalize(n + vec3(re.x * W.x - re.y * W.y, 0.0, re.x * W.y + re.y * W.x)); }
  float k = dia(n), bos = max(0.0, -tipo), pin = br.x - 0.5; vec3 a = nieve(br);
  // Contra el sol la nieve se enciende: el reflejo largo que baja hacia quien mira, y los cristales que lo pican.
  vec3 H = normalize(uSol.xyz - V); float nh = max(0.0, dot(normalize(n + vec3(0.0, 0.25, 0.0)), H)), tra = max(0.0, dot(V, uSol.xyz)), bri = (pow(nh, 26.0) * 0.42 + tra * tra * tra * tra * 0.20) * (1.0 - 0.3 * g) * smoothstep(-0.02, 0.05, dot(n, uSol.xyz) + 0.04);
  if (d < 60.0 && tipo < 0.5) { vec2 c = p * 13.0, i = floor(c); float h = azar(i); vec2 o = fract(c) - 0.5 - (vec2(fract(h * 57.0), fract(h * 131.0)) - 0.5) * 0.6; bri += step(0.86, h) * smoothstep(0.86, 1.0, sin(h * 90.0 + dot(V, vec3(61.0, 47.0, 53.0)))) * smoothstep(0.10 + d * 0.006, 0.02 + d * 0.003, length(o)) * (1.0 - smoothstep(22.0, 60.0, d)) * (0.45 + 2.2 * nh * nh * nh * nh + tra * tra); }
  k *= 1.0 - smoothstep(0.25, 0.75, bos) * (0.35 + 0.4 * smoothstep(0.45, 0.60, r.b)) * smoothstep(uCal.z * 0.05, uCal.z * 0.22, d); // el bosque da sombra al suelo
  // Pista pisada: el cepillado de la máquina a lo largo y el costado de cada pasada.
  if (g > 0.02 && d < 170.0 && abs(z.y) < 60.0) { float f = fwidth(z.y), l = abs(fract(z.y * 4.2) - 0.5) * 2.0, pas = abs(fract(z.y / 5.5) - 0.5) * 5.5, gas = smoothstep(0.70, 0.40, br.x); a *= 1.0 - g * vec3(0.060, 0.050, 0.032) * (smoothstep(0.15, 0.85, l) * (0.35 + 0.65 * gas) * (1.0 - smoothstep(0.03, 0.12, f)) + (1.0 - smoothstep(0.02, 0.14 + f, pas)) * 0.55 * (1.0 - smoothstep(60.0, 170.0, d))); }
  // El lago helado: hielo azul con nieve a rodales, como lo pisa la física.
  { vec2 e = p - vec2(770.0, 2300.0); e = vec2(e.x * 0.99281 + e.y * 0.11971, e.y * 0.99281 - e.x * 0.11971) / vec2(250.0, 135.0); float hi = (1.0 - smoothstep(0.90, 0.96, length(e))) * step(abs(vP.y - 1046.0), 0.4); if (hi > 0.0) { float nv = smoothstep(0.42, 0.60, r.r + (r2.g - 0.5) * 0.5 + pin * 0.4); vec2 c = abs(fract(p / 26.0 + vec2(sin(p.y * 0.11), sin(p.x * 0.09)) * 0.35) - 0.5); float gr = 1.0 - smoothstep(0.004, 0.012 + uCam.w * d / 26.0, min(c.x, c.y)); a = mix(a, mix(mix(vec3(0.20, 0.34, 0.46), vec3(0.34, 0.50, 0.60), br.x) + 0.18 * gr, a, nv), hi); tipo = max(tipo, -0.05); g = max(g, hi); } }
  #ifdef PIEZA
  { float u = vF.x, w = abs(vF.y), L = vG.x, W = vG.y, q; if (L < 0.0) q = min(0.21 - abs(w - W - 0.05), min(u - 12.0, -L - 8.0 - u)); else { q = max(min(0.19 - abs(u - L + 0.32), W - w), min(0.13 - abs(w - W + 0.24), min(L - u, u - 0.3 * L))); if (vG.z > 0.0) q = max(q, min(0.17 - abs(u - L - vG.z), W - w)); } q += (br.y - 0.5) * 0.12; float e = max(0.02, fwidth(vF.x) + fwidth(vF.y)); a = mix(a, vec3(0.24, 0.42, 0.90), smoothstep(-e, e, q) * smoothstep(0.02, 0.2, vG.w) * 0.85); }
  #else
  // Roca donde la nieve no se tiene, y matojo seco y tierra en lo bajo y en los claros del bosque. La nieve se queda en repisas y grietas.
  float ro = max(tipo, 0.0), tl = r2.b, ti = r.b, rag = (tl - 0.5) * 0.55 + (ti - 0.5) * 0.45, baja = 1.0 - smoothstep(1250.0, 1900.0, vP.y), cal = (pen - 0.66) * 0.62 + (ro - 0.10) * 0.45 * smoothstep(0.02, 0.2, ro) + bos * 0.16 + baja * 0.10 + rag - g * 1.2 - 0.40, roq = ro * 0.70 + (pen - 0.80) * 0.62 + rag * 0.75 - g - 0.27;
  if (cal > -0.12 || roq > -0.22) {
    if (cal > -0.12) { float co = texture(uNieve, p / 3.1).b, ma = smoothstep(-0.02, 0.16, cal + (co - 0.5) * 0.5 * (1.0 - lejo)); a = mix(a, mix(vec3(0.20, 0.17, 0.14), vec3(0.42, 0.34, 0.22), smoothstep(0.35, 0.65, co * 0.6 + tl * 0.4) * (0.4 + 0.6 * baja)), ma * 0.85); bri *= 1.0 - ma; }
    if (roq > -0.22) {
      vec3 N0 = normalize(vec3(-s.x, 0.80, -s.y)); float lx = smoothstep(0.35, 0.65, abs(N0.x) / max(0.001, abs(N0.x) + abs(N0.z))), y = vP.y * 1.12; // la textura se proyecta de lado, por la cara a la que mira la pared
      vec4 T = mix(texture(uRoca, vec2(p.x, y) / 78.0), texture(uRoca, vec2(p.y, y) / 78.0 + 0.4), lx); vec2 e = inc(T); float alb = T.b, cer = 1.0 - smoothstep(130.0, 420.0, d);
      if (cer > 0.01) { vec4 U = mix(texture(uRoca, vec2(p.x, y) / 13.0), texture(uRoca, vec2(p.y, y) / 13.0 + 0.4), lx); e += inc(U) * 0.9 * cer; alb = mix(alb, U.b, 0.55 * cer); } else { vec4 U = mix(texture(uRoca, vec2(p.x, y) / 410.0), texture(uRoca, vec2(p.y, y) / 410.0 + 0.4), lx); e = e * 0.8 + inc(U) * 1.1; alb = mix(alb, U.b, 0.45); }
      vec3 N = normalize(N0 + vec3(mix(-e.x, 0.0, lx), -e.y * 0.75, mix(0.0, -e.x, lx)) * 1.25);
      vec3 c = mix(vec3(0.115, 0.105, 0.110), vec3(0.43, 0.385, 0.345), smoothstep(0.18, 0.86, alb)) * (0.86 + 0.28 * tl);
      float ro0 = roq + (alb - 0.5) * 0.45, rg = min(0.2, fwidth(ro0) * 0.8), R = smoothstep(-0.10 - rg, 0.10 + rg, ro0), re0 = N.y + (0.5 - alb) * 0.42 + (ti - 0.5) * 0.35 - smoothstep(0.9, 2.2, pen) * 0.16, rf = min(0.22, fwidth(re0) * 0.9), rep = smoothstep(0.60 - rf, 0.76 + rf, re0); // repisas con nieve
      vec3 Ns = normalize(mix(n, N, 0.35)); a = mix(a, mix(c, nieve(br), rep), R); n = normalize(mix(n, mix(N, Ns, rep), R)); k = mix(k, dia(n), R); bri *= 1.0 - R * (1.0 - rep);
    }
  }
  #endif
  float le0 = bos + (r.b - 0.5) * 0.5 + (r2.r - 0.5) * 0.35 + (br.x - 0.5) * 0.30, lf = min(0.25, fwidth(le0) * 0.7), lej = smoothstep(uCal.z * 0.55, uCal.z * 0.95, d) * smoothstep(0.18 - lf, 0.42 + lf, le0); if (lej > 0.0) { float h = texture(uNieve, vec2(p.x * 0.7 + p.y * 0.71, p.y * 0.7 - p.x * 0.71) / 173.0 + r2.rg * 0.6).b * 0.35 + r.b * 0.40 + r2.b * 0.25, ho = smoothstep(0.25, 0.75, h); a = mix(a, mix(hoja(h, 0.45 * smoothstep(0.55, 0.75, r2.g), 0.22 + 0.55 * ho), nieve(br), 0.16 * smoothstep(0.55, 0.9, ho) + 0.10 * smoothstep(1400.0, 1900.0, vP.y)), lej * 0.92); } // y donde ya no se dibujan árboles, su color
  sale = vec4(bruma(tinta(a, k * sol * uSol.w, n.y) + mix(uLuz.rgb, uBrs.rgb, 0.4) * bri * sol * uSol.w, vP) + (azar(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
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
