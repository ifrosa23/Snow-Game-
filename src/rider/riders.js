// Reparto de personajes en pantalla: jugador, rivales y paseantes. Todos se dibujan de una vez por cada parte (cuerpo, botas, casco…), con sus huesos y colores en una textura.
import { Vector3, Quaternion, Matrix4 } from '../motor/mates.js';
import { M as MO, programa, usa, malla, bufer, textura, parche, pinta, mezcla, pegado, lee, LUZ, SUELO } from '../motor/gl.js';
import { Piezas } from '../motor/piezas.js';
import { clamp, smooth, lerp, damp, PI, TAU } from '../core/util.js';
import { figuras, Z } from './figura.js';
import { registerGear, BIKE, JETS, RIENDA } from './gear.js';
import { Avatar, MANO } from './pose.js';
import { OUTFITS } from './outfits.js';
import { Gesto, Vaiven } from './gesto.js';
import { suelta } from './suelta.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), Q = () => new Quaternion(); class Vector4 { constructor() { this.x = this.y = this.z = this.w = 0; } set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; } }
const M = new Matrix4(), dir = V(), P1 = V(), P2 = V(), S1 = V(), p = V(), a = V(), b = V(), c = V(), one = V(1, 1, 1), sc = V(), q = Q(), q2 = Q(), r0 = Q(), Xv = V(1, 0, 0), Yv = V(0, 1, 0), DN = V(0, -1, 0);
const AXIS = V(0, 0.27, -0.1).normalize(), HEAD = V(...BIKE.head), FA = V(...BIKE.front).sub(HEAD), RA = V(...BIKE.rear), BB = V(0, 0.34, 0.02);
const SOLE = V(0, -0.085, 0.02), TABLA = { ski: 0.045, speed: 0.045, board: 0.128 };

const ANCHO = 72, VS = LUZ + SUELO + /* glsl */ `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in uvec4 aB; layout(location=3) in uint aId;
uniform highp sampler2D uHueso;
vec4 dato(int i){ return texelFetch(uHueso, ivec2(i, int(aId)), 0); }
vec3 gira(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
#ifndef SOMBRA
out vec3 vN, vQ, vP; flat out vec3 vC, vD, vE; flat out ivec4 vF; out mediump vec2 vS;
#else
out mediump vec3 vC;
#endif
void main(){
  int z = int(aB.w & 31u), m = int(aB.w >> 5u); vec3 q = aP, n = aN; vec4 g = dato(65);
  if (m == 1) { vec3 c = vec3(0.0, 1.680, 0.006); float s = g.w; q = c + gira(q - c, -0.80 * s) * (1.0 + 0.16 * s) + vec3(0.0, 0.010 * s, -0.006 * s); n = gira(n, -0.80 * s); } // gafas arriba o puestas
  else if (m == 2) { q.y = mix(q.y, 1.672, g.x * 0.92); q.z -= 0.002 * g.x; }
  else if (m == 3) { float k = 1.0 - (q.x * q.x) / 0.00116; q.y += g.y * 0.0085 * ((q.x * q.x) / 0.00116 - 0.35) + (q.y - 1.603) * (g.y * 1.1 + g.z * 4.5) * max(0.0, k); q.y -= g.z * 0.010; q.x *= 1.0 + 0.30 * g.y - 0.30 * g.z; }
  else if (m == 4) { vec3 v = dato(66).xyz; q += v * clamp((1.70 - q.y) * 4.0, 0.0, 1.0); }
  else if (m == 5) q.z += sin(uT.x * 24.0 + aP.y * 21.0 + aP.x * 13.0) * 0.012 * dato(68).y;
  int i = int(aB.x) * 3, j = int(aB.y) * 3; float w = float(aB.z) / 255.0; vec4 r0 = dato(i), r1 = dato(i + 1), r2 = dato(i + 2); if (w > 0.0) { r0 = mix(r0, dato(j), w); r1 = mix(r1, dato(j + 1), w); r2 = mix(r2, dato(j + 2), w); }
  vec4 h = vec4(q, 1.0); vec3 p = vec3(dot(r0, h), dot(r1, h), dot(r2, h)); vec4 e = dato(64), f = dato(67);
  #ifdef SOMBRA
  vec2 D = uSol.xz / uSol.y; float y = f.w; vec3 s = p; for (int k = 0; k < 3; k++) { s.xz = p.xz - D * max(0.0, p.y - y); y = alto(s.xz) + max(min(e.x, 0.0), e.x + dot(e.yz, s.xz - f.xy)); } s.xz = p.xz - D * clamp(p.y - y, 0.0, 60.0); float d = distance(s, uCam.xyz); s.y = (d < 70.0 ? liso(s.xz) : alto(s.xz)) + max(min(e.x, 0.0), e.x + dot(e.yz, s.xz - f.xy)) + 0.035 + d * 0.0012;
  vC = mix(vec3(1.0), bruma(vec3(0.930, 0.925, 0.970) * uSom.rgb, s), smoothstep(0.3, 0.7, solar(s)) * uSol.w); gl_Position = uVP * vec4(s, 1.0);
  #else
  vN = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)); vP = p; vQ = aP; vec4 k = dato(68); int pa = int(dato(66).w + 0.5);
  vC = z < 16 ? dato(48 + z).rgb : z == 16 ? vec3(0.10, 0.10, 0.14) : z == 17 ? vec3(1.0) : vec3(0.15, 0.16, 0.20); vD = dato(58).rgb; vE = z == 0 ? dato(49).rgb : dato(56).rgb; vF = ivec4(z, z == 0 || (z == 1 && pa >= 2 && pa != 4 && pa != 5) ? pa : 9, int(f.z + 0.5), int(k.x + 0.5)); vS = vec2(solar(p + vec3(0.0, 1.0, 0.0)) * uSol.w, e.w);
  gl_Position = uVP * vec4(p, 1.0);
  #endif
}`;
const FS = LUZ + /* glsl */ `
uniform sampler2D uRuido; in vec3 vN, vQ, vP; flat in vec3 vC, vD, vE; flat in ivec4 vF; in mediump vec2 vS;
const int CIFRA[10] = int[10](31599, 11415, 29671, 31207, 18925, 31183, 31695, 9383, 31727, 31215);
float cifra(vec2 q, int n){ ivec2 i = ivec2(floor(q)); return i.x < 0 || i.x > 2 || i.y < 0 || i.y > 4 ? 0.0 : float((CIFRA[n] >> ((4 - i.y) * 3 + i.x)) & 1); }
vec3 estampa(vec3 c, vec3 q, int k){
  float f = fwidth(q.y) + 0.001, x = abs(q.x);
  if (k == 0) { c = mix(c, vD, smoothstep(-f, f, q.y - 1.325 - 0.22 * max(0.0, 0.10 - x))); }
  else if (k == 1) { float y = q.y + x * 0.35; c = mix(c, vD, step(1.24, y) * step(y, 1.30)); c = mix(c, vE, step(1.31, y) * step(y, 1.37)); c = mix(c, vec3(0.98, 0.82, 0.32), step(1.17, y) * step(y, 1.23)); }
  else if (k == 2) { float n = texture(uRuido, q.xy * vec2(1.5, 1.2) + q.z * 0.6).r; c = mix(c, vE, smoothstep(0.53, 0.55, n)); c = mix(c, vD, smoothstep(0.66, 0.68, n)); }
  else if (k == 3) { vec2 g = vec2(atan(q.x, q.z + 0.001) * 1.6 + step(0.22, x) * x * 9.0, q.y * 8.5), o = floor(g); g = fract(g); float a = 9.0, b = 9.0; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 e = vec2(i, j), h = o + e; h = fract(sin(vec2(dot(h, vec2(12.9, 78.2)), dot(h, vec2(39.3, 11.1)))) * 4375.5); float d = length(e + 0.15 + 0.7 * h - g); if (d < a) { b = a; a = d; } else b = min(b, d); } c = mix(c, vD, smoothstep(0.10, 0.16, b - a)); }
  else if (k == 4) c = mix(vD, c, smoothstep(0.92, 1.36, q.y + x * 0.2));
  else if (k == 5) { vec2 g = vec2(q.x * 11.0 + 0.5, q.y * 11.0); c = mix(c, vec3(0.13, 0.14, 0.18), mod(floor(g.x) + floor(g.y), 2.0) * step(1.12, q.y + 0.4 * step(0.24, x))); }
  else if (k == 6) { float n = sin(q.y * 62.0 + 3.0 * sin(q.x * 13.0 + q.z * 6.0)); c = mix(c, vec3(0.12, 0.12, 0.16), smoothstep(0.25, 0.40, n)); }
  return c;
}
void main(){
  vec3 n = normalize(vN), v = normalize(uCam.xyz - vP), c = vC; int z = vF.x; if (dot(n, v) < -0.05 && !gl_FrontFacing) n = -n;
  if (vF.y != 9) c = estampa(c, vQ, vF.y);
  if (z == 0) { float x = abs(vQ.x), f = fwidth(vQ.x) + 0.001; if (vQ.z > 0.0 && x < 0.15) { c *= 1.0 - 0.35 * smoothstep(f, -f, x - 0.0055) * step(vQ.y, 1.47); if ((vF.z & 1) == 1) c = mix(c, vE, 0.0); if (vF.w > 0) { vec2 q = vec2(vQ.x, vQ.y - 1.235); if (abs(q.x) < 0.105 && abs(q.y) < 0.080) { c = vec3(0.97); if (q.y > 0.056) c = vD; float d = vF.w > 9 ? cifra((q * vec2(1.0, 1.0) + vec2(0.066, 0.056)) / 0.0195, vF.w / 10) + cifra((q + vec2(-0.008, 0.056)) / 0.0195, vF.w % 10) : cifra((q + vec2(0.029, 0.056)) / 0.0195, vF.w); c = mix(c, vec3(0.13, 0.15, 0.22), min(d, 1.0)); } } }
    if ((vF.z & 2) == 2) c *= 1.0 - 0.13 * smoothstep(0.80, 1.0, abs(fract(vQ.y * 17.0) * 2.0 - 1.0)); }
  c = mix(c, vec3(0.97, 0.985, 1.0), smoothstep(0.62, 0.72, texture(uRuido, vQ.xy * 2.3 + vQ.z).r * 0.6 + vS.y * 0.75 + 0.20 * n.y - 0.12) * step(0.02, vS.y)); // nieve pegada
  float k = dia(n) * vS.x, r = 1.0 - max(0.0, dot(n, v)); c = tinta(c, k, n.y); r = smoothstep(0.62, 0.80, r) * (0.35 + 0.65 * max(0.0, n.y)); c += (mix(uHor.rgb, uLuz.rgb, k) - c * 0.5) * r * 0.20;
  if (z == 6) { vec3 e = reflect(-v, n); c = mix(c, uHor.rgb, 0.18 + 0.30 * smoothstep(0.02, 0.10, e.y)); c += uLuz.rgb * 0.75 * smoothstep(0.955, 0.965, dot(e, normalize(uSol.xyz + vec3(0.0, 0.25, 0.0)))) * vS.x; c = mix(c, vec3(1.0), 0.45 * smoothstep(0.012, 0.004, abs(vQ.x * 0.8 + vQ.y - 1.735 + 0.03 * sign(vQ.x)))); }
  #ifdef FANTASMA
  float al = 0.30 + 0.45 * r; sale = vec4(mix(vec3(0.55, 0.85, 1.0), vec3(1.0), r) * al, al);
  #else
  sale = vec4(bruma(c, vP), 1.0);
  #endif
}`;

/** Lo que falta de la cámara c al cuerpo: a la línea que va de la cabeza a la cadera y a las de las piernas. */
const hasta = (c, a, b) => { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = clamp(((c.x - a.x) * x + (c.y - a.y) * y + (c.z - a.z) * z) / (x * x + y * y + z * z || 1)); return Math.hypot(a.x + x * t - c.x, a.y + y * t - c.y, a.z + z * t - c.z); };
const roce = (c, p) => Math.min(hasta(c, p[3], p[0]), hasta(c, p[0], p[12]), hasta(c, p[0], p[15]));
/** Lo que dibuja cuerpos: por cada parte, la lista de quienes la llevan. */
class Personas {
  constructor(max) {
    const f = figuras(), { gl } = MO; this.max = max; this.T = f.T; this.D = new Float32Array(max * ANCHO * 4); textura('uHueso', ANCHO, max, 'RGBA32F', 'RGBA', 'FLOAT', null, { filtro: 'NEAREST', borde: 'CLAMP_TO_EDGE' }); this.b = gl.createBuffer(); this.ids = new Uint8Array(8192); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferData(gl.ARRAY_BUFFER, 8192, gl.DYNAMIC_DRAW); const g = bufer(f.v);
    this.v = malla([[0, g, 3, 'FLOAT', false, 20, 0], [1, g, 3, 'BYTE', true, 20, 12], [2, g, 4, 'UNSIGNED_BYTE', false, 20, 16, 0, true], [3, this.b, 1, 'UNSIGNED_BYTE', false, 1, 0, 1, true]], f.i); this.P = programa('persona', VS, FS); this.S = programa('sombra-persona', VS, 'in mediump vec3 vC; void main(){ sale = vec4(vC, 1.0); }', { SOMBRA: 1 }); this.F = programa('fantasma', VS, FS, { FANTASMA: 1 }); this.L = [new Map(), new Map(), new Map()]; this.O = [[], [], []];
  }
  empieza() { for (const L of this.L) for (const l of L.values()) l.length = 0; this.alto = 0; }
  /** Pasada 0: a la vista; 1: sombra; 2: silueta de luz. */
  pon(parte, id, k = 0) { let l = this.L[k].get(parte); if (!l) this.L[k].set(parte, (l = [])); l.push(id); if (id >= this.alto) this.alto = id + 1; }
  manda() { const { gl } = MO; let n = 0; this.L.forEach((L, k) => { const o = this.O[k]; o.length = 0; for (const [e, l] of L) { if (!l.length || n + l.length > 8192) continue; const t = this.T[e]; if (!t) continue; this.ids.set(l, n); o.push([t[0], t[1], n, l.length, k || e === 'ojos']); n += l.length; } }); if (this.alto) parche('uHueso', 0, 0, ANCHO, this.alto, 'RGBA', 'FLOAT', this.D.subarray(0, this.alto * ANCHO * 4)); if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.ids, 0, n); } }
  pinta(k) { const O = this.O[k]; if (!O.length) return; const { gl } = MO; usa([this.P, this.S, this.F][k]); gl.bindVertexArray(this.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.b); for (const [d, m, i, n, dos] of O) { if (dos) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); gl.vertexAttribIPointer(3, 1, gl.UNSIGNED_BYTE, 1, i); pinta(m, n, 'UNSIGNED_INT', d * 4); } gl.enable(gl.CULL_FACE); } // de cerca, por la manga cortada se ve el forro
}
const hex = (D, o, c) => { D[o] = ((c >> 16) & 255) / 255; D[o + 1] = ((c >> 8) & 255) / 255; D[o + 2] = (c & 255) / 255; }, pal = (c) => { const v = viva(c); return 0xff000000 | ((v & 255) << 16) | (v & 0xff00) | (v >> 16); };
/** Los colores de la ropa, un punto más vivos y claros: aquí no hay sombras que los apaguen. */
const viva = (c) => { let r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255; const l = r * 0.3 + g * 0.59 + b * 0.11, s = 1.22, m = (v) => clamp((l + (v - l) * s) * 0.90 + 0.075); return (Math.round(m(r) * 255) << 16) | (Math.round(m(g) * 255) << 8) | Math.round(m(b) * 255); };
/** Pelo de cada persona: forma y color (Nil, Aina, Koffi, Hana, Bastian, Amara, Ren, Greta y los dos niños). */
const PELOS = [[0, 0x6b4630], [2, 0x9a5b2e], [3, 0x2a2226], [1, 0x231f2b], [0, 0xd9a552], [3, 0x33241f], [0, 0x25222c], [4, 0xe3bd74], [0, 0x8a5a34], [2, 0xc98a45]];
const ENTERO = { muneco: 1, yeti: 1, platano: 1 }, SINCASCO = { muneco: 1, yeti: 1, platano: 1, pinguino: 1, dino: 1, jirafa: 1 };
/** Esquís, tablas, bici, moto, velas… */
export const equipo = (max) => { const rig = new Piezas(max * 12); registerGear(rig); return rig.cierra(); };
export class Riders {
  constructor(max = 52, { rig = equipo(max) } = {}) { this.max = max; this.per = new Personas(max); this.rig = rig; this.slots = []; this.free = Array.from({ length: max }, (_, i) => max - 1 - i); this.fino = 15; this.medio = 60; this.tick = 0; this.ojo = V(); }
  add(rider, outfit = OUTFITS.valle) {
    if (!this.free.length) return null; const s = { id: this.free.pop(), r: rider, av: new Avatar(), o: null, fp: false, hide: false, dist: 0, seen: true, acc: 0, gearK: 1, trail: [V(), V()], ge: new Gesto(), va: new Vaiven() };
    rider.joints = s.av.joints; this.slots.push(s); this.dress(s, outfit); return s;
  }
  dress(s, outfit) { s.o = outfit; this._pal(s); }
  /** Colores y estampado de s a su fila de la textura. */
  _pal(s) {
    const o = s.o, D = this.per.D, f = s.id * ANCHO * 4; s.cara = o.cara ?? s.cara ?? 0; s.gorro = o.helmet === false && !!o.add?.includes('gorro'); s.moch = !(o.pack === false || s.num || s.sinMochila); const [forma, color] = PELOS[s.cara % PELOS.length]; s.pelo = forma;
    for (let i = 0; i < 14; i++) hex(D, f + (48 + i) * 4, i === 7 ? o.cols[7] : viva(o.cols[i] ?? o.cols[10] ?? 0xffffff)); hex(D, f + 62 * 4, viva(color)); hex(D, f + 63 * 4, 0x7a2b33); D[f + 66 * 4 + 3] = o.pattern; D[f + 67 * 4 + 2] = (s.moch ? 1 : 0) | (o.quilt ? 2 : 0); D[f + 68 * 4] = s.num || 0; s.c1 = pal(o.gear[0]); s.c2 = pal(o.gear[1]);
  }
  /** Dorsal de carrera (0 = sin dorsal). */
  number(s, n = 0) { if (s && s.num !== n) { s.num = n; this._pal(s); } }
  remove(s) { const i = this.slots.indexOf(s); if (i >= 0) { this.slots.splice(i, 1); this.free.push(s.id); s.r.joints = null; } }

  /** suelo: para saber qué asoma por el cuadro. */
  update(dt, t, cam, suelo) {
    const S = this.per, R = this.rig, D = S.D, zoom = Math.tan((cam.fov * PI) / 360) / 0.577, corte = this.ojo.distanceToSquared(cam.position) > 16, sx = lee('uSol', 0) / Math.max(0.05, lee('uSol', 1)), sz = lee('uSol', 2) / Math.max(0.05, lee('uSol', 1)), largo = Math.min(40, 2 * Math.hypot(sx, sz)); this.ojo.copy(cam.position); S.empieza(); R.empieza(); this.tick++; this.dm = damp(this.dm || 1 / 60, clamp(dt, 0.004, 0.05), 2, dt); cam.getWorldDirection(dir); let cercanos = 0;
    for (const s of this.slots) {
      if (s.hide) continue; const r = s.r, av = s.av; a.copy(r.p).sub(cam.position); const d = (s.dist = a.length()), front = a.dot(dir); s.seen = s.fp || (d < 1500 && front > -12); if (!s.seen) { s.acc += dt; continue; } // en primera persona la cámara va en su cabeza: siempre se anima
      const vela = r.S.canopy, ra = vela ? 10 : 2.4, y = r.p.y + (vela ? 4 : 1), x = r.p.x, z = r.p.z, caja = (e) => suelo.ve(x - e, y - ra, z - e, x + e, y + ra, z + e); s.ve = s.fp || caja(ra); const so = s.ve || (d < 160 && caja(ra + largo)); s.som = so && d < 260 && s.ghost === undefined; if (!so && d > 170) { s.acc += dt; continue; }
      // De lejos basta con cambiar de postura treinta, veinte o doce veces por segundo; fuera de cuadro, lo justo para que siga dejando huella.
      const D0 = d * zoom, T0 = !so || D0 > 200 ? 1 / 12 : D0 > 100 ? 1 / 20 : D0 > 40 ? 1 / 30 : 0, every = T0 ? clamp(Math.round(T0 / this.dm), 1, 8) : 1; s.acc += dt; const toca = every === 1 || (this.tick + s.id) % every === 0 || !s.drawn; if (!so && !toca) continue;
      // La física pisa un suelo suavizado; aquí se asienta sobre el que se ve, hundido según lo blanda que esté la nieve.
      const gr = r.mode === 'ground' || r.mode === 'foot', y0 = r.p.y, f = s.id * ANCHO * 4; r.W.py = y0;
      if (d < 60) { const g = gr ? clamp(this._rest(r, d < 32) - y0, -0.16, 0.24) + 0.004 - r.sf.pow * 0.02 * clamp(r.speed / 5) - Math.min(0.075, r.hondo * 0.085) * smooth(0.5, 2.5, r.speed) : 0; s.dy = dt > 1e-4 ? damp(s.dy || 0, g, gr ? 26 : 12, dt) : g; r.p.y += s.dy + (s.hy || 0) + (gr && TABLA[r.sport] ? TABLA[r.sport] * Math.abs(Math.sin(r.lean * 0.98)) : 0); } // de canto, la tabla sube lo que le sobresale el canto de abajo
      const c0 = r.comp; if (d < 32 && gr) { s.dl = dt > 1e-4 ? damp(s.dl ?? s.dy, s.dy, 3.5, dt) : s.dl ?? s.dy; r.comp += clamp((s.dy - s.dl) * 3.5, -0.3, 0.5); } // las piernas amortiguan: un bulto de la nieve levanta los pies, no la cadera
      if (toca) { av.fp = !!s.fp; av.update(r, Math.min(0.1, s.acc), t); s.acc = 0; av.write(D, f); s.drawn = true; (s.at ||= V()).copy(r.p); } else if (b.copy(r.p).sub(s.at).lengthSq() > 1e-8) { av.lleva(b, D, f); s.at.copy(r.p); } // entre postura y postura el cuerpo sigue avanzando, no va a saltos
      if (s.ghost === undefined && !s.solid && this._quita(s, d > 6 ? 9 : roce(cam.position, av.p), corte ? 0 : dt) > 0.5) s.ve = false;
      s.quieto = r.speed < 0.5 && r.mode !== 'crash' ? (s.quieto || 0) + dt : 0; s.ge.arriba = r.mode === 'silla' || (r.mode === 'foot' ? s.ge.sem > 0.15 : s.quieto > 2.2); // parado, las gafas van arriba
      if (d < 40 && !s.fp) s.ge.mueve(r, dt, r.speed < 0.6); if (d < 60 && (s.pelo === 1 || s.pelo === 2)) s.va.mueve(av.p[3], r.v, dt, t, s.id);
      // Sombra: dónde cae y cuánto se levanta ahí el suelo sobre la montaña pelada (un salto, una pasarela).
      if (s.som) { const h0 = r.W.h(x, z); let u = Math.max(0, r.p.y + 0.9 - h0), X = x, Z0 = z, h = h0; for (let i = 0; i < 2; i++) { X = x - sx * u; Z0 = z - sz * u; h = r.W.h(X, Z0); u = clamp(r.p.y + 0.9 - h, 0, 60); } const H = r.W.hf, e = (X, Z0) => r.W.h(X, Z0) - H.base(X, Z0), e0 = h - H.base(X, Z0), k = Math.abs(e0) > 0.06; D[f + 256] = k ? e0 : 0; const ex = k ? (e(X + 0.6, Z0) - e(X - 0.6, Z0)) / 1.2 : 0, ez = k ? (e(X, Z0 + 0.6) - e(X, Z0 - 0.6)) / 1.2 : 0, ll = Math.hypot(ex, ez) < 1.1 ? 1 : 0; D[f + 257] = ex * ll; D[f + 258] = ez * ll; /* un canto no es una cuesta: seguirlo estira la sombra en picos */ D[f + 268] = X; D[f + 269] = Z0; D[f + 271] = h; }
      D[f + 259] = clamp(Math.max(av.snow, s.dust || 0)); D[f + 260] = s.ge.pa; D[f + 261] = s.ge.so; D[f + 262] = s.ge.bo; D[f + 263] = s.o.gafas === false ? 0 : s.ge.gaf; D[f + 264] = s.va.x; D[f + 265] = s.va.y; D[f + 266] = s.va.z; D[f + 273] = clamp((r.v.length() - 7) / 30);
      s.lo = D0 < this.fino * (s.lo === 0 ? 1.08 : 1) && cercanos < 14 ? 0 : D0 < this.medio * (s.lo === 1 ? 1.06 : 1) ? 1 : 2; if (s.ve && s.lo === 0) cercanos++; const l = s.fp ? 0 : s.lo, o = s.o, k = s.ghost !== undefined ? 2 : 0, i = s.id, dura = r.sport === 'ski' || r.sport === 'speed', ala = (r.sport === 'wing' || r.sport === 'rocket') && r.mode !== 'crash';
      if (s.ve) {
        if (l === 2) { S.pon('bulto', i, k); if (o.costume) S.pon(o.costume + 1, i, k); }
        else if (s.fp) { S.pon('ojos', i, k); S.pon((dura ? 'duras' : 'blandas') + 0, i, k); }
        else { S.pon('cuerpo' + l, i, k); S.pon((dura ? 'duras' : 'blandas') + l, i, k); if (o.costume !== 'yeti') S.pon('cabeza' + l, i, k); const casco = o.helmet !== false && !SINCASCO[o.costume]; if (casco) S.pon('casco' + l, i, k); if (o.costume !== 'yeti' && o.gafas !== false) S.pon('gafas' + l, i, k); if (o.costume) S.pon(o.costume + l, i, k); if (o.add) for (const e of o.add) S.pon(e + l, i, k); if (s.moch && !ENTERO[o.costume]) S.pon('mochila' + l, i, k); if (!o.costume && !o.calva) { if (casco || s.gorro) { if (s.pelo === 1 || s.pelo === 2) S.pon('bajo' + s.pelo + l, i, k); } else S.pon('pelo' + s.pelo + l, i, k); } }
        if (ala) S.pon('ala0', i, k);
      }
      if (s.som) { S.pon('bulto', i, 1); if (ala) S.pon('ala0', i, 1); if (o.costume) S.pon(o.costume + 1, i, 1); else if (s.moch && d < 60) S.pon('mochila1', i, 1); }
      this._gear(s, t, dt); if (av.esc !== 1) for (const e of s.trail) e.sub(av.O).multiplyScalar(av.esc).add(av.O); r.p.y = y0; r.comp = c0; // esc: talla infantil
    }
    S.manda(); R.manda();
  }
  pinta() { this.per.pinta(0); this.rig.pinta(); }
  sombras() { mezcla('sombra'); pegado(2); this.per.pinta(1); pegado(0); mezcla(''); this.rig.sombras(); }
  fantasmas() { mezcla('velo'); this.per.pinta(2); mezcla(''); }
  /** Quien se pega a la cámara (c: a qué distancia pasa) se quita de en medio de una vez; su sombra se queda. */
  _quita(s, c, dt) { s.fuera = c < (s.fuera ? 1.75 : 1.35); const k = dt > 1e-4 ? Math.max(dt, 0.008) * 7 : 1; return (s.ido = clamp((s.ido || 0) + (s.fuera ? k : -k))); }
  /** Altura a la que descansan las tablas: el punto más alto bajo ellas, para que ningún bulto se las trague. */
  _rest(r, fine) {
    const H = r.W.hf, x = r.p.x, z = r.p.z; if (r.sf.deck) return r.p.y; const h = H.at(x, z); if (!fine || r.mode !== 'ground' || r.S.wheels) return h;
    const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw), n = r.n, k = -(n.x * fx + n.z * fz) / Math.max(0.3, n.y); let m = h; for (const o of [-0.6, -0.3, 0.3, 0.6]) m = Math.max(m, H.at(x + fx * o, z + fz * o) - k * o); return h + (m - h) * 0.8;
  }
  /** Mide lo que sobresale la tabla de la nieve que se ve y va corrigiendo hasta que solo se clava el canto; en nieve blanda se hunde al deslizar, y parado descansa a la vista en su propia huella. p, q: dónde está; h: de su origen a la base; w: media anchura. */
  _asienta(s, k, dt, h, w, solo = 0) {
    const r = s.r; if (r.mode !== 'ground' || r.sf.deck || s.dist > 32) { if (s.hy) s.hy = damp(s.hy, 0, 8, dt); return; }
    const H = r.W.hf; let m = 1e9, u = 0; for (const z of [-0.45, 0, 0.45]) { a.set(0, 0, z).applyQuaternion(q).add(p); const y = a.y - H.at(a.x, a.z); if (y < m) m = y; u += y / 3; }
    const y = lerp(m, u, 0.35), f = Math.abs(Math.sin(r.lean * 0.98)), e = h * Math.sqrt(1 - f * f) + w * f - lerp(lerp(0.003, 0.016, f), lerp(0.001, 0.034 - 0.016 * clamp(r.speed / 14), smooth(0.2, 3, r.speed)), r.sf.pow) - y; s.he = k && !solo ? (s.he + e) / 2 : e;
    if (k && dt > 1e-4) s.hy = clamp((s.hy || 0) + s.he * (1 - Math.exp(-9 * dt)), -0.07, 0.09);
  }
  _put(key, pos, rot, s, scale = one) {
    if (!s.ve && !s.som) return; if (s.ghost !== undefined) return; const e = s.av.esc; if (e !== 1) { pos = P1.copy(pos).sub(s.av.O).multiplyScalar(e).add(s.av.O); scale = S1.copy(scale).multiplyScalar(e); } M.compose(pos, rot, scale); this.rig.copia(key, M, s.c1, s.c2, s.lo > 0, s.ve ? 1 : 0, s.som ? 1 : 0);
  }

  /** Un bastón: pasa por dentro del puño con la holgura que da la muñeca. Clavado (cl) la punta descansa en la nieve, con la palma en el pomo (pm) cuelga de ella y suelto (dr) pende de la dragonera. */
  _baston(s, i, B, m, crash) {
    const { r, av } = s, h = av.q[i]; p.copy(m.g).applyQuaternion(h).add(av.p[i]); a.copy(m.e).applyQuaternion(h).negate();
    if (!crash) {
      av.baston(i, B, c); const k = c.dot(a), l = (1 - B.pm) * (1 - B.dr); if (k < 0.92) { a.lerp(b.copy(c).addScaledVector(a, -k).normalize(), 0.39).normalize(); a.lerp(c, 1 - l); } else a.copy(c);
      if (B.pm > 0.01) p.lerp(b.copy(m.p).applyQuaternion(h).add(av.p[i]).addScaledVector(a, 0.085), B.pm); if (B.dr > 0.01) { p.lerp(b.copy(av.p[i]).addScaledVector(DN, 0.13), B.dr); a.lerp(DN, B.dr); }
      a.normalize(); const g = r.W.h(p.x + a.x * 1.1, p.z + a.z * 1.1), y = clamp((g - 0.03 - p.y) / 1.13, -1, 0.4), n = a.y < y - 0.02 ? y - 0.02 : lerp(a.y, y, B.cl), w = Math.hypot(a.x, a.z); if (n !== a.y && w > 1e-4) { a.x *= Math.sqrt(1 - n * n) / w; a.z *= Math.sqrt(1 - n * n) / w; a.y = n; } // la punta ni se entierra ni, clavada, se queda en el aire
    }
    a.normalize(); { const k = i === 6 ? 0 : 1, t = ((s.pica ||= [new Vector4(), new Vector4()])[k]), x = p.x + a.x * 1.12, z = p.z + a.z * 1.12; t.set(x, p.y + a.y * 1.12, z, s.dist < 40 ? p.y + a.y * 1.12 - r.W.h(x, z) : 9); } // dónde está la punta y a qué altura de la nieve
    q.setFromUnitVectors(DN, a); if (s.sue || crash) suelta(s, 'b' + i, 'pole', p, q, this.dt, crash); this._put('pole', p, q, s);
  }
  _gear(s, t, dt) {
    this.dt = dt; if (s.sueDe !== s.r.sport) { s.sueDe = s.r.sport; s.sue = null; } // con otro equipo, lo que quedó tirado del anterior ya no cuenta
    const { r, av } = s, sp = r.sport, crash = r.mode === 'crash', o = av.O, R = av.R; s.agl = Math.max(0, o.y - r.W.h(o.x, o.z));
    const foot = (i, out) => out.copy(SOLE).applyQuaternion(av.q[i]).add(av.p[i]);
    if (sp === 'ski' || sp === 'speed') {
      for (const [k, i] of [[0, 12], [1, 15]]) {
        q.copy(av.q[i]);
        if (r.sw && !crash) q.multiply(q2.setFromAxisAngle(Yv, 0)); // el cuerpo ya va girado
        foot(i, p); s.trail[k].copy(p); if (s.sue || crash) suelta(s, k, 'ski', p, q, dt, crash); this._put('ski', p, q, s); if (!s.sue) this._asienta(s, k, dt, 0.055, 0.045);
      }
      if (sp === 'ski' && s.lo < 3) { this._baston(s, 6, av.P.L, MANO.L, crash); this._baston(s, 9, av.P.R, MANO.R, crash); }
    } else if (sp === 'board') {
      foot(12, a); foot(15, b); p.copy(a).add(b).multiplyScalar(0.5);
      {
        a.sub(b).normalize(); if (crash) c.copy(av.p[11]).sub(av.p[12]).add(av.p[14]).sub(av.p[15]); else c.copy(Yv).applyQuaternion(av.q[12]); b.crossVectors(c, a).normalize(); c.crossVectors(a, b); q.setFromRotationMatrix(M.makeBasis(b, c, a));
      }
      s.trail[0].copy(p); s.trail[1].copy(p); this._put('board', p, q, s); this._asienta(s, 1, dt, 0.045, 0.128, 1);
    } else if (sp === 'sled' || sp === 'bike' || sp === 'moto') {
      // El vehículo cuelga del marco raíz; tras una caída sigue su propio camino pegado al suelo.
      if (crash) { p.copy(r.p); r0.copy(r.q); } else { p.copy(o); r0.copy(R); } if (s.sue || crash) suelta(s, 'v', sp, p, r0, dt, crash);
      const base = b.copy(p);
      if (sp === 'sled') {
        this._put('sled', base, r0, s); for (const k of [0, 1]) s.trail[k].set(k ? -0.21 : 0.21, 0, 0).applyQuaternion(r0).add(base);
        if (s.dist < 70) for (const [i, m] of [[6, MANO.L], [9, MANO.R]]) { // riendas: del travesaño a la mano, donde entran por el lado del meñique; sueltas, descansan sobre el asiento
          p.set(RIENDA[0] * m.s, RIENDA[1], RIENDA[2]).applyQuaternion(r0).add(base); a.set(0.1 * m.s, 0.31, 0.02).applyQuaternion(r0).add(base);
          if (!crash) a.lerp(c.copy(m.g).addScaledVector(m.e, -0.045).applyQuaternion(av.q[i]).add(av.p[i]), av.rie);
          a.sub(p); const l = a.length(); this._put('rienda', p, q.setFromUnitVectors(DN, a.multiplyScalar(1 / l)), s, sc.set(1, l, 1));
        }
      }
      else if (sp === 'bike') {
        this._put('bike', base, r0, s);
        q.copy(r0).multiply(q2.setFromAxisAngle(AXIS, av.steer)); p.copy(HEAD).applyQuaternion(r0).add(base); this._put('fork', p, q, s);
        p.addScaledVector(a.copy(FA).applyQuaternion(q), 1); q.multiply(q2.setFromAxisAngle(Xv, av.wheel % TAU)); this._put('wheel', p, q, s); s.trail[0].copy(p); s.trail[0].y -= 0.36;
        p.copy(RA).applyQuaternion(r0).add(base); q.copy(r0).multiply(q2); this._put('wheel', p, q, s); s.trail[1].copy(p); s.trail[1].y -= 0.36;
        p.copy(BB).applyQuaternion(r0).add(base); q.copy(r0).multiply(q2.setFromAxisAngle(Xv, av.crank)); this._put('crank', p, q, s);
      } else {
        this._put('moto', base, r0, s); const cb = r.mode === 'ground' ? (r.cab || 0) * 0.85 : 0; // el morro sube y baja; los esquís se quedan en la nieve
        for (const k of [1, -1]) { q.copy(r0).multiply(q2.setFromAxisAngle(Xv, cb)); p.set(k * 0.42, 0.3, 0.62).applyQuaternion(q).add(base); q.multiply(q2.setFromAxisAngle(Yv, av.steer * 0.8)); this._put('motoSki', p, q, s); s.trail[k > 0 ? 0 : 1].copy(p); s.trail[k > 0 ? 0 : 1].y -= 0.3; }
        p.set(0, 0.98, 0.26).applyQuaternion(r0).add(base); q.copy(r0).multiply(q2.setFromAxisAngle(Yv, av.steer)); this._put('motoBar', p, q, s);
      }
    } else for (const [k, i] of [[0, 12], [1, 15]]) foot(i, s.trail[k]);

    if (sp === 'rocket' && !crash) {
      this._put('jet', p.set(0, 0.1, 0).applyQuaternion(av.q[2]).add(av.p[2]), av.q[2], s);
      if (r.mode === 'fly') { const k = r.boosting ? 1.5 : 0.6; for (const j of JETS) { a.set(j[0], j[1] + 0.1, j[2]).applyQuaternion(av.q[2]).add(av.p[2]); q.copy(av.q[2]).multiply(q2.setFromAxisAngle(Xv, Math.PI)); this._put('flame', a, q, s, sc.set(k > 1 ? 1.25 : 0.9, k * (0.85 + 0.3 * Math.sin(t * 61 + j[0] * 20)), k > 1 ? 1.25 : 0.9)); } }
    }
    const S = r.S;
    if (S.canopy && !crash) {
      const k = s.can = lerp(s.can ?? 0, r.canopy * (1 - (r.perdida || 0) * (0.3 + 0.12 * Math.sin(t * 27))), 1 - Math.exp(-9 * dt)), up = smooth(0.15, 0.85, k);
      p.copy(av.p[0]).addScaledVector(a.set(0, 0.1, 0.08).applyQuaternion(R), 1); q.copy(av.p[0].y > -1e9 ? r.q : r.q);
      if (sp === 'para') this._put('harness', p, av.q[0], s); const fp = s.fp && av.ojo.on; if (fp) p.copy(av.ojo.e).add(a.set(0, -0.50, 0.50).applyQuaternion(r.q)); // con las gafas puestas, las bandas quedan delante: es donde se verían levantando un poco la cabeza
      if (k > 0.05) {
        // Vela: se infla desde atrás y se adelanta o retrasa con el frenado.
        q.multiply(q2.setFromAxisAngle(Xv, -(1 - up) * 1.25 + clamp(r.accel * 0.02, -0.18, 0.2)));
        this._put(sp === 'para' ? 'para' : 'speed', p, q, s, sc.set(lerp(0.35, 1, up) * (fp ? 1.4 : 1), lerp(0.75, 1, up) * (fp ? 1.6 : 1), lerp(0.5, 1, up)));
        if (s.dist < 60) { // mandos: el asa dentro del puño y el cabo del freno hasta la polea de la banda
          c.set(0.27 * (fp ? 1.4 : 1), 0.46 * (fp ? 1.6 : 1), -0.1); for (const [i, m] of [[6, MANO.L], [9, MANO.R]]) {
            b.copy(m.g).applyQuaternion(av.q[i]).add(av.p[i]); a.copy(m.e).applyQuaternion(av.q[i]); q2.setFromUnitVectors(DN, a); this._put('rienda', P2.copy(b).addScaledVector(a, -0.065), q2, s, sc.set(1.4, 0.13, 1.4));
            a.set(c.x * m.s, c.y, c.z).applyQuaternion(q).add(p).sub(b); const l = a.length(); this._put('rienda', b, q2.setFromUnitVectors(DN, a.multiplyScalar(1 / Math.max(l, 1e-3))), s, sc.set(0.45, l, 0.45));
          }
        }
      }
    } else s.can = 0;
  }
}
