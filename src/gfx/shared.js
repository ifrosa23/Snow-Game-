// Uniformes globales y trozos de GLSL que comparten todos los materiales del juego.
import * as THREE from '../../vendor/three/three.module.min.js';
import { FOCOS_GLSL, LUZ_MAX } from './focos_glsl.js';

const V3 = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });
export const U = {
  uTime: { value: 0 },
  uCam: V3(0, 0, 0),
  uSunDir: V3(0, 1, 0),
  uSunCol: V3(3, 2.8, 2.5),
  uZen: V3(0.1, 0.26, 0.66), uSkyK: V3(1.2, 1.2, 1.2),
  uHor: V3(0.55, 0.7, 0.9),
  uGlow: V3(1, 0.8, 0.5),
  uBounce: V3(0.5, 0.55, 0.62),
  uNight: { value: 0 },
  uLuces: { value: 0 }, // farolas y ventanas: se encienden ya al anochecer o con el cielo cerrado
  uFog: { value: new THREE.Vector4(0.00004, 0.0012, 1000, 0.00003) }, // densidad en base, caída por metro, altura base, calima
  uWhite: { value: 0 }, // blanqueo por nevada/ventisca
  uHeightT: { value: null },
  uSlopeT: { value: null },
  uMaskT: { value: null },
  uDetailT: { value: null },
  uFarT: { value: null },
  uDetSlopeT: { value: null },
  uSnowT: { value: null },
  uRockT: { value: null },
  uNoiseT: { value: null },
  uShadT: { value: null },
  uShadMix: { value: 0 },
  uSM0: { value: null },
  uSM1: { value: null },
  uSV0: { value: new THREE.Matrix4() },
  uSV1: { value: new THREE.Matrix4() },
  uSMp: { value: new THREE.Vector4(1 / 2048, 1 / 2048, 2 / 3, 1) }, // téxel, 0.5 / medio lado y parte de la textura que ocupa el mapa del sol: encima van los de dos focos
  uTrail0: { value: null },
  uTrail1: { value: null },
  uTrailR: { value: new THREE.Vector4(0, 0, 1 / 96, 1 / 720) },
  uTrailC: { value: new THREE.Vector4(0, 0, 1 / 20, 0) }, // mapa de huellas pegado a la cámara: centro y 1/lado
  uPisteT: { value: null }, // distancia lateral al eje de pista y avance
  uCloudS: { value: new THREE.Vector4(0, 0, 0.3, 0.6) }, // sombras de nubes: desplazamiento, cobertura, fuerza
  uHero: V3(0, -1e5, 0), // pecho del deportista: las ramas que lo tapan se abren
  uBlob: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, -1e5, 0, 0)) }, // cuerpos cercanos y cómo se apoyan en la nieve: véase contacto.js
  uPie: { value: Array.from({ length: 15 }, () => new THREE.Vector4()) },
  uPieK: { value: Array.from({ length: 15 }, () => new THREE.Vector4(0, 1, 0, 0)) },
  uFocus: V3(0, 0, 0),
  uExposure: { value: 1 },
  uBal: V3(1, 1, 1), // balance de blancos: en umbría el ojo se acostumbra a la luz azul del cielo (solo lo usa el revelado final)
  uWind: { value: new THREE.Vector2(1, 0) },
  uDrift: { value: new THREE.Vector4(1, 0, 0, 0) }, // nieve a ras de suelo: rumbo, fuerza y metros recorridos
  uLakeY: { value: 1046 },
  uLakeC: { value: new THREE.Vector3(0, 0, 400) },
  uLampT: { value: null }, // luz de farolas horneada sobre el suelo
  uLzN: { value: 0 }, uBruma: { value: 0.012 }, // focos cercanos que se calculan uno a uno (véase focos.js) y cuánto se ve su haz en el aire
  uLzP: { value: Array.from({ length: LUZ_MAX }, () => new THREE.Vector4()) }, uLzQ: { value: Array.from({ length: LUZ_MAX }, () => new THREE.Vector4(0, 0, 1, 0)) }, uLzC: { value: Array.from({ length: LUZ_MAX }, () => new THREE.Vector4()) }, uLzV: { value: [new THREE.Matrix4(), new THREE.Matrix4()] },
  uHead: { value: new THREE.Vector4(0, 0, 0, 0) }, // frontal del jugador: posición + intensidad
  uAludT: { value: null }, // mapa del alud: suelo, distancia al frente, altura de la nube y altura de su sombra
  uAludC: { value: new THREE.Vector4(0, 0, 1, 0) }, // centro y eje del mapa
  uAludK: { value: new THREE.Vector4(0, 1, 0, 0) }, // fuerza de la sombra (0 = no hay alud), sol que le llega al deportista y dónde está
  uHeadDir: V3(0, 0, 1),
  uFocos: { value: 0 }, // focos de las máquinas de noche: cuántos hay, dónde y con qué fuerza, hacia dónde y por dónde va el girofaro (-99 = no lleva)
  uFocoP: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
  uFocoD: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, -99)) },
};

// Los uniformes globales son setenta para una cuarentena de programas, y casi todos llevan quietos mucho rato: cada programa recibe solo los que han cambiado desde la última vez que se usó.
// TOL: lo que cambia sin parar pero tan despacio que de un fotograma a otro no se ve espera a que la diferencia pase de aquí ([de más, por uno]).
const TOL = { uSunDir: [3e-4, 0], uSunCol: [0, 0.002], uZen: [0, 0.002], uHor: [0, 0.002], uGlow: [0, 0.002], uBounce: [0, 0.002], uCloudS: [2e-4, 0], uShadMix: [0.004, 0] }, COMUNES = [], T = new Float64Array(80);
let ahora = 1, visto = 0, actual = null; // número del último cambio; hasta cuál está al día el programa en uso; y cuál es
/** Por números que lleva un valor: copiarlo en T desde o, y si se ha movido de lo apuntado en a. */
const vuelca = (v, t, o) => { if (t === 1) T[o] = v; else if (t === 16) for (let i = 0; i < 16; i++) T[o + i] = v.elements[i]; else { T[o] = v.x; T[o + 1] = v.y; if (t > 2) T[o + 2] = v.z; if (t > 3) T[o + 3] = v.w; } };
const OTRO = { 1: (v, a) => v !== a[0], 2: (v, a) => v.x !== a[0] || v.y !== a[1], 3: (v, a) => v.x !== a[0] || v.y !== a[1] || v.z !== a[2], 4: (v, a, o) => v.x !== a[o] || v.y !== a[o + 1] || v.z !== a[o + 2] || v.w !== a[o + 3], 16: (v, a, o) => { const e = v.elements; for (let i = 0; i < 16; i++) if (e[i] !== a[o + i]) return true; return false; } };
class Comun {
  constructor(value, tol) {
    const L = Array.isArray(value), v = L ? value[0] : value; this.value = value; this.v = 1; this.tol = tol; this.t = typeof v === 'number' ? 1 : v.isMatrix4 ? 16 : v.isVector4 ? 4 : v.isVector3 ? 3 : 2; this.l = L ? value.length : 0; this.otro = OTRO[this.t]; this.a = new Float64Array(this.t * (this.l || 1)).fill(NaN); COMUNES.push(this);
  }
  /** Lo pregunta three antes de mandar cada uniforme. */
  get needsUpdate() { return this.v > visto; }
  cambia() {
    const { value, t, l, a, tol, otro } = this, n = a.length; let i = 0; if (!tol) { if (l) { while (i < l && !otro(value[i], a, i * t)) i++; if (i === l) return false; } else if (!otro(value, a, 0)) return false; }
    if (l) for (i = 0; i < l; i++) vuelca(value[i], t, i * t); else vuelca(value, t, 0);
    if (tol) { let m = 0; for (i = 0; i < n; i++) m = Math.max(m, Math.abs(T[i])); m = tol[0] + tol[1] * m; for (i = 0; i < n && Math.abs(T[i] - a[i]) <= m;) i++; } else for (i = 0; i < n && T[i] === a[i];) i++;
    if (i === n) return false; for (i = 0; i < n; i++) a[i] = T[i]; return true;
  }
}
for (const k in U) if (U[k].value !== null) U[k] = new Comun(U[k].value, TOL[k]);
/** Pone a un renderizador a llevar esa cuenta. En una escena `fija` (las pasadas de la imagen) no cambia ninguno de una vez a la siguiente. */
export function ahorra(R) {
  const pinta = R.render, usa = R.state.useProgram; let previa = null; R.render = (e, c) => { let ya = false; if (e !== previa || !e.fija) for (const u of COMUNES) if (u.cambia()) { if (!ya) { ya = true; ahora++; actual = null; } u.v = ahora; } previa = e; pinta.call(R, e, c); };
  R.state.useProgram = (p) => { if (p !== actual) { actual = p; if (p) { visto = p.visto || 0; p.visto = ahora; } } return usa(p); };
}

/** La imagen de una textura que nadie vuelve a leer ni a mandar se olvida en cuanto está en la tarjeta: tenerla dos veces es memoria tirada. */
export function suelta(t) { t.onUpdate = () => { t.onUpdate = null; t.image = { width: t.image.width, height: t.image.height, data: null }; t.mipmaps = []; }; return t; }

/** Definiciones de calidad que afectan a los shaders. */
export const DEF = { TONEMAP_INLINE: 0, SHADOWS: 2, HQ: 1 };

export const GLSL = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2DShadow;
uniform float uTime, uShadMix, uNight, uLuces, uWhite, uExposure, uLakeY;
uniform vec3 uCam, uSunDir, uSunCol, uSkyK, uZen, uHor, uGlow, uBounce, uFocus, uLakeC, uHeadDir;
uniform vec4 uFog, uSMp, uTrailR, uHead, uCloudS;
uniform vec2 uWind; uniform vec3 uHero; uniform vec4 uDrift, uAludK; uniform float uFocos; uniform vec4 uFocoP[4], uFocoD[4];
uniform sampler2D uSlopeT, uMaskT, uDetSlopeT, uSnowT, uRockT, uNoiseT, uShadT, uTrail0, uTrail1, uLampT;
#if SHADOWS > 0
uniform sampler2DShadow uSM0;
uniform mat4 uSV0;
#endif
#if SHADOWS > 1
uniform sampler2DShadow uSM1;
uniform mat4 uSV1;
#endif

float sat(float x){ return clamp(x, 0.0, 1.0); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash32(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }

${FOCOS_GLSL}
// Color del cielo sin disco solar ni nubes; también tiñe la niebla y la luz ambiente.
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.0);
  float t = pow(1.0 - y, 3.6);
  vec3 c = mix(uZen, uHor, t) * uSkyK;
  float s = max(dot(normalize(vec3(d.x, d.y * 0.6, d.z)), uSunDir), 0.0);
  float low = 1.0 - sat(uSunDir.y * 2.2);
  c += vec3(0.095, 0.115, 0.075) * low * exp(-pow((y - 0.20) / 0.15, 2.0)) * uHor.g * 1.5;
  c += uGlow * (pow(s, 5.0) * 0.22 * (0.35 + low) + pow(s, 48.0) * 0.35) * (0.35 + 0.65 * t);
  return c;
}
vec3 fogColor(vec3 d){
  vec3 f = skyBase(normalize(vec3(d.x, abs(d.y) * 0.25 + 0.03, d.z)));
  return mix(f, vec3(dot(f, vec3(0.3, 0.55, 0.15))) * vec3(0.97, 1.0, 1.05), uWhite * 0.7);
}
vec3 applyFog(vec3 c, vec3 wp){
  vec3 v = wp - uCam;
  float d = length(v);
  vec3 dir = v / max(d, 1e-3);
  float k = uFog.y, a = uFog.x * exp(min((uFog.z - uCam.y) * k, 0.8));
  float h = v.y * k;
  float od = a * d * (abs(h) > 1e-3 ? (1.0 - exp(-h)) / h : 1.0) + uFog.w * d;
  vec3 ext = exp(-od * mix(vec3(0.72, 0.92, 1.28), vec3(1.0), uWhite));
  c = c * ext + fogColor(dir) * (1.0 - ext); if (uLzN > 0.5 && uLuces > 0.01) c += haces(dir, d); return c;
}

// Con el cielo cerrado la luz llega de todas partes y las sombras se deshacen.
float cerrado(){ return smoothstep(0.2, 0.75, uWhite); }
// Sol que deja pasar la nube del alud. El terreno la calcula por vértice (va justo de texturas); lo que rodea al deportista toma la suya.
float gAlud = -1.0;
float aludSol(vec2 xz){ return gAlud >= 0.0 ? gAlud : uAludK.x > 0.0 && distance(xz, uAludK.zw) < 4.0 ? uAludK.y : 1.0; }
// Sombra proyectada por las montañas (barrido del horizonte solar). above = metros sobre el suelo.
float mountainSun(vec2 xz, float above){
  vec2 s = texture(uShadT, xz / 8192.0 + 0.5).rg;
  float sh = mix(s.r, s.g, uShadMix);
  // Sombras de nubes que cruzan las laderas.
  vec2 c = xz / 5200.0 + uCloudS.xy;
  float k = textureLod(uNoiseT, c, 0.0).r * 0.7 + textureLod(uNoiseT, c * 2.9 + 0.37, 0.0).g * 0.3;
  return mix(1.0 - smoothstep(-5.0, 7.0, sh - above), 1.0, 0.7 * cerrado()) * (1.0 - uCloudS.w * smoothstep(uCloudS.z, uCloudS.z + 0.17, k)) * aludSol(xz);
}
#if SHADOWS > 0
float pcf(sampler2DShadow m, vec3 c, float r){
  vec2 t = vec2(uSMp.x * r, 0.0);
  float s = texture(m, c) * 2.0;
  s += texture(m, c + vec3(t.x, t.x * .5, 0)) + texture(m, c + vec3(-t.x * .5, t.x, 0));
  s += texture(m, c + vec3(-t.x, -t.x * .5, 0)) + texture(m, c + vec3(t.x * .5, -t.x, 0));
  return s / 6.0;
}
#endif
float sombraDura(vec3 wp, vec3 n){
#if SHADOWS > 0
  vec3 off = n * 0.05;
  vec3 a = (uSV0 * vec4(wp + off, 1.0)).xyz;
  vec3 e = abs(a - 0.5);
  float m = max(e.x, e.y);
  if (m < 0.49 && a.z < 1.0) {
    a.y *= uSMp.z; float s = pcf(uSM0, a, 1.1);
  #if SHADOWS > 1
    if (m > 0.42) { vec3 b = (uSV1 * vec4(wp + n * 0.35, 1.0)).xyz; s = mix(s, pcf(uSM1, b, 1.0), (m - 0.42) / 0.07); }
  #else
    s = mix(s, 1.0, smoothstep(0.34, 0.488, m));
  #endif
    return s;
  }
  #if SHADOWS > 1
  vec3 b = (uSV1 * vec4(wp + n * 0.35, 1.0)).xyz;
  vec3 f = abs(b - 0.5);
  float q = max(f.x, f.y);
  if (q < 0.5 && b.z < 1.0) return mix(pcf(uSM1, b, 1.0), 1.0, smoothstep(0.42, 0.5, q));
  #endif
#endif
  return 1.0;
}
float castShadow(vec3 wp, vec3 n){ return mix(sombraDura(wp, n), 1.0, 0.86 * cerrado()); }
vec3 ambient(vec3 n, float ao){
  // Con el sol bajo el horizonte se enciende, pero la cúpula que ilumina la nieve sigue siendo azul.
  float hl = dot(uHor, vec3(0.3, 0.55, 0.15)), warm = sat((uHor.r - uHor.b * 0.55) * 2.4 / max(hl, 0.05));
  vec3 hor = mix(uHor, hl * vec3(0.76, 0.98, 1.34), warm * 0.85);
  vec3 sky = mix(hor * 0.76, uZen, 0.38) * 1.38;
  // El cielo brilla más del lado del sol: da volumen dentro de las sombras.
  float side = dot(n, normalize(vec3(uSunDir.x, 0.12, uSunDir.z)));
  return mix(uBounce * 1.2, sky, n.y * 0.5 + 0.5) * ao * (1.0 + 0.45 * side) + uGlow * max(side, 0.0) * (0.035 + 0.055 * warm) * ao;
}
vec3 frontal(vec3 wp, vec3 n){
  if (uHead.w < 0.01) return vec3(0.0);
  vec3 v = wp - uHead.xyz;
  float d = length(v);
  float c = dot(v / d, uHeadDir);
  float k = smoothstep(0.74, 0.985, c) * uHead.w * smoothstep(0.0, 9.0, d) * 0.85 / (1.0 + d * d / 620.0);
  return vec3(1.0, 0.93, 0.8) * k * (0.35 + 0.65 * sat(-dot(v / d, n)));
}
// Pisanieves y helicóptero: chorro ancho hacia delante, luz de trabajo corta hacia atrás y la ráfaga naranja que da vueltas.
vec3 focos(vec3 wp, vec3 n){
  vec3 s = vec3(0.0); int N = int(uFocos);
  for (int i = 0; i < N; i++) {
    vec3 v = wp - uFocoP[i].xyz; float d2 = dot(v, v); if (d2 > 14400.0) continue; float d = sqrt(d2); v /= d;
    float c = dot(v, uFocoD[i].xyz), fin = 1.0 - smoothstep(70.0, 120.0, d), nl = 0.30 + 0.70 * sat(-dot(v, n));
    if (uFocoD[i].w > -50.0) {
      s += vec3(1.0, 0.94, 0.82) * uFocoP[i].w * nl * fin * (smoothstep(0.30, 0.98, c) * smoothstep(1.0, 7.0, d) * 1.5 / (1.0 + d2 / 420.0) + smoothstep(-0.25, -0.85, c) * 0.9 / (1.0 + d2 / 34.0));
      vec2 g = vec2(sin(uFocoD[i].w), cos(uFocoD[i].w)); s += vec3(1.0, 0.36, 0.03) * uFocoP[i].w * nl * fin * pow(max(dot(normalize(v.xz + 1e-4), g), 0.0), 7.0) * 0.8 / (1.0 + d2 / 160.0);
    } else s += vec3(0.86, 0.94, 1.0) * uFocoP[i].w * nl * smoothstep(0.93, 0.985, c) * 1.6 / (1.0 + d2 / 6000.0);
  }
  return s;
}
vec3 headlamp(vec3 wp, vec3 n){ return farolas(wp, n) + frontal(wp, n) + (uFocos > 0.5 ? focos(wp, n) : vec3(0.0)); }
vec3 tonemap(vec3 x){
  // Curva por tramos: pie corto, zona lineal larga (el relieve de la nieve al sol no se aplasta) y hombro suave.
  x *= uExposure * 1.13;
  vec3 t = 0.20 * pow(x / 0.20, vec3(1.16)), h = 1.0 - 0.352 * exp(-2.841 * (x - 0.648));
  return mix(mix(t, x, step(0.20, x)), h, step(0.648, x));
}
// Polvo y nubes de nieve: por mucho sol que les dé nunca se queman a blanco liso; conservan los pliegues aunque la vista esté hecha a la sombra.
vec3 sinQuemar(vec3 c){ float m = max(c.r, max(c.g, c.b)), L = m * uExposure * 1.13, e = max(L - 0.88, 0.0); return c * (L > 0.88 ? (0.88 + e / (1.0 + e / 0.44)) / L : 1.0); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
vec4 finish(vec3 c, float a){
#if TONEMAP_INLINE
  return vec4(toSRGB(tonemap(c)), a);
#else
  return vec4(min(c, vec3(60.0)), a);
#endif
}
`;

/** Mapa del alud en el sombreador de vértices: 1 = a pleno sol, menos = a la sombra de la nube. */
export const ALUD_LU = 268, ALUD_LV = 176;
export const ALUD_GLSL = /* glsl */ `
uniform highp sampler2D uAludT; uniform vec4 uAludC;
float aludVer(vec2 xz, float above){
  if (uAludK.x <= 0.0) return 1.0;
  vec2 r = xz - uAludC.xy, q = vec2(dot(r, uAludC.zw), dot(r, vec2(-uAludC.w, uAludC.z))) / vec2(${ALUD_LU.toFixed(1)}, ${ALUD_LV.toFixed(1)});
  float b = max(abs(q.x), abs(q.y)); if (b > 0.495) return 1.0;
  return 1.0 - uAludK.x * smoothstep(-2.5, 3.5, textureLod(uAludT, q + 0.5, 0.0).a - above) * (1.0 - smoothstep(0.42, 0.49, b));
}
`;

export const materials = new Set();
/** Material propio: añade los uniformes globales, el GLSL común y las definiciones de calidad. */
export function mat({ vs, fs, uniforms = {}, defines = {}, ...rest }) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...U, ...uniforms },
    defines: { ...DEF, ...defines },
    vertexShader: '#define VERTICE\n' + GLSL + vs,
    fragmentShader: GLSL + 'layout(location=0) out vec4 outColor;\n' + fs,
    ...rest,
  });
  m.userData.own = defines;
  materials.add(m); m.addEventListener('dispose', () => materials.delete(m));
  return m;
}
/** El mismo material con otras definiciones y otro estado de dibujo. Comparte los uniformes con el original. */
export function gemelo(m, defines, estado) {
  const c = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: m.uniforms, defines: { ...m.defines, ...defines }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, side: m.side, ...estado });
  c.userData.own = { ...m.userData.own, ...defines }; materials.add(c); c.addEventListener('dispose', () => materials.delete(c)); return c;
}
export function setDefines(d) {
  Object.assign(DEF, d);
  for (const m of materials) {
    Object.assign(m.defines, DEF, m.userData.own);
    m.needsUpdate = true;
  }
}

const PODADOS = new Set();
/** Deja colgando del grupo solo lo que está encendido: cada pasada recorre todo lo que cuelga, y hay miles de mallas apagadas. La lista completa queda en `todos`. Se llama cada vez que se enciende o se apaga algo. */
export function poda(g) {
  if (!g.todos) { g.todos = g.children; g.children = []; g.add = (...L) => { for (const o of L) { o.parent = g; g.todos.push(o); } poda(g); return g; }; PODADOS.add(g); }
  const H = g.children; H.length = 0; for (const o of g.todos) if (o.visible) H.push(o);
}
/** Vuelve a colgarlo todo mientras dura f. */
function entero(f) { const L = [...PODADOS].map((g) => [g, g.children]); for (const [g] of L) g.children = g.todos; try { f(); } finally { for (const [g, H] of L) g.children = H; } }

/** Manda preparar los programas de estas cosas y de los materiales que se dibujan sin objeto propio (pasadas de imagen, huellas…). `S` recoge los que ya están pedidos. */
function pide(R, camera, cosas, S) {
  entero(() => { for (const o of cosas) for (const m of R.compile(o, camera)) S.add(m); });
  const g = new THREE.Group(), q = new THREE.BufferGeometry(); for (const m of materials) if (!S.has(m) && !m.vertexShader.includes(' instanceMatrix')) { g.add(new THREE.Mesh(q, m)); S.add(m); }
  R.compile(g, camera); return S;
}
const pedidos = new WeakSet();
/** Durante la carga: lo recién creado se va preparando en segundo plano mientras se levanta lo demás. */
export const adelanta = (G, ...cosas) => pide(G.renderer, G.camera, cosas, pedidos);
/** Prepara los programas de todo lo que hay en la escena, de lo que saldrá más tarde (`muestras`) y de cualquier otro material, para que nada dé un tirón la primera vez que sale. Con `d`, los de esas otras definiciones, sin dejar de dibujar con las de ahora. `avanza` recibe qué parte va lista. */
export async function compila({ renderer: R, scene, camera, muestras }, d = null, avanza = null) {
  const antes = { ...DEF }; if (d) setDefines(d); const S = pide(R, camera, muestras ? [scene, muestras] : [scene], new Set()), P = [...S].map((m) => R.properties.get(m).currentProgram).filter(Boolean); if (d) setDefines(antes);
  for (let i = 0, van = 0, n = 0; i < 1500 && (n = P.filter((p) => p.isReady()).length) < P.length; i++) { if (n > van) avanza?.((van = n) / P.length); await new Promise((ok) => setTimeout(ok, 12)); } // se compilan a la vez, en segundo plano
}

// Iluminación estándar para objetos opacos (personas, árboles, casas).
export const LIT = /* glsl */ `
vec3 lit(vec3 alb, vec3 n, vec3 wp, float above, float ao, float rough, float spec, float wrap){
  vec3 V = normalize(uCam - wp);
  float ndl = dot(n, uSunDir);
  float sun = ndl > -wrap ? mountainSun(wp.xz, above) * castShadow(wp, n) : 0.0;
  float dif = sat((ndl + wrap) / (1.0 + wrap));
  vec3 c = alb * (uSunCol * dif * sun + ambient(n, ao) + headlamp(wp, n));
  vec3 H = normalize(V + uSunDir);
  float p = mix(180.0, 6.0, rough);
  c += uSunCol * sun * sat(ndl * 4.0) * spec * pow(max(dot(n, H), 0.0), p) * (p + 8.0) * 0.04;
  float fr = pow(1.0 - max(dot(n, V), 0.0), 4.0);
  c += skyBase(reflect(-V, n)) * fr * spec * 0.9 * ao;
  return c;
}
`;
/** Final de un sombreador de vértices para lo que puede estar a menos de medio metro de los ojos (brazos, la barra de la silla): se reparte en la profundidad que queda delante en vez de cortarse. Todo lo que se toca entre sí ha de llevarlo, o se vería del revés. */
export const CERCA = 'if (gl_Position.w < 0.5) gl_Position.z = gl_Position.w * mix(-0.999, projectionMatrix[3][2] * 2.0 - projectionMatrix[2][2], max(gl_Position.w, 0.0) * 2.0);';
export { THREE };
