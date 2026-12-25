// Dibujo de personajes por lotes: huesos y paletas en texturas, una llamada por prenda y nivel de detalle.
import { THREE, mat, gemelo, poda, LIT, CERCA } from '../gfx/shared.js';
import { SHADOW_NEAR, SHADOW_FAR } from '../gfx/shadows.js';
import { tex } from '../gfx/textures.js';
import { mengua } from '../gfx/geo.js';
import { BONES } from './body.js';
import { CARAS, materialCara } from './cara.js';
import { PELO, materialPelo, PELO_VS } from './pelo.js';
import { ROPA, dobleces } from './ropa.js';
import { PEINADO, materialPelaje } from './pelaje.js';

const DAT = BONES * 3, W = DAT + 6; // tres filas por hueso + datos (altura sobre el suelo, nieve pegada, viento, transparencia al acercarse) + gesto (mirada xy, parpadeo, sonrisa | boca, ceño, gafas subidas, quién es) + dobleces de la ropa (codo, hombro, rodilla, cadera; izquierda | derecha) + pelo suelto (vaivén xyz, qué lleva en la cabeza y, en los decimales, cómo de cerradas van las manos)

const SKIN_VS = /* glsl */ `
#define DAT_ ${DAT}
in vec4 aK, aW; in vec3 aZ; in float aId;
in vec3 aD, aB; in vec4 aT, aF; // ropa simulada: ver viste() en ropa.js. Las geometrías que no los traen leen (0, 0, 0, 1), que es «no es ropa»
uniform highp sampler2D uBones, uPal;
vec4 R0, R1, R2; float bend;
/** Mezcla las matrices de los huesos; la pérdida de longitud de sus ejes dice cuánto se dobla la articulación. */
void skin(int id){
  R0 = R1 = R2 = vec4(0.0); float s = 0.0;
  for (int j = 0; j < 4; j++) { float w = aW[j]; if (w < 0.004) break; s += w; int k = int(aK[j] + 0.5) * 3; R0 += w * texelFetch(uBones, ivec2(k, id), 0); R1 += w * texelFetch(uBones, ivec2(k + 1, id), 0); R2 += w * texelFetch(uBones, ivec2(k + 2, id), 0); }
  R0 /= s; R1 /= s; R2 /= s;
  bend = clamp(1.5 - 0.5 * (dot(R0.xyz, R0.xyz) + dot(R1.xyz, R1.xyz) + dot(R2.xyz, R2.xyz)), 0.0, 1.0);
}
float dob; // cuánto se ha ido la tela hacia la postura flexionada en este punto
/** Posición de reposo con los pliegues que tocan según lo dobladas que estén sus articulaciones. */
vec3 forma(int id){
  dob = 0.0; if (aT.w > 1.5) { int m = int(texelFetch(uBones, ivec2(DAT_ + 5, id), 0).w + 0.5); dob = 1.0 - float((aT.z > 0.5 ? m >> 8 : m >> 2) & 63) / 63.0; return position + aD * dob; } // guante: del puño cerrado a la mano suelta
  int z = int(aZ.x + 0.5), p = int(aT.z + 0.5); if (aT.w > 0.5 && z != 8) return position;
  vec4 a = texelFetch(uBones, ivec2(DAT_ + 3, id), 0), b = texelFetch(uBones, ivec2(DAT_ + 4, id), 0); if (z == 8) return position + vec3(0.0, 0.0, 0.010 * (a.y + b.y + a.w + b.w) * smoothstep(1.42, 1.15, position.y)); // la mochila se arrima a la espalda, que al agacharse queda tirante
  dob = p == 0 ? dot(aF, vec4(a.y, b.y, a.w, b.w)) : dot(aF.xyz, p == 1 ? vec3(a.xy, 0.0) : p == 2 ? vec3(b.xy, 0.0) : p == 3 ? vec3(a.zw, b.w) : vec3(b.zw, a.w)); return position + aD * dob;
}
vec3 put(vec3 q){ return vec3(dot(R0, vec4(q, 1.0)), dot(R1, vec4(q, 1.0)), dot(R2, vec4(q, 1.0))); }
/** Prendas que este personaje no lleva: 1 sin mochila, 2 sin casco, 4 con botas de esquí en vez de las blandas, 8 sin gafas, 16 con la braga subida, 32 con un disfraz que tapa el cuerpo de la chaqueta, 64 con uno que lo tapa todo. */
bool tapada(int z, float pieza, int id){ if (z > 1 && z != 10 && z != 9) return false; int k = int(texelFetch(uPal, ivec2(14, id), 0).g * 255.0 + 0.5); return (k & 64) == 64 || ((k & 32) == 32 && (z == 10 || (z == 0 && pieza < 0.5))); }
bool off(int z, int id){ if (z != 2 && z != 8 && z != 9 && z != 14 && z != 15 && z != 30 && (z < 4 || z > 6)) return false; int k = int(texelFetch(uPal, ivec2(14, id), 0).g * 255.0 + 0.5); return z == 8 ? (k & 1) == 1 : z == 4 || z == 15 ? (k & 2) == 2 : z == 5 || z == 6 ? (k & 8) == 8 : z == 9 ? (k & 16) == 16 : z == 30 ? (k & 16) == 0 : (k & 4) == 4; }
/* La cinta de las gafas a 75, 110, 145 y 180 grados del frente: su radio de origen y el que le toca en cada cabeza sin nada encima, en milímetros. */
const vec4 CINTA0 = vec4(106.0, 107.5, 123.0, 128.5), CINTA[10] = vec4[](vec4(86.0, 89.0, 99.0, 104.5), vec4(88.0, 94.0, 96.5, 96.5), vec4(75.0, 84.0, 93.5, 103.5), vec4(79.0, 76.0, 76.0, 78.0), vec4(77.0, 84.0, 97.5, 108.5), vec4(83.0, 92.0, 100.0, 108.0), vec4(81.0, 83.0, 101.5, 110.0), vec4(88.0, 90.0, 98.0, 98.0), vec4(84.0, 84.0, 90.0, 94.0), vec4(82.0, 80.0, 84.0, 87.0));
float tramo(vec4 v, float az){ float t = clamp((az - 1.309) * 1.637, 0.0, 2.999); int i = int(t); float f = t - float(i), a = v[max(i - 1, 0)], b = v[i], c = v[i + 1], d = v[min(i + 2, 3)]; return b + 0.5 * f * (c - a + f * (2.0 * a - 5.0 * b + 4.0 * c - d + f * (3.0 * (b - c) + d - a))); }
/** Qué lleva en la cabeza: 0 nada, 1 casco, 2 gorro. */
int toca(int id){ return int(texelFetch(uBones, ivec2(DAT_ + 5, id), 0).w + 0.5) & 3; }
/** Gafas subidas al casco: giran por delante y la cinta las sigue. */
vec3 gafas(vec3 q, int id){
  int t = toca(id); vec4 e = texelFetch(uBones, ivec2(DAT_ + 2, id), 0); float g = e.z, w = t == 1 ? 0.0 : smoothstep(0.088, 0.045, q.z), li = 1.0;
  if (t == 2) { q.x *= 1.0 - 0.060 * w; q.z = 0.003 + (q.z - 0.003) * (1.0 - 0.085 * w); }
  else if (t == 0) { vec2 h = q.xz - vec2(0.0, 0.003); float az = atan(abs(h.x), h.y); int p = int(e.w + 0.5); h *= mix(1.0, tramo(CINTA[p], az) / tramo(CINTA0, az), w); q = vec3(h.x, q.y + 0.007 * w * smoothstep(1.05, 1.66, az) * smoothstep(2.62, 1.92, az), h.y + 0.003); li = 1.0 - w; }
  if (g < 0.004) return q; float a = 0.62 * g * smoothstep(-0.13, 0.07, q.z), c = cos(a), s = sin(a); vec2 v = q.yz - vec2(1.690, -0.012); v = vec2(c * v.x + s * v.y, c * v.y - s * v.x);
  return vec3(q.x * (1.0 + 0.05 * g * li * smoothstep(0.0, 0.05, q.z)), vec2(1.690, -0.012) + v * (1.0 + 0.055 * li * sin(3.1416 * min(g, 1.0) * 0.5) * smoothstep(-0.02, 0.06, q.z)));
}
/** Lo que queda debajo de la cinta (pelo, puntas de las orejas) se aplasta contra la cabeza; m: metros por dentro de ella. */
vec3 prieta(vec3 q, int id, float m){
  if (q.y < 1.60 || q.y > 1.79 || (int(texelFetch(uPal, ivec2(14, id), 0).g * 255.0 + 0.5) & 8) == 8 || toca(id) != 0) return q;
  vec4 e = texelFetch(uBones, ivec2(DAT_ + 2, id), 0); vec2 h = q.xz - vec2(0.0, 0.003); float r = length(h), az = atan(abs(h.x), h.y), R = tramo(CINTA[int(e.w + 0.5)], az) * 0.001 - m; if (az < 0.9 || r < R || r > R + 0.036) return q;
  float y = 1.6705 + 0.010 * smoothstep(1.22, 2.62, az) + 0.007 * smoothstep(1.05, 1.66, az) * smoothstep(2.62, 1.92, az), a = 0.62 * e.z * smoothstep(-0.13, 0.07, q.z); y = 1.690 + cos(a) * (y - 1.690) + sin(a) * (h.y + 0.015);
  h *= mix(1.0, R / r, (1.0 - smoothstep(0.026, 0.060, abs(q.y - y))) * smoothstep(0.9, 1.1, az) * (1.0 - smoothstep(0.024, 0.036, r - R))); return vec3(h.x, q.y, h.y + 0.003);
}
`;

/** Alas del traje aéreo: celdas infladas entre costillas, paños de color, tomas de aire y bordes reforzados. */
const MEMBRANA = /* glsl */ `
vec3 grad(float f){ vec3 a = dFdx(vW), b = dFdy(vW), n = normalize(vN), p = cross(b, n), q = cross(n, a); float d = dot(a, p); return (dFdx(f) * p + dFdy(f) * q) * sign(d) / max(abs(d), 1e-9); }
void membrana(vec3 ac, float side, inout vec3 Wn){
  bool tail = vS.y > 1.5; float u = vS.x, v = tail ? vS.y - 2.0 : vS.y;
  // Coordenadas del ala abierta: x a lo ancho (de costilla a costilla), y de cabeza a pies.
  vec2 q = tail ? vec2((v - 0.5) * (0.35 + 0.65 * u), u) : vec2((1.0 - v) * u, v * u);
  float K = tail ? 5.0 : 6.0; vec3 gx = grad(q.x); float gl = max(length(gx), 0.3), f = fract(q.x * K + (tail ? 0.5 : 0.0)) - 0.5, d = (0.5 - abs(f)) / (K * gl), w = max(0.0035, px * 0.9), e = exp(-d * d / (w * w)) * 0.0035 / w;
  float open = tail ? 1.0 : smoothstep(0.0, 0.25, q.y);
  Wn += gx * f * 8.0 * K * 0.011 * open; Wn += gx / gl * sign(f) * e * 0.5;
  vec3 c0 = lin(pal(0).rgb), c4 = lin(pal(4).rgb), dk = c0 * 0.18 + 0.012; A = ac;
  float l = tail ? u + abs(q.x) * 0.55 : u, pu = fwidth(l);
  #define FR(a, b, x) (clamp(((x) - (a)) / pu + 0.5, 0.0, 1.0) * (1.0 - clamp(((x) - (b)) / pu + 0.5, 0.0, 1.0)))
  if (tail) { A = mix(A, c0, FR(0.46, 0.62, l)); A = mix(A, c4, FR(0.68, 0.72, l)); A = mix(A, c0, FR(0.78, 0.9, l)); }
  else {
    A = mix(A, c0, FR(0.74, 0.88, l)); A = mix(A, c4, FR(0.68, 0.71, l));
    float pv = fwidth(v), le = 1.0 - clamp((v - 0.13) / pv + 0.5, 0.0, 1.0); A = mix(A, c0, le); // refuerzo junto al brazo
    float sv = (v - 0.13) / max(pv, 0.012); AO *= 1.0 - 0.35 * exp(-sv * sv);
    if (side * vG.z > 0.0 && u > 0.18) { vec2 h = vec2(abs(f) - 0.26, abs(v - 0.2) - 0.03); float m = 1.0 - smoothstep(0.0, 0.05 + pv, max(h.x * 0.6, h.y)); A = mix(A, vec3(0.012), m); AO *= 1.0 - 0.5 * m; } // tomas de aire
  }
  float te = clamp((u - 0.955) / fwidth(u) + 0.5, 0.0, 1.0); A = mix(A, dk, te); float su = (u - 0.955) / max(fwidth(u), 0.006); AO *= 1.0 - 0.3 * exp(-su * su);
  A *= 1.0 - 0.38 * e; AO *= (1.0 - 0.3 * e) * (0.86 + 0.14 * smoothstep(0.0, 0.03, d));
}
`;

/** Tela: pliegues alargados (RG pendiente, B altura) y punto fino en A. */
function clothTexture() {
  const N = 256, H = new Float32Array(N * N), d = new Uint8Array(N * N * 4), T = Math.PI * 2;
  // Suma de ondas periódicas deformadas: basta para arrugas y no necesita más código de ruido.
  const n = (u, v) => Math.sin(T * (u * 2 + 0.31) + 1.7 * Math.sin(T * (v * 3 + 0.2))) * 0.5 + Math.sin(T * (v * 2 - u + 0.7) + 1.3 * Math.sin(T * (u * 3 + v))) * 0.5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, w = n(u, v), w2 = n(v + 0.37, u + 0.11);
    const a = Math.sin(T * (v * 7 + u * 1) + w * 2.6 + w2), b = Math.sin(T * (v * 5 - u * 3 + 0.3) + w2 * 2.9), c = Math.sin(T * (v * 13 + u * 2) + w * 3.4 - w2 * 1.5);
    const k1 = 0.5 + 0.5 * w2, k2 = 0.5 + 0.5 * n(u + 0.5, v + 0.2);
    H[y * N + x] = 0.55 * Math.pow(Math.abs(a), 0.75) * k1 + 0.42 * Math.pow(Math.abs(b), 0.8) * (1 - k1) + 0.2 * Math.pow(Math.abs(c), 0.8) * k2 + 0.12 * w;
  }
  const at = (x, y) => H[((y + N) % N) * N + ((x + N) % N)], e = (v) => Math.max(0, Math.min(255, 127.5 + v * 127.5));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    d[i] = e((at(x + 1, y) - at(x - 1, y)) * 4.2); d[i + 1] = e((at(x, y + 1) - at(x, y - 1)) * 4.2); d[i + 2] = Math.max(0, Math.min(255, (H[y * N + x] + 0.15) * 230));
    d[i + 3] = 127 + 90 * Math.sin((x * T) / 4) * Math.sin((y * T) / 4) + (((x * 73 + y * 151) % 17) - 8) * 3;
  }
  return tex(d, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 8 });
}
/** Rótulo de las velas. */
function logotipo() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  const draw = () => { g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#fff'; g.font = 'italic 800 292px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ALUD', 512, 142); for (const s of [0, 1]) for (let i = 0; i < 3; i++) { const x = s ? 770 + i * 74 : 84 + i * 74; g.beginPath(); g.moveTo(x + 42, 26); g.lineTo(x + 82, 26); g.lineTo(x + 40, 230); g.lineTo(x, 230); g.fill(); } t.needsUpdate = true; };
  draw(); document.fonts?.load('italic 800 40px "Barlow Condensed"').then(draw, () => {});
  return t;
}
/** Cifras para los dorsales, dibujadas una vez. */
function digits() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 80; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  const draw = () => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 80); g.fillStyle = '#fff'; g.font = '700 82px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) g.fillText(String(i), 25.6 + i * 51.2, 43); t.needsUpdate = true; };
  draw(); document.fonts?.load('700 82px "Barlow Condensed"').then(draw, () => {});
  return t;
}

// En primera persona brazos y manillar pasan pegados al ojo: a menos de medio metro la profundidad se comprime en vez de cortarse en el plano cercano.
/** Costuras y parches de la ropa. */
const COSIDO = /* glsl */ `
vec3 N0; // normal lisa de la prenda en reposo
/** Normal con pliegues a partir de lo que se inclina respecto a la lisa n; mismo marco que atlas() en tools/lib/ropa-horno.mjs. */
vec3 relieve(vec2 t, vec3 n){ vec2 d = t * 2.00787 - 1.00787; float a = -1.0 / max(1.0 + n.y, 0.02), c = n.x * n.z * a; return normalize(d.x * vec3(1.0 + n.x * n.x * a, -n.x, c) + d.y * vec3(c, -n.z, 1.0 + n.z * n.z * a) + sqrt(max(0.0, 1.0 - dot(d, d))) * n); }
const vec4 CARTA[5] = vec4[](vec4(8, 8, 752, 470), vec4(776, 8, 240, 494), vec4(776, 522, 240, 494), vec4(8, 494, 368, 522), vec4(392, 494, 368, 522)); // sitio de cada pieza en el atlas, como en tools/lib/ropa-horno.mjs
/** Costura: surco blando con la tela un poco fruncida a los lados. d = distancia con signo, g = hacia dónde crece, t = metros a lo largo. */
void cost(float d, vec3 g, float t, float k){
  if (k < 0.01 || abs(d) > 0.04) return; float w = max(0.0016, px * 0.8), e = exp(-d * d / (w * w)) * k * 0.0016 / w, fr = exp(-abs(d) / 0.010) * k * (1.0 - smoothstep(0.0012, 0.0040, px));
  G += g * (d / w) * e * 0.9 + cross(g, N0) * (sin(t * 410.0 + 2.6 * sin(t * 127.0)) + 0.8 * sin(t * 193.0 + 1.0)) * 0.11 * fr; A *= 1.0 - 0.17 * e; AO *= 1.0 - 0.16 * e;
}
/** Parche con canto (solapa, trabilla, bolsillo): tapa lo de debajo, levanta el borde y da sombra hacia abajo. */
void parche(vec2 p, vec2 h, float r, vec3 ex, vec3 ey, vec3 col, float k){
  vec2 q = abs(p) - h + r, s = sign(p); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; if (d > 0.03) return; vec2 g = q.x > 0.0 && q.y > 0.0 ? normalize(q) * s : q.x > q.y ? vec2(s.x, 0.0) : vec2(0.0, s.y); vec3 gd = ex * g.x + ey * g.y;
  float den = 1.0 - edge(0.0, d), w = max(0.0022, px), e = exp(-d * d / (w * w)) * 0.0022 / w; A = mix(A, col, den); AO *= 1.0 - k * 0.42 * exp(-max(d, 0.0) / 0.006) * (1.0 - den) * smoothstep(0.5, -1.0, p.y / h.y); G += gd * e * 0.55 * k - ey * den * 0.10 * k * smoothstep(0.2, -1.0, p.y / h.y); A *= 1.0 - 0.12 * e; cost(d + 0.005, gd, abs(g.x) > 0.5 ? p.y : p.x, 0.5);
}
/** Disfraz de peluche: pelo corto peinado a mechones, costuras de patrón y lo propio de cada bicho (c: 1 jirafa, 2 pingüino, 3 plátano, 4 dinosaurio, 5 muñeco de nieve). Devuelve cuánto es ojo de cristal. */
#define TRI(e, s) (texture(uNoiseT, b.zy * e + s) * w.x + texture(uNoiseT, b.xz * e + s) * w.y + texture(uNoiseT, b.xy * e + s) * w.z)
/** Motas repartidas por el cuerpo (bolas en una rejilla de lado 1): distancia al borde de la que toque y su número al azar. */
vec2 mota(vec3 p, float r0, float r1){ vec3 i = floor(p), h = hash32(i.xy + i.z * 37.0 + 5.0); return vec2(length(p - i - 0.38 - 0.24 * h) - mix(r0, r1, h.z * h.x), h.y); }
float peluche(int c, int z, vec3 b, float an){
  vec3 w = N0 * N0; w *= w; w /= w.x + w.y + w.z; float ce = 1.0 - smoothstep(0.0025, 0.0070, px), R = length(b.xz), ax = abs(b.x), cr = 0.0, f = ce > 0.0 ? (TRI(23.0, 0.11).g - 0.5) * ce : 0.0; vec4 m = TRI(2.6, 0.37);
  if (z == 11) {
    vec3 tg = normalize(vec3(b.z, 0.0, -b.x) + 1e-5); float atras = step(b.z, 0.03);
    if (c == 2) { // lomo azulado con el borde oscuro y mancha dorada a cada lado del cuello
      if (b.y < 1.54) { A = mix(A, vec3(0.062, 0.088, 0.140), smoothstep(1.15, 1.75, abs(an) + 0.5 * (m.r - 0.5))); cost(b.x, vec3(1, 0, 0), b.y, atras); }
      else { float d = length(vec2((b.z - 0.010) / 0.050, (b.y - 1.655) / 0.062)) + 0.35 * (m.r - 0.5); A = mix(A, mix(vec3(0.86, 0.66, 0.25), vec3(0.80, 0.33, 0.03), smoothstep(1.62, 1.69, b.y)), (1.0 - smoothstep(0.80, 1.0, d)) * step(0.05, ax)); cost(b.x, vec3(1, 0, 0), b.y, step(b.z, -0.03)); }
    } else if (c == 3) { // cinco aristas, puntas verdosas y pecas de maduro
      float k = an * 0.79577 + 0.5, d = (k - round(k)) * 1.25664 * R, e = exp(-abs(d) / 0.030); G += tg * sign(d) * e * 0.50 * smoothstep(0.0, 0.004, abs(d)); A = mix(A, A * vec3(0.86, 0.74, 0.42), exp(-d * d / 9e-5) * 0.8);
      A = mix(A, vec3(0.40, 0.44, 0.06), 0.55 * max(smoothstep(1.86, 2.00, b.y), smoothstep(0.98, 0.84, b.y))); vec2 t = mota(b * vec3(25.0, 15.0, 25.0), 0.05, 0.40); A = mix(A, vec3(0.13, 0.065, 0.018), (1.0 - smoothstep(-0.05, 0.03, t.x)) * step(0.52, t.y) * 0.80);
    } else if (c == 4) { vec2 t = mota(b * 15.0, 0.18, 0.42); A = mix(A, A * vec3(0.42, 0.55, 0.45), (1.0 - smoothstep(-0.04, 0.03, t.x)) * step(0.25, t.y)); cost(b.x, vec3(1, 0, 0), b.y, step(b.z, -0.05) * step(1.5, b.y)); }
    else if (c == 5) cost(b.x, vec3(1, 0, 0), b.y, atras);
  } else if (c == 2) {
    if (z == 13) { if (b.z > 0.12) cost(b.y - 1.7385 + 0.05 * (b.z - 0.12), vec3(0, 1, 0), b.x, 1.6); }
    else if (b.y > 1.7) { cr = 1.0 - edge(0.0135, length(vec2(ax - 0.0575, b.y - 1.803))); A = mix(A, vec3(0.006), cr); }
    else cost(length(vec2(b.x, (b.y - 1.16) * 0.70)) - 0.120, normalize(vec3(b.x, b.y - 1.16, 0.0) + 1e-4), an * 0.2, 0.6);
  } else if (c == 4 && z == 13) { cr = 1.0 - edge(0.0, length(vec2((ax - 0.074) * 1.9, b.y - 1.862)) - 0.0135); A = mix(A, vec3(0.006), cr); }
  A *= 0.90 + 0.22 * m.b + 0.30 * f * (1.0 - cr); AO *= 0.84 + 0.20 * m.g + 0.34 * f * (1.0 - cr); return cr;
}
/** Tirante izquierdo de la mochila sobre la chaqueta en reposo: punto y medio ancho. Hombrera acolchada hasta el pecho y, desde la hebilla, cincha que vuelve por debajo de la axila. */
const vec4 TIR[16] = vec4[](vec4(0.082, 1.395, -0.123, 0.026), vec4(0.098, 1.442, -0.103, 0.026), vec4(0.109, 1.464, -0.085, 0.026), vec4(0.114, 1.470, 0.000, 0.026), vec4(0.113, 1.452, 0.039, 0.026), vec4(0.113, 1.407, 0.085, 0.026), vec4(0.113, 1.346, 0.119, 0.026), vec4(0.115, 1.279, 0.131, 0.025), vec4(0.126, 1.216, 0.132, 0.017), vec4(0.149, 1.153, 0.121, 0.0085), vec4(0.184, 1.089, 0.084, 0.0085), vec4(0.205, 1.055, 0.000, 0.0085), vec4(0.197, 1.041, -0.051, 0.0085), vec4(0.165, 1.043, -0.101, 0.0085), vec4(0.110, 1.050, -0.134, 0.0085), vec4(0.035, 1.058, -0.150, 0.0085));
/** Tirantes y cinta del pecho. Aplastan la tela que pisan; devuelve cuánto es plástico (hebillas). */
float correajes(vec3 b, vec3 col){
  float sd = b.x < 0.0 ? -1.0 : 1.0, d = 9.0, w = 1.0, s = 0.0; vec3 p = vec3(abs(b.x), b.yz), v = vec3(0.0);
  for (int i = 0; i < 15; i++) { vec3 a = TIR[i].xyz, e = TIR[i + 1].xyz - a, q = p - a; float t = clamp(dot(q, e) / dot(e, e), 0.0, 1.0), h = mix(TIR[i].w, TIR[i + 1].w, t); q -= e * t; float l = length(q) - h; if (l < d) { d = l; w = h; s = float(i) + t; v = q; } }
  float pla = 0.0; vec3 g = normalize(v * vec3(sd, 1, 1) + 1e-6);
  if (d < 0.03) {
    float u = 1.0 + d / w, den = 1.0 - edge(0.0, d), al = s < 8.5 ? 1.0 : 0.0, c = length(v); AO *= 1.0 - 0.5 * exp(-max(d, 0.0) / 0.007) * (1.0 - den); A = mix(A, col, den); G = normalize(mix(G, N0, 0.75 * den)) + g * den * mix(0.25 * u, 0.95 * smoothstep(0.55, 1.0, u), al); AO *= 1.0 - 0.25 * den * smoothstep(0.7, 1.0, u);
    float ci = al * den * (1.0 - edge(0.0095, c)), ta = 1.0 - smoothstep(0.0015, 0.0035, abs(fract(b.y * 27.0) - 0.5) / 27.0); A *= 1.0 + 0.30 * ci - 0.35 * ci * ta; AO *= 1.0 - 0.3 * al * den * exp(-(c - 0.0095) * (c - 0.0095) / 4e-6); // cinta cosida a lo largo de la hombrera, con sus presillas
    pla = (1.0 - edge(0.0145, c)) * bar(8.25, 8.72, s); A = mix(A, vec3(0.016), pla); G += g * pla * smoothstep(0.009, 0.0145, c) * 0.8;
  }
  float q = b.y - 1.298 + 0.006 * (1.0 - p.x * p.x * 78.0), k = (1.0 - edge(0.0068, abs(q))) * (1.0 - edge(0.092, p.x)) * step(0.3, N0.z), he = (1.0 - edge(0.0095, abs(q))) * (1.0 - edge(0.017, p.x)) * step(0.3, N0.z);
  if (N0.z > 0.3 && p.x < 0.1) AO *= 1.0 - 0.4 * exp(-max(abs(q) - 0.0068, 0.0) / 0.005) * (1.0 - k);
  A = mix(A, col, k); G = normalize(mix(G, N0, 0.8 * max(k, he))); G += vec3(0, 1, 0) * sign(q) * smoothstep(0.004, 0.0068, abs(q)) * k * 0.5; A = mix(A, vec3(0.016), he); return max(pla, he);
}
vec3 rampa(float f){ vec3 a = dFdx(vW), b = dFdy(vW), n = normalize(vN), p = cross(b, n), q = cross(n, a); float d = dot(a, p); return (dFdx(f) * p + dFdy(f) * q) * sign(d) / max(abs(d), 1e-9); }
// Pendientes de un escalón (alto a, ancho w) y de un surco, ya filtradas al tamaño del píxel.
float canto(float d, float a, float w){ float v = max(w, px); d /= v; return a / v * 0.56 * exp(-d * d); }
float surco(float d, float a, float w){ float v = max(w, px * 0.9); a *= w / v; d /= v; return a / v * 2.0 * d * exp(-d * d); }
/** Guante de montaña. b: punto en los ejes de la mano (u hacia los dedos, e hacia el pulgar, n hacia la palma). vT: metros desde el nudillo, palma (1) o dorso (−1) y pulgar. */
void guante(vec3 b, vec3 ac, float dc, inout float rough, inout float spec, inout float sheen, inout vec3 Wn){
  float s = vT.w < -1.5 ? -1.0 : 1.0, t = vT.x, q = vT.y, pu = vT.z, u = b.x, cerca = 1.0 - smoothstep(1.6, 4.5, dc), man = 1.0 - edge(-0.006, u), du = 0.0, dt = 0.0, dq = 0.0; vec3 base = A, cuero = base * 0.55 + 0.008; rough = 0.82; spec = 0.045; sheen = 0.7;
  // Palma, yemas y pulgar por dentro, de cuero
  float bo = q - 0.10 - 0.50 * smoothstep(0.046, 0.016, u) + 0.55 * smoothstep(0.052, 0.066, t) * (1.0 - pu), lim = edge(0.0135, u), cu = clamp(bo / max(fwidth(q), 0.03) + 0.5, 0.0, 1.0) * lim; A = mix(A, cuero, cu); rough = mix(rough, 0.64, cu); spec = mix(spec, 0.085, cu); sheen *= 1.0 - cu;
  float e = exp(-bo * bo * 55.0) * lim; du += canto(u - 0.0135, 0.0006, 0.0014) * step(0.0, bo); A *= 1.0 - 0.34 * e; AO *= 1.0 - 0.22 * e; dq += 0.07 * bo * e; // costura entre dorso y palma
  // Refuerzo acolchado de los nudillos y tiras en cada falange
  float dor = smoothstep(0.05, -0.25, q) * (1.0 - man) * (1.0 - pu), nu = bar(0.071, 0.106, u) * dor, k1 = abs(t - 0.0245) - 0.0085, k2 = abs(t - 0.0490) - 0.0065, k = max(nu, max(1.0 - edge(0.0, k1), 1.0 - edge(0.0, k2)) * dor); A = mix(A, cuero * 0.80, k); rough = mix(rough, 0.60, k); spec = mix(spec, 0.10, k); sheen *= 1.0 - 0.8 * k;
  du += (canto(u - 0.071, 0.0012, 0.0016) - canto(u - 0.106, 0.0012, 0.0016)) * dor; dt += (sign(t - 0.0245) * -canto(k1, 0.0008, 0.0012) + sign(t - 0.0490) * -canto(k2, 0.0008, 0.0012)) * dor;
  // Pliegues en las articulaciones
  vec3 J = vec3(t - 0.0365, t - 0.0595, t - 0.006), G3 = exp(-J * J / vec3(1.1e-5, 0.9e-5, 1.6e-5)); float dn = 1.0 - man, jo = dot(G3, vec3(1.0, 0.9, 0.6)) * dn; dt += dn * (surco(J.x, 0.0011, 0.0026) + surco(J.y, 0.0010, 0.0024) + surco(J.z, 0.0009, 0.0034)); AO *= 1.0 - 0.20 * jo;
  // Arrugas de uso y grano
  vec4 ar = texture(uClothT, b.xy * 3.6 + vec2(s * 0.21, q * 0.04 + float(vI.y) * 0.17)); float gr = texture(uClothT, vec2(b.x + b.z, b.y - b.z) * 15.0).a - 0.5; A *= 0.92 + 0.14 * ar.b; AO *= 0.86 + 0.20 * ar.b; A *= 1.0 + 0.26 * gr * cerca * (1.0 - 0.7 * max(cu, k));
  // Manguito: tela de la prenda, vivo de color, correa de la muñeca y ribete elástico
  if (man > 0.0) {
    A = mix(A, base * 0.94, man); float vi = bar(-0.066, -0.059, u), el = 1.0 - edge(-0.0842, u); A = mix(A, ac * 0.9, vi * man); A = mix(A, vec3(0.022), el); rough = mix(rough, 0.9, el);
    du += man * (surco(u + 0.066, 0.0007, 0.0014) + surco(u + 0.059, 0.0007, 0.0014) + surco(u + 0.0842, 0.0010, 0.0018)); A *= 1.0 + el * 0.35 * sin(atan(b.z, b.y) * 110.0) * cerca;
  }
  float co = abs(u + 0.004) - 0.0095, cn = 1.0 - edge(0.0, co), pe = max(abs(b.y - 0.004) - 0.015, co + 0.0030), pl = (1.0 - edge(0.0, pe)) * step(b.z, 0.0); A = mix(A, vec3(0.020, 0.021, 0.024) * (1.0 + 0.4 * sin((b.y + b.z) * 1300.0) * cerca), cn); A = mix(A, ac * 0.95, pl); rough = mix(rough, 0.85, cn); spec = mix(spec, 0.05, cn);
  du -= sign(u + 0.004) * canto(co, 0.0013, 0.0014); AO *= 1.0 - 0.30 * exp(-max(co, 0.0) / 0.004) * (1.0 - cn);
  vec3 gu = rampa(u), ge = rampa(b.y); gu /= max(1.0, length(gu)); ge /= max(1.0, length(ge)); vec2 sl = (ar.rg * 2.0 - 1.0) * mix(0.34, 0.20, max(cu, man)) * (1.0 - 0.6 * cn);
  Wn -= gu * clamp(du + sl.x, -1.2, 1.2) + ge * sl.y; if (abs(dt) > 0.001) { vec3 gt = rampa(t); Wn -= gt / max(1.0, length(gt)) * clamp(dt, -1.2, 1.2); } if (abs(dq) > 0.001) { vec3 gq = rampa(q); Wn -= gq * dq / max(1.0, length(gq) * 0.02); }
}
/** Estampados que van por toda la tela: 2 camuflaje, 3 manchas, 5 damero, 6 cebra. */
void estampa(int pt, vec3 b, vec3 ac){
  float an = atan(b.x, b.z), ax = abs(b.x);
  if (pt == 2) { float k = texture(uNoiseT, b.xy * 1.1 + 0.3).g * 0.6 + texture(uNoiseT, b.zy * 1.7).g * 0.4; A = mix(A, ac, smoothstep(0.515, 0.525, k)); A *= mix(1.0, 0.35, smoothstep(0.40, 0.39, k)); }
  else if (pt == 3) A = mix(A, ac, smoothstep(0.10, 0.13, vor(vec2(an * 1.7 + b.x * 5.0, b.y * 7.5)).x));
  else if (pt == 5) { vec2 q = vec2(an * 0.17 + b.x, b.y) * 11.0, f = abs(fract(q * 0.5) - 0.5) * 2.0, k = clamp((f - 0.5) / max(px * 11.0, 0.02) + 0.5, 0.0, 1.0); A = mix(A, ac, k.x + k.y - 2.0 * k.x * k.y); }
  else if (pt == 6) { float f = abs(fract((b.y + ax * 0.35 + 0.02 * sin(an * 5.0 + b.y * 31.0)) * 7.5) - 0.5) * 2.0; A = mix(A, ac, clamp((f - 0.5) / max(px * 15.0, 0.03) + 0.5, 0.0, 1.0)); }
}
/** Plumas: tubos inflados entre costuras, con la tela fruncida en cada una. e = hacia dónde se suceden los tubos; metros a lo largo y alrededor. */
void pluma(vec3 e, float lar, float alr){
  float q = lar * 15.5, s = fract(q) - 0.5, d = (0.5 - abs(s)) / 15.5, fru = exp(-d / 0.010) * (1.0 - smoothstep(0.0015, 0.005, px));
  G += e * (s * 1.15 + sign(s) * 0.45 * exp(-d / 0.006)) + cross(e, N0) * (sin(alr * 330.0 + 2.4 * sin(alr * 91.0 + floor(q) * 2.1)) + 0.7 * sin(alr * 143.0 + floor(q) * 4.7)) * 0.26 * fru; AO *= 0.62 + 0.38 * smoothstep(0.0, 0.014, d);
}`;

/** Trama de puntos para transparentar sin ordenar, y la silueta de luz del fantasma: azul por dentro, para que se vea sobre la nieve, y encendida en el contorno. */
const SILUETA = /* glsl */ `
float trama(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
/** Opacidad que se escribe: a los que están pegados a la cámara y al fantasma se los mezcla de verdad con lo de detrás (MEZCLA). A lo demás, con varias muestras por píxel la reparte la gráfica entre ellas y la trama solo suaviza los escalones; sin ellas, el punto se pinta o no. */
float opaco(float a){
#ifdef MEZCLA
  if (a < 0.02) discard; return a;
#elif HQ
  a = clamp(a + (trama() - 0.5) * (HQ > 1 ? 0.25 : 0.5), 0.0, 1.0); if (a < 0.02) discard; return a;
#else
  if (trama() > a) discard; return 1.0;
#endif
}
/** Lo que se ve de quien roza la cámara: f va de 1, entero, a 1.48, nada. Toda la figura por igual, para que un brazo que ya no se ve no recorte al resto. */
float roza(float f){ return f > 1.001 ? opaco(clamp(1.0 - (f - 1.0) / 0.48, 0.0, 1.0)) : 1.0; }
void luz(float w){
  float d = distance(vW, uCam), f = pow(1.0 - abs(dot(normalize(vN), normalize(uCam - vW))), 1.5), a = opaco((w - 2.0) * smoothstep(1.0, 4.0, d) * (0.52 + 0.48 * f));
  outColor = finish(applyFog(mix(vec3(0.015, 0.15, 0.80), vec3(0.25, 0.85, 1.40), f) * 1.15 / uExposure, vW), a);
}`;

/** Estado con que se dibuja lo que se transparenta: después del cielo y de los cables, antes que el polvo; escribe profundidad para no enseñar sus propias capas de detrás. */
const TRASLUZ = { transparent: true, depthWrite: true }, ORDEN = 915;
/** Antes de mezclarlo se escribe solo su profundidad: así se ve nada más la superficie de fuera, y no el forro del casco ni la cabeza dentro del disfraz. */
const previa = (m, lisa) => gemelo(m, {}, { ...TRASLUZ, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 1, fragmentShader: lisa.fragmentShader });

export class Skins {
  constructor(max = 56) {
    this.max = max; this.group = new THREE.Group(); this.parts = new Map(); this.todas = [];
    this.bones = new Float32Array(W * max * 4); this.pal = new Uint8Array(16 * max * 4);
    const T = (d, w, type) => { const t = new THREE.DataTexture(d, w, max, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
    this.tB = T(this.bones, W, THREE.FloatType); this.tP = T(this.pal, 16, THREE.UnsignedByteType);
    const uniforms = { uBones: { value: this.tB }, uPal: { value: this.tP }, uClothT: { value: clothTexture() }, uNumT: { value: digits() }, uRopaT: { value: ROPA.atlas } }; this.uni = uniforms; this.peludo = { value: 0 };
    const make = (membrane) => mat({
      uniforms, side: membrane ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: true,
      vs: SKIN_VS + /* glsl */ `
      out vec3 vW, vN, vB, vG, vTx, vTy; out vec4 vX, vT; out vec2 vO, vS; flat out ivec2 vI;
      void main(){
        int id = int(aId + 0.5), z = ${membrane ? '10' : 'int(aZ.x + 0.5)'};
        if (off(z, id)${membrane ? '' : ' || tapada(z, aT.z + aT.w, id)'}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 q = ${membrane ? 'position' : 'forma(id)'};
        ${membrane ? 'q.z += sin(uTime * 31.0 + q.y * 21.0 + q.x * 17.0) * 0.008 * smoothstep(0.16, 0.3, abs(q.x) + 0.1);' : `float vi = texelFetch(uBones, ivec2(${DAT}, id), 0).z;
        if (z <= 1 && vi > 0.01) { // el viento infla y sacude lo que va suelto: mangas, faldón y perneras, sobre todo por detrás
          float f = dot(q, vec3(11.0, 27.0, 15.0)) + float(id) * 2.3, fl = z == 1 ? smoothstep(0.80, 0.35, q.y) : max(smoothstep(0.23, 0.32, abs(q.x)), smoothstep(1.02, 0.86, q.y));
          q += normal * (0.35 + sin(uTime * 37.0 + f) * 0.62 + sin(uTime * 59.0 - f * 1.7) * 0.38) * vi * 0.0105 * fl * (0.62 - 0.45 * normal.z);
        }`}
        ${membrane ? '' : 'if (z == 5 || z == 6) q = gafas(q, id);'}
        vec3 nr = ${membrane ? 'normal' : 'aT.w > 1.5 ? normalize(normal + aF.xyz * dob) : normal'};
        skin(id); vW = put(q); vN = vec3(dot(R0.xyz, nr), dot(R1.xyz, nr), dot(R2.xyz, nr));
        vTx = vec3(R0.x, R1.x, R2.x); vTy = vec3(R0.y, R1.y, R2.y); vB = ${membrane ? 'position' : 'aT.w > 0.5 && aT.w < 1.5 ? position : aB'}; vT = ${membrane ? 'vec4(0.0)' : 'vec4(aT.xy, aT.w > 1.5 ? aF.w : dob, aT.w > 1.5 ? -1.0 - aT.z : aT.w > 0.5 ? 0.0 : 1.0 + aT.z)'}; vG = nr; vI = ivec2(z == 30 ? 9 : z, id); vO = vec2(${membrane ? '0.92' : '(int(texelFetch(uPal, ivec2(14, id), 0).g * 255.0 + 0.5) & 1) == 1 ? aZ.z : aZ.y'}, bend); vS = aZ.xy;
        vX = texelFetch(uBones, ivec2(${DAT}, id), 0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); ${CERCA}
      }`,
      fs: LIT + /* glsl */ `
      uniform sampler2D uPal, uClothT, uNumT, uRopaT;
      in vec3 vW, vN, vB, vG, vTx, vTy; in vec4 vX, vT; in vec2 vO, vS; flat in ivec2 vI;
      ${SILUETA}
      vec4 pal(int z){ return texelFetch(uPal, ivec2(z, vI.y), 0); }
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      float px; // tamaño de un píxel en metros
      float edge(float e, float x){ return clamp((x - e) / max(px, 0.0015) + 0.5, 0.0, 1.0); } // escalón suavizado
      float bar(float a, float b, float x){ return edge(a, x) * (1.0 - edge(b, x)); }
      vec4 vor(vec2 p){ vec2 c = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), r = o + 0.15 + 0.7 * hash32(c + o).xy - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec4(sqrt(b) - sqrt(a)); }
      vec3 G, A; float AO; // normal en reposo, color y oclusión que van retocando los detalles
      /** Costura: hendidura fina con su sombra. d = distancia con signo, dir = hacia dónde crece. */
      void seam(float d, vec3 dir, float w, float k){ float q = max(w, px * 0.9), e = exp(-d * d / (q * q)) * k * w / q; G += dir * (d / q) * e * 1.5; A *= 1.0 - 0.42 * e; AO *= 1.0 - 0.35 * e; }
      ${COSIDO}${PEINADO}${membrane ? MEMBRANA : ''}
      void main(){
        ${membrane ? 'const int z = 10;' : 'int z = vI.x;'} float dc = distance(vW, uCam); vec3 Wn = vec3(0.0);
        if (vX.w > 1.5) { luz(vX.w); return; } float al = roza(vX.w);
        vec4 pc = pal(z > 13 ? 2 : z), pr = pal(15), pf = pal(14); vec3 b = vB, ac = lin(pal(10).rgb); A = lin(pc.rgb); G = normalize(vG); AO = vO.x; px = fwidth(b.x) + fwidth(b.y) + fwidth(b.z); px *= 0.5;
        vec3 g0 = G;
        ${membrane ? 'float side = gl_FrontFacing ? 1.0 : -1.0;' : 'const float side = 1.0;'}
        int pt = int(pr.r * 255.0 + 0.5), num = int(pf.r * 255.0 + 0.5), fl = int(pf.g * 255.0 + 0.5);
        float rough = 0.95, spec = 0.035, sheen = 1.0, ax = abs(b.x), sd = b.x < 0.0 ? -1.0 : 1.0, an = atan(b.x, b.z);
        vec3 lente = vec3(0.0); float le = 0.0;
        bool cloth = z <= 1 || z == 8 || z == 9 || z == 10; float wr = cloth ? 0.16 : 0.04; bool ropa = vT.w > 0.5, forro = ropa && vT.x < -0.5; int pz = int(vT.w + 0.5) - 1; vec2 cu = vec2(0.0); // pieza de la ropa simulada y sitio en ella: x alrededor, y a lo largo
        N0 = g0; if (ropa && !forro) { vec4 t = mix(texture(uRopaT, vec2(vT.x, vT.y * 0.5)), texture(uRopaT, vec2(vT.x, vT.y * 0.5 + 0.5)), clamp(vT.z, 0.0, 1.0)); G = relieve(t.xy, g0); AO *= t.z; cu = (vT.xy * 1024.0 - CARTA[pz].xy) / CARTA[pz].zw; }
        if (cloth && !ropa) {
          // Pliegues: proyección frontal y lateral en la postura de reposo, girada a lo largo de las mangas.
          float th = z == 0 ? 0.85 * smoothstep(0.17, 0.25, ax) : 0.0, cs = cos(th), sn = sin(th) * sd;
          vec2 q = b.xy - vec2(sd * 0.19, 1.42); vec3 al = vec3(-sn, cs, 0.0), cr = vec3(cs, sn, 0.0);
          float u = dot(q, cr.xy), v = dot(q, al.xy), S = z == 9 ? 4.2 : 1.9, wz = g0.z * g0.z, wx = max(1.0 - wz, 0.02); wz /= wz + wx; wx = 1.0 - wz;
          vec2 o = vec2(float(vI.y) * 0.37, float(vI.y) * 0.61);
          vec4 t1 = texture(uClothT, vec2(u, v) * S + o), t2 = texture(uClothT, vec2(b.z + 0.31, v) * S + o.yx);
          vec2 s1 = t1.rg * 2.0 - 1.0, s2 = t2.rg * 2.0 - 1.0;
          vec3 gr = wz * (cr * s1.x + al * s1.y) + wx * (vec3(0.0, 0.0, s2.x) + al * s2.y);
          float cv = t1.b * wz + t2.b * wx, k = z == 1 ? 0.62 : z == 0 ? 0.52 : 0.38; k = (k + 1.5 * vO.y) * (pr.g > 0.5 && z == 0 ? 0.5 : 1.0) * (1.0 + vX.z * (0.25 + 0.6 * sin(uTime * 37.0 + v * 34.0 + u * 13.0)) * (0.7 - 0.3 * g0.z));
          G -= (gr - g0 * dot(gr, g0)) * k * 0.55; AO *= mix(1.0, 0.62 + 0.72 * cv, min(1.0, k)); A *= 0.93 + 0.14 * cv;
          // Tejido de cerca
          float fine = 1.0 - smoothstep(1.4, 3.6, dc); if (fine > 0.0) { float w = texture(uClothT, vec2(u + b.z, v) * 9.0).a - 0.5; A *= 1.0 + 0.16 * w * fine; }
        }
        ${membrane ? 'membrana(ac, side, Wn);' : ''}
        if (forro) { A = A * 0.10 + 0.008; sheen = 0.3; }
        else if (z == 0) {
          rough = 0.86; spec = 0.016; sheen = 0.7;
          float t = (ax - 0.19) * 0.75 + (1.42 - b.y) * 0.66; bool mga = ropa ? pz > 0 : ax > 0.215; vec3 em = vec3(sd * 0.75, -0.66, 0.0);
          if (pt == 0) { float y0 = 1.335 + 0.10 * smoothstep(0.0, 0.2, ax), k = ropa ? 1.0 - float(mga) : 1.0 - edge(0.30, ax); A = mix(A, ac, edge(y0, b.y) * k); cost(b.y - y0, vec3(0, 1, 0), b.x, k); } // canesú: acaba en la costura de la sisa
          else if (pt == 1) { float s = b.y + b.x * 0.5; vec3 c2 = lin(pal(4).rgb), c3 = lin(pal(8).rgb); A = mix(A, ac, bar(1.20, 1.262, s)); A = mix(A, c2, bar(1.262, 1.312, s)); A = mix(A, c3, bar(1.312, 1.35, s)); }
          else if (pt == 4) A = mix(ac, A, smoothstep(0.92, 1.38, b.y + ax * 0.3));
          else estampa(pt, b, ac);
          vec3 tela = A; float lar = ropa ? (mga ? cu.y * 0.55 : b.y) : mga ? t : b.y, alr = ropa ? cu.x * (mga ? 0.42 : 1.18) : an * 0.2; // metros a lo largo y alrededor
          if (pr.g > 0.5) { pluma(mga ? em : vec3(0, 1, 0), lar, alr); spec = 0.060; rough = 0.56; sheen = 0.5;
          } else if (!mga) { // costados, hombros y canesú de la espalda
            cost(ropa ? (min(cu.x, 1.0 - cu.x) < 0.2 ? min(cu.x, 1.0 - cu.x) : cu.x - 0.5) * 1.18 : b.z + 0.012, vec3(0, 0, 1), b.y, step(b.y, 1.28)); if (g0.z < 0.0) cost(b.y - 1.325 + ax * 0.10, vec3(0, 1, 0), b.x, 1.0);
          }
          if (ropa && mga) { // manga: sisa, codo articulado y trabilla del puño
            cost(cu.y * 0.55 - 0.003, em, alr, 1.0); float co = abs(cu.x - 0.25); if (pr.g < 0.5) { cost(cu.y * 0.55 - 0.255 - co * 0.22, em, alr, smoothstep(0.17, 0.13, co)); cost(cu.y * 0.55 - 0.330 + co * 0.22, em, alr, smoothstep(0.17, 0.13, co)); }
            parche(vec2((cu.x - 0.60) * 0.36, (cu.y - 0.835) * 0.55), vec2(0.052, 0.0135), 0.005, normalize(cross(em, g0)), -em, tela * 0.30 + 0.006, 1.0);
          } else if (ropa) {
            bool del = cu.x < 0.5; float s = (del ? cu.x - 0.25 : 0.75 - cu.x) * 1.18, as = abs(s); vec3 ex = vec3(sd, 0, 0), ey = vec3(0, 1, 0);
            cost((cu.y * 160.0 - 5.0) * 0.0054, ey, s, 1.0); cost((cu.y - 0.876) * 0.8, ey, s, 1.0); // canal del cordón y pie del cuello
            if (del) { // cremallera, bolsillos de mano con solapa y bolsillo del pecho
              cost(as - 0.0125, ex, b.y, 1.0); float k = 1.0 - edge(0.0032, as); vec3 cz = pt == 0 || pt == 9 ? tela * 0.22 + 0.006 : ac * 0.6; A = mix(A, cz, 1.0 - edge(0.0065, as)); A = mix(A, cz * 0.5 + 0.004, k * (0.6 + 0.4 * step(0.5, fract(b.y * 330.0)) * (1.0 - smoothstep(0.0006, 0.0014, px)))); AO *= 1.0 - 0.25 * k; spec = mix(spec, 0.22, k); rough = mix(rough, 0.45, k);
              float ti = max(abs(s - 0.004) - 0.0032, abs(cu.y - 0.955) - 0.018); A = mix(A, vec3(0.42, 0.43, 0.45), 1.0 - edge(0.0, ti)); // tirador
              vec2 p = vec2(as - 0.150, b.y - 0.985); p = vec2(p.x * 0.956 + p.y * 0.292, p.y * 0.956 - p.x * 0.292); parche(p, vec2(0.074, 0.026), 0.007, normalize(vec3(sd * 0.956, 0.292, 0.0)), normalize(vec3(-sd * 0.292, 0.956, 0.0)), A, 1.0);
              if (num == 0 && s > 0.0) { float q = abs(s - 0.098); cost(q - 0.006, ex * sign(s - 0.098), b.y, bar(1.165, 1.305, b.y)); A = mix(A, cz * 0.7, (1.0 - edge(0.0025, q)) * bar(1.17, 1.30, b.y)); }
            }
          } else if (g0.z > 0.2 && ax < 0.012) { A = mix(A, tela * 0.25, 1.0 - edge(0.004, ax)); cost(ax - 0.010, vec3(sd, 0, 0), b.y, 1.0); }
          // Dorsal de carrera: número delante y detrás
          if (num > 0 && !mga) {
            float fr = g0.z > 0.0 ? 1.0 : -1.0, w = (1.0 - edge(0.128, ax)) * bar(1.095, 1.345, b.y) * smoothstep(0.12, 0.3, abs(g0.z));
            if (w > 0.0) {
              vec3 bib = mix(vec3(0.80), lin(vec3(1.0, 0.80, 0.0)), edge(1.302, b.y)); bib = mix(bib, vec3(0.02, 0.03, 0.07), bar(1.294, 1.302, b.y));
              int n = num; int c = n > 99 ? 3 : n > 9 ? 2 : 1; float u = b.x * fr / (c == 3 ? 0.072 : 0.09), v = (b.y - 1.112) / 0.17; float uu = u + float(c) * 0.5; int i = int(floor(uu));
              if (i >= 0 && i < c && v > 0.0 && v < 1.0) { int dv = c - 1 - i; int dg = dv == 2 ? n / 100 : dv == 1 ? (n / 10) % 10 : n % 10; float m = textureGrad(uNumT, vec2((float(dg) + 0.1 + 0.8 * fract(uu)) / 10.0, v), vec2(px * 0.9, 0.0), vec2(0.0, px * 5.0)).r; bib = mix(bib, vec3(0.02, 0.03, 0.07), smoothstep(0.35, 0.65, m)); }
              A = mix(A, bib, w); spec *= 1.0 - 0.5 * w; cost(ax - 0.128, vec3(sd, 0, 0), b.y, step(1.095, b.y) * step(b.y, 1.345));
            }
          }
          if ((fl & 1) == 0 && !mga) { // mochila: sombra de contacto alrededor de su silueta, y tirantes
            if (N0.z < 0.0) { vec2 q = abs(b.xy - vec2(0.0, 1.204)) - vec2(0.060, 0.158); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.068; AO *= 1.0 - 0.55 * exp(-max(d, 0.0) / 0.026) * smoothstep(0.0, -0.5, N0.z); }
            if (b.y > 0.98) { float p = correajes(b, lin(pal(8).rgb) * 0.8 + 0.003); rough = mix(rough, 0.4, p); spec = mix(spec, 0.25, p); }
          }
        } else if (z == 1) {
          rough = 0.88; spec = 0.014; sheen = 0.7; float lat = ropa ? abs(cu.x - 0.5) * 0.62 : (1.0 - smoothstep(0.72, 0.8, g0.x * sd)) * 0.1; vec3 ey = vec3(0, 1, 0), tela = A;
          if (pt == 1) A = mix(A, ac, (1.0 - edge(0.030, lat)) * bar(0.10, 0.92, b.y));
          else if (pt == 2) { float k = texture(uNoiseT, b.xy * 1.1 + 0.3).g * 0.6 + texture(uNoiseT, b.zy * 1.7).g * 0.4; A = mix(A, ac * 0.7, smoothstep(0.52, 0.53, k)); }
          else if (pt == 3) A = mix(A, ac, smoothstep(0.10, 0.13, vor(vec2(b.x * 9.0 + b.z * 6.0, b.y * 7.5)).x));
          else if (pt == 6) { float f = abs(fract((b.y + 0.02 * sin(b.x * 40.0 + b.z * 30.0)) * 7.5) - 0.5) * 2.0; A = mix(A, ac, clamp((f - 0.5) / max(px * 15.0, 0.03) + 0.5, 0.0, 1.0)); }
          if (ropa) {
            float al = b.y, in1 = min(cu.x, 1.0 - cu.x) * 0.62, f = (cu.x - 0.75) * 0.62, zi = (cu.x - 0.5) * 0.62 - 0.018; // distancias a la entrepierna, al frente y a la cremallera de ventilación
            cost((cu.x - 0.5) * 0.62, vec3(0, 0, 1), al, 1.0); cost(in1 - 0.001, vec3(0, 0, 1), al, 1.0);
            float vz = bar(0.44, 0.84, al); cost(abs(zi) - 0.0075, vec3(0, 0, sign(zi)), al, vz); A = mix(A, (pt == 0 ? ac * 0.75 : tela * 0.25) + 0.004, (1.0 - edge(0.0028, abs(zi))) * vz);
            cost(al - 0.585 + abs(f) * 0.30, ey, f, smoothstep(0.115, 0.085, abs(f))); cost(al - 0.425 - abs(f) * 0.30, ey, f, smoothstep(0.115, 0.085, abs(f))); // rodilla articulada
            vec2 p = vec2((cu.x - 0.44) * 0.62, al - 0.665); parche(p, vec2(0.066, 0.082), 0.010, vec3(0, 0, 1), ey, A, 0.7); parche(p - vec2(0.0, 0.066), vec2(0.070, 0.026), 0.007, vec3(0, 0, 1), ey, A, 1.0); // bolsillo de fuelle con su solapa
            float re = al - 0.245 + 9.0 * in1 * in1, pa = 1.0 - edge(0.0, re); cost(re, ey, in1, 1.0); A = mix(A, A * 0.42 + 0.004, pa); rough = mix(rough, 0.85, pa); // refuerzo del bajo
            cost((1.0 - cu.y) * 0.9 - 0.026, ey, cu.x * 0.6, 1.0);
          }
        } else if (z == 10) { // capucha: forro a la vista en el cuenco, ribete, paño central y trabilla de ajuste
          rough = 0.86; spec = 0.016; sheen = 0.7; vec2 c = vec2((vT.x - 0.5) * 0.75, (vT.y - 0.5) * 0.34); vec3 cx = normalize(vec3(-b.z - 0.012, 0.0, b.x)), cy = cross(g0, cx); // metros desde la nuca y desde el ribete
          A = pt == 0 ? ac : lin(pal(0).rgb); estampa(pt, b, ac); vec3 tela = A;
          if (c.y < 0.0) { A = lin(pal(0).rgb) * 0.28 + 0.008; sheen = 0.5; } else if (pr.g > 0.5) { pluma(cy, c.y, c.x); spec = 0.060; rough = 0.56; sheen = 0.5; } else cost(abs(c.x) - 0.050, cx * sign(c.x), c.y, step(0.018, c.y));
          cost(abs(c.y) - 0.018, cy * sign(c.y), c.x, 1.0); parche(vec2(c.x, 0.044 - c.y), vec2(0.0085, 0.016), 0.003, cx, -cy, tela * 0.45 + 0.004, 1.0);
        } else if (z == 9) { // braga: punto elástico con dobladillo
          float k = 1.0 - smoothstep(0.0008, 0.0022, px), s = sin(an * 230.0); sheen = 1.2; G += normalize(cross(vec3(0, 1, 0), g0)) * s * 0.22 * k; A *= 0.95 + 0.07 * s * k; if (vT.y > 0.5) cost((vT.y - 0.86) * 0.12, vec3(0, 1, 0), an * 0.08, 1.0);
        } else if (z == 2) { // bota de invierno: nobuk, puntera y talón reforzados, banda de goma y cordones cruzados
          rough = 0.72; spec = 0.06; sheen = 0.25; float xl = ax - 0.149, su = 0.012 * smoothstep(0.085, 0.178, b.z), y = b.y - su, gr = texture(uClothT, vec2(b.x + b.z, b.y - b.z) * 11.0).a - 0.5; vec4 ar = texture(uClothT, vec2(b.z, b.y + xl * 0.5) * 4.6 + float(vI.y) * 0.13); A *= 0.90 + 0.16 * ar.b; A *= 1.0 + 0.30 * gr * (1.0 - smoothstep(1.4, 3.6, dc)); G -= vec3(0.0, ar.g * 2.0 - 1.0, ar.r * 2.0 - 1.0) * 0.16 * (0.4 + 0.6 * exp(-pow((b.z - 0.070) / 0.03, 2.0)));
          vec3 osc = A * 0.62 + 0.004; float pu = b.z - 0.116 - 0.40 * (y - 0.05) + 7.0 * xl * xl, ta = -0.040 - 0.55 * max(0.0, y - 0.06) - b.z; A = mix(A, osc, max(edge(0.0, pu), edge(0.0, ta) * step(y, 0.12))); cost(pu, vec3(0, -0.35, 0.93), xl, 1.0); cost(pu + 0.0035, vec3(0, -0.35, 0.93), xl, 0.7); cost(ta, vec3(0, -0.4, -0.9), y, step(y, 0.12)); cost(y - 0.055 - 0.10 * abs(b.z), vec3(0, 1, 0), b.z, bar(-0.035, 0.085, b.z) * step(0.030, abs(xl)));
          float v = ((0.092 - b.z) + (y - 0.078)) * 0.707, em = smoothstep(-0.004, 0.0, v) * step(0.15, g0.z + g0.y); // v: metros empeine arriba desde el primer ojal
          if (em > 0.0) { float w = 0.0235 + 0.03 * max(v, 0.0) * 0.2, le = (1.0 - edge(w - 0.004, abs(xl))) * em; A = mix(A, osc * 0.8, le); cost(abs(xl) - w, vec3(sign(b.x * (ax - 0.149)), 0, 0), v, em);
            float c = v / 0.0165, q = abs(fract(c) - 0.5) * 2.0, l1 = abs(abs(xl) - w * 0.86 * q) * 0.80, l = min(l1, abs(fract(c + 0.5) - 0.5) * 0.0165 + step(w * 0.8, abs(xl)) * 0.01), k = (1.0 - edge(0.0021, l1)) * em * step(abs(xl), w); A = mix(A, mix(ac, vec3(0.45), 0.35) * (0.8 + 0.3 * sin((xl + v) * 2600.0) * step(px, 0.0008)), k); AO *= 1.0 - 0.45 * exp(-l1 * l1 / 1.6e-5) * (1.0 - k) * em * step(abs(xl), w); G += vec3(0, 0.7, 0.7) * k * 0.15;
            float oj = length(vec2(abs(xl) - w * 0.93, (fract(c + 0.5) - 0.5) * 0.0165)); float o = (1.0 - edge(0.0026, oj)) * em; A = mix(A, vec3(0.30, 0.30, 0.31), o); rough = mix(rough, 0.35, o); spec = mix(spec, 0.5, o); }
          float ba = 1.0 - edge(0.0435, y); A = mix(A, vec3(0.020, 0.021, 0.022), ba); rough = mix(rough, 0.80, ba); cost(y - 0.0435, vec3(0, 1, 0), b.z, 1.0);
        } else if (z >= 16) { // bota de esquí: plástico en dos tonos, ganchos de metal y suela
          sheen = 0.0; rough = 0.34; spec = 0.26; float xl = ax - 0.15; if (distance(ac, A) < 0.10) ac = lin(pal(0).rgb);
          if (z == 16) {
            float so = xl * 0.9 + 0.006 + 0.10 * (b.z - 0.09), ar = step(0.35, g0.y + 0.4 * g0.z) * bar(-0.010, 0.150, b.z); A = mix(A, ac, bar(0.0365, 0.0405, b.y)); A = mix(vec3(0.020), A, edge(0.0305, b.y)); seam(b.y - 0.0325, vec3(0, 1, 0), 0.0022, 1.0);
            seam(so, vec3(sd, 0, 0), 0.0026, ar); A = mix(A, A * 0.72, (1.0 - edge(0.0, abs(xl) - 0.030)) * ar * 0.6); // solapa del casco sobre el empeine
            float ne = abs(b.y - 0.066 + 0.12 * (b.z - 0.02)) - 0.0035; seam(ne, vec3(0, sign(b.y - 0.066), 0), 0.0024, bar(-0.09, 0.055, b.z) * step(0.5, abs(g0.x))); }
          else if (z == 17) { A = ac; float sc = length(vec2(b.y - 0.146, b.z + 0.014)); seam(sc - 0.012, vec3(0, 1, 0), 0.0022, step(0.6, abs(g0.x))); float m = (1.0 - edge(0.0095, sc)) * step(0.6, abs(g0.x)); A = mix(A, vec3(0.35), m); spec = mix(spec, 0.5, m); }
          else if (z == 18) { A = vec3(0.40, 0.41, 0.43); rough = 0.28; spec = 0.60; }
          else { A = vec3(0.022); rough = 0.8; spec = 0.06; }
        } else if (z == 14) { // suela de goma, con el canto un poco más claro
          A = mix(vec3(0.018, 0.018, 0.019), vec3(0.055, 0.055, 0.058), bar(0.023, 0.036, b.y - 0.012 * smoothstep(0.085, 0.178, b.z))); rough = 0.82; spec = 0.05; sheen = 0.0; }
        else if (z == 3) guante(b, ac, dc, rough, spec, sheen, Wn);
        else if (z == 15) { // correa del casco: cincha trenzada y hebilla de plástico
          rough = 0.85; spec = 0.05; sheen = 0.5; float hb = step(0.0050, dot(g0, g0) - 1.0 + step(0.012, abs(b.x - 0.0565)) * 0.0); A = vec3(0.022, 0.023, 0.026) * (0.8 + 0.4 * sin((b.y + b.z) * 2400.0) * (1.0 - smoothstep(0.0004, 0.0012, px)));
        }
        else if (z == 4) {
          rough = 0.52; spec = 0.10; sheen = 0.0; vec3 hc = A, c2 = lin(pal(0).rgb); if (distance(c2, A) < 0.16) c2 = ac; float azc = abs(atan(b.x, b.z - 0.003));
          // Dibujo discreto: nervio, filete doble o cuadros según el estampado
          if (pt == 1) { A = mix(A, ac, 1.0 - edge(0.026, ax)); A = mix(A, c2, bar(0.034, 0.042, ax)); }
          else if (pt == 0) { float q = ax - 0.040 - 0.16 * max(0.0, b.z) + 0.05 * max(0.0, -b.z); A = mix(A, c2, bar(0.0, 0.0045, q) * step(1.70, b.y)); }
          else if (pt == 9 || pt == 4) A = mix(A, A * 0.55, 1.0 - edge(0.0215, ax));
          else if (pt == 5) { vec2 q = vec2(an * 2.55, (b.y - 1.70) * 25.0), f = abs(fract(q * 0.5) - 0.5) * 2.0, k = clamp((f - 0.5) / max(px * 25.0, 0.02) + 0.5, 0.0, 1.0); A = mix(A, c2, (k.x + k.y - 2.0 * k.x * k.y) * bar(1.715, 1.75, b.y)); }
          // Calota dura arriba; abajo, orejeras y nuca de tela acolchada
          float ln = b.y - (1.655 + 0.020 * smoothstep(1.05, 1.75, azc) - 0.030 * smoothstep(2.0, 3.0, azc)), du = edge(0.0, ln), so = (1.0 - du) * smoothstep(0.85, 1.05, azc); seam(ln, vec3(0, 1, 0), 0.0024, smoothstep(0.85, 1.0, azc));
          A = mix(A, vec3(0.026, 0.028, 0.032) + hc * 0.05, so); rough = mix(rough, 0.95, so); spec *= 1.0 - 0.9 * so; sheen = so * 0.8;
          if (so > 0.5) { float w = texture(uClothT, vec2(an * 0.12, b.y) * 14.0).a - 0.5; A *= 1.0 + 0.5 * w * (1.0 - smoothstep(1.2, 3.0, dc)); seam(length(vec2((b.z - 0.012) * 0.9, b.y - 1.640)) - 0.026, vec3(0, b.y - 1.640, b.z - 0.012) * 38.0, 0.0022, step(0.6, abs(g0.x))); }
          // Rejillas: ranuras alargadas de delante a atrás, con su canto y el hueco oscuro
          { float ve = 9.0; vec3 dv = vec3(0.0); for (int k = 0; k < 5; k++) { vec4 r = k == 0 ? vec4(0.030, 0.052, 0.0052, 0.017) : k == 1 ? vec4(0.031, -0.012, 0.0055, 0.022) : k == 2 ? vec4(0.030, -0.074, 0.0050, 0.017) : k == 3 ? vec4(0.066, 0.022, 0.0048, 0.018) : vec4(0.065, -0.040, 0.0048, 0.019); vec2 q = vec2(ax - r.x - 0.0008 * b.z / 0.1, b.z - r.y), a = vec2(q.x, q.y - clamp(q.y, -r.w, r.w)); float d = length(a) - r.z; if (d < ve) { ve = d; dv = vec3(sd * a.x, 0.0, a.y) / max(length(a), 1e-4); } }
            float up = step(1.74, b.y), hu = (1.0 - edge(0.0, ve)) * up; A = mix(A, vec3(0.012), hu); spec *= 1.0 - hu; AO *= 1.0 - 0.6 * hu; float e = exp(-ve * ve / 4e-6) * up * step(0.0, ve); G -= dv * e * 0.7; }
          float bo = b.y - 1.7145; if (azc < 0.8 && g0.y < 0.35) { float q = 1.0 - edge(0.0, bo); A = mix(A, vec3(0.018), q); spec *= 1.0 - 0.6 * q; } // ribete de goma sobre las gafas
        }
        else if (z == 5) { // gafas: cinta elástica con su dibujo, marco mate y espuma
          sheen = 0.0; if (b.z < 0.082 && abs(b.y - 1.672) < 0.03 && g0.y < 0.9 && length(vec2(b.x, b.z - 0.003)) > 0.09) { rough = 0.9; spec = 0.04; sheen = 0.6; float s = b.y - 1.6705 - 0.010 * smoothstep(1.2, 2.6, abs(atan(b.x, b.z - 0.003))), ba = abs(s); vec3 bc = A; A = mix(A, ac, (1.0 - edge(0.0042, ba)) * step(0.02, ax)); A = mix(A, bc * 0.6, bar(0.0125, 0.0150, ba)); A *= (0.86 + 0.28 * smoothstep(-0.6, 0.6, sin(b.y * 2600.0)) * (1.0 - smoothstep(0.0004, 0.0012, px))) * (dot(g0.xz, b.xz) < 0.0 ? 0.45 : 1.0); if (b.z < -0.12 && ax < 0.017) { A = vec3(0.02); rough = 0.4; spec = 0.3; } }
          else { float es = smoothstep(0.0125, 0.016, 0.1365 - (0.093 - sqrt(max(0.0, 0.0086 - b.x * b.x))) - b.z); rough = mix(0.45, 1.0, es); spec = mix(0.18, 0.02, es); A = mix(A, vec3(0.020, 0.021, 0.024), es); AO *= mix(1.0, 0.6, es); }
        }
        else if (z == 6) {
          // Pantalla espejada: refleja cielo, horizonte nevado y sol, con un velo del color de la lente
          vec3 n = normalize(vN), V = normalize(uCam - vW), R = reflect(-V, n); float nv = max(dot(n, V), 0.0), f = 0.42 + 0.58 * pow(1.0 - nv, 3.0);
          float hz = R.y + 0.030 * sin(atan(R.x, R.z) * 5.0 + 1.0) + 0.018 * sin(atan(R.x, R.z) * 13.0) - 0.05; vec3 sk = skyBase(normalize(vec3(R.x, max(R.y, 0.02), R.z))), nie = (uBounce * 1.05 + uSunCol * 0.10 * max(uSunDir.y, 0.0)) * (0.55 + 0.45 * smoothstep(-0.7, 0.0, R.y)); sk = mix(nie, sk, smoothstep(-0.012, 0.012, hz));
          vec3 tin = A / max(max(A.r, max(A.g, A.b)), 0.05); tin = mix(tin, tin.brg, 0.35 * smoothstep(1.64, 1.70, b.y)); // el espejo vira de color de abajo arriba
          lente = sk * mix(tin * 0.80, vec3(0.9), 0.30 * f) * f * (0.6 + 0.4 * AO) + A * 0.05 * uBounce + uSunCol * pow(max(dot(R, uSunDir), 0.0), 900.0) * 14.0 + uSunCol * pow(max(dot(R, uSunDir), 0.0), 60.0) * 0.12 * tin;
          le = 1.0; rough = 0.2; spec = 0.0; sheen = 0.0;
        } else if (z == 8) {
          // Mochila: panel de fuera con cremallera en U, bolsillo con solapa, cinchas laterales y parche
          rough = 0.88; spec = 0.022; sheen = 0.6; float s = vT.x - 0.5, f = abs(s) * 0.62, y = b.y; vec3 ex = normalize(vec3(g0.z, 0, -g0.x)) * -sign(s), ey = vec3(0, 1, 0), tela = A, ci = A * 0.45 + 0.004; ex *= sign(dot(ex, vec3(sd, 0, 0)) + 1e-4);
          cost(f - 0.108, ex, y, 1.0); cost(f - 0.255, ex, y, 1.0); A = mix(A, tela * 0.72, bar(0.108, 0.255, f));
          if (f < 0.108) {
            vec2 q = vec2(f, y - 1.225) - vec2(0.084, 0.165) + 0.05; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.05, up = step(1.19, y); vec3 gd = q.x > q.y ? ex : ey; cost(abs(d) - 0.0055, gd * sign(d), q.x > q.y ? y : f, up); float k = (1.0 - edge(0.0022, abs(d))) * up; A = mix(A, vec3(0.012), k); spec = mix(spec, 0.2, k);
            parche(vec2(s * 0.62, y - 1.085), vec2(0.090, 0.082), 0.018, ex * sign(s), ey, tela, 0.8); parche(vec2(s * 0.62, y - 1.150), vec2(0.093, 0.024), 0.010, ex * sign(s), ey, tela * 0.80, 1.0);
            float lo = max(abs(s * 0.62) - 0.019, abs(y - 1.300) - 0.0075); A = mix(A, distance(ac, tela) < 0.05 ? vec3(0.35) : ac, 1.0 - edge(0.0, lo)); cost(lo, ey, f, 0.6);
          }
          for (int i = 0; i < 2; i++) { float yc = i == 0 ? 1.345 : 1.035, c = abs(y - yc) - 0.0075, k = (1.0 - edge(0.0, c)) * bar(0.060, 0.262, f), h = (1.0 - edge(0.0, max(abs(y - yc) - 0.0115, abs(f - 0.088) - 0.014))); if (f > 0.05 && f < 0.27) AO *= 1.0 - 0.35 * exp(-max(c, 0.0) / 0.005) * (1.0 - k); A = mix(A, ci, k); G += ey * sign(y - yc) * smoothstep(0.004, 0.0075, abs(y - yc)) * k * 0.6; A = mix(A, vec3(0.014), h); spec = mix(spec, 0.25, h); rough = mix(rough, 0.4, h); }
        } else if (z >= 11) {
          rough = 0.8; spec = 0.06; if (z == 11 && pt == 3) A = mix(A, lin(pal(12).rgb), smoothstep(0.10, 0.13, vor(vec2(an * 1.7, b.y * 9.0)).x));
          if (z == 11 && (int(pf.g * 255.0 + 0.5) & 64) == 64) { // pelaje: mechones largos, con la raíz en sombra y la punta clara
            vec2 m = peinado(b); vec3 lado = normalize(cross(ax > 0.235 && b.y > 0.98 ? vec3(0.756 * sd, -0.654, 0.10) : vec3(0.0, -1.0, 0.0), g0) + 1e-4); float e = 0.0035;
            float t0 = texture(uNoiseT, vec2(m.x * 5.5, m.y * 0.55)).g, h0 = texture(uNoiseT, vec2(m.x * 19.0 + t0 * 0.35, m.y * 1.5)).b, h1 = texture(uNoiseT, vec2((m.x + e) * 19.0 + t0 * 0.35, m.y * 1.5)).b, f0 = texture(uNoiseT, vec2(m.x * 61.0, m.y * 3.6)).r;
            float fi = (h0 - 0.5) * 0.9 + (f0 - 0.5) * 0.55 * (1.0 - smoothstep(0.0012, 0.004, px)); A *= clamp(0.80 + 0.62 * fi + 0.35 * (t0 - 0.5), 0.35, 1.25); AO *= clamp(0.84 + 0.7 * fi, 0.35, 1.0); G += lado * clamp((h0 - h1) * 5.5, -0.7, 0.7); rough = 0.62; spec = 0.05; sheen = 1.6;
          } else if (pr.b > 0.0) { float cr = peluche(int(pr.b * 255.0 + 0.5), z, b, an); rough = mix(0.96, 0.10, cr); spec = mix(0.012, 0.7, cr); sheen = 1.5 * (1.0 - cr); wr = 0.22; }
          else { float w = texture(uClothT, vec2(an * 0.3 + b.x, b.y) * 3.0).b; AO *= 0.75 + 0.35 * w; A *= 0.92 + 0.12 * w; }
        }
        { float den = !ropa && (z == 4 || z == 12) ? clamp(vT.x, 0.0, 1.0) : 0.0; if (den > 0.0) { A = mix(A, z == 4 ? vec3(0.020, 0.021, 0.024) : A * 0.55, den); rough = mix(rough, 1.0, den); spec *= 1.0 - 0.9 * den; AO *= mix(1.0, 0.7, den); } } // acolchado del casco y revés del gorro
        // Del espacio de reposo al mundo
        vec3 tx = normalize(vTx), ty = normalize(vTy), tz = cross(tx, ty), n = ropa ? normalize(mat3(tx, ty, tz) * G) : normalize(normalize(vN) * side + mat3(tx, ty, tz) * (G - g0) * side + Wn);
        AO *= 0.70 + 0.30 * smoothstep(-0.8, 0.5, n.y);
        // Nieve pegada tras caídas o polvo; siempre queda algo en botas y perneras.
        bool boot = z == 2 || z == 14 || z >= 16; vec3 pe = b; if (z == 3) pe = b * 1.3 + 3.0;
        float lat = clamp(abs(g0.x) * 1.6 - 0.3, 0.0, 1.0), nl = mix(texture(uNoiseT, pe.xy * 2.3).g, texture(uNoiseT, pe.zy * 2.3 + 0.37).g, lat), nh = mix(texture(uNoiseT, pe.xy * 12.0).g, texture(uNoiseT, pe.zy * 12.0 + 0.61).g, lat), nf = mix(texture(uNoiseT, pe.xy * 43.0).g, texture(uNoiseT, pe.zy * 43.0 + 0.11).g, lat);
        float hb = boot ? 0.50 : z == 1 ? 0.60 * smoothstep(0.34, 0.09, b.y) : 0.0, sa = max(vX.y, hb), gn = nl * 0.42 + nh * 0.34 + nf * 0.24;
        float sn = boot ? smoothstep(0.76, 0.90, gn * 0.62 + 0.40 * n.y + 0.30 * sa) * (z == 14 || z == 19 ? 0.25 : 1.0) : smoothstep(0.0, 0.10, gn + 0.16 * n.y * sa - 0.10 * (1.0 - AO) - (0.86 - 0.52 * sa)) * smoothstep(0.02, 0.12, sa); // se agarra en grumos: por arriba en las botas, en el bajo de las perneras
        n = normalize(n + (vec3(nh, nf, nl) - 0.5) * 0.7 * sn);
        A = mix(A, vec3(0.74, 0.77, 0.82), sn * 0.95); spec *= 1.0 - sn; rough = mix(rough, 1.0, sn); AO = mix(AO, 1.0, sn * 0.4);
        vec3 V = normalize(uCam - vW);
        vec3 c = lit(A, n, vW, vX.x + 1.0, AO, rough, spec, wr);
        c *= mix(1.0, 0.55 + 0.45 * AO, 0.55); // los huecos también reciben menos sol
        ${membrane ? 'c += A * uSunCol * 0.35 * max(0.0, -dot(n, uSunDir)) * mountainSun(vW.xz, vX.x + 1.0);' : ''}
        // Pelusilla de la tela a contraluz
        float ndv = max(dot(n, V), 0.0); c += sheen * (A * 0.8 + 0.035) * (ambient(n, AO) * 0.75 + uSunCol * 0.10 * sat(dot(n, uSunDir) + 0.5)) * pow(1.0 - ndv, 3.0);
        c = mix(c, lente, le);
        outColor = finish(applyFog(c, vW), al);
      }`,
    });
    this.mat = make(false); this.matW = make(true); this.matC = CARAS.ok ? materialCara(SKIN_VS, SILUETA, CERCA, uniforms, DAT) : null; this.matP = PELO.ok ? materialPelo(SKIN_VS, SILUETA, CERCA, uniforms, DAT) : null;
    this.mz = new Map([this.mat, this.matW, this.matC, this.matP].filter(Boolean).map((m) => [m, gemelo(m, { MEZCLA: 1 }, TRASLUZ)]));
    const sombra = (extra, pos) => mat({ uniforms, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 },
      vs: SKIN_VS + extra + 'void main(){ int id = int(aId + 0.5), z = int(aZ.x + 0.5); if (off(z, id) || tapada(z, aT.z + aT.w, id) || texelFetch(uBones, ivec2(' + DAT + ', id), 0).w > 1.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } skin(id); gl_Position = projectionMatrix * viewMatrix * vec4(' + pos + ', 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
    this.depth = sombra('', 'put(z == 5 || z == 6 ? gafas(position, id) : forma(id))'); this.depthP = PELO.ok ? sombra(PELO_VS(DAT), 'vaiven(put(pelo(position, id)), position)') : null;
    this.pz = new Map([this.mat, this.matW, this.matC].filter(Boolean).map((m) => [m, previa(m, this.depth)])); // el pelo no: sus mechones tienen huecos
  }
  /** Registra una prenda (una geometría). Cada pasada (cuadro, sombra nítida y sombra amplia) lleva su propia lista de personajes. */
  add(key, geo, { membrane = false, cara = false, pelo = false, pelaje = false } = {}) {
    const so = pelo ? this.depthP : this.depth; this.parts.set(key, [pelaje ? (this.matF ||= materialPelaje(SKIN_VS, SILUETA, CERCA, this.uni, DAT, this.peludo)) : pelo ? this.matP : cara ? this.matC : membrane ? this.matW : this.mat, so, so].map((mt, i) => {
      const g = new THREE.InstancedBufferGeometry(), ids = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1).setUsage(THREE.DynamicDrawUsage); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.setAttribute('aId', ids); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mt); m.frustumCulled = m.visible = false; if (i) m.layers.set(i === 1 ? SHADOW_NEAR : SHADOW_FAR); else m.renderOrder = 1; this.group.add(m); return { m, ids, n: 0, g };
    })); this.todas.push(...this.parts.get(key));
    return this;
  }
  has(key) { return this.parts.has(key); }
  begin() { for (let i = 0; i < this.todas.length; i++) this.todas[i].n = 0; }
  /** pasada: 0 cuadro, 1 sombra nítida, 2 sombra amplia, 3 cuadro transparentado (para muy pocos a la vez). */
  /** Prenda peluda: una copia por cada una de sus `n` capas de pelo, de fuera adentro. */
  capas(key, id, n) { const p = this.parts.get(key)[0]; if (p.n + n <= p.ids.count) for (let k = n; k > 0; k--) p.ids.array[p.n++] = id + Math.round((k * 63) / n) * 128; }
  push(key, id, pasada = 0) { const L = this.parts.get(key); let p = L[pasada]; if (pasada === 3) { p ||= L[3] = this._gemela(L[0]); if (p.n >= p.ids.count) p = L[0]; } p.ids.array[p.n++] = id; }
  /** La misma prenda para dibujarla mezclada con el fondo. */
  _gemela(o) {
    const mt = this.mz.get(o.m.material); if (!mt) return o; const g = new THREE.InstancedBufferGeometry(), ids = new THREE.InstancedBufferAttribute(new Float32Array(8), 1).setUsage(THREE.DynamicDrawUsage); for (const k in o.g.attributes) if (k !== 'aId') g.setAttribute(k, o.g.attributes[k]); g.setIndex(o.g.index); g.setAttribute('aId', ids); g.instanceCount = 0;
    const m = new THREE.Mesh(g, mt), p = { m, ids, n: 0, g }, pz = this.pz.get(o.m.material); m.frustumCulled = m.visible = false; m.renderOrder = ORDEN; if (pz) { const a = new THREE.Mesh(g, pz); a.frustumCulled = false; a.renderOrder = ORDEN - 1; m.add(a); } this.group.add(m); this.todas.push(p); return p;
  }
  end() {
    let cambia = false; for (let i = 0; i < this.todas.length; i++) { const p = this.todas[i], v = p.n > 0; if (p.m.visible !== v) { p.m.visible = v; cambia = true; } if (v) { p.g.instanceCount = p.n; p.ids.clearUpdateRanges(); p.ids.addUpdateRange(0, p.n); p.ids.needsUpdate = true; } } if (cambia) poda(this.group);
    this.tB.needsUpdate = true;
  }
  /** cols: color por zona. flags: 1 sin mochila, 2 sin casco. disfraz: cuál, si es de peluche (ver peluche). */
  setPalette(id, cols, pattern = 0, quilt = 0, flags = 0, num = 0, disfraz = 0) {
    const o = id * 64;
    for (let z = 0; z < 14; z++) { const c = cols[z] ?? 0x808080; this.pal[o + z * 4] = (c >> 16) & 255; this.pal[o + z * 4 + 1] = (c >> 8) & 255; this.pal[o + z * 4 + 2] = c & 255; this.pal[o + z * 4 + 3] = 255; }
    this.pal[o + 56] = num; this.pal[o + 57] = flags; this.pal[o + 58] = 0; this.pal[o + 59] = 255;
    this.pal[o + 60] = pattern; this.pal[o + 61] = quilt ? 255 : 0; this.pal[o + 62] = disfraz; this.pal[o + 63] = 255;
    this.tP.needsUpdate = true;
  }
  data(id, agl, snow, wind, fade = 0) { const o = (id * W + DAT) * 4; this.bones[o] = agl; this.bones[o + 1] = snow; this.bones[o + 2] = wind; this.bones[o + 3] = fade; dobleces(this.bones, id * W * 4, o + 12); }
  offset(id) { return id * W * 4; }
  gesto(id) { return (id * W + DAT + 1) * 4; }
}

/** Vela: paños de color con el borde limpio, cajones hinchados, costuras, bocas de entrada de aire, rótulo por debajo y la luz que atraviesa la tela. */
const VELA = /* glsl */ `
in vec3 vT1, vT2; uniform sampler2D uLogoT;
vec3 grad(float f, vec3 n){ vec3 a = dFdx(vW), b = dFdy(vW), p = cross(b, n), q = cross(n, a); float d = dot(a, p); return (dFdx(f) * p + dFdy(f) * q) * sign(d) / max(abs(d), 1e-9); }
vec3 vela(vec3 n){
  float u = vM.x, lo = step(1.5, vM.y), c = vM.y - 2.0 * lo, N = vC.r * 100.0, x = (u * 0.5 + 0.5) * N, f = fract(x) - 0.5, px = fwidth(x), au = abs(u);
  vec3 g = grad(u, n); float d = 0.5 - abs(f), w = max(0.035, px * 0.8), s = exp(-d * d / (w * w)) * min(1.0, 0.05 / w) * (1.0 - smoothstep(0.35, 0.9, px));
  n = normalize(n + g * f * 4.0 * N * 0.034 * (1.0 - smoothstep(0.4, 1.0, px)) * (1.0 - 0.6 * c));
  float k = au - (0.5 - c) * 0.17, pk = max(fwidth(k), 1e-4);
  #define ES(e, v) clamp(((v) - (e)) / pk + 0.5, 0.0, 1.0)
  vec3 W = vec3(0.80, 0.82, 0.84), A = vT1; float l1 = dot(vT1, vec3(0.33)), l2 = dot(vT2, vec3(0.33)); vec3 V3 = max(l1, l2) > 0.6 ? vec3(0.02, 0.03, 0.06) : W; // tercer color que contraste con los dos
  A = mix(A, V3, ES(0.46, k) * (1.0 - ES(0.505, k))); A = mix(A, vT2, ES(0.53, k)); A = mix(A, V3, ES(0.86, k) * (1.0 - ES(0.885, k)));
  float pc = max(fwidth(c), 1e-4), te = clamp((c - 0.968) / pc + 0.5, 0.0, 1.0), le = 1.0 - clamp((c - 0.055) / pc + 0.5, 0.0, 1.0); A = mix(A, vT2 * 0.45, te); A = mix(A, vT2, le);
  if (lo > 0.5) {
    vec2 q = vec2(0.5 - u / 0.80, (c - 0.24) / 0.46); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) A = mix(A, l2 > 0.55 && l1 > 0.4 ? V3 : vT2, textureGrad(uLogoT, q, dFdx(vec2(-u / 0.80, c / 0.46)), dFdy(vec2(-u / 0.80, c / 0.46))).r);
    float m = (1.0 - smoothstep(0.0, 0.07 + px, abs(f) - 0.30)) * (1.0 - smoothstep(0.0, 0.012 + pc, abs(c - 0.022) - 0.016)); A = mix(A, vec3(0.012), m); // bocas
  }
  float ao = (0.80 + 0.20 * n.y) * (1.0 - 0.25 * s); vec3 col = A * (1.0 - 0.35 * s), L = uSunCol * mountainSun(vW.xz, vM.z + 4.0);
  vec3 r = lit(col, n, vW, vM.z + 4.0, ao, 0.7, 0.10, 0.25);
  float rib = (1.0 - 0.45 * smoothstep(0.16, 0.0, d) * (1.0 - smoothstep(0.4, 1.0, px))) * (0.72 + 0.28 * c); // costillas a contraluz
  return r + col * mix(vec3(1.0), A, 0.35) * L * 0.62 * max(0.0, -dot(n, uSunDir)) * rib;
}
`;
/** Llama de los cohetes: se apaga hacia los bordes y la punta, con los nudos brillantes de un escape supersónico. vM.y: 0 núcleo, 1 envoltura, 2 resplandor. */
const LLAMA = /* glsl */ `
  vec3 V = normalize(uCam - vW); float ca = dot(vE, V), e = abs(dot(n, V)), I;
  if (vM.y > 1.5) I = pow(e, 3.0);
  else {
    float y = clamp(vY / (vM.y > 0.5 ? 1.5 : 1.0), 0.0, 1.0); e = min(1.0, e / sqrt(max(1.0 - ca * ca, 0.03)));
    I = vM.y > 0.5 ? pow(e, 2.4) * pow(1.0 - y, 1.7) : pow(e, 1.5) * pow(1.0 - y, 1.2) * (0.55 + 0.75 * pow(0.5 + 0.5 * cos(y * 23.0), 2.0));
  }
  outColor = finish(vC * vM.x * I * al, 1.0); return;`;

/** Piezas rígidas (esquís, tablas, bicis, velas) instanciadas con dos tintes por copia. */
export class Rigids {
  constructor(max = 72) { this.max = max; this.group = new THREE.Group(); this.parts = new Map(); this.todas = []; this.niv = new Map(); this.mats = {}; }
  _mat(kind) {
    if (this.mats[kind]) return this.mats[kind];
    const cloth = kind === 'cloth', glow = kind === 'glow';
    return (this.mats[kind] = mat({
      ...(cloth ? { uniforms: { uLogoT: { value: logotipo() } } } : {}), side: cloth ? THREE.DoubleSide : THREE.FrontSide, ...(glow ? { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } : { alphaToCoverage: true }),
      vs: /* glsl */ `
      in vec3 aCol; in vec2 aMat; in vec4 aT1, aT2;
      out vec3 vC, vN, vW; out vec4 vM; ${glow ? 'out vec3 vE; out float vY;' : ''}${cloth ? 'out vec3 vT1, vT2;' : ''}
      void main(){
        vec3 q = position;
        ${cloth ? 'float fl = sin(uTime * 9.0 + q.x * 2.2 + q.z * 3.0) * 0.5 + sin(uTime * 14.0 - q.x * 3.7) * 0.3; q.y += fl * 0.035 * smoothstep(0.2, -1.4, q.z) * step(2.0, q.y); if (aMat.x > 5.0) q += normal * max(0.0, distance((instanceMatrix * vec4(q, 1.0)).xyz, uCam) * 0.00042 - 0.003);' : ''} ${cloth ? '// los suspentes nunca bajan de un píxel' : ''}
        ${glow ? 'q.xz *= 0.93 + 0.12 * sin(uTime * 71.0 + q.y * 9.0) + 0.06 * sin(uTime * 113.0 - q.y * 17.0); vY = q.y; vE = normalize(mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0));' : ''}
        vec4 w = instanceMatrix * vec4(q, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * normal;
        vC = aCol.r < 0.0 ? aT1.rgb * -aCol.r : aCol.g < 0.0 ? aT2.rgb * -aCol.g : aCol; vM = vec4(aMat, aT1.w, aT2.w); ${cloth ? 'vT1 = aT1.rgb; vT2 = aT2.rgb;' : ''}
        gl_Position = projectionMatrix * viewMatrix * w; ${CERCA}
      }`,
      fs: LIT + /* glsl */ `
      in vec3 vC, vN, vW; in vec4 vM; ${glow ? 'in vec3 vE; in float vY;' : ''}
      ${SILUETA}${cloth ? VELA : ''}
      void main(){
        ${glow ? '' : 'if (vM.w > 1.5) { luz(vM.w); return; }'} ${glow || cloth ? `float dc = vM.w > 0.5 ? distance(vW, uCam) : 9.0, al = dc < 2.1 ? ${glow ? 'smoothstep(0.75, 2.1, dc)' : 'opaco(smoothstep(0.75, 2.1, dc))'} : 1.0;` : 'float al = roza(vM.w);'}
        vec3 n = normalize(vN);
        ${glow ? LLAMA : ''}
        ${cloth ? 'if (!gl_FrontFacing) n = -n;' : ''}
        ${cloth ? 'if (vM.x < 5.0) { outColor = finish(applyFog(vela(n), vW), al); return; }' : ''}
        float dk = smoothstep(0.012, 0.07, max(vC.r, max(vC.g, vC.b))); // lo oscuro es goma y plástico mate
        vec3 c = lit(vC, n, vW, vM.z + 1.0, 0.74 + 0.26 * n.y, ${cloth ? '0.8, 0.08, 0.25' : 'mix(0.62, 0.34, dk), mix(0.12, 0.34, dk), 0.0'});
        ${cloth ? '' : 'c += vC * vM.x * 3.0;'}
        outColor = finish(applyFog(c, vW), al);
      }`,
    }));
  }
  /** Igual que las prendas: una lista por pasada. */
  add(key, geo, { kind = 'solid', max = this.max } = {}) {
    this.mz ||= gemelo(this._mat('solid'), { MEZCLA: 1 }, TRASLUZ); this.dm ||= mat({ side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 }, vs: 'void main(){ gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' }); this.pz ||= previa(this._mat('solid'), this.dm);
    const t1 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), t2 = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aT1', t1); geo.setAttribute('aT2', t2);
    this.parts.set(key, [this._mat(kind), ...(kind === 'glow' ? [] : [this.dm, this.dm])].map((mt, i) => {
      const m = new THREE.InstancedMesh(geo, mt, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = m.visible = false; if (i) m.layers.set(i === 1 ? SHADOW_NEAR : SHADOW_FAR); else m.renderOrder = kind === 'glow' ? 950 : 1; this.group.add(m); return { m, t1, t2, n: 0, max, i };
    })); this.todas.push(...this.parts.get(key));
    return this;
  }
  /** Tres niveles de detalle de una pieza ya registrada: de cerca, a media distancia y de lejos (otra pieza o el tamaño de casilla con que se simplifica la anterior). */
  niveles(key, media, lejos) {
    const g = this.parts.get(key)[0].m.geometry, max = this.parts.get(key)[0].max; if (typeof media === 'number') { this.add(key + '1', mengua(g, media), { max }); media = key + '1'; }
    if (typeof lejos === 'number') { this.add(key + '2', mengua(this.parts.get(media)[0].m.geometry, lejos), { max }); lejos = key + '2'; } this.niv.set(key, [key, media, lejos]);
  }
  begin() { for (let i = 0; i < this.todas.length; i++) this.todas[i].n = 0; }
  /** La misma pieza para dibujarla mezclada con el fondo. */
  _gemela(o) {
    if (o.m.material !== this.mats.solid) return o; const g = new THREE.BufferGeometry(), b = o.m.geometry, max = 16, [t1, t2] = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage)); for (const k in b.attributes) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index); g.setAttribute('aT1', t1); g.setAttribute('aT2', t2);
    const m = new THREE.InstancedMesh(g, this.mz, max), a = new THREE.InstancedMesh(g, this.pz, 0), p = { m, a, t1, t2, n: 0, max, i: 0 }; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); a.instanceMatrix = m.instanceMatrix; m.frustumCulled = m.visible = a.frustumCulled = false; m.renderOrder = ORDEN; a.renderOrder = ORDEN - 1; m.add(a); this.group.add(m); this.todas.push(p); return p;
  }
  sombra(key, M, pasada) { const p = this.parts.get(key)[pasada]; if (p && p.n < p.max) M.toArray(p.m.instanceMatrix.array, p.n++ * 16); }
  push(key, M, c1, c2, agl = 0, fade = 0, mez = false) {
    const L = this.parts.get(key); let p = L[0]; if (mez) { const q = (L[3] ||= this._gemela(p)); if (q.n < q.max) p = q; } if (p.n >= p.max) return;
    const i = p.n++, a = p.t1.array, b = p.t2.array, o = i * 4; M.toArray(p.m.instanceMatrix.array, i * 16);
    a[o] = c1[0]; a[o + 1] = c1[1]; a[o + 2] = c1[2]; a[o + 3] = agl; b[o] = c2[0]; b[o + 1] = c2[1]; b[o + 2] = c2[2]; b[o + 3] = fade;
  }
  end() {
    let cambia = false; for (let i = 0; i < this.todas.length; i++) { const p = this.todas[i], v = p.n > 0; if (p.m.visible !== v) { p.m.visible = v; cambia = true; }
      if (!v) continue; p.m.count = p.n; if (p.a) p.a.count = p.n; sube(p.m.instanceMatrix, p.n * 16); if (!p.i) { sube(p.t1, p.n * 4); sube(p.t2, p.n * 4); }
    }
    if (cambia) poda(this.group);
  }
}
const sube = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
