// Huellas en la nieve, en metros de verdad: cintas y pisadas pintadas en cuatro mapas. Los dos nítidos (20 y 80 m) comparten una textura y guardan hondura y cordón;
// los dos amplios (180 y 720 m) comparten otra y guardan además el hueco que dejan árboles y piedras.
import { THREE, U, mat } from './shared.js';
import { smooth } from '../core/util.js';

const LADO = [20, 80, 180, 720], SNAP = 2.8125, E = 12; // SNAP es múltiplo de texel en todos los mapas y tamaños; E = datos por tramo
export const HONDO = 0.25, CORDON = 0.10; // metros que valen un 1 en los mapas amplios
/** Qué deja la marca: canto o patín, rueda con tacos, oruga, bota, bastón, y cuerpo o golpe. */
export const M = { SURCO: 0, RUEDA: 1, ORUGA: 2, BOTA: 3, BASTON: 4, GOLPE: 5, MONTON: 6 };

class Ring {
  constructor(n, life) {
    this.n = n; this.life = life; this.i = 0; this.a = new Float32Array(n * E); this.lo = n; this.hi = 0; this.count = 0;
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, E); this.buf.setUsage(THREE.DynamicDrawUsage);
    this.reset();
  }
  reset() { for (let k = 0; k < this.n; k++) this.a[k * E + 7] = -1e4; this.lo = 0; this.hi = this.n; this.i = this.count = 0; }
  /** De (x0,z0) a (x1,z1), en metros: anchos w0 y w1, hondura d, cordón b. tipo = qué marca; lado (−1..1) = hacia dónde escupe la nieve; ras (0..1) = cuánto rasca; s = metros recorridos. */
  push(x0, z0, x1, z1, w0, d, b, t, tipo, lado, s, w1, ras) {
    const k = this.i, o = k * E, a = this.a; this.i = (k + 1) % this.n; this.count++;
    a[o] = x0; a[o + 1] = z0; a[o + 2] = x1; a[o + 3] = z1; a[o + 4] = w0; a[o + 5] = d; a[o + 6] = b; a[o + 7] = t; a[o + 8] = tipo + Math.min(0.99, Math.max(0, ras)) * 0.99; a[o + 9] = lado; a[o + 10] = s; a[o + 11] = w1;
    if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1;
  }
  /** Olvida lo pintado después de una hora (al rebobinar). */
  undo(t) { const a = this.a; for (let k = 0; k < this.n; k++) if (a[k * E + 7] > t) a[k * E + 7] = -1e4; this.lo = 0; this.hi = this.n; }
  flush() {
    if (this.hi <= this.lo) return false;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(this.lo * E, (this.hi - this.lo) * E); this.buf.needsUpdate = true; this.lo = this.n; this.hi = 0; return true;
  }
}

const QUAD = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const MAX = { depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, defines: { TONEMAP_INLINE: 0, SHADOWS: 0 } };

/** Perfil de una marca: fondo, paredes, cordón y migas según lo que la dejó. */
const MARCA = /* glsl */ `
  in vec2 vP; flat in vec4 vS, vK, vC; uniform vec4 uRect; uniform vec2 uK;
  float taco(float x, float a, float b){ return smoothstep(a, b, abs(fract(x) - 0.5) * 2.0); }
  void main(){
    vec2 a = vP - vS.xy, b = vS.zw - vS.xy; float L2 = max(dot(b, b), 1e-8), L = sqrt(L2), hr = dot(a, b) / L2, h = clamp(hr, 0.0, 1.0), tx = uRect.w;
    vec2 t = L > 1e-4 ? b / L : vec2(0.0, 1.0); float lat = a.y * t.x - a.x * t.y, d = length(a - b * h), hw = mix(vK.x, vK.w, h), s = vC.z + h * L, D = vK.y, B = vK.z, li = vC.y, sg = lat < 0.0 ? -1.0 : 1.0;
    int k = int(vC.x); float ras = fract(vC.x) / 0.99, n0 = texture(uNoiseT, vP * 0.47).b - 0.5, n1 = texture(uNoiseT, vP * 1.35 + 0.3).b - 0.5; // mordiscos de un palmo y grumos de pocos centímetros
    float gol = k == 5 ? 1.0 : 0.0, monton = 0.0, wob = n0 * (0.004 + 0.17 * D) + n1 * (0.003 + 0.11 * D), ww = max(tx * 1.5, 0.007 + D * 0.42 + 0.05 * ras), fondo = 1.0, x = d - hw;
    if (k < 3 && ras > 0.02) wob += ras * ((texture(uNoiseT, vec2(s * 0.23, sg * 0.31 + 0.2)).g - 0.5) * 0.26 + (texture(uNoiseT, vec2(s * 0.061 + 0.4, sg * 0.27)).r - 0.5) * 0.30); // derrapando, la orilla va a mordiscos de medio metro: nada de bordes a cuchillo
    // Fondo: el canto clavado deja la zanja más honda por dentro del giro y tendida hacia fuera; rascando, estrías a lo largo de la marcha. Miden lo mismo por honda que sea la zanja: en nieve profunda el fondo queda liso, con bultos suaves y algún escalón de través donde la tabla rebota.
    fondo = mix(1.0, 0.5 - 0.5 * clamp(lat / hw, -1.0, 1.0) * sign(li), min(abs(li), 1.0) * 0.65 * (1.0 - ras));
    float es = texture(uNoiseT, vec2(lat * 2.1 + 0.13 * float(k), s * 0.085)).b - 0.5, tope = min(1.0, 0.026 / max(D, 0.004)); tope *= tope; fondo *= 1.0 + (es * (0.35 + 1.1 * ras) * tope + n1 * 0.25 * mix(0.4, 1.0, tope)) * (1.0 - smoothstep(0.014, 0.045, tx)); fondo += (texture(uNoiseT, vec2(lat * 0.33 + 0.4, s * 0.021), 1.5).b - 0.5) * ras * 0.8 * tope + (n0 * mix(0.45, 0.22, ras) + ((texture(uNoiseT, vec2(s * 0.27, lat * 0.10 + 0.7), 1.0).g - 0.5) * 0.16 + (texture(uNoiseT, vP * 0.19 + 0.6).r - 0.5) * 0.45) * ras) * (1.0 - tope); // las rayas y los grumos finos, solo en el mapa que puede con ellos: en los otros saldría un punteado
    if (k == 1) { // tacos en espiga
      float f = 1.0 - smoothstep(0.013, 0.024, tx), q = lat / 0.034, r = mod(floor(q + 0.5), 2.0); fondo *= mix(0.85, 0.62 + 0.50 * (1.0 - taco(q + 0.5, 0.45, 0.80)) * (1.0 - taco(s / 0.043 + 0.5 * r + abs(lat) * 5.0, 0.35, 0.75)), f);
    } else if (k == 2) { // paletas de la oruga, a tres bandas y al tresbolillo
      float f = 1.0 - smoothstep(0.022, 0.045, tx), q = clamp(lat / hw * 0.5 + 0.5, 0.0, 0.999) * 3.0, r = mod(floor(q), 2.0); fondo *= mix(0.80, 0.50 + 0.62 * (1.0 - taco(s / 0.078 + 0.5 * r, 0.30, 0.72)) * (1.0 - 0.6 * taco(q, 0.80, 0.98)), f);
    } else if (k == 3) { // bota: talón, puente y puntera, con su dibujo
      float v = dot(a, t) / L, p = lat * sign(li), e = min(v, 1.0 - v) * L, r = v < 0.5 ? 0.040 : 0.058, w = hw * mix(0.80, 1.0, smoothstep(0.32, 0.62, v)) * (1.0 - 0.18 * exp(-pow((v - 0.40) / 0.10, 2.0)));
      w *= sqrt(max(0.0, 1.0 - pow(max(0.0, 1.0 - e / r), 2.0))); x = e < 0.0 ? max(-e, abs(p) - w) : abs(p + hw * 0.10 * smoothstep(0.35, 1.0, v)) - w;
      float f = 1.0 - smoothstep(0.010, 0.018, tx); fondo = (0.88 + 0.12 * smoothstep(0.6, 0.95, v) - 0.30 * exp(-pow((v - 0.40) / 0.09, 2.0))) * mix(1.0, 0.78 + 0.34 * (1.0 - taco(v * L / 0.023, 0.35, 0.75)), f) * (1.0 + n1 * 0.4); ww = max(tx * 1.4, 0.005 + D * 0.30);
    } else if (k == 4) { fondo = (1.0 - smoothstep(0.009, 0.009 + max(tx, 0.007), d)) + 0.16 * (1.0 - smoothstep(0.040, 0.040 + max(tx, 0.008), d + n1 * 0.01)); x = -1.0; } // agujero de la punta y plato de la roseta
    else if (k == 5) { // golpe o revolcón: una hondonada de pared tendida, con el borde comido, bultos de dos palmos a dos dedos y la nieve echada a montones desiguales
      float g0 = texture(uNoiseT, vP * 0.33 + 0.1).r - 0.5, g1 = texture(uNoiseT, vP * 0.61 + 0.6).g - 0.5; wob = 0.0; x += hw * (0.10 + 0.95 * g0 + 0.40 * g1);
      fondo = 1.0 + 1.5 * g0 + 0.55 * g1 + (texture(uNoiseT, vec2(lat * 0.55 + 0.4, s * 0.05), 1.0).b - 0.5) * ras * 1.3; ww = max(tx * 1.5, 0.012 + D * 0.5 + hw * 0.55); monton = smoothstep(-0.06, 0.26, g1 - 0.6 * g0);
    } else if (k == 6) { // montón: nieve echada encima, en terrones de un palmo a dos dedos que se amontonan hacia el centro
      float g0 = texture(uNoiseT, vP * 0.33 + 0.1).r - 0.5, g1 = texture(uNoiseT, vP * 0.61 + 0.6).g - 0.5; x += hw * (0.12 + 0.9 * g0 + 0.5 * g1);
      monton = (1.0 - smoothstep(-0.85 * hw, 0.12 * hw, x)) * (0.34 + 0.80 * smoothstep(-0.20, 0.16, n0 + 0.45 * n1) + 0.5 * n1) + 0.22 * smoothstep(0.10, 0.26, n0 + 0.4 * n1) * (1.0 - smoothstep(0.0, 0.7 * hw, x));
    }
    float T = 1.0 - smoothstep(-ww, 0.25 * ww, x + wob);
    // Cordón: nieve echada a los lados, en grumos, y migas sueltas algo más allá.
    float bw = max((0.022 + B * 2.0) * (1.0 + 0.8 * ras) + gol * hw * 0.34, tx * 1.5), q = (x + wob) / bw, C = smoothstep(-0.30, 0.25, q) * (1.0 - smoothstep(0.35, 1.25, q)), lado = max(0.0, 1.0 + li * sg * 1.1 * (k == 3 ? 0.0 : 1.0)), gr = smoothstep(-0.14, 0.24, mix(n1, n0 + 0.3 * n1, ras));
    float ber = B * lado * C * mix(0.55 + 0.60 * gr, 0.66 + 0.34 * gr, ras) * mix(1.0, 0.04 + 1.05 * monton, gol) + min(B * 0.7, mix(0.012, 0.030, gol * monton)) * lado * smoothstep(0.17, 0.32, n1) * (1.0 - 0.6 * ras) * smoothstep(0.0, 0.5, q) * exp(-max(q, 0.0) * 0.8);
    if (k < 3) { float ex = max(-hr, hr - 1.0) * L; ber *= 1.0 - smoothstep(0.0, tx + 0.3 * hw, ex); T *= 1.0 - smoothstep(0.0, tx + 0.7 * hw, ex); } // más allá de su punta manda el tramo siguiente: si no, en las curvas el cordón sale como una cremallera y el fondo, en escalones
    if (k == 6) { T = 0.0; ber = B * max(monton, 0.0); }
    outColor = vec4(max(D * T * fondo, 0.0) * uK.x, (k == 4 ? 0.0 : ber) * uK.y, 0.0, 1.0);
  }`;

export class Trails {
  constructor(size = 1024, n = 20000) {
    this.t = 0; this.hold = false; this.frame = 0; this.cx = this.cz = this.fx = this.fz = 1e9; this.dirty = 0; this.cc = new THREE.Color();
    this.rings = [new Ring(n, 240), new Ring(n * 0.6, 60)]; // jugador, resto
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.uRect = { value: new THREE.Vector4() }; this.uNow = { value: 0 }; this.uK = { value: new THREE.Vector2(1, 1) }; // uRect: centro, 1/lado y texel (m)
    this.old = new Ring(26000, 1e9); this.old.cells = new Map(); this.oc = ''; // huellas de otros días, por celdas
    this.nuevo = new Ring(384, 1e9); this.sn = new THREE.Scene(); // lo pintado desde el último fotograma: se añade encima sin rehacer el mapa
    this.meshes = [...this.rings, this.old, this.nuevo].map((r) => {
      const g = QUAD(); [0, 4, 8].forEach((o, i) => g.setAttribute('a' + 'ABC'[i], new THREE.InterleavedBufferAttribute(r.buf, 4, o))); g.instanceCount = r.n;
      const m = new THREE.Mesh(g, mat({
        uniforms: { uRect: this.uRect, uNow: this.uNow, uK: this.uK, uLife: { value: r.life }, uOld: { value: r === this.old || r === this.nuevo ? 1 : 0 } }, ...MAX,
        vs: /* glsl */ `
        in vec4 aA, aB, aC; uniform vec4 uRect; uniform float uNow, uLife, uOld;
        out vec2 vP; flat out vec4 vS, vK, vC;
        void main(){
          float age = uOld > 0.5 ? 0.0 : (uNow - aB.w) / uLife;
          if (age > 1.0 || age < 0.0) { gl_Position = vec4(3.0); return; }
          vec2 d = aA.zw - aA.xy; float L = length(d); vec2 t = L > 1e-4 ? d / L : vec2(0.0, 1.0), n = vec2(-t.y, t.x);
          float mi = uRect.w * 1.35, h0 = max(aB.x * 0.5, mi), h1 = max(aC.w * 0.5, mi), e = max(h0, h1) * (int(aC.x) == 5 ? 1.45 : 1.0) + 0.05 + aB.z * 4.0 + uRect.w * 1.5; // lo que no llega a verse en este mapa se ensancha y se rebaja
          vP = (position.y < 0.0 ? aA.xy : aA.zw) + t * e * position.y + n * e * position.x;
          float f = 1.0 - smoothstep(0.7, 1.0, age);
          vS = aA; vK = vec4(h0, aB.y * f * min(1.0, aB.x * 0.5 / h0 + 0.12), aB.z * f * min(1.0, (0.03 + aB.z * 2.2) / uRect.w), h1); vC = aC;
          gl_Position = vec4((vP - uRect.xy) * uRect.z * 2.0, 0.0, 1.0);
        }`,
        fs: MARCA,
      }));
      m.frustumCulled = false; (r === this.nuevo ? this.sn : this.scene).add(m); return m;
    });
    this._pisoteo();
    // Hoyo, cordón y hueco sin cielo alrededor de troncos y piedras.
    this.occ = null; this.on = 6000; this.oa = new Float32Array(this.on * 4); this.ob = new THREE.InstancedBufferAttribute(this.oa, 4); this.ob.setUsage(THREE.DynamicDrawUsage);
    const g = QUAD(); g.setAttribute('aO', this.ob); g.instanceCount = 0;
    this.om = new THREE.Mesh(g, mat({
      uniforms: { uRect: this.uRect, uK: this.uK }, ...MAX,
      vs: 'in vec4 aO; uniform vec4 uRect; out vec2 vP; flat out vec2 vK; void main(){ vP = position.xy; vK = aO.zw; gl_Position = vec4((aO.xy + position.xy * aO.z - uRect.xy) * uRect.z * 2.0, 0.0, 1.0); }',
      fs: 'in vec2 vP; flat in vec2 vK; uniform vec2 uK; void main(){ float r = length(vP), nz = texture(uNoiseT, vP * 0.21 + vK).b - 0.5, q = r + nz * 0.25; float o = pow(max(0.0, 1.0 - r), 1.6); if (vK.y < 0.5) outColor = vec4(0.075 * smoothstep(0.36, 0.10, q) * uK.x, 0.032 * smoothstep(0.24, 0.40, q) * smoothstep(0.62, 0.44, q) * uK.y, o, 1.0); else outColor = vec4(0.0, 0.028 * smoothstep(1.0, 0.7, q) * smoothstep(0.45, 0.65, q) * uK.y, min(1.0, o * 1.5), 1.0); }',
    }));
    this.om.frustumCulled = false; this.scene.add(this.om);
    this.setSize(size);
  }
  /** Pasos de quien anda por el pueblo y las estaciones: tandas de ocho, un pie y otro, calle arriba o cruzando. Salen de una cuadrícula fija del terreno: cada pisada está siempre en el mismo sitio y no ocupa memoria. */
  _pisoteo() {
    this.gente = null; this.uMalla = { value: new THREE.Vector3() }; const g = QUAD(); g.instanceCount = 0;
    this.pm = new THREE.Mesh(g, mat({
      uniforms: { uRect: this.uRect, uK: this.uK, uMalla: this.uMalla, uPisteT: U.uPisteT }, ...MAX,
      vs: /* glsl */ `
      uniform highp sampler2D uPisteT; uniform vec4 uRect; uniform vec3 uMalla; out vec2 vP; flat out vec4 vS, vK, vC;
      vec2 lee(ivec2 i){ return texelFetch(uPisteT, clamp(i, ivec2(0), ivec2(2047)), 0).rg; }
      float pisa(ivec2 i){ return mod(lee(i).y, 2.0); }
      void main(){
        int T = gl_InstanceID >> 3, j = gl_InstanceID & 7, n = int(uMalla.y); vec2 c = (floor(uRect.xy / (uMalla.x * uMalla.z)) + vec2(T % n, T / n) - floor(uMalla.y * 0.5)) * uMalla.z; vec3 h = hash32(c), k = hash32(c + 71.3), m = hash32(c * 1.3 + 13.7);
        vec2 o = (c + h.xy) * uMalla.x; ivec2 q = ivec2(floor((o + 4096.0) / 4.0)); float calle = step(1.5, lee(q).y), an = h.z * 6.2832;
        if (m.x < 0.82) { // casi todos siguen la calle; en las plazas, el rumbo de moda en ese rincón
          vec2 gr = vec2(lee(q + ivec2(1, 0)).x - lee(q - ivec2(1, 0)).x, lee(q + ivec2(0, 1)).x - lee(q - ivec2(0, 1)).x);
          an = calle > 0.5 ? (dot(gr, gr) > 9.0 && dot(gr, gr) < 200.0 ? atan(-gr.y, gr.x) : an) + (k.z - 0.5) * 0.55 : m.x < 0.5 ? texture(uNoiseT, o / 110.0).r * 12.566 + (k.z - 0.5) * 1.3 : an; if (h.z > 0.5) an += 3.1416;
        }
        float paso = mix(0.58, 0.76, m.y), s = (float(j) - 3.5) * paso, giro = (m.z - 0.5) * 0.30, pie = (j & 1) == 0 ? 1.0 : -1.0, a = an + giro * s; vec2 u0 = vec2(sin(an), cos(an)), d = vec2(sin(a), cos(a)), p = o + u0 * s + vec2(u0.y, -u0.x) * giro * s * s * 0.5 + vec2(d.y, -d.x) * pie * 0.095; float z = hash12(c + float(j) * 7.31);
        p += (vec2(z, fract(z * 17.0)) - 0.5) * 0.09; vec2 f = (p + 4096.0) / 4.0 - 0.5; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
        float ge = mix(mix(pisa(i), pisa(i + ivec2(1, 0)), u.x), mix(pisa(i + ivec2(0, 1)), pisa(i + ivec2(1, 1)), u.x), u.y), corro = mix(smoothstep(0.30, 0.66, texture(uNoiseT, o / 47.0 + 0.2).r), 1.0, calle);
        if (k.x > ge * 1.15 - 0.12 - 0.62 * (1.0 - corro)) { gl_Position = vec4(3.0); return; }
        a += pie * mix(0.06, 0.18, k.z) + (z - 0.5) * 0.12; float L = mix(0.25, 0.31, k.z), w = L * 0.185; vec2 t = vec2(sin(a), cos(a)), n2 = vec2(-t.y, t.x); float mi = uRect.w * 1.35, e = 0.025 + uRect.w * 1.5, hw = max(w, mi), D = mix(0.003, 0.030, k.y * k.y * k.y) * (0.7 + 0.6 * z) * (2.0 - ge);
        vS = vec4(p - t * L * 0.5, p + t * L * 0.5); vK = vec4(hw, D * (w / hw), 0.004, hw); vC = vec4(3.0, pie, 0.0, w * 2.0);
        vP = p + t * position.y * (L * 0.5 + e) + n2 * position.x * (hw + e); gl_Position = vec4((vP - uRect.xy) * uRect.z * 2.0, 0.0, 1.0);
      }`,
      fs: MARCA,
    }));
    this.pm.frustumCulled = false; this.scene.add(this.pm);
  }
  /** list(x, z, R, put) debe llamar put(x, z, radio, tipo) por cada obstáculo cercano (0 = árbol, 1 = piedra). */
  _occ(cx, cz) {
    if (!this.occ || Math.abs(cx - (this.ox ?? 1e9)) + Math.abs(cz - this.oz) < 24) return;
    this.ox = cx; this.oz = cz; let n = 0; const a = this.oa, m = this.on;
    this.occ(cx, cz, 235, (x, z, r, k) => { if (n < m) { const o = n++ * 4; a[o] = x; a[o + 1] = z; a[o + 2] = r; a[o + 3] = k; } });
    this.om.geometry.instanceCount = n; this.ob.clearUpdateRanges(); this.ob.addUpdateRange(0, n * 4); this.ob.needsUpdate = true;
  }
  /** size = píxeles de cada mapa nítido. */
  setSize(size) {
    if (this.rt) this.rt.forEach((r) => r.dispose());
    const mk = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.rt = [mk(size * 2, size, { format: THREE.RGFormat, type: THREE.HalfFloatType }), mk(2048, 1024)]; for (const r of this.rt) r.scissorTest = true; this.size = size;
    U.uTrail0.value = this.rt[0].texture; U.uTrail1.value = this.rt[1].texture; this.cx = this.fx = 1e9;
  }
  clear() { this.rings.forEach((r) => r.reset()); this.dirty = 2; }
  /** Pinta un tramo: en su anillo y en la tanda que se añade este fotograma. */
  _pon(ring, ...a) { this.rings[ring].push(...a); if (this.nuevo.count < this.nuevo.n) this.nuevo.push(...a); else this.dirty = 2; }
  undo(t) { this.rings[0].undo(t); this.dirty = 2; }

  /** Guarda una marca de otro día en su celda. */
  _vieja(x0, z0, x1, z1, w0, d, b, w1, lado = 0, s = 0, tipo = 0, ras = 0) { const C = this.old.cells, k = Math.floor(x0 / 128) * 4096 + Math.floor(z0 / 128); let a = C.get(k); if (!a) C.set(k, (a = [])); a.push(x0, z0, x1, z1, w0, d, b, 0, tipo + Math.min(0.99, ras) * 0.99, lado, s, w1); }
  /** Siembra bajadas ya hechas: eses de esquí y tabla por pistas y rutas. list = [{ track, w, n, deep }], deep = hondura en metros. */
  seed(list, rnd) {
    const q = {}, q1 = {}, q2 = {};
    for (const { track, w, n, deep } of list) for (let i = 0; i < n; i++) {
      const L = track.length, s0 = rnd() * L * 0.75, s1 = Math.min(L - 4, s0 + (0.15 + rnd() * 0.6) * L), base = (rnd() - 0.5) * w * 0.62, lam = 30 + rnd() * 52, A = Math.min(1.2 + rnd() * Math.min(9, w * 0.22), lam * 0.115), ph = rnd() * 6.283, two = rnd() < 0.62, dp = deep * (0.55 + rnd() * 0.45), blando = deep > 0.05;
      let px = 0, pz = 0, pw = 0, on = false;
      for (let s = s0; s < s1; s += 1.25) {
        const e = s + Math.sin(s * 0.021 + ph) * 9, fi = (e / lam) * 6.283 + ph, o = base + A * Math.sin(fi) + Math.sin(s * 0.013 + ph * 2) * w * 0.1; track.at(s, q); track.at(Math.max(0, s - 7), q1); track.at(Math.min(L, s + 7), q2); // rumbo medio de 14 m: sin quiebros en los vértices del trazado
        const ax = q2.x - q1.x, az = q2.z - q1.z, al = Math.hypot(ax, az) || 1, x = (q.x * 2 + q1.x + q2.x) / 4 - (az / al) * o, z = (q.z * 2 + q1.z + q2.z) / 4 + (ax / al) * o;
        const cv = 0.5 - 0.5 * Math.cos(fi * 2), der = smooth(0.35, 1, cv), wd = two ? (blando ? 0.13 : 0.095) + der * (blando ? 0.10 : 0.07) : (blando ? 0.30 : 0.22) + der * 0.16; // en plena curva la huella se ensancha
        if (on) {
          const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, li = Math.sin(fi) * cv * 0.9;
          const dq = dp * Math.min(1, (s - s0) / 16, (s1 - s) / 16), hd = dq * (0.6 + 0.4 * cv), bd = dq * (0.18 + 0.32 * cv); // empieza y acaba sin corte
          if (two) for (const k of [-0.15, 0.15]) this._vieja(px + nx * k, pz + nz * k, x + nx * k, z + nz * k, pw, hd, bd, wd, li, s, 0, der * 0.4); else this._vieja(px, pz, x, z, pw, hd, bd, wd, li, s, 0, der * 0.4);
        }
        px = x; pz = z; pw = wd; on = true;
      }
    }
  }
  /** Ya no se siembra más: las celdas pasan a listas compactas. */
  guarda() { const C = this.old.cells; for (const [k, a] of C) C.set(k, Float32Array.from(a)); }
  _old(cx, cz) {
    const i0 = Math.floor((cx - 350) / 128), i1 = Math.floor((cx + 350) / 128), j0 = Math.floor((cz - 350) / 128), j1 = Math.floor((cz + 350) / 128), id = `${i0},${j0},${i1},${j1}`, O = this.old;
    if (id === this.oc) return; this.oc = id;
    const a = O.a, m = O.n; let n = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = O.cells.get(i * 4096 + j); if (!c) continue; const k = Math.min(c.length, (m - n) * E); a.set(k < c.length ? c.subarray(0, k) : c, n * E); n += k / E; }
    this.meshes[2].geometry.instanceCount = n; this.meshes[2].visible = n > 0; O.lo = 0; O.hi = Math.max(1, n); O.flush();
  }

  /** Continúa una cinta hasta (x,z), en metros. rb = objeto con memoria del último punto: ancho, hondura y cordón cambian sin escalones. */
  line(rb, x, z, w, d, b, step = 0.4, ring = 0, tipo = 0, lado = 0, ras = 0) {
    if (this.hold) return; // en la repetición las huellas ya están: aparecen según su hora
    if (!rb.on) { rb.x = x; rb.z = z; rb.w = w; rb.d = d * 0.3; rb.b = b * 0.3; rb.l = lado; rb.r = ras; rb.s ??= Math.random() * 40; rb.on = true; return; }
    const L = Math.hypot(x - rb.x, z - rb.z);
    if (L < step) return;
    const k = Math.min(1, L * 1.6), w0 = rb.w; rb.w += (w - w0) * k; rb.d += (d - rb.d) * k; rb.b += (b - rb.b) * k; rb.l += (lado - rb.l) * k; rb.r += (ras - rb.r) * k;
    if (L < 14) this._pon(ring, rb.x, rb.z, x, z, w0, rb.d, rb.b, this.t, tipo, rb.l, rb.s, rb.w, rb.r);
    rb.s = (rb.s + L) % 400; rb.x = x; rb.z = z;
  }
  lift(rb) { rb.on = false; }
  /** Marca suelta: centro, rumbo, largo, ancho, hondura y cordón (m). */
  stamp(x, z, dx, dz, len, w, d, b, ring = 0, tipo = 0, lado = 0, ras = 0) { if (this.hold) return; const h = len / 2; this._pon(ring, x - dx * h, z - dz * h, x + dx * h, z + dz * h, w, d, b, this.t, tipo, lado, 0, w, ras); }

  /** (x, z) = centro de los mapas amplios; (fx, fz) = lo que hay delante mismo de la cámara. Los mapas solo se rehacen al moverse su ventana o de cuando en cuando, para que lo viejo se borre; entre medias se les añade lo nuevo. */
  update(renderer, dt, x, z, fx = x, fz = z) {
    this.t += dt; this.frame++; this.uNow.value = this.t;
    const R = (v, s) => Math.round(v / s) * s, cx = R(x, SNAP * 2), cz = R(z, SNAP * 2), px = R(fx, SNAP), pz = R(fz, SNAP), m1 = cx !== this.cx || cz !== this.cz, m0 = px !== this.fx || pz !== this.fz, O = this.nuevo, hay = O.count > 0, F = this.frame;
    const toca = (i) => this.dirty || (i ? m1 : m0) || (this.hold ? F % [1, 2, 3, 8][i] === 0 : (F + i * 25) % 100 === 0), L = [0, 1, 2, 3].map(toca), todo = L.some((v) => v);
    if (todo) { this.rings.forEach((r, i) => { r.flush(); const m = this.meshes[i]; m.geometry.instanceCount = Math.min(r.n, r.count); m.visible = r.count > 0; }); if (m1) { this._old(cx, cz); this._occ(cx, cz); } }
    if (hay) { this.meshes[3].geometry.instanceCount = O.count; O.flush(); O.i = O.count = 0; }
    if (!todo && !hay) return;
    this.cx = cx; this.cz = cz; this.fx = px; this.fz = pz; this.dirty = 0;
    const old = renderer.getRenderTarget(), cc = renderer.getClearColor(this.cc), ca = renderer.getClearAlpha(), au = renderer.autoClear, N = this.size, P = this.pm;
    renderer.setClearColor(0x000000, 1); renderer.autoClear = false;
    for (let i = 0; i < 4; i++) {
      if (!L[i] && !hay) continue; const rt = this.rt[i >> 1], w = i < 2 ? N : 1024, a = i ? cx : px, b = i ? cz : pz; rt.viewport.set((i & 1) * w, 0, w, w); rt.scissor.copy(rt.viewport);
      this.uRect.value.set(a, b, 1 / LADO[i], LADO[i] / w); if (i < 2) this.uK.value.set(1, 1); else this.uK.value.set(1 / HONDO, 1 / CORDON);
      renderer.setRenderTarget(rt);
      if (L[i]) { // pisoteo: entero de cerca y una tanda de cada cuatro en el mapa de 80 m
        if ((P.visible = i < 2 && !!this.gente?.(a, b, LADO[i] * 0.72))) { const c = 0.65, k = i ? 2 : 1, n = Math.ceil((LADO[i] + 6) / (c * k)) + 1; this.uMalla.value.set(c, n, k); P.geometry.instanceCount = n * n * 8; }
        renderer.clear(true, false, false); renderer.render(this.scene, this.cam);
      } else renderer.render(this.sn, this.cam);
    }
    renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.autoClear = au;
    U.uTrailR.value.set(cx, cz, 1 / LADO[1], 1 / LADO[3]); U.uTrailC.value.set(px, pz, 1 / LADO[0], 0);
  }
}
