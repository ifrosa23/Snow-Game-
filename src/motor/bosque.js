// El bosque: 310.000 árboles que son números en una textura; la tarjeta levanta cada uno al dibujarlo, con más o menos faldas según lo lejos que esté.
// Van ordenados de modo que los de un mismo cuadro de 16, 64 o 256 m están seguidos: lo que asoma se pide por tramos.
import { M, programa, usa, textura, tramos, mezcla, pegado, LUZ, SUELO } from './gl.js';
import { HALF } from '../world/mapa.js';
import { CH, NC, LARCH } from '../world/siembra.js';
import { rng } from '../core/util.js';

const W = 1024;
const ARBOL = /* glsl */ `
uniform highp usampler2D uArb;
const float TAU = 6.2831853;
float az(float a){ return fract(sin(a * 91.345) * 47453.5453); }
struct Arbol { vec3 p; float h, tipo, r; };
Arbol arbol(int n){ uvec4 a = texelFetch(uArb, ivec2(n & 1023, n >> 10), 0); Arbol t; t.p = vec3(float(a.x) * 0.125 - 4096.0, uMun.x + uMun.y * float(a.z), float(a.y) * 0.125 - 4096.0); t.h = float(a.w >> 8u) * 0.1; t.tipo = float((a.w >> 6u) & 3u); t.r = float(a.w & 63u) / 63.0; return t; }
`;
// Cada falda es un cono de pocas caras; la nieve ocupa su parte de arriba con un corte limpio.
const VS = ARBOL + /* glsl */ `
uniform vec4 uR; // desde y hasta qué distancia, cuánto crecen los de lejos (que son menos), temblor
out mediump vec3 vA, vB; out mediump float vT;
void main(){
  const int K = FALDAS * LADOS * 3 + TRONCO; int n = gl_VertexID / K, i = gl_VertexID - n * K; Arbol t = arbol(n); vec3 q = t.p - uCam.xyz; float d = length(q);
  if (d < uR.x || d >= uR.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float H = t.h * uR.z * (1.0 - smoothstep(0.86, 1.0, d / uCal.z)), ale = step(2.5, t.tipo), gordo = mix(0.205 + 0.05 * az(t.r + 3.0), 0.25, ale) * (uR.z > 1.0 ? 1.25 : 1.0), g0 = t.r * TAU, niv = smoothstep(1250.0, 2050.0, t.p.y); vec3 v, N;
  #if TRONCO
  if (i >= K - TRONCO) { int k = i - (K - TRONCO), c = k % 6, l = k / 6; float a = float(l + (c == 1 || c == 2 || c == 4 ? 1 : 0)) * TAU / 4.0 + g0, y = c == 2 || c == 4 || c == 5 ? 0.16 : -0.06; if (c == 4) a = float(l + 1) * TAU / 4.0 + g0; vec2 e = vec2(cos(a), sin(a)); N = vec3(e.x, 0.1, e.y); v = vec3(e.x * 0.021, y, e.y * 0.021) * H; vT = 0.0; vec3 c0 = tinta(vec3(0.33, 0.23, 0.22), dia(N) * 0.5 * uSol.w, 0.0); vA = vB = bruma(c0, t.p); gl_Position = uVP * vec4(t.p + v, 1.0); return; }
  #endif
  int f = i / (LADOS * 3), r = i - f * LADOS * 3, l = r / 3, c = r - l * 3; float F = float(f), pa = TAU / float(LADOS), gi = g0 + F * 0.7;
  float b = 0.10 + 0.86 * F / float(FALDAS) * (1.0 - 0.10 * F / float(FALDAS)), top = f == FALDAS - 1 ? 1.0 : b + 0.86 / float(FALDAS) * 1.62, R = gordo * (1.0 - 0.80 * F / float(FALDAS)) * (FALDAS == 1 ? 1.05 : 1.12), am = (float(l) + 0.5) * pa + gi;
  if (c == 0) { v = vec3(0.0, top, 0.0); vT = 1.0; } else { int e = (l + c - 1) % LADOS; float j = az(float(e) * 1.7 + F * 5.3 + t.r * 11.0), a = float(e) * pa + gi; v = vec3(cos(a) * R * (0.82 + 0.34 * j), b - 0.035 * j, sin(a) * R * (0.82 + 0.34 * j)); vT = 0.0; }
  float sl = R / (top - b); N = normalize(vec3(cos(am), sl, sin(am)));
  #ifdef VIENTO
  float so = length(uT.yz); v.xz += (uT.yz / max(so, 0.1)) * v.y * v.y * (0.0016 * so * (1.0 + 0.7 * sin(uT.x * 2.1 + t.p.x * 0.05 + t.r * 9.0)));
  #endif
  vec3 P = t.p + v * H; float so2 = solar(t.p + vec3(0.0, H * 0.5, 0.0)), k = dia(N) * so2 * uSol.w;
  float z = az(t.r * 7.0 + 1.0), aoc = 0.80 + 0.22 * v.y; vec3 ver = mix(vec3(0.16, 0.42, 0.42), vec3(0.32, 0.56, 0.42), z); ver = mix(ver, vec3(0.22, 0.42, 0.52), step(0.78, az(t.r + 0.5)) * 0.75); ver = mix(ver, mix(vec3(0.96, 0.62, 0.22), vec3(1.0, 0.77, 0.34), z), ale);
  vA = bruma(tinta(ver * aoc, k, N.y), P); vB = bruma(tinta(vec3(0.96, 0.975, 1.0), k, N.y), P); float ni = mix(0.44, 0.74, niv) + 0.26 * (az(t.r * 3.0) - 0.5) - 0.34 * ale; vT = c == 0 ? 1.0 : 1.0 - 1.0 / max(ni + 0.10 * (az(float(l) + F * 3.0 + t.r) - 0.5), 0.12); // cruza el cero donde empieza la nieve
  gl_Position = uVP * vec4(P, 1.0);
}`;
const FS = /* glsl */ `in mediump vec3 vA, vB; in mediump float vT; void main(){ float f = fwidth(vT); sale = vec4(mix(vA, vB, smoothstep(-f, f, vT)), 1.0); }`;
// La sombra: la silueta del árbol tumbada sobre la nieve, cuesta arriba o cuesta abajo.
const SVS = ARBOL + /* glsl */ `
uniform vec4 uR; out mediump vec3 vC;
const vec2 S[8] = vec2[8](vec2(0.0, 0.10), vec2(0.10, 0.12), vec2(0.10, 1.0), vec2(0.38, 0.52), vec2(0.38, 0.80), vec2(0.68, 0.30), vec2(0.68, 0.50), vec2(1.0, 0.0));
void main(){
  int n = gl_VertexID / 42, i = gl_VertexID - n * 42; Arbol t = arbol(n); float d = distance(t.p, uCam.xyz), H = t.h, so = length(uSol.xz), ta = uSol.y / so; vec2 D = -uSol.xz / so; vec3 g = terreno(t.p.xz); float m = dot(g.xy, D);
  if (d >= uR.y || ta + m < 0.10 || solar(t.p) < 0.08) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float L = min(H / (ta + m), 45.0); vec2 e = t.p.xz + D * L; float h = alto(e), m2 = dot(terreno(e).xy, D); L = clamp(L + (t.p.y + H - L * ta - h) / max(0.12, ta + m2), 0.3, 45.0);
  int q = i / 6, c = i - q * 6, a = q + (c == 1 || c == 2 || c == 4 ? 1 : 0); float s = (c == 2 || c == 4 || c == 5) ? 1.0 : -1.0; if (c == 0) { a = q; s = -1.0; } if (c == 1) { a = q + 1; s = -1.0; } if (c == 2) { a = q; s = 1.0; } if (c == 3) { a = q; s = 1.0; } if (c == 4) { a = q + 1; s = -1.0; } if (c == 5) { a = q + 1; s = 1.0; }
  vec2 w = S[a], p = t.p.xz + D * (w.x * L) + vec2(-D.y, D.x) * (s * w.y * H * 0.215); vec3 P = vec3(p.x, d < 70.0 ? liso(p) : alto(p), p.y); vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  P.y += 0.05 + d * 0.0012; vC = mix(bruma(vec3(0.985, 0.99, 1.0) * uSom.rgb * (0.90 + 0.10 * N.y), P), vec3(1.0), smoothstep(0.80, 1.0, d / uR.y)); gl_Position = uVP * vec4(P, 1.0);
}`;
const SFS = /* glsl */ `in mediump vec3 vC; void main(){ sale = vec4(vC, 1.0); }`;

/** Entrelaza dos números de 4 bits: así los cuadros vecinos quedan seguidos. */
const Z = (x, y) => { let r = 0; for (let b = 0; b < 4; b++) r |= (((x >> b) & 1) << (2 * b)) | (((y >> b) & 1) << (2 * b + 1)); return r; };
const NIVELES = [{ FALDAS: 4, LADOS: 7, TRONCO: 24, VIENTO: 1 }, { FALDAS: 3, LADOS: 6, TRONCO: 0 }, { FALDAS: 2, LADOS: 4, TRONCO: 0 }, { FALDAS: 1, LADOS: 4, TRONCO: 0 }], RALO = 0.42;

export class Bosque {
  /** S: lo que da `sowTrees`. */
  constructor(hf, S) {
    this.hf = hf; this.r = [58, 230, 620, 1700]; this.sombra = 230; const r = rng(5), T = []; let n = 0; for (const c of S.cells) if (c) n += c.R.length / 2; const cab = Math.ceil((n * (1 + RALO) + NC * NC) / W), D = new Uint16Array(cab * W * 4); let k = 0;
    const mete = (c, i) => { const o = k++ * 4, y = c.P[i * 4 + 1]; D[o] = (c.P[i * 4] + HALF) * 8 + 0.5; D[o + 1] = (c.P[i * 4 + 2] + HALF) * 8 + 0.5; D[o + 2] = (y - hf.min) / hf.esc + 0.5; D[o + 3] = (Math.min(255, Math.round(c.P[i * 4 + 3] * 10)) << 8) | ((c.R[i * 2 + 1] === LARCH ? 3 : c.R[i * 2 + 1]) << 6) | Math.floor(c.R[i * 2] * 63.99); };
    this.celdas = []; S.cells.forEach((c, q) => { if (!c) return; const m = c.R.length / 2, de = new Uint32Array(257), orden = []; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) orden[Z(i, j)] = j * 16 + i; let lo = 1e9, hi = -1e9; for (let i = 0; i < m; i++) { lo = Math.min(lo, c.P[i * 4 + 1]); hi = Math.max(hi, c.P[i * 4 + 1] + c.P[i * 4 + 3]); }
      for (let z = 0; z < 256; z++) { de[z] = k; for (let i = c.de[orden[z]]; i < c.de[orden[z] + 1]; i++) mete(c, i); } de[256] = k; T.push([c, this.celdas.length]); this.celdas.push({ x: (q % NC) * CH - HALF, z: ((q / NC) | 0) * CH - HALF, lo, hi, de, ra: 0, rn: 0 }); });
    for (const [c, i] of T) { const e = this.celdas[i], m = c.R.length / 2; e.ra = k; for (let j = 0; j < m; j++) if (r() < RALO) mete(c, j); e.rn = k - e.ra; }
    this.n = n; textura('uArb', W, cab, 'RGBA16UI', 'RGBA_INTEGER', 'UNSIGNED_SHORT', D, { filtro: 'NEAREST', borde: 'CLAMP_TO_EDGE' });
    this.P = NIVELES.map((d, i) => programa('arbol' + i, LUZ + SUELO + VS, FS, d)); this.K = NIVELES.map((d) => d.FALDAS * d.LADOS * 3 + d.TRONCO); this.S = programa('sombra-arbol', LUZ + SUELO + SVS, SFS); this.v = M.gl.createVertexArray(); this.a = new Int32Array(4096); this.b = new Int32Array(4096);
  }
  /** Junta los tramos de cuadros de `g` × 16 m que caen entre r0 y r1 y asoman. */
  _tramos(suelo, cam, r0, r1, g, K, margen = 0) {
    const { a, b } = this, p = cam.position, w = 16 * g, nq = 16 / g, paso = g * g; let n = 0, fin = -1;
    for (const c of this.celdas) {
      const dx = Math.max(c.x - p.x, 0, p.x - c.x - CH), dz = Math.max(c.z - p.z, 0, p.z - c.z - CH), dy = Math.max(c.lo - p.y, 0, p.y - c.hi); if (dx * dx + dz * dz + dy * dy > r1 * r1) continue; if (!suelo.ve(c.x - margen, c.lo - 2, c.z - margen, c.x + CH + margen, c.hi, c.z + CH + margen)) continue;
      if (g === 16) { const x = Math.max(Math.abs(p.x - c.x - 128), 0) + 128, z = Math.abs(p.z - c.z - 128) + 128; if (x * x + z * z + dy * dy < r0 * r0) continue; const s = r0 >= this.r[2], i = s ? c.ra : c.de[0], m = s ? c.rn : c.de[256] - c.de[0]; if (m) { a[n] = i * K; b[n++] = m * K; } continue; }
      for (let z = 0; z < nq * nq; z++) {
        const i = c.de[z * paso], m = c.de[(z + 1) * paso] - i; if (!m) continue; let qx = 0, qz = 0; for (let e = 0; e < 4; e++) { qx |= ((z >> (2 * e)) & 1) << e; qz |= ((z >> (2 * e + 1)) & 1) << e; } const x = c.x + qx * w, y = c.z + qz * w, ex = Math.max(x - p.x, 0, p.x - x - w), ez = Math.max(y - p.z, 0, p.z - y - w); if (ex * ex + ez * ez + dy * dy > r1 * r1) continue;
        const fx = Math.max(p.x - x, x + w - p.x), fz = Math.max(p.z - y, y + w - p.z), fy = Math.max(Math.abs(p.y - c.lo), Math.abs(p.y - c.hi)); if (fx * fx + fz * fz + fy * fy < r0 * r0 || !suelo.ve(x - 2 - margen, c.lo - 2, y - 2 - margen, x + w + 2 + margen, c.hi, y + w + 2 + margen)) continue;
        if (fin === i * K && n) b[n - 1] += m * K; else { a[n] = i * K; b[n++] = m * K; } fin = (i + m) * K;
      }
      fin = -1;
    }
    return n;
  }
  pinta(suelo, cam) {
    const { gl } = M, r = this.r; gl.bindVertexArray(this.v); gl.disable(gl.CULL_FACE);
    for (let l = 0; l < 4; l++) { const r0 = l ? r[l - 1] : 0, n = this._tramos(suelo, cam, r0, r[l], [1, 4, 16, 16][l], this.K[l]); if (!n) continue; const u = usa(this.P[l]); gl.uniform4f(u.uR, r0, r[l], l === 3 ? 1.32 : 1, 0); tramos('TRIANGLES', this.a, this.b, n); }
    gl.enable(gl.CULL_FACE);
  }
  sombras(suelo, cam) {
    const { gl } = M, n = this._tramos(suelo, cam, 0, this.sombra, 4, 42, 24); if (!n) return; gl.bindVertexArray(this.v); gl.disable(gl.CULL_FACE); const u = usa(this.S); gl.uniform4f(u.uR, 0, this.sombra, 1, 0); mezcla('sombra'); pegado(2); tramos('TRIANGLES', this.a, this.b, n); pegado(0); mezcla(''); gl.enable(gl.CULL_FACE);
  }
}

