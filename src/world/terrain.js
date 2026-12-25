// Terreno: LOD continuo por cuadrantes (CDLOD) con la altura leída en la GPU y sombreado de nieve, roca y hielo.
import { THREE, U, mat, suelta, ALUD_GLSL } from '../gfx/shared.js';
import { FAR_H } from '../gfx/textures.js';
import { SUELO_GLSL } from '../gfx/shadows.js';
import { vista } from '../gfx/vista.js';
import { HONDO, CORDON } from '../gfx/trails.js';
import { N, SIZE, HALF, CELL, CRAG, SAL, slopeTexels } from './height.js';
import { VIENTO_GLSL } from './viento.js';

export const HEIGHT_GLSL = /* glsl */ `
#ifndef ALT_T
#define ALT_T
uniform highp sampler2D uHeightT;
#endif
uniform highp sampler2D uDetailT;
int mi(int i){ i &= 4095; return i < 2048 ? i : 4095 - i; }
float hT(ivec2 p){ return texelFetch(uHeightT, ivec2(mi(p.x), mi(p.y)), 0).r; }
float baseH(vec2 xz){
  vec2 f = (xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
  vec2 u2 = u * u, u3 = u2 * u;
  vec2 a0 = (1.0 - 3.0 * u + 3.0 * u2 - u3) / 6.0, a1 = (4.0 - 6.0 * u2 + 3.0 * u3) / 6.0, a2 = (1.0 + 3.0 * u + 3.0 * u2 - 3.0 * u3) / 6.0, a3 = u3 / 6.0;
  float s = 0.0;
  float b[4] = float[4](a0.y, a1.y, a2.y, a3.y);
  for (int j = 0; j < 4; j++) s += b[j] * (a0.x * hT(i + ivec2(-1, j - 1)) + a1.x * hT(i + ivec2(0, j - 1)) + a2.x * hT(i + ivec2(1, j - 1)) + a3.x * hT(i + ivec2(2, j - 1)));
  return s;
}
// Fuera del mapa el relieve reflejado se levanta en una sierra propia. x = altura añadida, yz = su pendiente, w = cresta/hueco.
uniform sampler2D uFarT;
float farW(vec2 xz){ vec2 a = abs(xz); return smoothstep(4120.0, 6900.0, max(a.x, a.y)); }
vec4 farH(vec2 xz, float lod){
  float w = farW(xz); if (w <= 0.0) return vec4(0.0, 0.0, 0.0, 0.5);
  vec4 t = lod < 0.0 ? texture(uFarT, xz / 16384.0 + 0.13) : textureLod(uFarT, xz / 16384.0 + 0.13, lod); vec2 a = abs(xz), dir = a.x > a.y ? vec2(sign(xz.x), 0.0) : vec2(0.0, sign(xz.y));
  float k = (max(a.x, a.y) - 4120.0) / 2780.0, dw = k < 1.0 ? 6.0 * k * (1.0 - k) / 2780.0 : 0.0;
  return vec4(w * t.r, w * t.gb + dir * dw * t.r, mix(0.5, t.a, w));
}
// x = microrrelieve de nieve, y = relieve quebrado de la roca
vec2 detH(vec2 xz){
  vec2 f = xz * 4.0; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
  vec2 a = texelFetch(uDetailT, i & 255, 0).rg, b = texelFetch(uDetailT, (i + ivec2(1, 0)) & 255, 0).rg;
  vec2 c = texelFetch(uDetailT, (i + ivec2(0, 1)) & 255, 0).rg, d = texelFetch(uDetailT, (i + ivec2(1, 1)) & 255, 0).rg;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

// Altura (m) que añade la huella: cordón menos surco; dentro del surco no hay cordón.
const TRAIL_H = 'uniform vec4 uTrailC; float alto(vec2 c){ return c.y * (1.0 - sat(c.x * 45.0)) - c.x; }\n'; // uTrailC: centro del mapa pegado a la cámara y 1/lado

const f1 = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
/** Relieve de las paredes. La piedra sobresale en la dirección de la pared (no en vertical) y sus estratos van tumbados como los de la montaña.
 *  La malla, el sombreado y la física (HeightField.saliente) hacen la misma lectura. */
const PARED_GLSL = /* glsl */ `
vec3 estrato(vec3 p){ p.y += 0.13 * p.x - 0.08 * p.z; return p; }
vec3 caraW(vec3 n){ vec3 w = pow(abs(n), vec3(5.0)); return w / (w.x + w.y + w.z); }
float muroK(float sl, float roca){ return smoothstep(${f1(SAL.s0)}, ${f1(SAL.s1)}, sl) * smoothstep(0.25, 0.70, roca); }
// Metros que sobresale: p ya inclinado, w = peso de cada cara, k = cuánto queda de cada escala, l = nivel de la textura.
float saliente(vec3 p, vec3 w, vec2 k, vec2 l){
  float h = 0.0; vec3 q = vec3(p.x, p.y * 0.8, p.z) * ${f1(SAL.e3)} + ${f1(31 * SAL.e3)}, r = p * ${f1(SAL.e2)};
  if (k.x > 0.0) h += k.x * ${f1(SAL.a3)} * ((w.x > 0.012 ? textureLod(uRockT, q.zy, l.x).a : 0.5) * w.x + (w.y > 0.012 ? textureLod(uRockT, q.zx, l.x).a : 0.5) * w.y + (w.z > 0.012 ? textureLod(uRockT, q.xy, l.x).a : 0.5) * w.z - 0.5);
  if (k.y > 0.0) h += k.y * ${f1(SAL.a2)} * ((w.x > 0.012 ? textureLod(uRockT, r.zy, l.y).a : 0.5) * w.x + (w.y > 0.012 ? textureLod(uRockT, r.xz, l.y).a : 0.5) * w.y + (w.z > 0.012 ? textureLod(uRockT, r.xy, l.y).a : 0.5) * w.z - 0.5);
  return h;
}
`;

/** Sombreado del suelo; lo reutilizan los saltos esculpidos. */
export const GROUND_GLSL = TRAIL_H + PARED_GLSL + SUELO_GLSL + VIENTO_GLSL + /* glsl */ `
#ifndef ALT_T
#define ALT_T
uniform highp sampler2D uHeightT;
#endif
float altT(vec2 xz){ vec2 f = (xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(f); f -= vec2(i); return mix(mix(texelFetch(uHeightT, i, 0).r, texelFetch(uHeightT, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeightT, i + ivec2(0, 1), 0).r, texelFetch(uHeightT, i + ivec2(1, 1), 0).r, f.x), f.y); }
vec3 gRel = vec3(0.0); // de lo que se ve a la pared lisa de la que sobresale
float gFar = 0.0; // 1 = sierra exterior: allí el detalle inventado sobra
float gFuera = 0.0; // 1 = fuera del mapa: no hay árboles sueltos y el bosque va pintado a cualquier distancia
float gAbove = 0.0; // metros de más sobre el relieve con el que se calcularon las sombras
vec2 gEje = vec2(0.0); // lado largo de lo que abarca el píxel sobre el suelo (m): a ras de ladera, varias rodadas
float gFino = 0.0, gSurco = 1.0; // su lado corto; sol que llega al fondo de la huella
// Mapa nítido k (0 = 20 m, 1 = 80 m), a = sitio dentro de él (−0.5..0.5). Cuatro lecturas en cruz: hondura y cordón medios, y lo que sube de lado a lado.
void cruz(vec2 a, float k, vec2 e, inout vec2 c, inout vec2 H){
  vec2 p = vec2(a.x * 0.5 + 0.25 + 0.5 * k, a.y + 0.5), l = textureLod(uTrail0, p - vec2(e.x, 0.0), 0.0).rg, r = textureLod(uTrail0, p + vec2(e.x, 0.0), 0.0).rg, u = textureLod(uTrail0, p - vec2(0.0, e.y), 0.0).rg, d = textureLod(uTrail0, p + vec2(0.0, e.y), 0.0).rg;
  c += (l + r + u + d) * 0.25; H += vec2(alto(r) - alto(l), alto(d) - alto(u));
}
// xy = pendiente que añade, zw = hondura y cordón (m). so = sol que llega. S = pendiente de la ladera.
vec4 huella(vec2 a, float k, float iL, vec2 S, out float so){
  float N = float(textureSize(uTrail0, 0).y), tx = 1.0 / (iL * N), L = length(gEje); vec2 e = vec2(0.5, 1.0) / N, c = vec2(0.0), H = c; so = 1.0; cruz(a, k, e, c, H);
#if HQ
  if (L > tx * 1.8) { vec2 o = gEje * iL * 0.33; cruz(a + o, k, e, c, H); cruz(a - o, k, e, c, H); c /= 3.0; H /= 3.0; } // media a lo largo del píxel: la rodada que se aleja conserva el relieve y la que cruza se funde sin puntearse
  if (c.x + c.y > 0.0004 || k < 0.5) { // sombra de una pared del surco sobre la otra
    float sl = max(length(uSunDir.xz), 1e-3), te = uSunDir.y / sl - dot(S, uSunDir.xz) / sl, h0 = alto(c), m = 0.0, q = max(k < 0.5 ? 0.022 : 0.06, L * 0.5); vec2 s = uSunDir.xz / sl * iL;
    for (int i = 0; i < 3; i++) { vec2 b = a + s * q; m = max(m, (alto(textureLod(uTrail0, vec2(b.x * 0.5 + 0.25 + 0.5 * k, b.y + 0.5), 0.0).rg) - h0 - q * te) / (0.003 + 0.22 * q)); q *= 2.3; }
    so = 1.0 - smoothstep(0.0, 1.0, m) * (1.0 - smoothstep(0.25, 0.85, L));
  }
  H *= 1.0 - smoothstep(0.25, 0.85, L);
#else
  H *= 1.0 - smoothstep(0.10, 0.40, L);
#endif
  return vec4(H * 0.5 / tx, c);
}
vec4 trailLejos(vec2 d, out float occ){ // mitad izquierda del mapa: 180 m con píxeles de 18 cm; mitad derecha: 720 m
  vec2 b = d * uTrailR.w, a = abs(b) * 4.0; float q = max(a.x, a.y), f = 1.0 - smoothstep(0.40, 0.485, q); vec4 r = vec4(0.0); occ = 0.0;
  if (f < 1.0 && q < 1.96) { vec3 c = texture(uTrail1, vec2(b.x * 0.5 + 0.75, b.y + 0.5)).rgb; float g = 1.0 - smoothstep(1.60, 1.96, q); occ = c.b * g; r.x = c.r * 1.5 * g; }
  if (f > 0.0) {
    vec2 p = vec2(b.x * 2.0 + 0.25, b.y * 4.0 + 0.5); vec3 c = textureLod(uTrail1, p, 0.0).rgb; vec2 H = vec2(0.0); float L = length(gEje);
    if (L < 0.85) { const vec2 K = vec2(${f1(HONDO)}, ${f1(CORDON)}); H = vec2(alto(textureLod(uTrail1, p + vec2(1.0 / 2048.0, 0.0), 0.0).rg * K) - alto(textureLod(uTrail1, p - vec2(1.0 / 2048.0, 0.0), 0.0).rg * K), alto(textureLod(uTrail1, p + vec2(0.0, 1.0 / 1024.0), 0.0).rg * K) - alto(textureLod(uTrail1, p - vec2(0.0, 1.0 / 1024.0), 0.0).rg * K)) * uTrailR.w * 2048.0 * (1.0 - smoothstep(0.25, 0.85, L)); }
    occ = mix(occ, c.b, f); r = mix(r, vec4(sat(c.r * 1.9), H, sat(c.g * 2.0) * (1.0 - sat(c.r * 6.0))), f);
  }
  return r;
}
// Huellas: x = hundimiento (0..1), yz = pendiente que añaden, w = nieve suelta en los bordes.
vec4 trail(vec2 xz, vec2 S, out float occ){
  vec2 d = xz - uTrailR.xy, a = d * uTrailR.z, e = abs(a); float f = 1.0 - smoothstep(0.43, 0.49, max(e.x, e.y)); vec4 r = vec4(0.0); gSurco = 1.0;
  if (f < 1.0) r = trailLejos(d, occ); else occ = textureLod(uTrail1, vec2(d.x * uTrailR.w * 2.0 + 0.25, d.y * uTrailR.w * 4.0 + 0.5), 0.0).b;
  if (f > 0.0) {
    vec2 b = (xz - uTrailC.xy) * uTrailC.z; e = abs(b); float tx = 1.0 / (uTrailC.z * float(textureSize(uTrail0, 0).y)), g = (1.0 - smoothstep(0.44, 0.49, max(e.x, e.y))) * (1.0 - smoothstep(1.6, 2.4, gFino / tx)), s0 = 1.0, s1 = 1.0; vec4 h = vec4(0.0);
    if (g < 1.0) h = huella(a, 1.0, uTrailR.z, S, s1);
    if (g > 0.0) { h = mix(h, huella(b, 0.0, uTrailC.z, S, s0), g); }
    gSurco = mix(1.0, mix(s1, s0, g), f); r = mix(r, vec4(sat(h.z * 9.0), clamp(h.xy, -2.2, 2.2), sat(h.w * 32.0) * (1.0 - sat(h.z * 40.0))), f);
  }
  return r;
}
// Cristales: pocos, muy brillantes y agrupados hacia el reflejo del sol.
vec3 sparkle(vec3 wp, vec3 n, vec3 V, float d){
  float s = 0.010 * exp2(floor(log2(max(d, 2.0) / 2.6)));
  vec2 p = wp.xz / s, c = floor(p);
  vec3 r = hash32(c);
  vec2 f = fract(p) - 0.5 - (r.xy - 0.5) * 0.6;
  vec3 h = normalize(V + uSunDir), rn = normalize(n + (r - 0.5) * 0.9);
  float g = pow(max(dot(rn, h), 0.0), 900.0) * (0.05 + 2.2 * pow(fract(r.z * 17.3 + r.x), 7.0)) * (0.10 + 1.5 * pow(max(dot(n, h), 0.0), 9.0));
  return mix(vec3(1.0), 0.6 + 0.8 * hash32(c + 7.7), 0.35) * g * smoothstep(0.34, 0.05, length(f));
}
uniform highp sampler2D uPisteT;
/** Coordenadas de pista o de calle: distancia lateral con signo; g = su gradiente; ok = fiable; pie = si es calle y cuánto la pisa la gente. */
float piste(vec2 xz, out vec2 g, out float ok, out vec2 pie){
  vec2 f = (xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
  if (min(i.x, i.y) < 0 || max(i.x, i.y) > 2046) { g = vec2(1.0, 0.0); pie = vec2(0.0); ok = 0.0; return 0.0; }
  vec2 A = texelFetch(uPisteT, i, 0).rg, B = texelFetch(uPisteT, i + ivec2(1, 0), 0).rg, C = texelFetch(uPisteT, i + ivec2(0, 1), 0).rg, E = texelFetch(uPisteT, i + ivec2(1, 1), 0).rg; float a = A.x, b = B.x, c = C.x, e = E.x;
  vec4 q = vec4(A.y, B.y, C.y, E.y), k = step(1.5, q), w = vec4((1.0 - u.x) * (1.0 - u.y), u.x * (1.0 - u.y), (1.0 - u.x) * u.y, u.x * u.y); pie = vec2(dot(w, k), dot(w, q - 2.0 * k));
  g = vec2(mix(b - a, e - c, u.y), mix(c - a, e - b, u.x)) / 4.0;
  float l = length(g); ok = 1.0 - smoothstep(0.10, 0.30, abs(l - 1.0)); g /= max(l, 0.3);
  return mix(mix(a, b, u.x), mix(c, e, u.x), u.y);
}
// Canto de la nieve donde se acaba (roca o hielo). x = cuánto asoma lo de debajo (0 en el borde), g = su gradiente por metro, W y H = ancho y alto del canto (m).
// Devuelve la pendiente que añade; so = sol que llega a lo de debajo con la sombra que echa el canto.
vec2 canto(float x, vec2 g, float W, float H, float X, out float so){
  float G = max(length(g), 0.20), m = x / G, t = sat(1.0 + min(m / W, x / X)), de = max(dot(-g / G, normalize(uSunDir.xz + 1e-5)), 0.0), L = H * min(length(uSunDir.xz) / max(uSunDir.y, 0.15), 4.0) * de + 1e-3;
  so = 1.0 - (1.0 - smoothstep(0.40, 1.0, m / L)) * smoothstep(0.02, 0.25, de) * step(-0.02, m);
  return m < 0.0 ? -g / G * H * 2.6 * t * t / W : vec2(0.0);
}
// Cuánta nieve hay sobre el hielo (0 en el borde de la placa).
float placas(vec2 p, vec4 a, vec4 b, float cer){ vec4 t = texture(uSnowT, p * 0.071), u = texture(uNoiseT, vec2(p.x * 0.0105, p.y * 0.027) + 0.2); return a.g * 0.42 + u.r * 0.30 + b.r * 0.20 + (t.b - 0.45) * 0.30 + (texture(uSnowT, p.yx * 0.37).b - 0.45) * 0.10 * cer - 0.505; }
// Grietas: bordes de celdas irregulares. x = distancia al borde (en celdas), y = lo marcada que está esa grieta, zw = hacia dónde queda.
vec4 grieta(vec2 p){
  vec2 c = floor(p), f = p - c, m1 = vec2(0.0), m2 = vec2(0.0); float a = 9.0, b = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(i, j), h = hash32(c + o).xy, r = o + 0.08 + 0.84 * h - f; float q = dot(r, r); if (q < a) { b = a; m2 = m1; a = q; m1 = r; } else if (q < b) { b = q; m2 = r; } }
  vec2 w = (m2 - m1) / max(length(m2 - m1), 1e-3), h = 0.5 * (m1 + m2); return vec4(dot(h, w), smoothstep(0.22, 0.85, hash12(floor((p + h) * 3.0) + 5.0)), w);
}
// Nieve sin que se note que la textura se repite: dos trozos distintos según la zona (k), fundidos donde cambian.
vec4 nieve(vec2 p, float k, vec2 gx, vec2 gy){ float l = k * 9.0, i = floor(l), q = smoothstep(0.30, 0.70, l - i); vec2 w = vec2(3.0, 7.0); vec4 a = q < 1.0 ? textureGrad(uSnowT, p + sin(w * i), gx, gy) : vec4(0.0); return q > 0.0 ? mix(a, textureGrad(uSnowT, p + sin(w * (i + 1.0)), gx, gy), q) : a; }
// Lo mismo con el ruido en las dos caras de una pared.
float pared(vec3 p, vec2 q, vec2 o, vec2 o2, vec2 e, vec3 dx, vec3 dy){ return (q.x > 0.012 ? textureGrad(uNoiseT, p.zy * e + o, dx.zy * e, dy.zy * e).r : 0.5) * q.x + (q.y > 0.012 ? textureGrad(uNoiseT, p.xy * e + o2, dx.xy * e, dy.xy * e).r : 0.5) * q.y; }
// Corteza de roca triplanar. g = hacia dónde sube la piedra, en ejes del mundo.
vec4 rockTri(vec3 p, vec3 w, vec3 dx, vec3 dy, float s, out vec3 g){
  vec4 a = vec4(0.5), b = a, c = a; // la cara que apenas cuenta se queda en el valor medio, sin leerla
  if (w.x > 0.012) a = textureGrad(uRockT, p.zy * s, dx.zy * s, dy.zy * s);
  if (w.y > 0.012) b = textureGrad(uRockT, p.xz * s, dx.xz * s, dy.xz * s);
  if (w.z > 0.012) c = textureGrad(uRockT, p.xy * s, dx.xy * s, dy.xy * s);
  g = vec3(b.r * w.y + c.r * w.z, a.g * w.x + c.g * w.z, a.r * w.x + b.g * w.y) * 2.0 - vec3(w.y + w.z, w.x + w.z, w.x + w.y);
  return a * w.x + b * w.y + c * w.z;
}
#if HQ
// Sombra que unos bloques de la pared echan sobre otros: se camina hacia el sol pegado a la piedra. h0 = lo que sobresale aquí.
float sombraMuro(vec3 p, vec3 w, vec3 nb, float h0, vec2 l){
  float nl = dot(uSunDir, nb); vec3 t = uSunDir - nb * nl; float tl = max(length(t), 1e-3), s = 1.0, q = HQ > 1 ? 0.7 : 1.3; t /= tl; nl /= tl; t.y += 0.13 * t.x - 0.08 * t.z;
  for (int i = 0; i < (HQ > 1 ? 5 : 3); i++) { s = min(s, 1.0 - smoothstep(0.02 * q, 0.16 + 0.16 * q, saliente(p + t * q, w, vec2(1.0), l) - h0 - nl * q)); q *= 2.0; }
  return s;
}
#endif
vec3 shadeGround(vec3 wp, vec2 S, vec4 m, float groomExtra){
  float d = distance(wp, uCam);
  vec3 V = (uCam - wp) / d;
  vec3 dx = dFdx(wp), dy = dFdy(wp), pr = estrato(wp + gRel), rx = dFdx(pr), ry = dFdy(pr);
  float groom = max(m.g, groomExtra);
  vec3 nb = normalize(vec3(-S.x, 1.0, -S.y));
  vec4 nzA = texture(uNoiseT, wp.xz * 0.0031), nzB = texture(uNoiseT, wp.xz * 0.043);
  float iceD = distance(wp.xz, uLakeC.xy);
  float ice = (1.0 - smoothstep(0.02, 0.16, abs(wp.y - uLakeY))) * step(iceD, uLakeC.z);

  // --- Nieve
  float amp = mix(0.17, 0.025, groom), rgh = 1.0 - ice;
  vec2 sl = S;
  vec4 t1 = texture(uDetSlopeT, wp.xz / 64.0);
  sl += (t1.rg * 2.0 - 1.0) * 3.0 * amp * rgh * mix(0.22, 0.9, smoothstep(0.42, 0.70, nzA.g * 0.7 + nzB.g * 0.3)) * (1.0 - 0.55 * smoothstep(40.0, 240.0, d)); // bultos de unos metros, por corros: en toda la ladera parecían piel de reptil
  float f2 = 1.0 - smoothstep(90.0, 320.0, d), f3 = 1.0 - smoothstep(14.0, 60.0, d);
  float wind = smoothstep(0.38, 0.66, nzA.g); // hay laderas venteadas y otras lisas
#if HQ
  vec4 t2 = f2 > 0.0 ? nieve(wp.xz * 0.105, nzA.b, dx.xz * 0.105, dy.xz * 0.105) : vec4(0.5, 0.5, 0.45, 0.5);
#else
  vec4 t2 = f2 > 0.0 ? texture(uSnowT, wp.xz * 0.105 + nzA.rg * 1.4) : vec4(0.5, 0.5, 0.45, 0.5);
#endif
  sl += (t2.rg * 2.0 - 1.0) * mix(mix(0.22, 0.54, wind), 0.05, groom) * (HQ > 0 ? 1.0 : 1.35) * f2 * rgh;
  float cav = (t2.b - 0.45) * f2 * mix(mix(0.35, 0.8, wind), 0.15, groom);
  // Dunas y crestas de viento de varios metros: dan forma a la nieve sin pisar.
  float f1 = (1.0 - smoothstep(260.0, 1100.0, d)) * (1.0 - groom) * rgh;
  if (f1 > 0.0) { 
#if HQ
    vec4 t0 = nieve(wp.xz * 0.0287 + nzA.rg * 0.16, nzA.r, dx.xz * 0.0287, dy.xz * 0.0287);
#else
    vec4 t0 = texture(uSnowT, wp.xz * 0.0287 + nzA.rg * 0.16);
#endif
    sl += (t0.rg * 2.0 - 1.0) * mix(0.12, 0.36, wind) * f1; cav += (t0.b - 0.45) * mix(0.35, 0.8, wind) * f1; }
#if HQ
  // Regueros: en lo empinado la nieve suelta baja y deja canalillos por la línea de máxima pendiente. Se usan las dos direcciones fijas más próximas a la de la ladera, así el dibujo no se retuerce.
  float emp = smoothstep(0.50, 0.92, length(S)) * (1.0 - groom) * rgh * (1.0 - smoothstep(1500.0, 3200.0, d)) * smoothstep(0.30, 0.62, nzA.r * 0.6 + nzB.r * 0.4);
  if (emp > 0.01) {
    float an = atan(S.y, S.x) / 0.3926991, i0 = floor(an), fi = smoothstep(0.25, 0.75, an - i0), le = smoothstep(110.0, 420.0, d);
    for (int i = 0; i < 2; i++) {
      float a = (i0 + float(i)) * 0.3926991, w = i == 0 ? 1.0 - fi : fi; if (w < 0.01) continue; vec2 e = vec2(cos(a), sin(a)), t = vec2(-e.y, e.x); mat2 B = mat2(t.x, e.x * 0.085, t.y, e.y * 0.085);
      vec2 q = B * wp.xz, gx = B * dx.xz, gy = B * dy.xz; vec4 r = le < 1.0 ? mix(textureGrad(uSnowT, q * 0.034 + a, gx * 0.034, gy * 0.034), vec4(0.5, 0.5, 0.45, 0.5), le) : vec4(0.5, 0.5, 0.45, 0.5), r2 = textureGrad(uSnowT, q * 0.0093 + a * 1.7, gx * 0.0093, gy * 0.0093);
      sl += w * emp * (t * ((r.r * 2.0 - 1.0) * 0.80 + (r2.r * 2.0 - 1.0) * 0.60) + e * ((r.g + r2.g) * 2.0 - 2.0) * 0.05); cav += w * emp * ((r.b - 0.45) * 0.55 + (r2.b - 0.45) * 0.55);
    }
  }
  if (f3 > 0.0) { // a esta escala solo interesan los bultos blandos
    vec4 t3 = texture(uSnowT, wp.zx * 0.62, 1.6); sl += (t3.rg * 2.0 - 1.0) * mix(0.20, 0.10, groom) * f3 * rgh; cav += (t3.b - 0.45) * f3 * mix(0.5, 0.2, groom);
  }
  if (d < 18.0) { vec4 t4 = texture(uSnowT, wp.xz * 2.7, 1.2); float f4 = 1.0 - smoothstep(4.0, 18.0, d); sl += (t4.rg * 2.0 - 1.0) * 0.22 * f4 * rgh; cav += (t4.b - 0.45) * 0.45 * f4 + (texture(uSnowT, wp.zx * 0.41).a - 0.5) * 0.55 * f4; }
#endif
  gEje = dot(dx.xz, dx.xz) > dot(dy.xz, dy.xz) ? dx.xz : dy.xz; gFino = abs(dx.x * dy.z - dx.z * dy.x) / max(length(gEje), 1e-5);
  float occ; vec4 tr = trail(wp.xz, S, occ);
  float band = 0.0, sucio = 0.0; // sucio: nieve de calle, con barro y sal
  // Pisada de la máquina: pana de cinco centímetros con el lomo redondo y el valle en uve, cada cordón un poco distinto, cordón de nieve entre pasadas y zonas ya machacadas.
  if (groom > 0.25 && groomExtra < 0.99 && d < 420.0) {
    vec2 g, pie; float ok, pd = piste(wp.xz, g, ok, pie), cal = ok * pie.x, fw = length(vec2(dot(dx.xz, g), dot(dy.xz, g)));
    ok *= smoothstep(0.35, 0.8, groom) * (1.0 - groomExtra) * (1.0 - pie.x) * (1.0 - pie.y);
    float worn = smoothstep(0.40, 0.62, nzB.g * 0.45 + nzA.r * 0.55 + 0.10 * exp(-pd * pd / 70.0)), pis = 1.0 - sat(tr.x * 5.0 + tr.w * 1.6), keep = ok * (1.0 - 0.88 * worn) * pis;
    float q = pd / 5.4, ca = floor(q + 0.5), sd = (q - ca) * 5.4; // calle de la máquina y metros hasta su borde
    float u = pd / 0.052 + (nzB.b - 0.5) * 0.9, f = fract(u), w = max(0.10, fw / 0.052 * 1.2), c1 = 1.0 - smoothstep(0.24, 0.62, fw / 0.052);
    vec2 lin = vec2(texture(uNoiseT, vec2(pd * 0.93, ca * 0.37 + pd * 0.01)).b, texture(uNoiseT, vec2(pd * 0.19, ca * 0.37 + 0.2)).b) - 0.5; // lo que las púas no dejan igual: rayas que siguen toda la calle y se ven de más lejos
    float roto = smoothstep(0.30, 0.52, texture(uNoiseT, wp.xz * 0.83).b); // terrones que cortan el cordón
    sl += g * keep * (cos(3.14159 * f) * smoothstep(0.0, w, f) * smoothstep(0.0, w, 1.0 - f) * (0.46 + 0.5 * lin.x) * mix(0.45, 1.0, roto) * c1 + lin.x * 0.30 * (1.0 - smoothstep(0.02, 0.09, fw)) + lin.y * 0.16 * (1.0 - smoothstep(0.08, 0.40, fw)));
    float hb = texture(uNoiseT, wp.xz * 0.61).b; sl += g * (-2.0 * sd / 0.0100) * (0.016 + 0.034 * hb) * exp(-sd * sd / 0.0100) * ok * pis * (1.0 - smoothstep(0.05, 0.16, fw)) * (1.0 - 0.6 * worn);
    band = (hash12(vec2(ca, 3.0)) - 0.5) * 0.085 * ok * (1.0 - smoothstep(1.2, 3.0, fw)) - 0.05 * exp(-sd * sd / 0.05) * ok * (1.0 - smoothstep(0.3, 0.9, fw)) - 0.055 * keep * (1.0 - c1) * (1.0 - smoothstep(0.4, 1.6, fw)) - 0.10 * keep * c1 * (1.0 - smoothstep(0.05, 0.30, min(f, 1.0 - f)));
    // Bañerilla y terrones donde pasa todo el mundo.
    sl += ((texture(uSnowT, wp.xz * 0.31, 3.6).rg * 2.0 - 1.0) * 0.60 + (texture(uRockT, wp.zx * 0.44, 1.0).gr * 2.0 - 1.0) * 0.12 * f3) * worn * ok * f2;
    if (pie.y > 0.01) { // donde anda la gente: nieve apelmazada, a bultos, y en las calles roderas brillantes con el barro que traen los coches
      float pk = pie.y * pis; sl += ((texture(uSnowT, wp.zx * 0.47, 2.4).rg * 2.0 - 1.0) * 0.42 + (texture(uSnowT, wp.xz * 1.27 + 0.3, 2.0).rg * 2.0 - 1.0) * 0.36 * f3) * pk * f2; band -= 0.035 * pk;
      if (cal > 0.01) {
        float l = pd + (texture(uNoiseT, wp.xz * 0.019).r - 0.5) * 1.7, G = 0.0, H = 0.0; for (int i = 0; i < 4; i++) { float x = (l - (i < 2 ? -2.75 : 0.95) - float(i & 1) * 1.62) / 0.155, y = exp(-x * x * x * x * 0.6); H += y; G += x * x * x * y; }
        float bo = smoothstep(4.9, 3.6, abs(pd) + (nzB.g - 0.5) * 1.6), lu = cal * bo * smoothstep(0.30, 0.52, nzB.r * 0.6 + nzA.b * 0.5) * pis, es = texture(uNoiseT, vec2(pd * 0.62, dot(wp.xz, vec2(-g.y, g.x)) * 0.021)).b - 0.5; // es: rastro alargado que dejan las ruedas
        sl += g * lu * (G * 0.36 * (1.0 - smoothstep(0.06, 0.22, fw)) + es * 0.55 * (1.0 - smoothstep(0.05, 0.25, fw))); sucio = cal * bo * sat(0.20 + 0.75 * H * lu + es * 0.9 + (nzB.b - 0.5) * 0.8);
      }
    }
  }
  sl += tr.yz;
  // Macrorrelieve lejano: canales, espolones y placas que el modelo de 4 m no distingue a kilómetros.
  float stp = length(S), wf = smoothstep(500.0, 2600.0, d);
  if (wf > 0.0) { vec4 fr = texture(uRockT, wp.xz * 0.00173), fq = texture(uRockT, wp.zx * 0.0058); sl += ((fr.rg * 2.0 - 1.0) * 0.52 + (fq.gr * 2.0 - 1.0) * 0.26) * wf * smoothstep(0.12, 0.62, stp) * (1.0 - groom) * (1.0 - 0.72 * gFar); }
  vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y));
  vec3 alb = mix(vec3(0.85, 0.885, 0.94), vec3(0.935, 0.945, 0.96), nzB.r * 0.6 + 0.2);
  alb = mix(alb, vec3(0.90, 0.92, 0.955), groom * 0.6);
  alb *= 0.68 * (1.0 - tr.x * 0.12) * (1.0 + 0.05 * tr.w) * (1.0 + cav * 0.20 + band) * (0.94 + 0.10 * nzA.b);
  alb *= mix(vec3(1.0), vec3(0.70, 0.665, 0.62), sucio);
  alb = mix(alb, alb * vec3(0.82, 0.95, 1.10), sat(-cav * 1.2)); // la luz que entra en los huecos sale azul
  float ao = mix(1.0, m.a, 0.85) * (1.0 - tr.x * 0.42) * (1.0 + cav * 0.26) * (1.0 - occ * 0.62);
  { float q = d < 60.0 ? contacto(wp.xz) : 0.0; ao *= 1.0 - q; alb *= 1.0 - (1.0 - (1.0 - q) * (1.0 - occ * 0.62)) * vec3(0.20, 0.14, 0.04); } // al tapar el cielo el sol solo dejaría un cerco pardo: se compensa el tono
  float glit = (1.0 - groom * 0.35) * (1.0 - 0.8 * sucio), spec = 0.05, tapa = 1.0; // tapa: sol que deja pasar el canto de la nieve

  // --- Roca: aflora según la máscara; el propio relieve de la piedra decide el borde con la nieve
  // A kilómetros la decisión roca o nieve se toma a escala de pared, no de repisa: caras enteras y corredores en vez de motas.
  float muro = muroK(length(S), m.r) * (1.0 - gFar), sr = 1.0; vec3 nL = nb;
  float rock = 0.0, mr = m.r * (1.0 - groom), lf = smoothstep(450.0, 1900.0, d) * (1.0 - gFar); vec2 SL = S;
  if (lf > 0.0) { vec2 uvL = wp.xz / 8192.0 + 0.5; mr = mix(mr, sat(textureLod(uMaskT, uvL, 3.0).r * 1.15) * (1.0 - groom), lf); SL = mix(S, textureLod(uSlopeT, uvL, 3.0).rg, lf); }
  mr = sat(mr + wf * 0.42 * smoothstep(0.62, 1.05, stp + (nzA.b - 0.5) * 0.5) * (1.0 - groom));
  if (mr > 0.04) {
    // La cara de los bloques cambia la orientación de base.
    vec2 cs = (t1.ba * 2.0 - 1.0) * 4.0 * mr * (1.0 - smoothstep(500.0, 1400.0, d)) * (1.0 - muro);
    vec3 nc = normalize(vec3(-S.x - cs.x, 1.0, -S.y - cs.y)), nl = lf > 0.0 ? normalize(vec3(-SL.x - cs.x, 1.0, -SL.y - cs.y)) : nc;
    vec3 w = caraW(nb), g0 = vec3(0.0), g1 = g0, g2, g3, gf = g0; const vec3 E8 = vec3(1.0, 0.8, 1.0);
    vec4 r2 = rockTri(pr, w, rx, ry, ${f1(SAL.e2)}, g2), r3 = rockTri(pr.zyx * E8 + 31.0, w.zyx, rx.zyx * E8, ry.zyx * E8, ${f1(SAL.e3)}, g3); g3 = g3.zyx * E8;
    float sale = (r3.a - 0.5) * ${f1(SAL.a3)} + (r2.a - 0.5) * ${f1(SAL.a2)};
    float n1 = 1.0 - smoothstep(60.0, 260.0, d), n2 = 1.0 - smoothstep(250.0, 2400.0, d);
#if HQ
    // De cerca: aristas menudas, fisuras y grano de la piedra.
    float n0 = 1.0 - smoothstep(14.0, 55.0, d); vec3 w0 = pow(abs(mix(nb, nc, 0.85)), vec3(4.0)); w0 /= w0.x + w0.y + w0.z; vec4 r0 = n0 > 0.0 ? rockTri(pr * vec3(1.0, 1.25, 1.0) + 3.0, w0, rx, ry, 0.52, g0) : vec4(0.5);
#else
    float n0 = 1.0 - smoothstep(9.0, 34.0, d); vec3 w0 = w; vec4 r0 = vec4(0.5); // en baja, una sola lectura por la cara que manda
    if (n0 > 0.0) { vec3 a = abs(nb); if (a.y > max(a.x, a.z)) { r0 = textureGrad(uRockT, pr.xz * 0.52, rx.xz * 0.52, ry.xz * 0.52); g0.xz = r0.rg * 2.0 - 1.0; } else if (a.x > a.z) { r0 = textureGrad(uRockT, pr.zy * 0.52, rx.zy * 0.52, ry.zy * 0.52); g0.zy = r0.rg * 2.0 - 1.0; } else { r0 = textureGrad(uRockT, pr.xy * 0.52, rx.xy * 0.52, ry.xy * 0.52); g0.xy = r0.rg * 2.0 - 1.0; } }
#endif
    float n00 = 1.0 - smoothstep(3.0, 14.0, d); vec4 rf0 = vec4(0.5);
#if HQ
    if (n00 > 0.0) { rf0 = rockTri(pr.zyx * vec3(1.0, 1.15, 1.0) + 11.0, w0.zyx, rx.zyx, ry.zyx, 1.9, gf); gf = gf.zyx; } // el grano de la piedra al alcance de la mano
#endif
    vec4 r1 = d < 260.0 ? rockTri(pr + 7.0, mix(w, w0, n0), rx, ry, 0.118, g1) : vec4(0.5);
    float hgt = 0.5 + (nzA.b - 0.5) * 0.7 * (1.0 - n2) + (r2.a - 0.5) * 0.55 * n2 + (r3.a - 0.5) * (0.25 + 0.40 * n2) + (r1.a - 0.5) * 0.24 * n1 + (r0.a - 0.5) * 0.30 * n0;
    // Vetas tumbadas y canales que bajan: agrupan nieve y piedra en trazos largos en vez de en motas.
    vec2 q = w.xz / max(w.x + w.z, 1e-3); q = q * q / dot(q, q);
    vec2 wl = vec2(0.0065, 0.034), wc = vec2(0.0140, 0.0030); float bend = nzA.g * 0.55 + r3.a * 0.10;
    float ledge = pared(wp, q, vec2(0.0, bend), vec2(0.31, bend), wl, dx, dy);
    float chute = pared(wp, q, vec2(bend * 0.6, 0.0), vec2(bend * 0.6, 0.47), wc, dx, dy);
    if (lf > 0.0) { vec2 wg = vec2(0.0046, 0.0011); float cl = pared(wp, q, vec2(bend * 0.5, 0.21), vec2(bend * 0.5, 0.73), wg, dx, dy); chute = mix(chute, 0.5 + (cl - 0.5) * 2.1 + (chute - 0.5) * 0.35, lf); ledge = mix(ledge, 0.5 + (ledge - 0.5) * 0.30, lf); }
    float wd = smoothstep(150.0, 2600.0, d), mid = smoothstep(60.0, 420.0, d); // de lejos los umbrales se ablandan para no motear
    hgt = mix(hgt, 0.5 + (hgt - 0.5) * 0.42, mid) + ((ledge - 0.5) * 0.42 - (chute - 0.5) * 0.34) * (1.0 - 0.6 * gFar);
    float xr = mr * 1.05 + (hgt - 0.52) * 1.6 - 0.535 + 0.6 * muro, cq = 1.0 - smoothstep(20.0, 90.0, d), bw = mix(0.065 + 0.10 * wd, clamp(fwidth(xr) * 0.9, 0.018, 0.16), cq); // de cerca el borde es nítido, sin bajar del tamaño del píxel
    rock = smoothstep(-bw, bw, xr);
    float v = r3.b * 0.40 + r2.b * 0.42 + mix(0.45, r1.b, n1) * 0.42 + (r0.b - 0.47) * 0.50 * n0 + (rf0.b - 0.47) * 0.42 * n00;
    // Estratos horizontales, vetas ocres y chorretones oscuros de agua
    float strat = texture(uNoiseT, vec2(pr.y * 0.0105 + nzA.r * 0.22 + r3.a * 0.05, 0.37)).g;
    float run = texture(uNoiseT, vec2((wp.x + wp.z) * 0.031, wp.y * 0.0036)).g;
    vec3 rc = mix(mix(vec3(0.026, 0.027, 0.032), vec3(0.050, 0.049, 0.051), n0), vec3(0.235, 0.218, 0.205), sat(v * 1.75 - 0.36));
    rc = mix(rc, rc * vec3(1.34, 1.02, 0.72), smoothstep(0.50, 0.72, strat) * 0.75);
    rc = mix(rc, rc * vec3(0.74, 0.84, 0.98), smoothstep(0.50, 0.25, strat) * 0.65);
    rc *= mix(1.0, 0.70, smoothstep(0.55, 0.74, run) * smoothstep(0.85, 0.45, nb.y));
    // Líquenes: manchas pequeñas, amarillentas y negruzcas, que solo se aprecian de cerca.
    if (HQ > 0 && n0 > 0.0) { // corros pequeños, gris verdoso los más y anaranjado alguno
      vec2 lp = vec2(wp.x + wp.y * 0.61, wp.z - wp.y * 0.53); float li = texture(uNoiseT, lp * 0.87).g + (texture(uNoiseT, lp * 0.061).g - 0.5) * 0.55 + (r0.a - 0.5) * 0.30;
      rc = mix(rc, mix(vec3(0.225, 0.232, 0.180), vec3(0.260, 0.150, 0.048), smoothstep(0.58, 0.64, texture(uNoiseT, lp.yx * 0.19 + 0.4).r)), smoothstep(0.725, 0.785, li + (rf0.a - 0.5) * 0.20 * n00) * 0.44 * n0); rc *= 1.0 - 0.35 * smoothstep(0.34, 0.24, li) * n0;
    }
    // Pendiente de la piedra (la de los bloques grandes es la que tiene de verdad la malla) y normal que resulta.
    float k2 = mix(1.0, ${(SAL.a2 * SAL.e2 * 14.34).toFixed(3)}, muro), k3 = mix(0.80, ${(SAL.a3 * SAL.e3 * 14.34).toFixed(3)}, muro) * (1.0 - 0.55 * gFar);
    vec3 G = gf * 0.55 * n00 + g0 * 0.85 * n0 + g1 * (0.80 + 0.25 * n0) * n1 + g2 * k2 * n2 + g3 * k3; G.xz += vec2(0.13, -0.08) * G.y;
    vec3 nr = normalize(nc - G + nc * dot(G, nc)), gL = g3 * k3 + g2 * k2 * n2 * 0.6; nL = normalize(nb - gL + nb * dot(gL, nb));
    // Nieve en repisas y restos helados pegados a la pared.
    vec3 ds = mix(g2 * 0.55 * n2 * (1.0 - 0.6 * mid) + g3 * (0.35 + 0.45 * n2) * (1.0 - 0.6 * gFar), g2 * k2 * n2 * (1.0 - 0.35 * mid) + g3 * k3, muro) + g1 * 0.30 * n1 + g0 * 0.34 * n0;
    // De cerca la nieve se queda donde lo pide la piedra (caras altas y huecos); las repisas dibujadas son para lo que ya no se distingue: en ladera media salían rayas de cebra.
    float le = smoothstep(250.0, 1000.0, d), xd = normalize(nl - ds + nl * dot(ds, nl)).y + ((0.5 - ledge) * 0.62 * mix(0.2, 1.0, le) + (chute - 0.5) * 0.30) * (1.0 - 0.6 * gFar) + ((0.5 - r3.a) * 0.30 + (0.5 - r2.a) * 0.25 * n2) * (1.0 - le) + (nzB.r - 0.5) * 0.16 * (1.0 - mid) - mix(0.69, 0.79 + 0.05 * nb.z, muro) - 0.16 * smoothstep(0.55, 0.78, nb.y) * (1.0 - le), bd = mix(0.05 + 0.05 * wd, clamp(fwidth(xd) * 0.9, 0.02, 0.18), cq), dust = smoothstep(-bd - 0.080 * wd, bd, xd);
    rc = mix(rc, vec3(0.585, 0.605, 0.64), dust);
#if HQ
    if (cq > 0.0) { // la nieve se acaba con un canto que coge luz por un lado y da sombra por el otro
      float so, xs = xr - (r0.a - 0.5) * 0.36 * n0; vec2 e = canto(xs, g2.xz * 0.60 * n2 + g1.xz * 1.15 * n1, 0.30, 0.15, 0.075, so) * cq; n = normalize(n - vec3(e.x, 0.0, e.y));
      tapa = mix(1.0, so, cq * rock); ao *= 1.0 - 0.40 * cq * rock * (1.0 - smoothstep(0.0, 0.14, xs));
    }
#endif
    alb = mix(alb, rc, rock);
    n = normalize(mix(n, normalize(mix(nr, vec3(0.0, 1.0, 0.0), dust * 0.35)), rock));
    ao *= mix(1.0, clamp(0.42 + 0.85 * hgt + (r0.b - 0.47) * 1.15 * n0 + (r1.b - 0.47) * 0.55 * n1, 0.22, 1.35), rock * (1.0 - dust * 0.6) * (1.0 - 0.75 * wd));
    ao *= mix(1.0, clamp(0.70 + 0.15 * sale + (r1.a - 0.5) * 0.5 * n1, 0.30, 1.25), rock * muro);
#if HQ
    if (muro > 0.02 && d < 700.0 && dot(uSunDir, nb) > -0.25) { float px = max(length(rx), length(ry)); sr = mix(1.0, sombraMuro(pr, w, nb, sale, log2(max(vec2(1.0), px / vec2(${(1 / SAL.e3 / 512).toFixed(3)}, ${(1 / SAL.e2 / 512).toFixed(3)})))), muro * (1.0 - smoothstep(420.0, 700.0, d))); }
#endif
    glit *= 1.0 - rock * (1.0 - dust);
    spec = mix(spec, 0.03, rock);
    tr *= 1.0 - rock;
  }
  // --- Hielo del ibón
  if (ice > 0.003) {
    // Hielo negro: grietas que bajan en cortina, burbujas en columnas y nieve que el viento junta en placas con canto.
    vec2 ip = wp.xz, rq = V.xz / 1.31, par = rq / sqrt(1.0 - dot(rq, rq)); // lo que avanza la vista, ya doblada por el hielo, por cada metro que baja
    float px = max(length(dx.xz), length(dy.xz)), cer = (1.0 - smoothstep(30.0, 130.0, d)) * step(0.5, float(HQ)), lej = 1.0 - smoothstep(120.0, 700.0, d);
    float so = 1.0, fd = placas(ip, nzA, nzB, cer) - tr.x * 0.30; vec2 gd = vec2(0.0), el = vec2(0.0);
#if HQ
    if (cer > 0.0) { const float E = 0.22; gd = (vec2(placas(ip + vec2(E, 0.0), nzA, texture(uNoiseT, (ip + vec2(E, 0.0)) * 0.043), cer), placas(ip + vec2(0.0, E), nzA, texture(uNoiseT, (ip + vec2(0.0, E)) * 0.043), cer)) - fd - tr.x * 0.30) / E; }
    float wf2 = clamp(length(gd) * px * 0.9, 0.012, 0.09); el = canto(-fd, -gd, 0.16, 0.055, 0.10, so) * cer;
#else
    float wf2 = clamp(px * 0.30, 0.020, 0.09);
#endif
    float dust = smoothstep(-wf2, wf2, fd), velo = 0.30 * smoothstep(-0.16, 0.02, fd) * (0.30 + 1.0 * texture(uNoiseT, vec2(ip.x * 0.026, ip.y * 0.19)).g), rug = texture(uSnowT, ip * 0.27).b; // velo: polvo fino que corre pegado al hielo
    vec2 wq = (nzB.gb - 0.5) * 1.1 + (nzA.rg - 0.5) * 6.0 + (texture(uSnowT, ip * 0.83).rg - 0.5) * 0.10 * cer; vec4 g0 = grieta((ip + wq) / 15.0);
    float s0 = g0.x * 15.0, a0 = 0.008 + 0.020 * g0.y * rug * 2.0, h0 = max(a0, 0.7 * (abs(dot(dx.xz, g0.zw)) + abs(dot(dy.xz, g0.zw))));
    float raya = (1.0 - smoothstep(0.35 * h0, h0, s0)) * g0.y * max(min(1.0, 1.7 * a0 / h0), 0.20 * lej), bub = 0.0;
    // La grieta es un plano vertical: se ve de canto y, por el lado hacia el que baja la vista, como una cortina blanquecina.
    float cort = exp(-3.2 * s0 / max(-dot(par, g0.zw), 1e-3) / (0.06 + 0.75 * g0.y * rug)) * 0.75 * g0.y;
#if HQ
    vec4 g2 = grieta((ip + wq * 0.5) / 4.6 + 7.0); float s2 = g2.x * 4.6, h2 = max(0.006, 0.7 * (abs(dot(dx.xz, g2.zw)) + abs(dot(dy.xz, g2.zw))));
    raya += (1.0 - smoothstep(0.35 * h2, h2, s2)) * step(0.45, g2.y) * min(1.0, 0.010 / h2) * 0.8; cort += exp(-20.0 * s2 / max(-dot(par, g2.zw), 1e-3)) * 0.35 * step(0.45, g2.y);
    if (d < 45.0) for (int k = 0; k < 4; k++) { // burbujas de gas heladas unas bajo otras
      vec2 q = (ip - par * (0.03 + 0.10 * float(k))) / 0.62, c = floor(q); vec3 r = hash32(c), r2 = hash32(c + 31.0 * float(k + 1)); float R = (0.03 + 0.15 * r.z * r.z) * (0.35 + 0.85 * r2.x), D = length((q - c - 0.25 - 0.5 * r.xy - (r2.yz - 0.5) * 0.12) * vec2(1.0, 0.8 + 0.4 * r2.z)) - R, e2 = px / 0.62 + 0.015;
      bub = max(bub, step(0.60, r.z) * step(0.30, r2.y) * (1.0 - smoothstep(-e2, e2, D)) * (0.55 + 0.35 * smoothstep(-0.6 * R, 0.0, D)) * (1.0 - 0.23 * float(k)));
    }
    bub *= smoothstep(0.50, 0.64, nzB.b) * (1.0 - smoothstep(22.0, 45.0, d));
#endif
    cort *= (0.55 + 0.9 * rug) * (1.0 - smoothstep(18.0, 90.0, d));
    float hond = texture(uNoiseT, (ip - par * 0.8) * 0.0098 + 0.15).r; vec3 ic = mix(vec3(0.009, 0.028, 0.044), vec3(0.040, 0.118, 0.155), smoothstep(0.30, 0.72, hond * 0.7 + nzB.g * 0.3));
    ic = mix(mix(ic, vec3(0.24, 0.36, 0.41), min(cort, 0.85)), vec3(0.50, 0.58, 0.61), min(max(raya, bub * 0.80), 1.0));
    vec3 nv = alb; alb = mix(alb, mix(mix(ic, vec3(0.58, 0.61, 0.65), velo), nv * (0.94 + 0.12 * smoothstep(0.0, 0.14, fd)), dust), ice); tapa = mix(tapa, mix(1.0, 0.30 + 0.70 * so, 1.0 - dust), ice * cer);
    n = normalize(mix(n, normalize(vec3(-(sl - S) * 0.45 * dust, 1.0).xzy + vec3(-el.x, 0.0, -el.y)), ice)); dust = max(dust, max(velo, raya * 0.6));
    spec = mix(spec, 1.0 * (1.0 - dust * 0.94), ice);
    glit *= 1.0 - ice * (1.0 - dust * dust);
  }
  // --- Bosque lejano: a partir de donde ya no se dibujan árboles. Mismo tono medio que los de verdad: copas nevadas que se hacen sombra unas a otras.
  float far = max(smoothstep(uFocus.y, uFocus.z, d), gFuera) * sat(m.b * 1.35), copa = 0.0;
  ao *= 1.0 - 0.30 * m.b;
  if (far > 0.0) {
    vec2 q = wp.xz; // copas sueltas: grano de ~9 m que se funde al alejarse
    float a1 = texture(uNoiseT, q * 0.0071).b, a2 = texture(uNoiseT, q.yx * 0.0193).b, a3 = texture(uNoiseT, q * 0.0013).g, a4 = texture(uNoiseT, q.yx * 0.0034 + 0.2).b;
    float ft = 1.0 - 0.60 * smoothstep(2200.0, 7000.0, d), g = (a1 + a2 - 1.0) * ft, edge = 1.0 - smoothstep(0.45, 0.95, m.b), cov = smoothstep(0.36, 0.56, m.b * 1.45 - g * mix(0.75, 1.3, edge) - (a3 - 0.5) * 0.7 - (a4 - 0.5) * 1.5 * edge);
    copa = far * cov; vec3 fc = mix(vec3(0.245, 0.300, 0.300), vec3(0.330, 0.382, 0.390), smoothstep(0.0, 0.35, V.y)) * max(1.0 + g * 2.2 + (a3 - 0.5) * 0.35, 0.15);
    alb = mix(alb, fc, copa); n = normalize(mix(n, nb, copa * 0.7)); glit *= 1.0 - far;
    copa *= 1.0 - sat(0.40 + g * 0.6 + 0.27 * dot(V.xz, uSunDir.xz)); // parte del sol que se queda en las copas de delante
  }

  // --- Luz
  float sun = mountainSun(wp.xz, gAbove);
  float ndl = dot(n, uSunDir), nbl = dot(nb, uSunDir);
  if (sun > 0.001 && d < 420.0) sun *= mix(sombraSuelo(wp, nb), 1.0, 0.86 * cerrado());
  float sol = sun; sun *= gSurco;
  // Más allá de las sombras dibujadas, el suelo del bosque queda en la penumbra media que darían los árboles.
  if (m.b > 0.02) {
#if SHADOWS == 1
    vec2 bs = abs((uSV0 * vec4(wp, 1.0)).xy - 0.5); float fz = smoothstep(0.34, 0.488, max(bs.x, bs.y)) * (1.0 - far);
#else
    float fz = smoothstep(260.0, 640.0, d) * (1.0 - far);
#endif
    sun *= 1.0 - (1.0 - exp(-0.80 * m.b * m.b * sqrt(1.0 - uSunDir.y * uSunDir.y) / max(uSunDir.y, 0.06))) * fz; ao *= 1.0 - 0.26 * m.b * fz; alb *= mix(vec3(1.0), vec3(0.84, 0.95, 1.08), m.b * fz); }
  sun *= smoothstep(-0.08, 0.10, mix(nbl, dot(nL, uSunDir), muro * rock)) * tapa * sr * (1.0 - copa);
  float dif = sat((ndl + 0.10) / 1.10);
  dif = mix(dif * mix(0.66, 1.0, dif), sat(ndl), rock);
  // Las paredes reciben de vuelta el sol que rebota en la nieve de enfrente: su sombra es gris y con detalle, no negra.
  vec3 reb = uSunCol * vec3(0.92, 0.98, 1.10) * rock * (0.135 - 0.075 * n.y) * (0.40 + 0.60 * min(ao, 1.0));
  vec3 c = alb * (uSunCol * dif * sun + ambient(n, mix(ao, 1.0, 0.18 * rock)) + reb + headlamp(wp, n));
  // Luz que se cuela bajo la nieve: borde de sombra y aristas de las huellas.
  c += mix(vec3(0.04, 0.12, 0.21), vec3(0.085, 0.115, 0.155), uNight) * uSunCol.g * (0.24 * sat(1.0 - abs(ndl) * 2.6) * sun + (0.12 * tr.x + 0.30 * (1.0 - gSurco)) * mix(sun, sol, 0.7)) * (1.0 - rock);
  // Brillo rasante a contraluz.
  float back = pow(max(dot(-V, uSunDir), 0.0), 3.0);
  c += uSunCol * sun * back * pow(1.0 - max(dot(n, V), 0.0), 3.0) * 0.24 * glit;
  if (spec > 0.06) {
    vec3 R = reflect(-V, n);
    R.xz += (nzB.gb - 0.5) * 0.045 + (nzA.rb - 0.5) * 0.03; // el hielo ondula un poco: no es un espejo
    float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    vec3 rf = skyBase(normalize(vec3(R.x, abs(R.y), R.z)));
#if HQ
    // Reflejo de verdad: el rayo rebotado avanza sobre el mapa de alturas hasta dar con la montaña. Si solo la roza, el borde se difumina.
    if (spec * fr > 0.02) {
      vec3 rd = normalize(vec3(R.x, max(R.y, 0.012), R.z)); float t = 12.0, tp = 0.0, gp = 1.0, roz = 1.0, tq = 0.0;
      for (int i = 0; i < (HQ > 1 ? 27 : 15); i++) {
        vec3 q = wp + rd * t; if (max(abs(q.x), abs(q.z)) > 4080.0) break; float ah = altT(q.xz), gh = q.y - ah;
        if (gh < 0.0) {
          for (int k = 0; k < 5; k++) { float tm = mix(tp, t, 0.5), gm = wp.y + rd.y * tm - altT(wp.xz + rd.xz * tm); if (gm < 0.0) { t = tm; gh = gm; } else { tp = tm; gp = gm; } } // afina el choque por mitades
          tq = mix(tp, t, gp / (gp - gh)); roz = 0.0; break;
        }
        if (ah > wp.y + 3.0 && gh / t < roz) { roz = gh / t; tq = t; }
        tp = t; gp = gh; t += HQ > 1 ? max(t * (ah > wp.y + 2.0 ? 0.15 : 0.40), gh * 0.65) : t * 0.46; // sobre el lago a zancadas; cerca de la ladera, paso corto
      }
      float kr = 1.0 - smoothstep(0.0, 0.075, roz);
      if (kr > 0.0) {
        vec3 q = wp + rd * tq; vec2 uv = q.xz / 8192.0 + 0.5; vec2 sq = textureLod(uSlopeT, uv, 1.0).rg; vec4 mq = textureLod(uMaskT, uv, 1.0); vec3 nq = normalize(vec3(-sq.x, 1.0, -sq.y));
        vec3 aq = mix(mix(vec3(0.60, 0.63, 0.68), vec3(0.12, 0.115, 0.11), smoothstep(0.35, 0.75, mq.r)), vec3(0.030, 0.045, 0.045), sat(mq.b * 1.4) * 0.85);
        rf = mix(rf, applyFog(aq * (uSunCol * sat(dot(nq, uSunDir)) * mountainSun(q.xz, 2.0) + ambient(nq, 0.9)), wp + rd * tq * 0.8), kr);
      }
    }
#endif
    c = mix(c, rf, spec * fr);
    // El sol en el hielo: reguero alargado y quebrado, no un disco.
    vec3 Rs = normalize(R + vec3((nzB.b - 0.5) * 0.05, 0.0, (nzB.g - 0.5) * 0.05)), Dl = Rs - uSunDir; Dl.y *= 0.42; float sd = dot(Dl, Dl);
    c += uSunCol * sun * spec * (0.03 + fr) * (exp(-sd * 5200.0) * 26.0 + exp(-sd * 260.0) * 1.1 + exp(-sd * 26.0) * 0.10);
  }
  // Nieve que el viento arrastra a ras de suelo, en hilos largos que serpentean; la racha la levanta a su paso.
  if (d < 260.0) {
    float ra = racha(wp.xz), vv = length(uWind), kw = min(1.0, max(uDrift.z, 0.30 * smoothstep(2350.0, 3000.0, wp.y) * step(0.001, uDrift.z)) * (0.5 + 0.75 * ra) + 0.42 * ra * smoothstep(5.0, 12.0, vv * (1.0 + 0.7 * uRacha.w)) * min(1.0, uDrift.z / max(smoothstep(2.4, 11.0, vv), 0.001))) * (1.0 - smoothstep(110.0, 260.0, d)) * smoothstep(1.5, 9.0, d) * smoothstep(0.66, 0.86, nb.y);
    if (kw > 0.01) {
      vec2 q = vec2(dot(wp.xz, uDrift.xy), wp.z * uDrift.x - wp.x * uDrift.y); q.y += (texture(uNoiseT, vec2(q.x - uDrift.w * 0.7, q.y) * vec2(0.0034, 0.0075)).b - 0.5) * 8.0;
      float a = texture(uNoiseT, vec2((q.x - uDrift.w * 1.5) * 0.0105, q.y * 0.082)).g, b = texture(uNoiseT, vec2((q.x - uDrift.w * 1.15) * 0.0041, q.y * 0.019 + 0.4)).r, h = smoothstep(0.50, 0.80, a * 0.62 + b * 0.46) * kw;
      c = mix(c, 0.86 * (uSunCol * sun * (0.50 + 0.9 * back) + ambient(vec3(0.0, 1.0, 0.0), 1.0)), h * 0.72); glit *= 1.0 - h;
    }
  }
#if HQ
  if (d < 80.0) { float gl = 1.0 - smoothstep(8.0, 80.0, d); c += uSunCol * sun * sparkle(wp, n, V, d) * 12.0 * glit * gl * gl * sat(dot(nb, uSunDir) * 2.6) * (0.10 + 1.3 * smoothstep(0.42, 0.66, nzB.b)); } // en corros y solo de cerca: a lo lejos parecerían estrellas
#endif
  return c;
}
`;

const FINE = 3, LEVELS = 10 + FINE, ROOT = 8192, Q = 16; // FINE = niveles por debajo de 1 m por celda

export class Terrain {
  constructor(hf, textures, maxAniso) {
    this.hf = vista.suelo = hf;
    const F = THREE;
    const hs = new Float32Array(N * N); for (let i = 0; i < hs.length; i++) hs[i] = hf.min + hf.q[i] * hf.esc;
    const ht = suelta(new F.DataTexture(hs, N, N, F.RedFormat, F.FloatType));
    ht.minFilter = ht.magFilter = F.NearestFilter; ht.needsUpdate = true;
    U.uHeightT.value = ht;

    // Pendientes en media precisión con mipmaps calculados a mano.
    let s = slopeTexels(hf), n = N;
    const half = F.DataUtils.toHalfFloat, mips = [];
    while (n >= 1) {
      const u = new Uint16Array(n * n * 2);
      for (let i = 0; i < u.length; i++) u[i] = half(s[i]);
      mips.push({ data: u, width: n, height: n });
      if (n === 1) break;
      const m = n >> 1, d = new Float32Array(m * m * 2);
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let c = 0; c < 2; c++)
        d[(y * m + x) * 2 + c] = (s[(y * 2 * n + x * 2) * 2 + c] + s[(y * 2 * n + x * 2 + 1) * 2 + c] + s[((y * 2 + 1) * n + x * 2) * 2 + c] + s[((y * 2 + 1) * n + x * 2 + 1) * 2 + c]) * 0.25;
      s = d; n = m;
    }
    const st = suelta(new F.DataTexture(mips[0].data, N, N, F.RGFormat, F.HalfFloatType));
    st.mipmaps = mips; st.generateMipmaps = false;
    st.minFilter = F.LinearMipmapLinearFilter; st.magFilter = F.LinearFilter;
    st.wrapS = st.wrapT = F.MirroredRepeatWrapping; st.anisotropy = Math.min(8, maxAniso); st.needsUpdate = true;
    U.uSlopeT.value = st;
    const mt = new F.DataTexture(hf.masks, N, N, F.RGBAFormat, F.UnsignedByteType);
    mt.generateMipmaps = true; mt.minFilter = F.LinearMipmapLinearFilter; mt.magFilter = F.LinearFilter;
    mt.wrapS = mt.wrapT = F.MirroredRepeatWrapping; mt.anisotropy = 4; mt.needsUpdate = true;
    U.uMaskT.value = mt;
    const pt = suelta(new F.DataTexture(hf.pisteMap(), N, N, F.RGFormat, F.FloatType));
    pt.minFilter = pt.magFilter = F.NearestFilter; pt.needsUpdate = true; U.uPisteT.value = pt;
    U.uDetailT.value = textures.detail; U.uDetSlopeT.value = textures.detSlope;
    U.uSnowT.value = textures.snow; U.uRockT.value = textures.rock; U.uNoiseT.value = textures.noise; U.uFarT.value = textures.sierra;
    const L = hf.world.lake;
    U.uLakeY.value = L.y; U.uLakeC.value.set(L.x, L.z, 400);

    this._minmax();
    // Malla: cuadrante de 16×16 celdas instanciado.
    const g = new F.InstancedBufferGeometry(), v = [], ix = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) v.push(i, 0, j);
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) {
      const a = j * (Q + 1) + i, b = a + 1, c = a + Q + 1, d = c + 1;
      if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b);
    }
    g.setAttribute('position', new F.Float32BufferAttribute(v, 3));
    g.setIndex(ix);
    this.max = 2600;
    this.inst = new F.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
    this.inst.setUsage(F.DynamicDrawUsage);
    g.setAttribute('aI', this.inst);
    g.instanceCount = 0;
    this.uRange = { value: new Float32Array(LEVELS) }; this.uR0 = { value: 1 };
    this.setDetail(120);
    this.material = mat({
      uniforms: { uTrailC: U.uTrailC, uRange: this.uRange, uR0: this.uR0, uLodY: (this.uLodY = { value: 0 }), uFino: (this.uFino = { value: 1 }), uBlob: U.uBlob },
      vs: HEIGHT_GLSL + TRAIL_H + PARED_GLSL + ALUD_GLSL + /* glsl */ `
      in vec4 aI; // x, z, tamaño de celda, nivel
      uniform float uRange[${LEVELS}], uR0, uLodY, uFino;
      out vec3 vW, vP; out float vA;
      void main(){
        vec2 g = position.xz, p = aI.xy + g * aI.z, o = p - uCam.xz;
        // El nivel depende solo de la distancia en planta (más la altura a la que se vuela): en una pared de cientos de metros la malla no se abre y sale más fina.
        float r = uRange[int(aI.w + 0.5)], k = sat((sqrt(dot(o, o) + uLodY) - r * 0.84) / (r * 0.14));
        p -= fract(g * 0.5) * 2.0 * aI.z * k;
        float hc = baseH(p), dc = distance(p, uCam.xz), y = hc + farH(p, max(0.0, log2(dc / uR0 * 1.4 / 26.0))).x; // aquí también: sin saltos entre cuadrantes
        vP = vec3(p.x, y, p.y); vec3 sal = vec3(0.0); float dw = distance(vP, uCam);
        if (dw < 900.0) {
          vec2 uvp = p / 8192.0 + 0.5, S = textureLod(uSlopeT, uvp, 0.0).rg; vec4 m = textureLod(uMaskT, uvp, 0.0); float sl = length(S), st = max(abs(p.x), abs(p.y)) < 4090.0 ? muroK(sl, m.r) : 0.0;
          if (st > 0.0) { // e = metros entre vértices a lo largo de la pared: lo que la malla no puede dibujar se queda en el sombreado
            vec3 n = normalize(vec3(-S.x, 1.0, -S.y)); float e = max(max(dw / uR0, aI.z * (0.5 + 0.5 * k)), uFino) * sqrt(1.0 + sl * sl) * 0.6;
            sal = n * st * saliente(estrato(vP), caraW(n), vec2(1.0 - smoothstep(6.0, 16.0, e), 1.0 - smoothstep(1.4, 4.0, e)), log2(max(vec2(1.0), e / vec2(${(1 / SAL.e3 / 512).toFixed(3)}, ${(1 / SAL.e2 / 512).toFixed(3)}))));
          }
          float ice = step(abs(hc - uLakeY), 0.35) * step(distance(p, uLakeC.xy), uLakeC.z);
          vec2 dt = dc < 260.0 ? detH(p) : vec2(0.0);
          y += ((mix(0.17, 0.025, m.g) + m.r * 0.2) * dt.x + m.r * ${CRAG.toFixed(2)} * dt.y * (1.0 - st)) * (1.0 - ice) * (1.0 - smoothstep(170.0, 260.0, dc));
          // Las huellas hunden la malla de verdad junto a la cámara, en media de dos celdas de ancho, pero solo mirándolas desde arriba (ra = seno del ángulo con la ladera): a ras, cada centímetro mal repartido entre vértices saldría en dientes de sierra, y al sombreado le basta.
          vec2 tu = (p - uTrailR.xy) * uTrailR.z; float ra = dot(uCam - vP, vec3(-S.x, 1.0, -S.y)) / (dw * sqrt(1.0 + sl * sl));
          if (dc < 30.0 && ra > 0.25 && max(abs(tu.x), abs(tu.y)) < 0.46) {
            float s = 0.0, e = aI.z * (1.0 + k) * uTrailR.z * 0.5; for (int i = 0; i < 9; i++) { vec2 o = vec2(i % 3, i / 3) - 1.0; s += alto(textureLod(uTrail0, (tu + o * e) * vec2(0.5, 1.0) + vec2(0.75, 0.5), 0.0).rg) * (2.0 - abs(o.x)) * (2.0 - abs(o.y)); }
            y += s * 0.0625 * smoothstep(0.25, 0.65, ra) * (1.0 - smoothstep(18.0, 29.0, dc)) * (1.0 - ice) * mix(1.0, 0.55, m.g);
          }
        }
        vW = vec3(p.x, y, p.y) + sal; vA = aludVer(p, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: HEIGHT_GLSL + GROUND_GLSL + /* glsl */ `
      in vec3 vW, vP; in float vA;
      void main(){
        gAlud = vA; gRel = vP - vW;
        vec2 uv = vP.xz / 8192.0 + 0.5;
        vec2 par = 1.0 - 2.0 * mod(floor(uv), 2.0);
        vec2 S = texture(uSlopeT, uv).rg * par;
        vec4 m = texture(uMaskT, uv);
        vec2 e = abs(vW.xz);
        if (max(e.x, e.y) > 4096.0) { // sierra exterior: sin pistas, más roca en lo empinado y bosque solo abajo
          vec4 f = farH(vW.xz, -1.0); S += f.yz; gAbove = f.x * 0.9; gFar = farW(vW.xz); float w = smoothstep(0.0, 260.0, f.x), st = length(S);
          m.g *= 1.0 - smoothstep(4096.0, 4160.0, max(e.x, e.y)); gFuera = smoothstep(4096.0, 4150.0, max(e.x, e.y));
          m.b = mix(m.b, textureLod(uMaskT, uv, 4.0).b, smoothstep(4096.0, 4260.0, max(e.x, e.y))); // sin el trazado de las pistas, que aquí sale reflejado
          m.r = mix(m.r, max(m.r * 0.5, smoothstep(0.50, 1.02, st + (0.5 - f.w) * 0.35 + (texture(uNoiseT, vW.xz * 0.0011).g - 0.5) * 0.55)), w);
          m.b *= 1.0 - smoothstep(1650.0, 2150.0, vW.y + (texture(uNoiseT, vW.xz * 0.0007).r - 0.5) * 500.0); m.a = mix(m.a, 0.62 + 0.38 * smoothstep(0.1, 0.6, f.w), w);
        }
        vec3 c = shadeGround(vW, S, m, 0.0);
        outColor = finish(applyFog(c, vW), 1.0);
      }`,
    });
    this.mesh = new F.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.frustum = new F.Frustum();
    this.box = new F.Box3();
    this.pv = new F.Matrix4();
    this.L = new Float32Array(this.max * 5); this.ord = []; this.n = 0; // cuadrantes: x, z, celda, nivel y distancia
  }

  /** r0 = radio (m) al que llega la malla de un metro; más grande = más detalle. cerca = radio de la más fina: junto a la cámara la nieve es lisa y sobra malla, así que los niveles finos se quedan en lo justo para que cada uno acabe de fundirse dentro de sus cuadrantes. */
  setDetail(r0, fine = FINE, cerca = 0) {
    const R = this.uRange.value; this.uR0.value = r0; this.first = FINE - fine; if (this.uFino) this.uFino.value = 2 ** -fine; this.fino = 2 ** -fine;
    for (let l = 0; l < LEVELS; l++) R[l] = r0 * 2 ** (l - FINE); if (cerca) for (let l = this.first, r = cerca; r < 0.88 * R[l]; l++) { R[l] = r; r = (r + 45.3 * 2 ** (l - FINE)) / 0.84; }
  }

  /** Filtrado de las texturas de detalle vistas de refilón: es lo que más cuesta del suelo en una gráfica modesta. */
  nitidez(n) { for (const k of ['uSnowT', 'uRockT', 'uDetSlopeT']) { const t = U[k].value; if (t.anisotropy !== n) { t.anisotropy = n; t.needsUpdate = true; } } }

  _minmax() {
    // Pirámide de mínimos/máximos: nivel 0 = bloques de 16 m más dos muestras alrededor (la superficie es una curva entre muestras: en una pared se sale del bloque por decenas de metros).
    let n = N / 4, lo = new Float32Array(n * n).fill(1e9), hi = new Float32Array(n * n).fill(-1e9);
    const { q: h, min, esc } = this.hf, A = new Float32Array(n), B = new Float32Array(n);
    for (let j = 0; j < N; j++) {
      for (let b = 0, o = j * N; b < n; b++) { let l = 1e9, m = -1e9; for (let i = Math.max(0, b * 4 - 2), e = Math.min(N, b * 4 + 6); i < e; i++) { const v = h[o + i]; if (v < l) l = v; if (v > m) m = v; } A[b] = l; B[b] = m; }
      for (let q = Math.max(0, (j - 2) >> 2), e = Math.min(n - 1, (j + 2) >> 2); q <= e; q++) for (let b = 0, k = q * n; b < n; b++, k++) { if (A[b] < lo[k]) lo[k] = A[b]; if (B[b] > hi[k]) hi[k] = B[b]; }
    }
    for (let k = 0; k < n * n; k++) { lo[k] = min + lo[k] * esc; hi[k] = min + hi[k] * esc; }
    this.mm = [{ n, lo, hi }];
    while (n > 1) {
      const m = n >> 1, a = new Float32Array(m * m).fill(1e9), b = new Float32Array(m * m).fill(-1e9);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j >> 1) * m + (i >> 1), q = j * n + i; if (lo[q] < a[k]) a[k] = lo[q]; if (hi[q] > b[k]) b[k] = hi[q]; }
      lo = a; hi = b; n = m;
      this.mm.push({ n, lo, hi });
    }
  }
  _bounds(x, z, size, box) {
    const lv = Math.max(0, Math.round(Math.log2(size / 16))), { n, lo, hi } = this.mm[Math.min(lv, this.mm.length - 1)];
    const bs = Math.max(16, size); let i = Math.floor((x + HALF) / bs), j = Math.floor((z + HALF) / bs);
    const p = 2 * n;
    i = ((i % p) + p) % p; j = ((j % p) + p) % p;
    if (i >= n) i = p - 1 - i;
    if (j >= n) j = p - 1 - j;
    const k = j * n + i;
    const far = x < -HALF || z < -HALF || x + size > HALF || z + size > HALF; box.min.set(x - 5, lo[k] - 6, z - 5); box.max.set(x + size + 5, hi[k] + 6 + (far ? FAR_H : 0), z + size + 5); // la piedra de las paredes sobresale
  }

  /** Altura (m) de la cámara sobre lo más alto que tiene alrededor. */
  _vuelo(cam) {
    const { n, hi } = this.mm[0], c = (v) => { const p = 2 * n; v = ((Math.floor((v + HALF) / 16) % p) + p) % p; return v >= n ? p - 1 - v : v; }; let m = -1e9;
    for (let a = -48; a <= 48; a += 16) for (let b = -48; b <= 48; b += 16) m = Math.max(m, hi[c(cam.z + a) * n + c(cam.x + b)]);
    return Math.max(0, cam.y - m);
  }
  _select(x, z, size, lv, cam) {
    const b = this.box;
    this._bounds(x, z, size, b);
    const dx = Math.max(x - cam.x, 0, cam.x - x - size), dz = Math.max(z - cam.z, 0, cam.z - z - size), d = Math.sqrt(dx * dx + dz * dz + this.uLodY.value);
    if (d > this.uRange.value[lv] && lv < LEVELS - 1) return false;
    if (!this.frustum.intersectsBox(b)) return true;
    const h = size / 2; if (size < 2100 && vista.tapa(x + h, z + h, size * 0.708, b.max.y)) return true; // detrás del monte
    if (lv === this.first || d > this.uRange.value[lv - 1]) {
      for (let q = 0; q < 4; q++) this._emit(x + (q & 1) * h, z + (q >> 1) * h, h, lv, d);
      return true;
    }
    for (let q = 0; q < 4; q++) {
      const cx = x + (q & 1) * h, cz = z + (q >> 1) * h;
      if (!this._select(cx, cz, h, lv - 1, cam)) this._emit(cx, cz, h, lv, d);
    }
    return true;
  }
  _emit(x, z, half, lv, d) {
    if (half >= 16) { this._bounds(x, z, half, this.box); if (!this.frustum.intersectsBox(this.box) || vista.tapa(x + half / 2, z + half / 2, half * 0.708, this.box.max.y)) return; }
    if (this.n >= this.max) return; const L = this.L, o = this.n++ * 5; L[o] = x; L[o + 1] = z; L[o + 2] = half / Q; L[o + 3] = lv; L[o + 4] = d;
  }

  update(camera) {
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    const cam = camera.position, R = 2, v = this._vuelo(cam), q = this.vuelo; this.vuelo = q === undefined || Math.abs(v - q) > 60 ? v : q + (v - q) * 0.15; this.uLodY.value = this.vuelo ** 2;
    this.n = 0;
    const ci = Math.floor((cam.x + HALF) / ROOT), cj = Math.floor((cam.z + HALF) / ROOT);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) this._select(-HALF + i * ROOT, -HALF + j * ROOT, ROOT, 8 + FINE, cam);
    const { n, L, ord } = this, a = this.inst.array; ord.length = n; for (let i = 0; i < n; i++) ord[i] = i * 5;
    ord.sort((i, j) => L[i + 4] - L[j + 4]); // de cerca a lejos: lo tapado no se sombrea
    for (let i = 0; i < n; i++) { const o = ord[i], q = i * 4; a[q] = L[o]; a[q + 1] = L[o + 1]; a[q + 2] = L[o + 2]; a[q + 3] = L[o + 3]; }
    this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, n * 4); this.inst.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
    this.count = n;
  }
}
void SIZE; void CELL;
