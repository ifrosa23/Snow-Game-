// La noche del valle: ventanas con su cuarto detrás, bombillas sueltas o en guirnalda, charcos de luz en la nieve y humo de chimenea.
// Cada cosa es una sola malla de copias que se mueve entera en la tarjeta: mil luces cuestan media docena de llamadas.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { VIENTO_GLSL } from './viento.js';
import { rng, lerp, TAU } from '../core/util.js';

U.uHora = { value: 12 }; // hora del día: de madrugada el pueblo se va apagando
U.uPix = { value: 0.0023 }; // lo que mide un píxel a un metro de la cámara

// Azar con enteros: las señas van en 1/1024 y sale el mismo número en todos los sombreadores y en todas las tarjetas.
const AZL_GLSL = 'float azl(float a, float b){ uint h = uint(int(floor(a * 1024.0 + 0.5))) * 1664525u + uint(int(floor(b * 1024.0 + 0.5))) * 1013904223u; h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16; return float(h >> 8) / 16777216.0; }\n';

/** Quién está en casa y con qué luz. La comparten el cristal, el marco, la nieve del alféizar y el charco del suelo: se encienden y se apagan a la vez. */
export const HOGAR_GLSL = AZL_GLSL + /* glsl */ `
uniform float uHora, uPix;
// q = casa, ventana y clase (0 vivienda, 1 siempre que haya luces, 2 puerta). 0 = a oscuras, 1 = encendida.
float encendida(vec3 q){
  float a = azl(q.y, q.x), b = azl(q.y + 3.1, q.x), e = azl(q.y + 7.7, q.x), on = smoothstep(0.10 + 0.50 * b, 0.15 + 0.50 * b, uLuces); if (q.z > 0.5) return on;
  float t = uHora < 12.0 ? uHora + 24.0 : uHora, fin = 22.4 + 2.0 * azl(q.x, 4.0) + 2.6 * b * b, r = step(a, 0.74) * (1.0 - step(fin, t)) + step(e, 0.16) + step(29.4 + 2.2 * b, t) * step(a, 0.55);
  if (e > 0.88) r = step(t > 25.0 && t < 29.4 ? 0.8 : 0.4, azl(floor(uTime / (15.0 + 34.0 * b) + a * 9.0), q.y + q.x)); // alguien que va y viene por la casa
  return on * min(r, 1.0);
}
// Color de la lámpara: bombilla, chimenea, luz de cocina o televisor.
vec3 lumbre(vec3 q){
  float h = q.z > 0.5 ? 0.3 : azl(q.y + 11.3, q.x), f = uTime * 1.7 + q.y * 90.0;
  if (h < 0.52) return vec3(1.0, 0.585, 0.255);
  if (h < 0.70) return vec3(1.0, 0.47, 0.15) * (0.88 + 0.12 * sin(f * 5.1) * sin(f * 3.3 + 1.0) + 0.06 * sin(f * 11.0));
  if (h < 0.92) return vec3(1.0, 0.72, 0.44);
  return mix(vec3(0.10, 0.22, 0.62), vec3(0.34, 0.46, 0.68), 0.5 + 0.5 * sin(f * 0.7) * sin(f * 1.9)) * (0.60 + 0.40 * azl(floor(f * 1.3), q.y));
}
// Cómo está la ventana por dentro: menos de 0,24 sin cortina; hasta 0,60 cortinas recogidas; hasta 0,78 visillo de media altura; hasta 0,92 echadas; más, persiana.
float cortina(vec3 q){ return q.z > 0.5 && q.z < 1.5 ? 0.1 : azl(q.y + 5.9, q.x); }
`;

/** Cambia trozos del sombreador de un material recién hecho; avisa si alguno no encaja. */
export function injerta(m, vs, fs) {
  const f = (t, L) => { for (const [a, b] of L) { if (t.split(a).length !== 2) throw new Error('Injerto sin sitio: ' + a.slice(0, 60)); t = t.replace(a, () => b); } return t; };
  m.vertexShader = f(m.vertexShader, vs); m.fragmentShader = f(m.fragmentShader, fs); return m;
}

const inst = (a, n) => new THREE.InstancedBufferAttribute(new Float32Array(a), n);
const cuadro = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const SUMA = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// ---------------------------------------------------------------- Ventanas
/** Todos los cristales del valle. Tienen la misma forma de trato que las demás piezas de ventana (add, monta, update). */
export class Vidrios {
  constructor() { this.A = []; this.B = []; this.n = 0; this.casa = 0; this.huecos = []; }
  /** M: marco de la ventana, centrada y mirando a +z; az: su azar; clase: 0 vivienda, 1 siempre que haya luces, 2 puerta; dz: lo que sale de la pared. Devuelve su seña: casa, ventana y clase. */
  add(M, w, h, az = 0, clase = 0, dz = 0.035) {
    const e = M.elements, q = [this.casa / 128, ((this.n++ * 613 + Math.floor(Math.abs(az) * 1024)) % 1024) / 1024, clase], x = e[12] + e[8] * dz, z = e[14] + e[10] * dz;
    this.A.push(x, e[13], z, Math.atan2(e[8], e[10])); this.B.push(w / 2, h / 2, q[0] + clase * 2, q[1]); this.huecos.push({ x, y: e[13], z, nx: e[8], nz: e[10], q }); return q;
  }
  monta(P) {
    const g = cuadro(); g.setAttribute('iA', inst(this.A, 4)); g.setAttribute('iB', inst(this.B, 4)); g.instanceCount = this.A.length / 4; this.A = this.B = null;
    const o = (this.mesh = new THREE.Mesh(g, TALLER.vidrios())); o.frustumCulled = false; P.group.add(o);
  }
  update() {}
}

/** Luz que la ventana deja en su propio marco, en el alféizar y en la nieve que lleva encima: se añade al material de las piezas de ventana. */
export const conLumbre = (m) => injerta(m, [
  ['in vec3 aTint;', 'in vec3 aTint; in vec3 aLuz; out vec3 vLo, vNo; flat out vec3 vLu;' + HOGAR_GLSL],
  ['gl_Position =', 'vLo = position; vNo = normal; vLu = vec3(0.0); if (aLuz.x >= 0.0 && uLuces > 0.02) { float cu = cortina(aLuz); vLu = lumbre(aLuz) * encendida(aLuz) * (cu < 0.24 ? 1.0 : cu < 0.78 ? 0.8 : 0.6); } gl_Position ='],
], [
  ['uniform vec3 uTintC;', 'in vec3 vLo, vNo; flat in vec3 vLu; uniform vec3 uTintC;'],
  ['outColor = finish(', 'if (vLu.r + vLu.b > 0.004) { vec2 g = vec2(0.41, 0.52), h = vLo.xy - clamp(vLo.xy, -g, g); vec3 l = vec3(clamp(vLo.xy, -g, g) * 0.55, -0.02) - vLo; float q = dot(l, l); c += a * vLu * (0.10 + 0.90 * sat(dot(normalize(vNo), l * inversesqrt(q)) * 1.25)) * 1.15 / (1.0 + dot(h, h) * 60.0 + max(0.0, vLo.z - 0.06) * 2.0); } outColor = finish('],
]);

// ---------------------------------------------------------------- Charcos de luz
/** Lo que cada ventana tiende sobre la nieve de delante: la claridad del cuarto y, si no hay cortina que la pare, la lámpara dibujando el hueco con su cruz. */
class Charcos {
  constructor() { this.p = []; this.q = []; this.v = []; this.i = []; }
  /** v: hueco apuntado por Vidrios; h(x, z): altura de la nieve, con la que está arrimada a la pared; L: hasta dónde llega. */
  add({ x, y, z, nx, nz, q }, h, L = 7) {
    const alto = y - h(x + nx * 1.6, z + nz * 1.6);
    const k = this.p.length / 3, U = 7, V = 8; for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) { const v = j / V, s = 0.05 + L * Math.pow(v, 1.4), w = 1.7 + s * 0.75, u = ((i / U) * 2 - 1) * w, X = x + nx * s + nz * u, Z = z + nz * s - nx * u; this.p.push(X, h(X, Z) + 0.03, Z); this.q.push(u, s, alto, u / w); this.v.push(...q); }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = k + i * (V + 1) + j, b = a + V + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  malla() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(this.q, 4)); g.setAttribute('aV', new THREE.Float32BufferAttribute(this.v, 3)); g.setIndex(this.i); this.p = this.q = this.v = this.i = null;
    const o = new THREE.Mesh(g, TALLER.charcos()); o.frustumCulled = false; o.renderOrder = 6; return o;
  }
}

// ---------------------------------------------------------------- Bombillas y guirnaldas
export const GOTA = 0, FAROL = 1, FOCO = 2, PUNTO = 3; // bombilla con casquillo; luz tras un cristal, solo núcleo y halo; foco que mira hacia un lado; luz de posición que se ve de muy lejos
const MECE = VIENTO_GLSL + /* glsl */ `
// Una guirnalda se columpia entera alrededor de la línea que une sus dos cabos. m = lado (x, z), lo que cuelga y compás.
vec3 mece(vec3 p, vec4 m){ if (m.z < 0.001) return p; float v = soplo(p.xz) * length(uWind), a = clamp(dot(uWind, m.xy) * 0.045 * soplo(p.xz), -0.7, 0.7) + (0.03 + min(v, 14.0) * 0.012) * sin(uTime * 1.65 + m.w) + 0.02 * sin(uTime * 3.9 + m.w * 3.0 + p.x); return p + vec3(m.x, 0.0, m.y) * sin(a) * m.z + vec3(0.0, (1.0 - cos(a)) * m.z, 0.0); }
`;
class Bombillas {
  constructor() { this.P = []; this.M = []; this.C = []; this.H = []; this.c = { p: [], m: [], t: [], i: [] }; this.n = 0; }
  /** Luz suelta. r: radio del vidrio; col × fza: lo que brilla; halo: radio y fuerza del resplandor; late: 0 fija, positivo = titila (a cuánto), negativo = destella cada tantos segundos. */
  pon(x, y, z, r, col, { fza = 8, halo = 0.34, brillo = 1, tipo = GOTA, late = 0, px = 1.25, m = null, dir = null } = {}) {
    this.P.push(x, y, z, r); this.M.push(...(m || (dir ? [dir[0], dir[1], -1, dir[2]] : [0, 0, 0, this.n * 2.399 % TAU]))); this.C.push(col[0] * fza, col[1] * fza, col[2] * fza, tipo); this.H.push(halo, brillo, px, late); this.n++;
  }
  /** Guirnalda entre dos puntos: cable y bombillas que se mecen juntos. */
  cordon(a, b, sag, cols, paso = 0.75) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.round(L / paso)), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, lx = (b[2] - a[2]) / l, lz = -(b[0] - a[0]) / l, fase = this.n * 0.37 % TAU, at = (k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k) - sag * 4 * k * (1 - k), lerp(a[2], b[2], k)], me = (k) => [lx, lz, sag * 4 * k * (1 - k), fase];
    for (let i = 1; i < n; i++) { const k = i / n, q = at(k); this.pon(q[0], q[1] - 0.115, q[2], 0.044, cols ? cols[i % cols.length] : [1, 0.60, 0.25], { m: me(k), late: cols ? 0.25 : 0.08 }); }
    this.hilo(Array.from({ length: n + 1 }, (_, i) => at(i / n)), 0.011, Array.from({ length: n + 1 }, (_, i) => me(i / n)));
  }
  /** Cable por una lista de puntos. */
  hilo(P, r, M = null) { const c = this.c, k0 = c.p.length / 4; P.forEach((q, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], o = k0 + i * 2; for (const s of [-1, 1]) { c.p.push(...q, s * r); c.t.push(b[0] - a[0], b[1] - a[1], b[2] - a[2]); c.m.push(...(M ? M[i] : [0, 0, 0, 0])); } if (i) c.i.push(o - 2, o - 1, o, o, o - 1, o + 1); }); }
  mallas() {
    const g = cuadro(); g.setAttribute('iP', inst(this.P, 4)); g.setAttribute('iM', inst(this.M, 4)); g.setAttribute('iC', inst(this.C, 4)); g.setAttribute('iH', inst(this.H, 4)); g.instanceCount = this.n;
    const o = new THREE.Mesh(g, TALLER.bombillas()); o.frustumCulled = false; o.renderOrder = 936;
    const c = this.c, h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(c.p.filter((_, i) => i % 4 < 3), 3)); h.setAttribute('aS', new THREE.Float32BufferAttribute(c.p.filter((_, i) => i % 4 === 3), 1)); h.setAttribute('aT', new THREE.Float32BufferAttribute(c.t, 3)); h.setAttribute('aM', new THREE.Float32BufferAttribute(c.m, 4)); h.setIndex(c.i);
    const w = new THREE.Mesh(h, TALLER.hilo()); w.frustumCulled = false; w.renderOrder = 902; this.P = this.M = this.C = this.H = this.c = null; return [o, w];
  }
}

// ---------------------------------------------------------------- Humo
/** Penachos de chimenea y vapor de los puestos: una cinta por cada uno, que mira a la cámara, sube, se frena y se tumba con el viento. De noche coge por debajo la luz del pueblo y de lado la de la luna. */
class Humo {
  constructor() { this.A = []; this.B = []; this.r = rng(4401); }
  /** H: hasta dónde sube; ancho: el que acaba teniendo; vel: metros por segundo al salir; luz: lo que le llega de abajo; k: espesura. */
  add(x, y, z, { H = 13, ancho = 1.5, vel = 1.1, luz = 1, k = 1 } = {}) { this.A.push(x, y, z, H); this.B.push(this.r() * 60, ancho, vel, Math.round(luz * 99) + k * 0.5); }
  malla() {
    const N = 14, p = [], i = [], g = new THREE.InstancedBufferGeometry(); for (let k = 0; k <= N; k++) for (const s of [-1, 1]) p.push(s, Math.pow(k / N, 1.25), 0); for (let k = 0; k < N; k++) i.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.setAttribute('iA', inst(this.A, 4)); g.setAttribute('iB', inst(this.B, 4)); g.instanceCount = this.A.length / 4; this.A = this.B = null;
    const o = new THREE.Mesh(g, TALLER.humo()); o.frustumCulled = false; o.renderOrder = 904; return o;
  }
}

// ---------------------------------------------------------------- Sombreadores
const TALLER = {
  // Ventanas
  vidrios: () => mat({
      vs: HOGAR_GLSL + /* glsl */ `
      in vec4 iA, iB; out vec2 vP; out vec3 vW; flat out vec3 vN, vT; flat out vec4 vS, vH;
      void main(){
        float s = sin(iA.w), c = cos(iA.w), k = floor(iB.z * 0.5); vec3 X = vec3(c, 0.0, -s), V = uCam - iA.xyz, q = vec3(iB.z - k * 2.0, iB.w, k); float d = length(V); V /= d; vN = vec3(s, 0.0, c);
        // De lejos no baja de un píxel y pico: lo que gana de ancho lo pierde, en parte, de brillo.
        vec2 m = max(vec2(1.0), 0.62 * d * uPix / (iB.xy * vec2(max(abs(dot(V, vN)), 0.25), 1.0)));
        vP = position.xy * iB.xy; vS = vec4(iB.xy, d, cortina(q)); vH = vec4(azl(q.y, 1.7), azl(q.y, 2.9), azl(q.y, 5.3), azl(q.x, 7.1));
        vT = lumbre(q) * encendida(q) * (k > 1.5 ? 0.50 : 0.74) * (0.75 + 0.5 * vH.w) / pow(m.x * m.y, 0.56);
        vW = iA.xyz + X * vP.x * m.x + vec3(0.0, vP.y * m.y, 0.0) + V * (0.004 + max(0.0, d - 120.0) * 0.0025); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + AZL_GLSL + /* glsl */ `
      in vec2 vP; in vec3 vW; flat in vec3 vN, vT; flat in vec4 vS, vH;
      // El cuarto: suelo, techo con vigas, paredes, un cuadro, una estantería, la lámpara y, a veces, alguien que pasa. o = punto del cristal; D = mirada hacia dentro.
      vec3 cuarto(vec2 o, vec3 D){
        float ox = (vH.x - 0.5) * 1.3; vec3 a = vec3(-1.75 + ox, -1.60, 0.0), b = vec3(1.75 + ox, 0.84, 2.4 + 1.7 * vH.y), p = vec3(o, 0.0), S = vec3(D.x < 0.0 ? -1.0 : 1.0, D.y < 0.0 ? -1.0 : 1.0, 1.0), t = (mix(a, b, step(0.0, S)) - p) / (S * max(abs(D), vec3(1e-3)));
        float th = min(t.x, min(t.y, t.z)); vec3 H = p + D * th, L = vec3(ox * 0.6 + (vH.z - 0.5) * 0.9, 0.36, 1.25 + 0.5 * vH.y), l = L - H; float tv = step(vT.r, vT.b), e = mix(0.16 + 1.10 / (0.50 + dot(l, l) * 0.95), 0.25 + 1.0 / (0.6 + dot(H - vec3(ox, -0.9, 0.9), H - vec3(ox, -0.9, 0.9)) * 0.8), tv); vec3 g = smoothstep(vec3(-0.35), vec3(0.55), min(H - a, b - H)); e *= g.x * g.y * g.z * 2.9; // rincones en penumbra
        vec3 pa = vH.w < 0.35 ? vec3(0.86, 0.80, 0.70) : vH.w < 0.6 ? vec3(0.74, 0.50, 0.30) : vH.w < 0.8 ? vec3(0.78, 0.62, 0.50) : vec3(0.60, 0.70, 0.62), c;
        if (th == t.y) c = D.y > 0.0 ? pa * (0.62 + 0.45 * smoothstep(0.12, 0.2, abs(fract(H.x / 0.62) - 0.5))) : vec3(0.30, 0.17, 0.09);
        else {
          float z = th == t.z ? 1.0 : 0.0, u = z > 0.5 ? H.x - ox : H.z - 1.5; c = pa * mix(0.70, 1.0, z) * (H.y < -0.62 ? 0.62 + 0.14 * step(0.06, abs(fract(u / 0.16) - 0.5)) : 1.0);
          vec2 k = vec2(abs(u + 0.62 - 1.1 * vH.z), H.y - 0.02); vec2 f = abs(vec2(k.x, k.y)) - vec2(0.30, 0.22); float m = max(f.x, f.y); if (m < 0.0) c = m > -0.035 ? vec3(0.16, 0.08, 0.04) : mix(vec3(0.20, 0.30, 0.42), vec3(0.72, 0.72, 0.66), step(k.y + 0.12 * sin(k.x * 14.0), 0.02));
          float r = u - 0.95 + 0.4 * vH.x; if (abs(r) < 0.46 && H.y < 0.40) { float y = fract((H.y + 1.6) / 0.40), i = floor(r / 0.055); c = y < 0.08 || abs(r) > 0.43 ? vec3(0.26, 0.14, 0.07) : y < 0.55 + 0.3 * azl(i, floor((H.y + 1.6) / 0.40)) ? 0.15 + 0.6 * vec3(azl(i, 1.0), azl(i, 2.0) * 0.7, azl(i, 3.0) * 0.6) : vec3(0.10, 0.06, 0.04); }
        }
        c *= e; vec2 q = p.xy + D.xy / D.z * (L.z - 0.1); q.x -= L.x; q.y -= L.y; // lámpara de techo: cordón, tulipa y su resplandor
        float tu = abs(q.x) - mix(0.17, 0.07, smoothstep(-0.10, 0.08, q.y)); if (tv < 0.5 && th > L.z / D.z) { c = mix(c, vec3(0.05), step(abs(q.x), 0.012) * step(0.0, q.y)); if (tu < 0.0 && abs(q.y) < 0.09) c = vec3(2.6, 2.3, 1.9); c += vec3(0.55, 0.45, 0.33) * exp(-dot(q, q) * 9.0); }
        if (vH.y > 0.80 && th > 1.7 / D.z) { vec2 g = p.xy + D.xy / D.z * 1.7; g.x -= ox + 1.25 * sin(uTime * 0.11 + vH.x * 40.0) + 0.3 * sin(uTime * 0.37); g.y += 1.60; // alguien que pasa
          float s = min(length((g - vec2(0.0, 1.62)) * vec2(1.15, 0.92)) - 0.115, max(length((g - vec2(0.0, 1.17)) * vec2(1.0, 0.62)) - 0.245, g.y - 1.46)); c *= 1.0 - 0.80 * smoothstep(0.02, -0.02, s); }
        return c;
      }
      void main(){
        vec2 p = vP, hh = vS.xy, r = p / hh; float d = vS.z, k = vS.w, y = r.y * 0.5 + 0.5, X = abs(r.x), c = 0.0, cerca = 1.0 - smoothstep(45.0, 90.0, d), fold = 0.0, tr = 0.50; vec3 tela = vH.z < 0.5 ? vec3(1.0, 0.93, 0.82) : vH.z < 0.68 ? vec3(1.0, 0.42, 0.28) : vH.z < 0.84 ? vec3(1.0, 0.74, 0.36) : vec3(0.72, 0.82, 0.78);
        if (k > 0.24 && k < 0.60) { float e = y > 0.36 ? 0.70 - 0.58 * pow((y - 0.36) / 0.64, 1.7) : 0.70 - 0.20 * (0.36 - y) / 0.36, u = (X - e) / (1.02 - e); c = smoothstep(-0.03, 0.05, u); fold = sin(u * 21.0 + vH.x * 9.0) * 0.6 + sin(u * 37.0 + y * 3.0) * 0.4; if (abs(y - 0.36) < 0.022) tr = 0.24; }
        else if (k > 0.60 && k < 0.78) { c = smoothstep(0.0, 0.02, 0.50 - 0.022 * abs(sin(p.x * 30.0)) - y) * 0.86; fold = sin(p.x * 78.0 + sin(y * 5.0)); vec2 g = fract(vec2(p.x, p.y) / 0.05) - 0.5; if (y > 0.40) c *= 0.55 + 0.45 * smoothstep(0.10, 0.20, length(g)); }
        else if (k > 0.78 && k < 0.92) { c = 0.97 * smoothstep(0.004, 0.022, abs(p.x + 0.02 * sin(p.y * 4.0 + vH.x * 6.0))); fold = sin(p.x * 64.0 + 0.8 * sin(p.y * 3.0) + vH.x * 7.0) * 0.6 + sin(p.x * 121.0) * 0.4; tr = 0.62; }
        else if (k > 0.92) { c = 0.97 * smoothstep(0.0, 0.012, y - 0.62 * vH.x); fold = 1.4 * smoothstep(0.35, 0.45, abs(fract(p.y / 0.045) - 0.5)) - 0.4; tr = 0.42; tela = vec3(1.0, 0.86, 0.66); }
        if (k > 0.24 && k < 0.78) { float v = smoothstep(0.0, 0.012, y - 0.885 + 0.025 * abs(sin(p.x * 26.0))); c = max(c, v); fold = mix(fold, sin(p.x * 90.0), v); } // cenefa
        fold = 0.80 + 0.20 * fold * (0.25 + 0.75 * cerca); float hay = max(vT.r, vT.b); vec3 em = vec3(0.0);
        if (hay > 0.002) {
          vec3 V = (vW - uCam) / d, R = vec3(vN.z, 0.0, -vN.x), D = normalize(vec3(dot(V, R), V.y, max(0.06, -dot(V, vN)))), I = vec3(0.50, 0.42, 0.34) * (0.70 + 0.50 * y) + 0.40 * exp(-dot(p - vec2(0.1, 0.25), p - vec2(0.1, 0.25)) * 9.0);
          if (cerca > 0.0 && c < 0.99) I = mix(I, cuarto(p, D), cerca);
          vec2 q = p - vec2((vH.y - 0.5) * 0.4, 0.22); em = mix(I, tela * tr * fold * (0.78 + 0.62 * exp(-dot(q, q) * 3.2)), c);
          if (d < 140.0) { // en el alféizar, por dentro: arco de velas, abeto con luces, estrella de papel o una maceta
            float s = vH.x, b = -hh.y; if (s < 0.17) { vec2 w = vec2(p.x, p.y - b - 0.05); float l = length(w), v = 0.0; em *= 1.0 - 0.85 * smoothstep(0.018, 0.010, abs(l - 0.21)) * step(0.0, w.y) * cerca; em *= 1.0 - 0.85 * step(abs(w.x), 0.27) * step(abs(w.y + 0.015), 0.022) * cerca; for (int i = 0; i < 7; i++) { float a = 3.14159 * (float(i) + 0.5) / 7.0; vec2 g = w - vec2(cos(a), sin(a) * 1.02) * 0.27; g.x *= 1.7; v += exp(-dot(g, g) * 2600.0) * 5.0 + 0.16 * exp(-dot(g, g) * 170.0); } em += vec3(1.0, 0.86, 0.66) * v; }
            else if (s < 0.27) { vec2 w = vec2(p.x + 0.12, p.y - b); float t = 1.0 - w.y / 0.46, e = 0.17 * t * (0.72 + 0.28 * abs(fract(w.y / 0.12) - 0.2) * 2.0); if (w.y > 0.03 && t > 0.0 && abs(w.x) < e) { em *= vec3(0.10, 0.20, 0.10); vec2 g = vec2(w.x + 0.03 * floor(w.y / 0.07), w.y) / vec2(0.06, 0.07), i = floor(g); g = fract(g) - 0.5; float a = azl(i.x, i.y); em += (a < 0.33 ? vec3(1.6, 0.3, 0.15) : a < 0.66 ? vec3(1.5, 1.0, 0.3) : vec3(0.3, 0.6, 1.6)) * exp(-dot(g, g) * 26.0) * 2.0; } em += vec3(2.2, 1.7, 0.7) * exp(-dot(w - vec2(0.0, 0.48), w - vec2(0.0, 0.48)) * 1400.0); }
            else if (s < 0.37) { vec2 w = p - vec2(vH.y < 0.5 ? -0.215 : 0.215, -0.04); float l = length(w), a = atan(w.x, w.y), m = 0.150 - 0.085 * abs(fract(a / 6.28318 * 8.0 + 0.5) - 0.5) * 2.0; float e = smoothstep(0.006, -0.006, l - m); em *= 1.0 - 0.8 * step(abs(w.x), 0.004) * step(0.0, w.y); em = mix(em, (vH.y < 0.5 ? vec3(1.9, 1.25, 0.45) : vec3(1.9, 0.55, 0.30)) * (0.7 + 0.5 * step(0.5, fract(a / 6.28318 * 8.0))), e) + vec3(0.42, 0.28, 0.12) * exp(-l * l * 60.0); }
            else if (s < 0.55) { vec2 w = vec2(p.x - 0.16, p.y - b); float a = atan(w.x, w.y - 0.10), l = length(w - vec2(0.0, 0.10)), f = 0.13 + 0.05 * sin(a * 9.0 + vH.y * 20.0) + 0.03 * sin(a * 17.0); float m = max(step(l, f) * step(0.06, w.y), step(abs(w.x), 0.065 - 0.02 * step(w.y, 0.05)) * step(w.y, 0.105)); em *= 1.0 - (0.88 - 0.35 * step(0.10, w.y)) * m * cerca; } }
          em *= vT;
        }
        // Donde ya no se dibuja el marco de verdad, sus barras
        float lej = smoothstep(90.0, 118.0, d), ba = max(step(X, 0.075), step(abs(p.y - 0.17), 0.028)); ba = max(ba, max(step(0.87, X), step(0.90, abs(r.y)))); em *= 1.0 - 0.72 * ba * lej * (1.0 - smoothstep(320.0, 520.0, d));
        // Escarcha en las esquinas de abajo
        float h1 = texture(uNoiseT, p * 0.9 + vH.xy).g, es = smoothstep(0.92, 1.45, length(vec2(X, max(0.0, 0.10 - r.y) * 0.95)) + (h1 - 0.5) * 0.8 + 0.25 * (texture(uNoiseT, p * 4.0).r - 0.5)) * cerca * step(0.45, vH.y); em = mix(em, vT * 0.40 * (0.7 + 0.6 * h1), es * 0.55);
        vec3 a = mix(vec3(0.020, 0.024, 0.032), vec3(0.31, 0.29, 0.26) * tela * fold, c * 0.58); a = mix(a, vec3(0.42, 0.45, 0.48), es * 0.42); a = mix(a, vec3(0.30), ba * lej * 0.4);
        vec3 n = normalize(vN + (texture(uNoiseT, p * 0.13 + vW.xz * 0.02).rgb - 0.5) * 0.05);
        outColor = finish(applyFog(lit(a, n, vW, 2.5, 1.0, mix(0.03, 0.5, es), 0.95 - 0.5 * es, 0.0) + em, vW), 1.0);
      }`,
    }),
  // Luz de las ventanas en la nieve
  charcos: () => mat({ ...SUMA, side: THREE.DoubleSide,
      vs: HOGAR_GLSL + 'in vec4 aQ; in vec3 aV; out vec3 vW; out vec4 vQ; flat out vec3 vT; flat out vec2 vC; void main(){ vT = lumbre(aV) * encendida(aV); vC = vec2(cortina(aV), azl(aV.y, 1.7)); vQ = aQ; vW = position; float d = distance(position, uCam); gl_Position = vec4(3.0); if (max(vT.r, vT.b) < 0.004 || d > 520.0) return; vT *= 1.0 - smoothstep(300.0, 520.0, d); mat4 M = projectionMatrix * viewMatrix; gl_Position = M * vec4(vW, 1.0); vec4 z = M * vec4(vW + (uCam - vW) * min(0.5, 0.02 + 0.24 / max(d, 0.5)), 1.0); if (z.w > 0.2) gl_Position.z = z.z / z.w * gl_Position.w; }',
      fs: /* glsl */ `in vec3 vW; in vec4 vQ; flat in vec3 vT; flat in vec2 vC;
      void main(){
        float x = vQ.x, s = vQ.y, h = vQ.z, r2 = x * x + s * s + h * h, cu = vC.x, li = cu < 0.24 ? 1.0 : cu < 0.60 ? 0.8 : cu < 0.78 ? 0.7 : cu < 0.92 ? 0.06 : 0.35;
        // La lámpara, a un par de palmos sobre el centro del hueco y metro y medio hacia dentro, proyecta el vano: q = por qué punto del cristal pasa el rayo que llega aquí.
        float hl = h + 0.62, f = 1.5 / (1.5 + s), w = 0.05 + 0.055 * s; vec2 q = vec2(x * f + (vC.y - 0.5) * 0.5 * (1.0 - f), hl * (1.0 - f) - h + 0.10);
        float v = smoothstep(0.41 + w, 0.41 - w, abs(q.x)) * smoothstep(0.52 + w, 0.52 - w, abs(q.y)) * (1.0 - 0.8 * smoothstep(0.028 + w * 0.8, 0.0, abs(q.x))) * (1.0 - 0.7 * smoothstep(0.024 + w * 0.8, 0.0, abs(q.y - 0.17)));
        if (cu > 0.60 && cu < 0.78) v *= smoothstep(-0.05 - w, -0.05 + w, q.y);
        float di = 0.85 * s * h / (r2 * r2), pr = v * li * hl * pow(x * x + hl * hl + (1.5 + s) * (1.5 + s), -1.5);
        vec4 t = texture(uSnowT, vW.xz * 0.38), u = texture(uSnowT, vW.zx * 1.7); vec2 g = (t.rg - 0.5) * 0.55 + (u.gr - 0.5) * 0.35; float rel = clamp(1.0 + 1.6 * dot(g, normalize(vec2(x, s))) + (t.b - 0.45) * 0.5, 0.3, 1.8); // a ras de suelo, el relieve de la nieve se marca
        vec3 c = vT * 0.60 * (di * 2.6 + pr * 7.5) * rel * smoothstep(1.0, 0.45, abs(vQ.w)) * smoothstep(7.0, 4.2, s) * smoothstep(0.0, 0.3, s);
        vec3 e = vW - uCam; outColor = vec4(finish(c * exp(-uFog.w * length(e)), 1.0).rgb, 0.0);
      }`,
    }),
  // Bombillas
  bombillas: () => mat({ ...SUMA,
      vs: MECE + /* glsl */ `uniform float uPix; in vec4 iP, iM, iC, iH; out vec2 vQ; flat out vec4 vC, vB; flat out vec3 vA, vX, vY, vV;
      void main(){
        gl_Position = vec4(3.0); int k = int(iC.w + 0.5); vec3 p = mece(iP.xyz, iM), V = uCam - p; float d = length(V); V /= d; if (k == ${GOTA} && d > 1500.0) return;
        float late = iH.w > 0.0 ? 1.0 - iH.w * (0.5 + 0.5 * sin(uTime * (1.1 + fract(iM.w * 7.3)) + iM.w * 11.0)) : iH.w < 0.0 ? 0.12 + 0.88 * smoothstep(0.86, 0.93, sin(6.28318 * (uTime / -iH.w + iM.w))) : 1.0, on = smoothstep(0.12 + 0.35 * fract(iM.w * 3.7), 0.30 + 0.35 * fract(iM.w * 3.7), uLuces) * late, fr = 1.0;
        if (k == ${FOCO}) { fr = dot(V, normalize(iM.xwy)); fr = pow(smoothstep(-0.35, 1.0, fr), 3.0); if (fr < 0.01) return; }
        float b = max(iP.w, 0.5 * iH.z * d * uPix), e = pow(iP.w / b, k == ${PUNTO} ? 0.62 : 0.95), R = max(iH.x * (k == ${GOTA} ? 1.0 : 0.6 + 0.4 * fr), b * 1.6); if (on < 0.01) { if (k != ${GOTA}) return; R = iP.w * 2.6; b = iP.w; e = 1.0; if (d > 160.0) return; }
        vec3 ex = exp(-uFog.w * d * vec3(0.72, 0.92, 1.28)) * exp(-uFog.x * exp(min((uFog.z - uCam.y) * uFog.y, 0.8)) * d);
        vC = vec4(iC.rgb * ex * e * on * fr, on); vB = vec4(b, R, iH.y * (k == ${GOTA} ? 1.0 - smoothstep(60.0, 220.0, d) : 1.0), iC.w); vA = iC.rgb / max(max(iC.r, max(iC.g, iC.b)), 1e-3);
        vX = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vY = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vV = V; vQ = position.xy * R;
        vec3 w = p + vX * vQ.x + vY * vQ.y + V * (k == ${GOTA} ? min(0.05, d * 0.2) : min(0.45, d * 0.3)) + V * max(0.0, d - 100.0) * 0.002; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
      fs: /* glsl */ `in vec2 vQ; flat in vec4 vC, vB; flat in vec3 vA, vX, vY, vV;
      void main(){
        float r = length(vQ), b = vB.x, s = max(0.0, 1.0 - r / vB.y); if (s <= 0.0) discard; vec3 c = vec3(0.0); float al = 0.0;
        if (vB.w < 0.5) { // bombilla de verbena: vidrio de color, filamento y casquillo
          vec2 p = vQ / b; float aa = fwidth(p.x), e = length(vec2(p.x, p.y * (p.y > 0.0 ? 0.70 : 0.86))), g = smoothstep(1.0 + aa, 1.0 - aa, e), z = sqrt(max(0.0, 1.0 - e * e)), k = smoothstep(0.50 + aa, 0.50 - aa, abs(p.x)) * step(0.9, p.y) * smoothstep(2.45 + aa, 2.45 - aa, p.y) * (1.0 - g);
          vec3 n = normalize(vX * p.x + vY * p.y + vV * (z + 0.05)); al = max(g, k * step(0.0, 1.0 - vC.w * 0.0)); vec3 ap = vA * 0.30 + 0.10, l = ambient(n, 1.0) + uSunCol * max(dot(n, uSunDir), 0.0) * 0.8;
          c = g * (ap * l + uSunCol * pow(max(dot(n, normalize(uSunDir + vV)), 0.0), 90.0) * 0.5) + k * 0.02 * l + g * vC.rgb * mix(0.34, 1.0, z * z) + g * dot(vC.rgb, vec3(0.42)) * vec3(1.0, 0.92, 0.80) * smoothstep(0.62, 0.12, e);
          c += vC.rgb * (1.0 - g) * vB.z * (s * s * s * 0.030 + 0.11 * exp(-max(0.0, r / b - 1.0) * 1.15) * s);
        } else { float q = r / b; c = vC.rgb * (exp(-q * q * 1.1) + vB.z * (0.055 * s * s * s + 0.10 * s * s / (1.0 + q * q * 0.22))); }
        outColor = vec4(finish(c, 1.0).rgb, al);
      }`,
    }),
  // Cable de las guirnaldas
  hilo: () => mat({ ...SUMA, side: THREE.DoubleSide,
      vs: MECE + 'uniform float uPix; in float aS; in vec3 aT; in vec4 aM; out float vS, vA; out vec3 vW, vL; void main(){ vec3 p = mece(position, aM), V = p - uCam, L = normalize(cross(aT, V) + 1e-5); float d = length(V), r = abs(aS), w = max(r, d * uPix); vS = sign(aS); vA = 0.9 * sqrt(r / w) * (1.0 - smoothstep(260.0, 420.0, d)); vL = L; vW = p + L * vS * w; gl_Position = vA < 0.01 ? vec4(3.0) : projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fs: LIT + 'in float vS, vA; in vec3 vW, vL; void main(){ float a = vA * sat((1.0 - abs(vS)) / max(fwidth(vS), 1e-3)); vec3 V = normalize(uCam - vW); vec3 c = lit(vec3(0.016), normalize(vL * vS + V * 0.6), vW, 4.0, 1.0, 0.6, 0.12, 0.0); outColor = finish(applyFog(c, vW) * a, a); }',
    }),
  // Humo
  humo: () => mat({ ...SUMA, side: THREE.DoubleSide,
      vs: VIENTO_GLSL + /* glsl */ `in vec4 iA, iB; out vec3 vQ, vW, vS; flat out vec3 vL; out float vF; flat out float vG;
      // Por dónde va el penacho a la fracción t de su altura: arriba el aire frío le hace de tapa, y ahí se tumba.
      vec3 eje(float t, vec2 w, float v){ float a = pow(t, 1.6), f = uTime * 0.42 - t * 5.0 + iB.x; return iA.xyz + vec3(0.0, iA.w * t * (1.0 - 0.30 * t) / (1.0 + v * 0.13), 0.0) + vec3(w.x, 0.0, w.y) * (v * 2.6 + 0.8) * a * iA.w * 0.13 + vec3(sin(f) + 0.5 * sin(f * 2.3 + 1.0), 0.0, cos(f * 0.8 + 2.0)) * (0.05 + 0.75 * t) * t * iB.y * 0.55; }
      void main(){
        gl_Position = vec4(3.0); float d = distance(iA.xyz, uCam); if (d > 3200.0) return; float v = soplo(iA.xz) * length(uWind), t = position.y; vec2 w = uWind / max(length(uWind), 0.01);
        vec3 p = eje(t, w, v), q = eje(t + 0.03, w, v) - p, V = p - uCam, S = cross(q, V); float l = length(S), R = iB.y * (0.13 + 0.87 * pow(t, 0.75)); S = l > 1e-4 ? S / l : vec3(1.0, 0.0, 0.0);
        vF = smoothstep(0.0, 0.03, t) * pow(1.0 - t, 1.3) * fract(iB.w) * 2.0 * (1.0 - smoothstep(2200.0, 3200.0, d)) * smoothstep(0.5, 3.0, length(V)); vS = S; vG = iB.x;
        float m = t * iA.w; vQ = vec3(position.x, m / (1.0 + v * 0.05) - uTime * iB.z, R); vL = vec3(1.0, 0.55, 0.24) * floor(iB.w) / 99.0 * uLuces; vW = p + S * position.x * R * 1.35; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: /* glsl */ `in vec3 vQ, vW, vS; flat in vec3 vL; in float vF; flat in float vG;
      void main(){
        float R = vQ.z, x = vQ.x * 1.35, y = vQ.y; vec2 q = vec2(x * R + vG * 3.0, y); // en metros: los bollos crecen con el penacho y suben con él
        float e = 1.0 / (0.55 + R * 0.55), a = texture(uNoiseT, q * 0.085 * e + vG).r, b = texture(uNoiseT, q * 0.21 * e + vec2(a * 0.10, uTime * 0.012)).g, n = a * 0.62 + b * 0.38;
        float c = sat(1.0 - abs(x + (a - 0.5) * 1.1)), k = smoothstep(0.06, 0.62, c * (0.42 + 1.15 * n) + (n - 0.5) * 0.42) * smoothstep(1.35, 0.95, abs(x)), al = vF * k * 0.62; if (al < 0.004) discard;
        vec3 V = normalize(vW - uCam); float lado = x * dot(uSunDir, vS), sol = mountainSun(vW.xz, 12.0), fw = pow(max(dot(V, uSunDir), 0.0), 5.0), bul = (b - 0.5) * 1.1;
        vec3 l = 0.88 * (uSunCol * sol * (0.36 + 0.34 * clamp(lado + bul, -1.0, 1.0) + 0.6 * fw) + ambient(vec3(0.0, sat(0.55 + bul), 0.0), 1.0) * 1.05) + vL * 0.20 * vF * vF * (1.0 - 0.6 * bul);
        outColor = vec4(finish(applyFog(sinQuemar(l), vW) * al, 1.0).rgb, al);
      }`,
    }),
};
export { TALLER };

/** Todo junto. Se va llenando mientras se levanta el pueblo y se monta al final, cuando ya no queda nada por poner. */
class Luces {
  constructor() { this.limpia(); }
  limpia() { this.vidrios = new Vidrios(); this.charcos = new Charcos(); this.b = new Bombillas(); this.humo = new Humo(); this.grupo = null; }
  /** Luz en coordenadas de una pieza (M: su matriz). */
  en(M, x, y, z, r, col, o) { const e = M.elements; this.b.pon(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], r, col, o); }
  monta(escena) {
    if (this.grupo) return; const g = (this.grupo = new THREE.Group()); g.add(this.charcos.malla(), this.humo.malla(), ...this.b.mallas()); this.noche = [g.children[0]]; for (const o of g.children) { o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; } escena.add(g);
  }
  update(G, cam) { U.uHora.value = G.light.hour; U.uPix.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / G.ph; if (this.noche) for (const o of this.noche) o.visible = U.uLuces.value > 0.02; }
}
export const luces = new Luces();
