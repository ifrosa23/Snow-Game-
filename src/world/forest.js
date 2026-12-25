// Bosque nevado de abetos y alerces: malla de ramas cerca del jugador, siluetas orientadas a media distancia.
import { THREE, U, mat, poda, LIT } from '../gfx/shared.js';
import { SHADOW_NEAR, SHADOW_FAR } from '../gfx/shadows.js';
import { Copias } from '../gfx/vista.js';
import { rng, hash2, clamp, lerp, smooth, manchas } from '../core/util.js';
import { HALF, SIZE } from './height.js';
import { luego } from '../core/taller.js';
import { ramas } from './ramas.js';
import { VIENTO_GLSL } from './viento.js';

const CH = 256, NC = SIZE / CH, STEP = 7.6;
export const HUECOS = 32; // árboles que pueden estar sacudidos o descargados a la vez (sacudidas.js)
export const ABETO_PLAZA = [-112, 2104, 13.4]; // el de las luces, en Valdenieve
const SUELTO = `step(4.0, distance(aP.xz, vec2(${ABETO_PLAZA[0]}.0, ${ABETO_PLAZA[1]}.0)))`; // ese no se cimbrea: sus bolas están fijas

// Relevo entre árbol detallado y lejano: cada uno cambia a su propia distancia y en pocos metros, para que casi nunca se vea la trama.
const RELEVO = 'float relevo(float d, float r, vec4 l){ float w = l.y * 0.28; return clamp((d - l.x + l.y - fract(r * 53.1) * (l.y - w)) / w, 0.0, 1.0); }';

// Porte: ninguna mata sale igual que otra. Las celdas de matas llevan uLod.z = 1; los árboles del bosque, no.
const PORTE = 'vec3 porte(float r, vec4 l){ return l.z > 1.5 ? vec3(1.0) : vec3(0.84 + 0.42 * fract(r * 13.7), 0.80 + 0.42 * fract(r * 29.3), 1.0); }';

// Las matas bajas (uLod.w = 2) siguen la ladera: cada punto sube o baja lo que el suelo de debajo.
const LADERA = `uniform highp sampler2D uHeightT; float altB(vec2 xz){ vec2 f = (xz + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(f)); f -= vec2(i); return mix(mix(texelFetch(uHeightT, i, 0).r, texelFetch(uHeightT, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeightT, i + ivec2(0, 1), 0).r, texelFetch(uHeightT, i + ivec2(1, 1), 0).r, f.x), f.y); }
float ladera(vec2 c, vec2 o, vec4 l){ return l.z > 1.5 || l.w < 1.5 ? 0.0 : altB(c + o) - altB(c); }`;

/** Movimiento de un árbol de cerca; lo comparten el dibujo y su sombra. aB = de qué rama es cada vértice: hacia dónde sale (x, z), a qué altura y un azar.
 *  Un árbol tocado lleva en la parte entera de aR.y el hueco donde está su sacudida: uSA = vaivén de la punta (m), fuerza y segundos desde el golpe; uSB = lado y altura del golpe y hasta dónde ha descargado. */
const MECE = /* glsl */ `
in vec4 aP, aB; in vec2 aR; uniform vec4 uSA[${HUECOS}], uSB[${HUECOS}];
// Lo que se desplaza un vértice (m). p: posición ya girada y a escala; h: altura (0..1); rb: rumbo de su rama; carga: nieve que le queda (0..1).
vec3 mece(vec3 p, float h, vec2 rb, out float carga){
  float v = length(uWind), s = v * soplo(aP.xz), r = length(p.xz), f = uTime * (4.1 + 2.7 * aB.w) + aB.w * 37.0 + aB.z * 5.0 + aR.x * 40.0; vec2 T = cimbreo(aP.xz, aP.w, aR.x, s) * ${SUELTO};
  carga = 1.0; if (aR.y >= 1.0) T += uSA[int(aR.y) - 1].xy;
  vec3 o = vec3(T.x, 0.0, T.y) * h * h;
  o.y += r * s * 0.0034 * sin(f) * (0.7 + 0.3 * sin(uTime * 1.3 + aB.w * 20.0)); o.xz += uWind / max(v, 0.01) * r * s * 0.0032 * (1.0 + 0.6 * sin(f * 0.7 + 1.0)); // las puntas aletean y se van con el aire
  if (aR.y >= 1.0) {
    vec4 A = uSA[int(aR.y) - 1], B = uSB[int(aR.y) - 1]; float dy = aB.z - B.z, q = (dy > 0.0 ? dy * 1.5 : -dy * 0.7) + (0.5 - 0.5 * dot(rb, B.xy)) * 0.5 * (1.0 - 0.6 * aB.z), t = A.w - q * 0.32; // la sacudida llega antes a lo de al lado
    if (t > 0.0) { float e = r * A.z * exp(-2.1 * t) / (1.0 + 1.6 * q); o.y -= e * 0.34 * sin(t * (12.0 + 5.0 * aB.w)); o.xz -= rb * e * 0.10 * sin(t * (9.0 + 4.0 * aB.w)); }
    carga = smoothstep(B.w - 0.10, B.w + 0.10, q + aB.w * 0.30); o.y += r * 0.17 * (1.0 - carga); // sin el peso la rama sube
  }
  vec3 k = aP.xyz + p + o - uHero; float e = smoothstep(1.25, 0.2, length(k * vec3(1.0, 0.62, 1.0))) * min(1.0, r * 1.5); o += normalize(k - vec3(0.0, 0.35, 0.0)) * e * 0.62; // las ramas se abren al paso del deportista
  return o;
}`;

/** Constructor de láminas de rama. */
function malla() {
  const P = [], Nn = [], Uv = [], C = [], I = [], B = []; let rb = [1, 0, 0, 0];
  const rama = (dx, dz, y, z) => { rb = [dx, dz, y, z % 1]; }; // la que se está poniendo
  const quad = (a, b, w0, w1, side, up, v0, ao, tip) => {
    const k = P.length / 3;
    for (const [p, w, u] of [[a, w0, 0.0], [b, w1, 1]]) for (const s of [-1, 1]) {
      const x = p[0] + side[0] * w * s, y = p[1] + side[1] * w * s, z = p[2] + side[2] * w * s;
      P.push(x, y, z);
      const l = Math.hypot(x, z) + 1e-4;
      const n = [x / l * 0.72 + up[0] * 0.35, 0.42 + up[1] * 0.35, z / l * 0.72 + up[2] * 0.35], q = Math.hypot(...n);
      Nn.push(n[0] / q, n[1] / q, n[2] / q);
      Uv.push(lerp(tip[0], tip[1], u), v0 + (s * 0.5 + 0.5) * 0.496 + 0.002);
      C.push(ao * (0.45 + 0.55 * u)); B.push(...rb);
    }
    I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  };
  // Rama principal: lámina doblada a dos aguas, con los bordes caídos por el peso de la nieve.
  const branch = (pts, side, up, v0, fold) => {
    const k = P.length / 3;
    for (const [p, w, u, ao] of pts) for (const s of [-1, 0, 1]) {
      const x = p[0] + side[0] * w * s, y = p[1] + side[1] * w * s - Math.abs(s) * w * fold, z = p[2] + side[2] * w * s, l = Math.hypot(x, z) + 1e-4;
      P.push(x, y, z); const n = [x / l * 0.62 + up[0] * 0.35 + side[0] * s * 0.34, 0.50 + up[1] * 0.35, z / l * 0.62 + up[2] * 0.35 + side[2] * s * 0.34], q = Math.hypot(...n); Nn.push(n[0] / q, n[1] / q, n[2] / q);
      Uv.push(u, v0 + (s * 0.5 + 0.5) * 0.496 + 0.002); C.push(ao); B.push(...rb);
    }
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const o = k + a * 3 + b; I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); }
  };
  const tronco = (y1, w0, w1, S = 6) => {
    const k = P.length / 3;
    for (const [y, w] of [[-0.06, w0], [y1, w1]]) for (let j = 0; j < S; j++) { const a = (j / S) * 6.283; P.push(Math.cos(a) * w, y, Math.sin(a) * w); Nn.push(Math.cos(a), 0, Math.sin(a)); Uv.push(-1, 0); C.push(0.7); B.push(0, 0, 0, 0); }
    for (let j = 0; j < S; j++) { const a = k + j, b = k + ((j + 1) % S); I.push(a, a + S, b, b, a + S, b + S); }
  };
  const geo = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
    g.setAttribute('aAo', new THREE.Float32BufferAttribute(C, 1)); g.setAttribute('aB', new THREE.BufferAttribute(Int8Array.from(B, (v) => Math.round(v * 127)), 4, true));
    g.setIndex(I);
    return g;
  };
  return { rama, quad, branch, tronco, geo };
}

/** Pino negro achaparrado: un montículo irregular de tres copas bajas, de ramas que se arquean y se vencen bajo la nieve y vuelven a levantar la punta. */
function bushGeometry(seed) {
  const r = rng(seed), { quad, branch, geo, rama } = malla();
  for (const [cx, cz, R, H, n] of [[0, 0, 0.86, 0.74, 24], [0.56, 0.24, 0.62, 0.50, 15], [-0.40, 0.50, 0.58, 0.42, 13]]) {
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n, a = j * 2.399 + r() * 0.5, L = R * (0.50 + 0.55 * Math.sqrt(f)) * (0.82 + 0.36 * r()), h = H * (1 - 0.38 * f) * (0.86 + 0.28 * r()), dx = Math.cos(a), dz = Math.sin(a), roll = (r() - 0.5) * 0.8, w = R * (0.20 + 0.09 * r()), tu = (r() - 0.5) * 0.3, bx = -dz * tu * L, bz = dx * tu * L, q = (t, y) => [cx + dx * L * t + bx * t * t, y, cz + dz * L * t + bz * t * t], sl = 0.35 + 0.5 * f;
      rama(dx, dz, h, j * 0.618 + cx);
      branch([[q(0.05, h * 0.74), w * 0.55, 0.04, 0.45], [q(0.36, h), w * 0.95, 0.36, 0.72], [q(0.72, h * 0.74), w, 0.70, 0.92], [q(1.0, h * 0.34 + 0.09 * r() - 0.02), w * 0.62, 1, 1]], [-dz * Math.cos(roll), Math.sin(roll), dx * Math.cos(roll)], [dx * sl, 1, dz * sl], f < 0.45 || r() < 0.72 ? 0 : 0.5, 0.30);
    }
    for (let j = 0; j < 7; j++) { const a = j * 0.9 + 0.4, dx = Math.cos(a), dz = Math.sin(a), l = R * 0.74; rama(dx, dz, 0.2, j * 0.618); quad([cx + dx * 0.04, H * 0.60, cz + dz * 0.04], [cx + dx * l, -0.05, cz + dz * l], R * 0.30, R * 0.46, [-dz, 0, dx], [dx, 0.4, dz], 0.5, 0.22, [0.14, 0.86]); } // forro oscuro por dentro: entre las ramas no se ve la nieve de detrás
  }
  return geo();
}

/** Abeto por verticilos de ramas caídas. Altura unitaria ~1 (se escala por instancia). */
function treeGeometry(seed, { whorls, per, radius, droop, top }) {
  const r = rng(seed), { rama, quad, branch, tronco, geo } = malla();
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1), y = 0.09 + 0.86 * Math.pow(t, 0.92), R = radius * Math.pow(1 - t * 0.93, 0.86) * (0.86 + 0.28 * r());
    const n = Math.max(3, Math.round(per * (1 - t * 0.35))), a0 = r() * 6.28;
    for (let j = 0; j < n; j++) {
      const a = a0 + (j / n) * 6.283 + (r() - 0.5) * 0.45, L = R * (0.8 + r() * 0.35), dx = Math.cos(a), dz = Math.sin(a);
      const dr = droop * (0.55 + 0.7 * (1 - t)) * (0.8 + r() * 0.4), yy = y + (r() - 0.5) * 0.03;
      const m = [dx * L * 0.52, yy - dr * L * 0.30, dz * L * 0.52], e = [dx * L, yy - dr * L * 0.92, dz * L], s0 = [0, yy, 0];
      const roll = (r() - 0.5) * 0.9, side = [-dz * Math.cos(roll), Math.sin(roll), dx * Math.cos(roll)];
      const v0 = r() < 0.78 ? 0 : 0.5, w = L * 0.34, up = [dx * dr * 0.6, 1, dz * dr * 0.6], ao = 0.62 + 0.38 * t; rama(dx, dz, yy, i * 0.377 + j * 0.618);
      branch([[s0, w * 0.80, 0.0, ao * 0.50], [m, w * 1.06, 0.5, ao * 0.80], [e, w * 0.86, 1.0, ao]], side, up, v0, 0.30 + 0.30 * r());
    }
    // Ramas interiores, cortas y oscuras: tapan el tronco.
    for (let j = 0; j < 5 && t < 0.95; j++) {
      const a = a0 + 0.4 + (j / 5) * 6.283 + r() * 0.5, L = R * 0.56, dx = Math.cos(a), dz = Math.sin(a), yy = y + 0.02 + r() * 0.03, dr = droop * 1.15; rama(dx, dz, yy, i * 0.531 + j * 0.618);
      quad([0, yy, 0], [dx * L, yy - dr * L, dz * L], L * 0.42, L * 0.5, [-dz, 0, dx], [0, 0.6, 0], 0.5, 0.50 + 0.3 * t, [0.12, 0.9]);
    }
  }
  // Copa: láminas verticales cruzadas.
  for (let j = 0; j < 3; j++) { const a = (j / 3) * 3.1416, s = [Math.cos(a), 0, Math.sin(a)]; rama(s[0], s[2], 0.95, j * 0.4); quad([0, 0.90 - top, 0], [0, 1.035, 0], 0.024, 0.005, s, [0, 1, 0], j ? 0.5 : 0, 0.95, [0.62, 1]); }
  tronco(0.9, 0.021, 0.005); return geo();
}

/** Alerce en invierno: el tronco a la vista y ramas sueltas repartidas en espiral, que abajo se vencen y levantan la punta y arriba suben. */
function alerceGeometry(seed) {
  const r = rng(seed), { rama, quad, branch, tronco, geo } = malla(), n = 148;
  for (let i = 0; i < n; i++) {
    const t = Math.pow((i + 0.5) / n, 0.76), y = 0.11 + 0.85 * t + (r() - 0.5) * 0.016, R = 0.235 * Math.pow(1 - t * 0.92, 0.80) * (0.50 + 0.62 * r()), a = i * 2.39996 + (r() - 0.5) * 0.9, dx = Math.cos(a), dz = Math.sin(a), dr = lerp(0.52, -0.30, smooth(0, 0.9, t)) + (r() - 0.5) * 0.18;
    const q = (u, v) => [dx * R * u, y - R * v, dz * R * u], roll = (r() - 0.5) * 1.5, w = R * (0.27 + 0.12 * r()); rama(dx, dz, y, i * 0.618);
    branch([[q(0, 0), w * 0.75, 0, 0.78], [q(0.55, dr * 0.46), w, 0.5, 0.92], [q(1, dr * 0.62 - 0.06), w * 0.85, 1, 1]], [-dz * Math.cos(roll), Math.sin(roll), dx * Math.cos(roll)], [dx * 0.2, 1, dz * 0.2], r() < 0.55 ? 0 : 0.5, 0.15 + 0.50 * r());
  }
  for (let j = 0; j < 3; j++) { const a = (j / 3) * 3.1416, s = [Math.cos(a), 0, Math.sin(a)]; rama(s[0], s[2], 0.95, j * 0.4); quad([0, 0.88, 0], [0, 1.03, 0], 0.030, 0.008, s, [0, 1, 0], j ? 0.5 : 0, 0.95, [0.62, 1]); }
  tronco(0.985, 0.0150, 0.0015); return geo();
}

const HEIGHTS = [12.5, 10.5, 14.5], LARCH = 3; // el alerce es el cuarto tipo
/** Siembra el bosque según la máscara. Por celda de 256 m, o null: P = x, y, z y altura de cada árbol, R = azar y tipo, y `de` = por dónde empieza cada cuadro de 16 m, que van seguidos. No necesita GPU. */
export function sowTrees(hf) {
  const cells = Array.from({ length: NC * NC }, () => []), M = (SIZE / STEP) | 0;
  let count = 0;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const h1 = hash2(i, j), h2 = hash2(i + 9001, j), h3 = hash2(i, j + 7717);
    const x = -HALF + (i + 0.12 + 0.76 * h1) * STEP, z = -HALF + (j + 0.12 + 0.76 * h2) * STEP;
    const xi = ((x + HALF) / 4) | 0, zi = ((z + HALF) / 4) | 0, t = hf.masks[(zi * 2048 + xi) * 4 + 2] / 255;
    if (t < 0.12 || h3 > t * 1.05 - 0.06) continue;
    const y = hf.at(x, z), alt = clamp((y - 1500) / 520), h4 = hash2(i * 3 + 1, j * 5 + 2);
    const s = lerp(1.12, 0.62, alt * alt) * (0.62 + 0.62 * Math.pow(h4, 0.8)) * (t < 0.5 ? 0.82 : 1);
    const kind = h4 < 0.42 ? 0 : h4 < 0.74 ? 1 : 2;
    const c = Math.min(NC - 1, ((z + HALF) / CH) | 0) * NC + Math.min(NC - 1, ((x + HALF) / CH) | 0);
    // Los alerces van por rodales, sobre todo hacia el límite del bosque; abajo hay alguno suelto.
    const rodal = 0.65 * manchas(x / 210 + 7, z / 210) + 0.35 * manchas(x / 74, z / 74 + 5), ale = hash2(i + 331, j * 7 + 4) < 0.02 + 0.80 * smooth(0.50, 0.68, rodal) * smooth(1450, 1740, y) * (1 - smooth(2140, 2240, y));
    cells[c].push(x, y - 0.18, z, s * HEIGHTS[kind], ale ? LARCH : kind, h1);
    count++;
  }
  { const [x, z, h] = ABETO_PLAZA; cells[(((z + HALF) / CH) | 0) * NC + (((x + HALF) / CH) | 0)].unshift(x, hf.at(x, z) - 0.1, z, h, 1, 0.31); count++; }
  return { count, cells: cells.map((l) => {
    const n = l.length / 6; if (!n) return null; const P = new Float32Array(n * 4), R = new Float32Array(n * 2), de = new Uint16Array(257), q = (o) => (((l[o + 2] + HALF) >> 4) & 15) * 16 + (((l[o] + HALF) >> 4) & 15);
    for (let o = 0; o < l.length; o += 6) de[q(o) + 1]++; for (let k = 0; k < 256; k++) de[k + 1] += de[k]; const va = de.slice();
    for (let o = 0; o < l.length; o += 6) { const k = va[q(o)]++; P[k * 4] = l[o]; P[k * 4 + 1] = l[o + 1]; P[k * 4 + 2] = l[o + 2]; P[k * 4 + 3] = l[o + 3]; R[k * 2] = l[o + 5]; R[k * 2 + 1] = l[o + 4]; }
    return { P, R, de };
  }) };
}

const DITHER = /* glsl */ `float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
// Trama para lo que es más fino que un píxel, pegada a la rama y no a la pantalla: al moverse la cámara viaja con el árbol y no hierve. p, en texeles; el grano mide siempre un píxel.
const TRAMA = /* glsl */ `
float trama(vec2 p){
  vec2 dx = dFdx(p), dy = dFdy(p); float l = 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6)), f = fract(l), e = exp2(-floor(l)), x = mix(hash12(floor(p * e) + 0.5), hash12(floor(p * e * 0.5) + 7.5), f), m = max(min(f, 1.0 - f), 1e-3);
  return x < m ? x * x / (2.0 * m * (1.0 - m)) : x < 1.0 - m ? (x - 0.5 * m) / (1.0 - m) : 1.0 - (1.0 - x) * (1.0 - x) / (2.0 * m * (1.0 - m)); // la mezcla de dos azares no sale pareja: se endereza
}`;
const ALPHA = /* glsl */ `
float alphaFix(sampler2D t, vec2 uv, float a, float size){
  vec2 dx = dFdx(uv) * size, dy = dFdy(uv) * size;
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-8));
  return a * (1.0 + lod * 0.28);
}`;

export class Forest {
  constructor(hf) {
    this.hf = hf;
    this.near = 95; this.far = 2300; this.moved = new THREE.Vector3(1e9, 0, 0);
    this.group = new THREE.Group();
    this.uLod = { value: new THREE.Vector4(this.near, 14, this.far, 420) };
    this.kinds = [
      { h: HEIGHTS[0], geo: treeGeometry(3, { whorls: 17, per: 8, radius: 0.215, droop: 0.66, top: 0.02 }) },
      { h: HEIGHTS[1], geo: treeGeometry(11, { whorls: 14, per: 9, radius: 0.265, droop: 0.55, top: 0.0 }) },
      { h: HEIGHTS[2], geo: treeGeometry(27, { whorls: 19, per: 7, radius: 0.175, droop: 0.8, top: 0.02 }) },
      { h: 12.5, geo: alerceGeometry(41) },
    ];
    this.bush = bushGeometry(9);
    const T = (arbol, fina, bajo) => { const [tex, nor] = [0, 1].map(() => { const t = new THREE.DataTexture(null, 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t; }); luego((r) => { for (const [t, data] of [[tex, r.col], [nor, r.nor]]) { t.image = { data, width: r.W, height: r.H }; t.needsUpdate = true; } }, 'ramas', ramas, arbol); return { tex, nor, fina, bajo: new THREE.Vector3(...bajo) }; }, ab = T('abeto', 0, [0.046, 0.067, 0.043]), al = T('alerce', 1, [0.150, 0.120, 0.088]); this.kinds.forEach((k, i) => { k.rama = i === LARCH ? al : ab; }); // fina: entre sus ramillas se ve lo de detrás; bajo: lo más clara que se ve una rama por debajo
    const V4 = () => ({ value: Array.from({ length: HUECOS }, () => new THREE.Vector4()) }); this.uSA = V4(); this.uSB = V4(); this.huecos = new Map(); // árbol (por su x en coma flotante corta) → hueco
    const sown = sowTrees(hf);
    this.cells = sown.cells; this.count = sown.count;
    this._impostors();
    this._near();
    this._far();
  }

  /** Prepara el atlas con el retrato de cada tipo de árbol, para las siluetas lejanas. Lo hace `retrata`, una sola vez y ya con las ramas pintadas. */
  _impostors() {
    const W = 256, H = 512, K = this.kinds, rt = new THREE.WebGLRenderTarget(W * K.length, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 });
    rt.texture.anisotropy = 4; this.atlas = rt.texture;
    const m = mat({
      uniforms: { uBr: { value: null }, uBn: { value: null }, uCorte: { value: 0 }, uBajo: { value: null } }, side: THREE.DoubleSide, defines: { TONEMAP_INLINE: 0, SHADOWS: 0 },
      vs: 'in float aAo; out vec2 vUv; out float vA; out vec3 vN; void main(){ vUv = uv; vA = aAo; vN = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
      fs: `uniform sampler2D uBr, uBn; uniform float uCorte; uniform vec3 uBajo; in vec2 vUv; in float vA; in vec3 vN;
      void main(){
        if (vUv.x < -0.5) { outColor = vec4(uCorte > 0.0 ? vec3(0.30, 0.23, 0.19) : vec3(0.35, 0.31, 0.27), 1.0); return; }
        vec4 t = texture(uBr, vUv);
        if (t.a < (uCorte > 0.0 ? uCorte : fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + vUv.x * 91.7 + gl_FragCoord.z * 57.0) * 43758.5))) discard; // lo ralo, al azar: al encoger el retrato queda la transparencia justa
        float top = smoothstep(-0.16, 0.10, normalize(cross(dFdx(vN), dFdy(vN))).y); vec4 b = texture(uBn, vUv);
        outColor = vec4(mix(mix(t.rgb, uBajo, b.b * 0.9) * 0.8, t.rgb, top) * mix(0.55, 1.0, vA) * mix(0.85, 1.0, b.a), 1.0);
      }`,
    });
    const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.27, 0.27, 1.04, -0.04, -2, 2), mesh = new THREE.Mesh(this.kinds[0].geo, m);
    s.add(mesh); this.retrata = (renderer) => {
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x3c4a48, 0); renderer.clear();
    const ac = renderer.autoClear; renderer.autoClear = false;
    K.forEach((k, i) => { mesh.geometry = k.geo; const u = m.uniforms, al = i === LARCH; u.uBr.value = k.rama.tex; u.uBn.value = k.rama.nor; u.uCorte.value = al ? 0 : 0.45; u.uBajo.value = al ? new THREE.Vector3(0.40, 0.35, 0.29) : new THREE.Vector3(0.16, 0.20, 0.165); m.uniformsNeedUpdate = true; rt.viewport.set(i * W, 0, W, H); rt.scissor.set(i * W, 0, W, H); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(s, cam); });
    renderer.autoClear = ac; renderer.setRenderTarget(null); renderer.setClearColor(old, oa); m.dispose(); this.retrata = null;
    };
  }

  /** Material de rama y su sombra; uLod decide a qué distancia se retira y `rama` son sus texturas. */
  nearMaterials(uLod, rama = this.kinds[0].rama) {
    const S = { uSA: this.uSA, uSB: this.uSB }, m = mat({
      uniforms: { uBr: { value: rama.tex }, uBn: { value: rama.nor }, uBajo: { value: rama.bajo }, uFina: { value: rama.fina }, uLod, ...S }, side: THREE.DoubleSide, alphaToCoverage: true,
      vs: VIENTO_GLSL + MECE + LADERA + /* glsl */ `
      in float aAo;
      uniform vec4 uLod;
      out vec2 vUv; out float vA, vD, vH, vT, vK; out vec3 vN, vW; flat out float vC, vG;${RELEVO}${PORTE}
      void main(){
        float a = aR.x * 6.283, c = cos(a), s = sin(a); mat2 G = mat2(c, -s, s, c);
        vec3 p = position * aP.w * porte(aR.x, uLod); vG = aP.w;
        p.xz = G * p.xz; p += mece(p, position.y, G * aB.xy, vC);
        vW = p + aP.xyz; vW.y += ladera(aP.xz, p.xz, uLod);
        vN = normal; vN.xz = G * vN.xz;
        vUv = uv; vA = aAo; vH = p.y; vT = fract(aR.y);
        vD = distance(aP.xyz, uCam); vK = relevo(vD, aR.x, uLod);
        gl_Position = vK >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + DITHER + TRAMA + ALPHA + /* glsl */ `
      uniform sampler2D uBr, uBn; uniform vec4 uLod; uniform vec3 uBajo; uniform float uFina;
      in vec2 vUv; in float vA, vD, vH, vT, vK; in vec3 vN, vW; flat in float vC, vG;
      void main(){
        float g = ign(gl_FragCoord.xy), dc = distance(vW, uCam);
        if (g < vK) discard;
        // Se deshace en una trama lo que roza la cámara y lo que se cruza entre ella y el deportista.
        float lim = min(4.0, 0.9 + vG), fd = smoothstep(0.7, 1.6, dc) * smoothstep(lim, lim + 0.35, vD);
        if (vD < 24.0) { vec3 h = uHero - uCam; float hl = length(h), k = dot(vW - uCam, h) / hl; if (hl < 16.0 && k > 0.0) fd *= max(smoothstep(0.7, 1.25, length(vW - uCam - h * k / hl) / (0.5 + 1.1 * k / hl)), smoothstep(-0.2, 0.5, k - hl)); }
        if (fd < 0.03) discard;
#if !HQ
        if (g > fd) discard;
#endif
        vec3 alb, n = normalize(vN), px = dFdx(vW), py = dFdy(vW); vec2 ux = dFdx(vUv), uy = dFdy(vUv); float al = 1.0, ao = vA, em = 1.0 + 0.25 * smoothstep(8.0, 30.0, vD); ux *= em; uy *= em; // a partir de unos metros, un pelo más suave: sin grano que chispee
        if (vUv.x < -0.5) { // corteza a tiras, con nieve pegada al pie y por el lado del viento
          alb = vec3(0.105, 0.086, 0.070);
#if HQ
          vec4 b1 = texture(uRockT, vec2((vW.x - vW.z) * 0.85 + vT * 7.0, vW.y * 0.19)); vec2 lb = (b1.rg * 2.0 - 1.0) * 0.9; n = normalize(n + vec3(n.z, 0.0, -n.x) * lb.x - vec3(0.0, lb.y * 0.4, 0.0)); alb *= 0.30 + 1.45 * b1.b; ao *= 0.5 + 0.8 * b1.a;
          float pg = smoothstep(0.62, 0.80, b1.a * 0.45 + 0.50 * (1.0 - smoothstep(0.10, 1.10, vH)) + 0.26 * dot(n, vec3(-0.7, 0.2, -0.7))); alb = mix(alb, vec3(0.60, 0.62, 0.66), pg);
#endif
        }
        else {
          vec2 uv = vUv; if (vC < 0.99 && uv.y < 0.5 && smoothstep(0.28, 0.70, texture(uNoiseT, vUv * vec2(1.7, 3.4) + vT * 3.0).g) * 0.96 + 0.02 > vC) uv.y += 0.5; // la rama que ha soltado la nieve enseña la fila verde del atlas
          vec4 t = textureGrad(uBr, uv, ux, uy);
          float tam = float(textureSize(uBr, 0).x), lod = 0.5 * log2(max(dot(ux, ux), dot(uy, uy)) * tam * tam + 1e-8);
          al = alphaFix(uBr, vUv, t.a, tam); float af = clamp((al - 0.5) / max(fwidth(al), 1e-3) + 0.5, 0.0, 1.0);
          if (uFina > 0.5) { // ramillas más finas que un píxel: tapan lo que tapan, ni desaparecen ni se empastan
            af = mix(af, sat(t.a * 1.25), smoothstep(-0.6, 0.8, lod)); float tr = trama(vUv * tam);
#if HQ
            if (af < 0.05) discard; af = sat(af + (tr - 0.5) * 0.4 * step(af, 0.95));
#else
            if (af < 0.08 + 0.84 * tr) discard; af = 1.0;
#endif
          } else if (al < 0.25) discard;
          al = af;
          alb = pow(t.rgb, vec3(2.2)) * mix(0.82, 1.12, vT);
          // Por debajo no hay nieve: agujas oscuras y sombra.
          float top = smoothstep(-0.16, 0.10, normalize(cross(px, py)).y);
#if HQ
          float nf = 1.0 - smoothstep(14.0, 60.0, vD); vec4 b = textureGrad(uBn, uv, ux, uy);
          if (nf > 0.0) {
            vec3 qx = cross(py, n), qy = cross(n, px), T = qx * ux.x + qy * uy.x, B = qx * ux.y + qy * uy.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); vec2 sl = (b.rg * 2.0 - 1.0) * mix(0.9, 1.5, b.b) * nf * top;
            n = normalize(n - (T * sl.x + B * sl.y) * k); ao *= mix(1.0, b.a, nf);
          }
          if (top < 0.99) { // las agujas del envés salen de la fila verde del atlas, donde esta rama enseña nieve
            vec2 u2 = vec2(uv.x, fract(uv.y + 0.5)); vec3 ud = pow(textureGrad(uBr, u2, ux, uy).rgb, vec3(2.2)); ud = mix(ud, uBajo * vec3(0.26, 0.36, 0.35), max(textureGrad(uBn, u2, ux, uy).b, 0.25));
            alb = mix(min(mix(alb, ud, smoothstep(0.0, 0.12, b.b)) * vec3(0.74, 0.82, 0.74), uBajo), alb, top);
          }
#else
          vec4 b = textureGrad(uBn, uv, ux, uy); vec2 rl = b.rg * 2.0 - 1.0; float hu = dot(rl, rl); // el volumen de la nieve, sin cambiar la normal: cada cojín se apaga hacia su borde y más por el lado que mira abajo
          alb = mix(min(alb, uBajo * 0.52), alb * (1.0 - b.b * min(0.60, 0.09 + 0.75 * hu + 0.22 * max(rl.x, 0.0))), top); ao *= mix(1.0, b.a, top);
#endif
          n = normalize(mix(n - vec3(0.0, 0.9, 0.0), n, top)); ao *= mix(0.80, 1.0, top);
        }
        vec3 c = lit(alb, n, vW, max(vH, 0.0), ao, 1.0, 0.0, 0.42);
        // Luz que atraviesa las agujas a contraluz.
        vec3 V = normalize(uCam - vW);
        float sm = mountainSun(vW.xz, max(vH, 0.0));
        c += alb * uSunCol * sm * (pow(max(dot(-V, uSunDir), 0.0), 4.0) * 0.32 * vA + max(uSunDir.y, 0.0) * 0.30 * (0.70 - 0.50 * n.y) * ao); // y la que sube rebotada de la nieve: el envés no queda negro
#if HQ
        al *= sat(fd + (g - 0.5) * 0.30 * step(fd, 0.985)); // con MSAA la trama es por muestras y apenas se nota
#endif
        outColor = finish(applyFog(c, vW), al);
      }`,
    });
    const sh = mat({
      uniforms: { uBr: { value: rama.tex }, uFina: { value: rama.fina }, uLod, ...S }, side: THREE.DoubleSide, colorWrite: false, defines: { SHADOWS: 0 },
      vs: VIENTO_GLSL + MECE + PORTE + LADERA + 'uniform vec4 uLod; out vec2 vUv; void main(){ float a = aR.x * 6.283, c = cos(a), s = sin(a), q; mat2 G = mat2(c, -s, s, c); vec3 p = position * aP.w * porte(aR.x, uLod); p.xz = G * p.xz; p += mece(p, position.y, G * aB.xy, q); p.y += ladera(aP.xz, p.xz, uLod); vUv = uv; if (q < 0.5 && uv.x > -0.5 && uv.y < 0.5) vUv.y += 0.5; gl_Position = projectionMatrix * viewMatrix * vec4(p + aP.xyz, 1.0); }',
      fs: DITHER + 'uniform sampler2D uBr; uniform float uFina; in vec2 vUv; void main(){ if (vUv.x > -0.5 && texture(uBr, vUv).a < mix(0.4, 0.06 + 0.8 * ign(gl_FragCoord.xy), uFina)) discard; outColor = vec4(1.0); }',
    });
    return [m, sh];
  }

  _near() {
    const M = new Map(); this.cerca = this.kinds.map((k) => { if (!M.has(k.rama)) M.set(k.rama, this.nearMaterials(this.uLod, k.rama)); const [m, s] = M.get(k.rama), c = new Copias(k.geo, m, s, 900, SHADOW_NEAR); this.group.add(...c.mallas); return c; });
  }

  _far() {
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-0.27, -0.04, 0, 0.27, -0.04, 0, -0.27, 1.04, 0, 0.27, 1.04, 0], 3));
    base.setIndex([0, 1, 2, 2, 1, 3]);
    const vs = (shadow) => (shadow ? '' : VIENTO_GLSL) + /* glsl */ `
      in vec4 aP; in vec2 aR;
      uniform vec4 uLod; uniform float uDen;
      out vec2 vUv, vB; out float vD, vH, vT, vK, vE, vR; out vec3 vN, vW, vF; flat out float vL;${RELEVO}
      void main(){
        vec3 b = aP.xyz; vL = step(${LARCH}.0 - 0.5, aR.y);
        vD = distance(b, uCam); vK = relevo(vD, aR.x, uLod);
        ${shadow ? 'vec3 f = uSunDir;' : 'vec3 f = uCam - b; if (vK <= 0.0 || vD > uLod.z) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }'}
        ${shadow ? 'const float gw = 1.0;' : `// Al fondo cada árbol encoge a su propia distancia: el bosque se aclara poco a poco sobre el pintado en el terreno.
        float u = fract(aR.x * 37.7) * 0.8, gw = 1.0 - smoothstep(u, u + 0.2, (vD - uLod.z + uLod.w) / uLod.w); gw *= smoothstep(0.0, 0.05, 1.05 * mix(1.0, uDen, smoothstep(130.0, 420.0, vD)) - fract(aR.x * 91.7)); if (gw < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }`}
        vec3 h = normalize(vec3(f.x, 0.0, f.z) + 1e-5);
        vec3 r = vec3(h.z, 0.0, -h.x);
        // Se inclina un poco hacia la cámara para no desaparecer visto desde arriba.
        float e = clamp(normalize(f).y, -0.9, 0.9);
        vec3 up = normalize(vec3(-h.x * e * 0.75, 1.0, -h.z * e * 0.75));
        float fl = aR.x > 0.5 ? -1.0 : 1.0; // la mitad en espejo: solo cambia el dibujo, la lámina mira siempre a la cámara
        ${shadow ? 'const float en = 0.0;' : 'float en = smoothstep(260.0, 1300.0, vD);'} // de lejos engordan un poco: la copa pierde ramas finas al encoger
        vec3 p = b + (r * position.x * (1.0 + 0.62 * en) + up * position.y * (1.0 + 0.22 * en)) * (aP.w * gw);
        ${shadow ? 'vR = 0.0;' : 'vR = racha(b.xz); if (vD < 700.0) p.xz += cimbreo(b.xz, aP.w, aR.x, (1.0 - 0.3 * uRacha.w + uRacha.w * vR) * length(uWind)) * position.y * position.y * ' + SUELTO + ';'}
        vW = p; vF = h; vN = r * (position.x * 3.2); vH = position.y * aP.w; vT = fract(aR.x * 7.31); vB = vec2(position.x / 0.27, position.y); vE = e;
        vUv = vec2((aR.y + position.x * fl / 0.54 + 0.5) / ${this.kinds.length}.0, (position.y + 0.04) / 1.08);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`;
    this.farMat = mat({
      uniforms: { uAt: { value: this.atlas }, uLod: this.uLod, uDen: (this.uDen = { value: 1 }) }, alphaToCoverage: true,
      vs: vs(false),
      fs: LIT + DITHER + TRAMA + ALPHA + /* glsl */ `
      uniform sampler2D uAt; uniform vec4 uLod;
      in vec2 vUv, vB; in float vD, vH, vT, vK, vE, vR; in vec3 vN, vW, vF; flat in float vL;
      void main(){
        float q = ign(gl_FragCoord.xy);
        if (q >= vK) discard;
        float le = 0.7 * smoothstep(120.0, 700.0, vD); vec4 t = texture(uAt, vUv, le); // los del fondo, de pocos píxeles, se leen de una copia más pequeña del retrato: pierden grano, no silueta, y no chispean al moverse
        float al = (vL > 0.5 ? sat(t.a * 1.2) : alphaFix(uAt, vUv, t.a, 700.0) * (1.0 + 0.28 * le)) * smoothstep(-0.012, 0.012, vB.y - 0.13 * vB.x * vB.x - 0.016 * sin(vB.x * 17.0 + vT * 31.0) + 0.020); // la falda acaba en redondo, no en línea recta
        if (al < mix(0.28, 0.05, vL)) discard; float tr = vL > 0.5 ? trama(vUv * vec2(textureSize(uAt, 0))) : 0.5;
#if !HQ
        if (vL > 0.5 && al < 0.08 + 0.84 * tr) discard;
#endif
        vec3 alb = pow(t.rgb / max(t.a, mix(0.2, 0.05, vL)), vec3(2.2)) * mix(0.82, 1.12, vT);
        // La nieve de las ramas mira al cielo, las agujas al frente; desde arriba se ve más nieve.
        float sn = smoothstep(0.07, 0.28, alb.g) * smoothstep(0.72, 0.95, alb.b / (alb.r + 0.001)); alb = mix(alb, vec3(0.62, 0.66, 0.71), sn * (0.18 + 0.55 * sat(vE * 1.3)) * (1.0 - 0.6 * vR)); alb *= 1.0 - 0.24 * vR; // la racha vuelve las ramas y el bosque se oscurece a su paso, como un trigal
        vec3 n = normalize(vN * mix(0.9, 0.55, sn) + vF * mix(0.5, 0.25, sn) + vec3(0.0, mix(0.45, 1.05, sn), 0.0));
        float ao = mix(0.55 + 0.45 * smoothstep(0.0, 0.8, vUv.y), 1.0, sn * 0.5);
        vec3 V = normalize(uCam - vW);
        float ndl = dot(n, uSunDir), sun = mountainSun(vW.xz, max(vH, 0.0));
        if (vD < 260.0) sun *= mix(castShadow(vW, n), 1.0, 0.35);
        vec3 c = alb * (uSunCol * sat((ndl + 0.45) / 1.45) * sun + ambient(n, ao) + headlamp(vW, n));
        c += alb * uSunCol * pow(max(dot(-V, uSunDir), 0.0), 4.0) * 0.45 * sun;
#if HQ
        al = vL > 0.5 ? sat(al + (tr - 0.5) * 0.4 * step(al, 0.95)) : clamp((al - 0.5) / max(fwidth(al), 1e-3) + 0.5, 0.0, 1.0);
#else
        al = 1.0;
#endif
        outColor = finish(applyFog(c, vW), al);
      }`,
    });
    this.farShadow = mat({
      uniforms: { uAt: { value: this.atlas }, uLod: this.uLod, uDen: this.uDen }, colorWrite: false, side: THREE.DoubleSide, defines: { SHADOWS: 0 },
      vs: vs(true), fs: DITHER + 'uniform sampler2D uAt; in vec2 vUv, vB; flat in float vL; void main(){ if (texture(uAt, vUv).a < mix(0.4, 0.06 + 0.8 * ign(gl_FragCoord.xy), vL) || vB.y < 0.15 * vB.x * vB.x - 0.02) discard; outColor = vec4(1.0); }',
    });
    this.chunks = []; this.lejos = new THREE.Group(); this.group.add(this.lejos);
    this.cells.forEach((l, c) => {
      if (!l) return;
      const { P, R } = l, n = P.length / 4, g = new THREE.InstancedBufferGeometry();
      let lo = 1e9, hi = -1e9;
      for (let o = 0; o < P.length; o += 4) { lo = Math.min(lo, P[o + 1]); hi = Math.max(hi, P[o + 1] + P[o + 3]); }
      g.setAttribute('position', base.attributes.position); g.setIndex(base.index);
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 2));
      g.instanceCount = n;
      const x = -HALF + ((c % NC) + 0.5) * CH, z = -HALF + (((c / NC) | 0) + 0.5) * CH;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (lo + hi) / 2, z), Math.hypot(CH * 0.72, (hi - lo) / 2));
      const m = new THREE.Mesh(g, this.farMat), s = new THREE.Mesh(g, this.farShadow);
      m.renderOrder = 3; s.layers.set(SHADOW_FAR);
      this.lejos.add(m, s);
      this.chunks.push({ m, s, x, z, n });
    });
  }

  setRange(near, far, density = 1) {
    this.near = near; this.far = far; this.density = density;
    this.uLod.value.set(near, 14, far, Math.min(420, far * 0.3));
    U.uFocus.value.y = far - Math.min(420, far * 0.3); U.uFocus.value.z = far;
    this.uDen.value = density; // en los niveles modestos solo clarea lo lejano: cerca están todos, que contra ellos se choca
    this.moved.set(1e9, 0, 0);
  }

  update(cam) {
    if (Math.hypot(this.moved.x - cam.x, this.moved.z - cam.z) < 5 && Math.abs(this.moved.y - cam.y) < 12) { for (const c of this.cerca) c.corta(); return; }
    this.moved.copy(cam); for (const c of this.chunks) { const d = Math.hypot(c.x - cam.x, c.z - cam.z); c.m.visible = d < this.far + 190; c.s.visible = d < 480; } poda(this.lejos);
    // De delante a atrás, por anillos de un par de metros: lo tapado se descarta antes de sombrearlo.
    const R = this.near + 7, V = (this.anillos ||= Array.from({ length: 48 }, () => [])), k = 48 / R; for (const A of V) A.length = 0;
    this._cells(cam.x, cam.z, R, (c) => { const l = c.P; for (let i = 0; i < l.length; i += 4) { const dx = l[i] - cam.x, dy = l[i + 1] - cam.y, dz = l[i + 2] - cam.z, d = dx * dx + dy * dy + dz * dz; if (d < R * R) V[Math.min(47, (Math.sqrt(d) * k) | 0)].push(c, i); } });
    for (const c of this.cerca) c.vacia();
    for (const A of V) for (let j = 0; j < A.length; j += 2) { const { P, R } = A[j], i = A[j + 1], a = R[i / 2]; this.cerca[R[i / 2 + 1]].pon(P[i], P[i + 1], P[i + 2], P[i + 3], a, a * 0.999 + (this.huecos.size ? this.huecos.get(P[i]) || 0 : 0)); }
    for (const c of this.cerca) c.corta();
  }
  /** Da o quita (k = 0) hueco de sacudida al árbol plantado en (x, z). Devuelve su tipo, o -1 si no está entre los de cerca. */
  marca(x, z, k) {
    const X = Math.fround(x), Z = Math.fround(z), C = this.cerca; if (!k) this.huecos.delete(X);
    for (let j = 0; j < C.length; j++) { const c = C[j]; for (let i = 0; i < c.n; i++) if (c.p[i * 4] === X && c.p[i * 4 + 2] === Z) { c.r[i * 2 + 1] = (c.r[i * 2 + 1] % 1) + k; c.rev = c.revS = -1; if (k) this.huecos.set(X, k); return j; } }
    return -1;
  }
  _cells(x, z, R, fn) {
    const i0 = clamp(Math.floor((x - R + HALF) / CH), 0, NC - 1), i1 = clamp(Math.floor((x + R + HALF) / CH), 0, NC - 1);
    const j0 = clamp(Math.floor((z - R + HALF) / CH), 0, NC - 1), j1 = clamp(Math.floor((z + R + HALF) / CH), 0, NC - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = this.cells[j * NC + i]; if (c) fn(c); }
  }
}

/** Índice de colisión: lo que hay en cada cuadro de 16 m, { x, y, z, r, h, kind }. Los troncos se leen de la siembra, que ya va por cuadros, y solo se montan como objetos donde alguien los pide: son trescientos mil. */
export class TreeIndex {
  constructor({ cells }) { this.cells = cells; this.otros = new Map(); this.vistos = new Map(); this.g = { get: (k) => this.cuadro(k) }; this.gordo = 0.13 + 21 * 0.018; } // gordo: el radio mayor que hay
  add(x, y, z, r, h, kind = 0) {
    const k = Math.floor(x / 16) * 65536 + Math.floor(z / 16);
    let c = this.otros.get(k);
    if (!c) this.otros.set(k, (c = []));
    c.push({ x, y, z, r, h, kind }); this.vistos.delete(k); if (r > this.gordo) this.gordo = r;
  }
  /** Llama f(P, primero, último) con los troncos sembrados en el cuadro (i, j). */
  _troncos(i, j, f) { const a = i + 256, b = j + 256; if (a < 0 || b < 0 || a > 511 || b > 511) return; const c = this.cells[(b >> 4) * NC + (a >> 4)]; if (!c) return; const q = (b & 15) * 16 + (a & 15), n = c.de[q], m = c.de[q + 1]; if (m > n) f(c.P, n * 4, m * 4); }
  /** Lista del cuadro k = i · 65536 + j, o null. */
  cuadro(k) {
    let c = this.vistos.get(k); if (c !== undefined) return c; if (this.vistos.size > 2000) this.vistos.clear();
    const i = Math.round(k / 65536), L = []; this._troncos(i, k - i * 65536, (P, n, m) => { for (let o = n; o < m; o += 4) L.push({ x: P[o], y: P[o + 1], z: P[o + 2], r: 0.13 + P[o + 3] * 0.018, h: P[o + 3], kind: 0 }); });
    const o = this.otros.get(k); if (o) L.push(...o); this.vistos.set(k, (c = L.length ? L : null)); return c;
  }
  /** Recorre lo que hay a menos de R metros (lo usa la oclusión del suelo). */
  around(x, z, R, put) {
    const i0 = Math.floor((x - R) / 16), i1 = Math.floor((x + R) / 16), j0 = Math.floor((z - R) / 16), j1 = Math.floor((z + R) / 16);
    // De cerca a lejos para que, si no caben todos, falten los del borde.
    const L = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) L.push([(i * 16 + 8 - x) ** 2 + (j * 16 + 8 - z) ** 2, i, j]);
    L.sort((a, b) => a[0] - b[0]); const pon = (P, n, m) => { for (let o = n; o < m; o += 4) put(P[o], P[o + 2], 1.1 + P[o + 3] * 0.17, 0); };
    for (const [, i, j] of L) { this._troncos(i, j, pon); const c = this.otros.get(i * 65536 + j); if (c) for (const t of c) put(t.x, t.z, t.kind === 1 ? t.r * 2.6 + 0.35 : 1.1 + t.h * 0.17, t.kind === 1 ? 1 : 0); }
  }
  hit(x, y, z, rad) {
    const q = this.gordo + rad, i0 = Math.floor((x - q) / 16), i1 = Math.floor((x + q) / 16), j0 = Math.floor((z - q) / 16), j1 = Math.floor((z + q) / 16);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = this.cuadro(i * 65536 + j);
      if (!c) continue;
      for (const t of c) { const dx = x - t.x, dz = z - t.z, R = t.r + rad; if (dx * dx + dz * dz < R * R && y < t.y + t.h && y > t.y - 1.5) return t; }
    }
    return null;
  }
}
