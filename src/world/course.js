// Lo que se monta para cada evento: arcos, puertas, aros, dianas, vallas con patrocinadores del valle y muñecos de nieve.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { GeoB, propMaterial, rgb } from '../gfx/geo.js';
import { castShadow, depthInst, SHADOW_LAYER } from '../gfx/shadows.js';
import { rng, clamp, smooth, TAU } from '../core/util.js';
import { VIENTO_GLSL } from './viento.js';
import { muneco, falda, chistera, zanahoria, TROZOS } from './muneco.js';
import { Suelto, forma } from '../game/suelto.js';
import { clod, clodMat } from '../gfx/terron.js';
import { M as HUELLA } from '../gfx/trails.js';

const C = { red: rgb(0xd8232a), blue: rgb(0x1f6fd6), white: rgb(0xf2f4f5), black: rgb(0x17191c), yellow: rgb(0xffc21a), orange: rgb(0xff6a13), green: rgb(0x2fa84f), steel: rgb(0x9aa4ad), snow: [0.74, 0.76, 0.80], navy: rgb(0x14233c), pink: rgb(0xe64a9b) };
export const TINT = { rojo: C.red, azul: C.blue, amarillo: C.yellow, verde: C.green, naranja: C.orange, gris: rgb(0x8b95a0) };

/** Material con textura (letreros). Las caras traseras muestran el mismo rótulo sin invertir. */
export function signMat(tex, { alpha = 1 } = {}) {
  return mat({
    side: THREE.DoubleSide, uniforms: { uTex: { value: tex }, uAl: { value: alpha } }, transparent: alpha < 1,
    vs: 'out vec2 vUv; out vec3 vW, vN; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fs: LIT + 'uniform sampler2D uTex; uniform float uAl; in vec2 vUv; in vec3 vW, vN; void main(){ vec3 n = normalize(vN); vec2 u = vUv; if (!gl_FrontFacing) { n = -n; u.x = 1.0 - u.x; } vec4 t = texture(uTex, u); if (t.a < 0.4) discard; vec3 a = pow(t.rgb, vec3(2.2)); vec3 c = lit(a, n, vW, 2.5, 1.0, 0.7, 0.1, 0.25) + a * uNight * 0.35; outColor = finish(applyFog(c, vW), uAl); }',
  });
}
/** Golpes recientes en las vallas: dónde (x, z), metros que se apartan hacia fuera y temblor de la lona. */
const GOLPES = { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) };
/** aLona: hacia la pista (x, z) y metros sobre la nieve. comba(): metros que se aparta la valla en un punto de su hilera y cuánto cambian a lo largo. */
const COMBA = /* glsl */ `
uniform vec4 uGolpe[4]; in vec3 aLona;
vec2 comba(vec2 xz){
  vec2 t = vec2(aLona.y, -aLona.x), r = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec4 g = uGolpe[i]; if (abs(g.z) + g.w < 1e-4) continue;
    vec2 d = xz - g.xy; float u = dot(d, t), a = abs(u), c = step(abs(dot(d, aLona.xy)), 1.5), e = g.z * exp(-0.9 * u * u), o = g.w * exp(-0.8 * a), f = a * 6.5 - uTime * 34.0;
    r += c * vec2(e + o * sin(f), -1.8 * u * e + o * 6.5 * sign(u) * cos(f));
  }
  return r;
}
`;
/** Lo que se cruza entre la cámara y el deportista, o la roza, se deshace en una trama. */
const VELO = /* glsl */ `
float velo(vec3 w){
  float a = smoothstep(0.35, 0.9, distance(w, uCam)); vec3 h = uHero - uCam; float hl = length(h), k = dot(w - uCam, h) / hl; if (hl > 16.0 || k < 0.0) return a;
  vec3 l = w - uCam - h * k / hl; float f = min(1.0, k / hl); return a * max(smoothstep(0.75, 1.25, length(vec2(length(l.xz) / mix(0.7, 0.36, f), l.y / mix(0.7, 1.1, f)))), smoothstep(-0.35, -0.05, k - hl)); // la silueta de quien corre, más holgada cerca de la cámara
}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float trama(float fd){
  float g = ign(gl_FragCoord.xy); if (fd < 0.03) discard;
#if !HQ
  if (g > fd) discard;
#endif
  return sat(fd + (g - 0.5) * 0.30 * step(fd, 0.985));
}
`;
/** Lona impresa de las vallas: el viento la hincha un poco entre poste y poste y los golpes la comban. */
export function lonaMat(tex) {
  return mat({
    side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { uTex: { value: tex }, uGolpe: GOLPES },
    vs: VIENTO_GLSL + COMBA + /* glsl */ `out vec2 vUv; out vec3 vW, vN;
      void main(){
        vec3 p = position; vec2 t = vec2(aLona.y, -aLona.x), c = comba(p.xz) * mix(0.5, 1.0, aLona.z); float v = uv.y, s = dot(p.xz, t), b = sin(3.1416 * v) * 0.0035 * min(9.0, soplo(p.xz) * length(uWind)), f = s * 2.6 - uTime * 5.0;
        p.xz -= aLona.xy * (c.x + b * (1.2 + sin(f) + 0.5 * sin(f * 1.7 + v * 3.0))); p.y -= 0.45 * c.x * c.x * aLona.z;
        vW = p; vUv = uv; vN = normalize(vec3(aLona.x, 0.05, aLona.y) + vec3(t.x, 0.0, t.y) * (c.y + b * (2.6 * cos(f) + 2.2 * cos(f * 1.7 + v * 3.0)))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fs: LIT + VELO + /* glsl */ `uniform sampler2D uTex; in vec2 vUv; in vec3 vW, vN;
      void main(){
        float al = trama(velo(vW)); vec3 n = normalize(vN); vec2 u = vUv; if (!gl_FrontFacing) { n = -n; u.x = 1.0 - u.x; }
        vec3 a = pow(texture(uTex, u).rgb, vec3(2.2)), c = lit(a, n, vW, 2.5, 1.0, 0.7, 0.1, 0.25) + a * uNight * 0.35; outColor = finish(applyFog(c, vW), al);
      }`,
  });
}
/** Postes y largueros de las vallas, que se vencen con ellas, y su sombra. Sin comba, los tubos de los arcos. */
function posteMat(valla = true) {
  return mat({
    side: THREE.DoubleSide, alphaToCoverage: true, uniforms: valla ? { uGolpe: GOLPES } : {},
    vs: (valla ? COMBA + 'void vence(inout vec3 p){ float h = max(0.0, aLona.z); vec2 c = comba(p.xz) * pow(h, 1.3); p.xz -= aLona.xy * c.x; p.y -= 0.45 * c.x * c.x * h; }' : 'void vence(inout vec3 p){}') + /* glsl */ `
      in vec3 aCol; out vec3 vC, vN, vW; void main(){ vec3 p = position; vence(p); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vC = aCol; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fs: LIT + VELO + 'in vec3 vC, vN, vW; void main(){ float al = trama(velo(vW)); vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; outColor = finish(applyFog(lit(vC, n, vW, 2.5, 1.0, 0.55, 0.2, 0.0), vW), al); }',
  });
}
const sombraLona = () => mat({ side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, defines: { SHADOWS: 0 }, uniforms: { uGolpe: GOLPES }, vs: COMBA + 'void main(){ vec3 p = position; float h = max(0.0, aLona.z); vec2 c = comba(p.xz) * h; p.xz -= aLona.xy * c.x; p.y -= 0.45 * c.x * c.x * h; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
/** Lienzo con texto; devuelve textura. */
export function label(text, { w = 1024, h = 128, bg = '#d8232a', fg = '#fff', font = 'italic 800 {h}px "Barlow Condensed", sans-serif', k = 0.78, stripe = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (stripe) { g.fillStyle = stripe; for (const x of [0, w - h * 1.5]) for (let i = 0; i < 3; i++) { g.beginPath(); const o = x + i * h * 0.5; g.moveTo(o + h * 0.3, 0); g.lineTo(o + h * 0.55, 0); g.lineTo(o + h * 0.25, h); g.lineTo(o, h); g.fill(); } }
  let s = h * k; g.font = font.replace('{h}', s | 0); const max = w - (stripe ? h * 3.4 : h * 0.6), m = g.measureText(text).width; if (m > max) { s *= max / m; g.font = font.replace('{h}', s | 0); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h * 0.53);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export const SPONSORS = [['QUESOS ROYA', '#f0b429', '#22180a'], ['HOTEL IBÓN HELADO', '#12497a', '#eaf6ff'], ['CHOCOLATES UMBRÍA', '#4a2413', '#ffe2b8'], ['ESQUÍS LOBATO', '#f2f4f5', '#c3162b'], ['RADIO VALDENIEVE 97.3', '#c3162b', '#fff'], ['CALDO DE LA ABUELA', '#2f7d4c', '#fff4cf'], ['GUANTES MARMOTA', '#e8590c', '#fff'], ['SOCORRO ALUD 112', '#14233c', '#ffd23a']];

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), HIDE = new THREE.Matrix4().makeScale(0, 0, 0), CERCA = 16;

/** shadow: con sombra; o el material de sombra, si la pieza se deforma. */
function inst(geo, material, n, shadow = true) {
  const m = new THREE.InstancedMesh(geo, material, n); m.frustumCulled = false; const col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); geo.setAttribute('aTint', col); m.tint = col;
  for (let i = 0; i < n; i++) m.setMatrixAt(i, HIDE);
  if (shadow) { const d = new THREE.InstancedMesh(geo, shadow === true ? depthInst() : shadow, n); d.instanceMatrix = m.instanceMatrix; d.frustumCulled = false; d.layers.set(SHADOW_LAYER); m.add(d); }
  return m;
}
const T_ = (k = 1) => [-k, 0, 0]; // color que se sustituye por el tinte de la instancia

/** Puertas que se doblan: cada palo gira por su bisagra, con algo de látigo, y el paño va de uno a otro. aFlex: hacia dónde y cuántos radianes se vencen el palo izquierdo (xy) y el derecho (zw). */
const DOBLA = /* glsl */ `
in vec4 aFlex;
void dobla(inout vec3 p, inout vec3 n){
  float x0 = abs(p.x) > 0.56 ? sign(p.x) * 0.62 : p.x, y = p.y - 0.14; vec2 f = mix(aFlex.xy, aFlex.zw, x0 / 1.24 + 0.5); float a = length(f); if (a < 1e-3 || y <= 0.0) return;
  vec2 d = f / a; a *= 0.80 + 0.11 * y; float c = cos(a), s = sin(a), q = dot(vec2(p.x - x0, p.z), d), m = dot(n.xz, d);
  p.xz += d * (q * c + y * s - q); p.y = 0.14 + y * c - q * s; n.xz += d * (m * c + n.y * s - m); n.y = n.y * c - m * s;
}
`;
function paloMat() {
  return mat({
    side: THREE.DoubleSide, alphaToCoverage: true,
    vs: DOBLA + 'in vec3 aCol, aTint; out vec3 vC, vN, vW; void main(){ vec3 p = position, n = normal; dobla(p, n); mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(p, 1.0); vW = w.xyz; vN = mat3(M) * n; vC = aCol.r < 0.0 ? aTint * -aCol.r : aCol; gl_Position = projectionMatrix * viewMatrix * w; }',
    fs: LIT + VELO + 'in vec3 vC, vN, vW; void main(){ float al = trama(velo(vW)); vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; outColor = finish(applyFog(lit(vC, n, vW, 2.5, 1.0, 0.6, 0.15, 0.0), vW), al); }',
  });
}
const sombraPalo = () => mat({ side: THREE.DoubleSide, colorWrite: false, defines: { SHADOWS: 0 }, vs: DOBLA + 'void main(){ vec3 p = position, n = normal; dobla(p, n); gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });
/** Tela de las puertas: color por instancia, franja blanca con el nombre, dobladillos y pespuntes; se hincha y ondea con el viento. */
function panoMat() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 400; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  const draw = () => { // rojo: estampado blanco; verde: costuras
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 400); g.fillStyle = '#f00'; g.fillRect(0, 118, 512, 164); g.fillRect(0, 96, 512, 9); g.fillRect(0, 295, 512, 9);
    g.fillStyle = '#000'; g.font = 'italic 800 158px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ALUD', 262, 208); g.beginPath(); g.moveTo(52, 262); g.lineTo(102, 140); g.lineTo(152, 262); g.fill(); g.fillStyle = '#f00'; g.beginPath(); g.moveTo(84, 184); g.lineTo(102, 140); g.lineTo(120, 184); g.lineTo(108, 174); g.lineTo(101, 190); g.lineTo(93, 174); g.fill(); g.fillStyle = '#000'; g.fillRect(376, 146, 74, 13); g.fillRect(376, 174, 98, 13); g.fillRect(376, 202, 74, 13); g.fillRect(376, 230, 98, 13);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#0f0'; g.lineWidth = 3; g.setLineDash([9, 5]); g.strokeRect(17, 15, 478, 370); g.setLineDash([]); g.lineWidth = 2; g.strokeRect(26, 24, 460, 352); t.needsUpdate = true;
  };
  draw(); document.fonts?.load('italic 800 40px "Barlow Condensed"').then(draw, () => {});
  return mat({
    side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { uTex: { value: t } },
    vs: VIENTO_GLSL + DOBLA + /* glsl */ `in vec3 aTint; out vec2 vUv; out vec3 vW, vN, vC;
      void main(){
        vec3 p = position; float u = uv.x, v = uv.y, k = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z, so = 0.62 + 0.11 * min(16.0, soplo(instanceMatrix[3].xz) * length(uWind)), e = sin(3.1416 * u) * so, t = uTime * 5.5 + k;
        float z = e * (0.075 + 0.035 * sin(t - u * 5.0) + 0.018 * sin(t * 2.3 + v * 5.0 - u * 9.0)), dz = 3.1416 * cos(3.1416 * u) * 0.075 * so - e * (0.175 * cos(t - u * 5.0) + 0.16 * cos(t * 2.3 + v * 5.0 - u * 9.0));
        p.z += z; p.y -= 0.02 * e * (1.0 - 2.0 * v) * 0.5; vec3 n = normalize(vec3(-dz / 1.24, 0.09 * e * cos(t * 2.3 + v * 5.0 - u * 9.0), 1.0)); dobla(p, n);
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = w.xyz; vUv = uv; vC = aTint; vN = mat3(instanceMatrix) * n;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fs: LIT + VELO + /* glsl */ `uniform sampler2D uTex; in vec2 vUv; in vec3 vW, vN, vC;
      void main(){
        float al = trama(velo(vW)); vec3 n = normalize(vN); vec2 u = vUv; if (!gl_FrontFacing) { n = -n; u.x = 1.0 - u.x; } vec4 t = texture(uTex, u);
        vec3 a = mix(vC, vec3(0.84, 0.86, 0.88), t.r); vec2 q = min(u, 1.0 - u) * vec2(1.24, 0.98); float bd = smoothstep(0.045, 0.036, min(q.x, q.y));
        a *= (1.0 - 0.16 * bd) * (1.0 - 0.45 * t.g); float w = texture(uNoiseT, vec2(u.x * 0.55, u.y * 0.16)).g; n = normalize(n + vec3(w - 0.5, 0.0, 0.0) * 0.3);
        vec3 c = lit(a, n, vW, 2.6, 0.86 + 0.14 * w, 0.75, 0.08, 0.25) + a * uSunCol * mountainSun(vW.xz, 2.6) * (0.42 * max(0.0, -dot(n, uSunDir)) * (1.0 - 0.5 * bd) + 0.08) + a * uNight * 0.3;
        outColor = finish(applyFog(c, vW), al);
      }`,
  });
}
/** Aro hinchable de radio 1: doce gajos con la costura hundida y un ribete blanco a cada lado. */
/** Nieve apretada al pie de los palos: se tumba con la ladera y usa el mismo grano que el suelo, así no se nota la junta. */
function montonMat() {
  return mat({
    vs: 'out vec3 vW, vN; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fs: LIT + /* glsl */ `in vec3 vW, vN;
      void main(){
        vec4 t = texture(uSnowT, vW.xz * 0.62), u = texture(uSnowT, vW.zx * 1.7); vec2 d = (t.rg * 2.0 - 1.0) * 0.26 + (u.rg * 2.0 - 1.0) * 0.24;
        vec3 n = normalize(normalize(vN) - vec3(d.x, 0.0, d.y)), a = vec3(0.585, 0.606, 0.640) * (0.92 + 0.16 * t.b);
        outColor = finish(applyFog(lit(a, n, vW, 0.3, mix(1.0, texture(uMaskT, vW.xz / 8192.0 + 0.5).a, 0.85) * 0.96, 0.95, 0.02, 0.10), vW), 1.0);
      }`,
  });
}
function aro() {
  const b = new GeoB(), G = 12, SEG = 14, k = 0.054, rt = (f) => { const d = Math.min(f, 1 - f) / 0.055; return k * (1 - 0.2 * Math.exp(-d * d) + 0.05 * Math.sin(f * Math.PI)); };
  // Cada tramo repite sus bordes para que el cambio de color salga limpio.
  const cut = [[0, 0.016, T_(0.22)], [0.016, 0.06, T_(0.9)], [0.06, 0.13, C.white], [0.13, 0.3, T_()], [0.3, 0.5, T_()], [0.5, 0.7, T_()], [0.7, 0.87, T_()], [0.87, 0.94, C.white], [0.94, 0.984, T_(0.9)], [0.984, 1, T_(0.22)]];
  for (let g = 0; g < G; g++) for (const [f0, f1, col] of cut) {
    const o = b.p.length / 3, n = f1 - f0 > 0.1 ? 2 : 1;
    for (let i = 0; i <= n; i++) {
      const f = f0 + ((f1 - f0) * i) / n, a = ((g + f) / G) * TAU, r = rt(f), dr = ((rt(Math.min(1, f + 0.004)) - rt(Math.max(0, f - 0.004))) / 0.008) * (G / TAU), ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j <= SEG; j++) { const h = (j / SEG) * TAU, c = Math.cos(h), s = Math.sin(h); b.vert(ca * (1 + r * c), sa * (1 + r * c), r * s, ca * c + sa * dr, sa * c - ca * dr, s, col, 0.8, 0.2); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < SEG; j++) { const q = o + i * (SEG + 1) + j, w = q + SEG + 1; b.i.push(q, w, q + 1, q + 1, w, w + 1); }
  }
  return b.build();
}
/** Geometrías que comparten todos los eventos; se crean una vez. */
let K = null;
function kit() {
  if (K) return K; K = {};
{ const b = new GeoB(); // palos de puerta con bisagra de goma; el paño es otra malla. El origen es la base; el paño mira a ±z
    for (const x of [-0.62, 0.62]) {
      b.cyl(0.05, 0.05, 0.62, 10, x, -0.5, 0, C.black).cyl(0.05, 0.034, 0.05, 10, x, 0.12, 0, C.black).cyl(0.032, 0.03, 1.86, 10, x, 0.16, 0, T_(0.95)).cyl(0.034, 0.034, 0.05, 10, x, 0.52, 0, C.white).cyl(0.034, 0.034, 0.05, 10, x, 1.86, 0, C.white).ball(0.031, x, 2.02, 0, C.white, { seg: 10, sy: 0.7 });
    }
    K.monton = new GeoB().lathe([[0.8, -0.035], [0.56, 0], [0.4, 0.028], [0.27, 0.068], [0.16, 0.118], [0.08, 0.15], [0.03, 0.157]], 18, C.snow).build(); K.mMonton = montonMat(); K.falda = new GeoB().grid(26, 8, (u, v) => falda(u, v), C.snow, { flat: (u, v) => smooth(0.45, 1, v) }).build();
    K.gate = b.build(); K.pano = new THREE.PlaneGeometry(1.24, 0.98, 12, 6).translate(0, 1.29, 0); }
  K.ring = aro();
  for (const [k, f] of [['man', (b) => muneco(b, T_, false)], ['manF', (b) => muneco(b, T_)], ['hat', (b) => { b.push(0, -0.12, 0); chistera(b, C.red); b.pop(); }], ['carrot', zanahoria], ...TROZOS.filter((q) => q[1]).map(([k, f]) => [k, (b) => f(b, T_)])]) { const b = new GeoB(); f(b); K[k] = b.build(); }
  { const b = new GeoB(); // cencerro
    b.lathe([[0.02, 0.34], [0.1, 0.33], [0.15, 0.24], [0.17, 0.1], [0.23, 0], [0.2, 0.01], [0.14, 0.1]], 14, C.yellow, { em: 0.35 }).ball(0.05, 0, -0.01, 0, C.steel, { seg: 8 }); b.tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [Math.cos(a) * 0.1, 0.34 + Math.sin(a) * 0.1, 0]; }), 0.02, 5, C.steel); K.bell = b.build(); }
  K.ball = clod(3); K.mTerron = clodMat(); K.mPano = panoMat(); K.mGate = paloMat(); K.mPaloS = sombraPalo(); K.mRing = propMaterial({ instanced: true, tint: true, rough: 0.42, spec: 0.4, day: 0.2, above: 60 }); K.mPoste = posteMat(); K.mTubo = posteMat(false); K.mLonaS = sombraLona(); K.mBall = propMaterial({ instanced: true, tint: true, surf: true, rough: 0.8, spec: 0.12 });
  return K;
}
/** Pintura sobre la nieve: deja ver algo del suelo. */
function pintura() { const m = propMaterial({ rough: 0.9, spec: 0.02, transparent: true, double: true }); m.uniforms.uFade.value = 0.82; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; m.depthWrite = false; return m; }
export { kit, inst, pintura, HIDE };

/** Conjunto de piezas de un evento. Todo cuelga de `group` y se libera con dispose(). */
export class Course {
  /** W: el mundo donde se apuntan los bultos con los que se choca; sin él, son solo adorno. */
  constructor(hf, W = null) { this.hf = hf; this.W = W; this.group = new THREE.Group(); this.k = kit(); this.gates = null; this.rings = null; this.texs = []; this.own = []; this.t = 0; this.golpes = GOLPES.value.map((g) => { g.set(0, 0, 0, 0); return { g, x: 0, z: 0, a: 0, v: 0, r: 0, on: false }; }); this.arcos = []; }
  _mesh(g, m, shadow = true) { const o = new THREE.Mesh(g, m); if (shadow) castShadow(o, shadow === true ? undefined : shadow); this.group.add(o); this.own.push(g); return o; }
  /** Apunta en el mundo un grupo de tramos de valla o de patas. */
  _solido(L) { if (!this.W || !L.length) return; let x = 0, z = 0, r = 0; for (const t of L) { x += t.x / L.length; z += t.z / L.length; } for (const t of L) r = Math.max(r, Math.hypot(t.x - x, t.z - z) + (t.l || t.R) + 2); this.W.vallas.push({ x, z, r, L, c: this }); }

  /** Arco hinchable de lado a lado: gajos con costuras, vientos anclados a la nieve, ventilador y rótulo impreso por las dos caras. */
  arch(x, z, yaw, w, text, col = 'red', bg = null) {
    const { hf } = this, rx = -Math.cos(yaw), rz = Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw), h = clamp(w * 0.34, 5.6, 8), A = C[col] || C.red, b = new GeoB(), R = 0.74, SEG = 18;
    const yl = hf.at(x - rx * w / 2, z - rz * w / 2), yr = hf.at(x + rx * w / 2, z + rz * w / 2), top = Math.max(hf.at(x, z), (yl + yr) / 2) + h, P = [], S = [0];
    for (let i = 0; i <= 160; i++) { const t = i / 160, a = t * Math.PI, cx = -Math.cos(a), sx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.42), sy = Math.pow(Math.sin(a), 0.5), g = t < 0.5 ? yl : yr; P.push([x + rx * sx * w / 2, g - 0.6 + (top - g + 0.6) * sy, z + rz * sx * w / 2]); if (i) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); }
    const L = S[160], at = (s) => { let i = 1; while (i < 160 && S[i] < s) i++; const k = clamp((s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1]), -0.2, 1.2), a = P[i - 1], e = P[i], m = P[Math.max(0, i - 3)], q = P[Math.min(160, i + 2)], T = [q[0] - m[0], q[1] - m[1], q[2] - m[2]], l = Math.hypot(...T); T.forEach((v, j) => { T[j] = v / l; }); return { p: a.map((v, j) => v + (e[j] - v) * k), T, B: [T[1] * fz, T[2] * fx - T[0] * fz, -T[1] * fx] }; };
    const G = Math.max(9, Math.round(L / 1.75)) | 1, rt = (f) => { const d = Math.min(f, 1 - f) / 0.05; return R * (1 - 0.075 * Math.exp(-d * d) + 0.02 * Math.sin(f * Math.PI)); }, cut = [0, 0.014, 0.06, 0.13, 0.35, 0.65, 0.87, 0.94, 0.986, 1];
    for (let g = 0; g < G; g++) {
      const k = Math.abs((g + 0.5) / G - 0.5), c = k > 0.40 ? C.black : k > 0.29 ? C.white : A, seam = c.map((v) => v * 0.3 + 0.004);
      for (let i = 0; i + 1 < cut.length; i++) { const o = b.p.length / 3; for (const f of [cut[i], cut[i + 1]]) { const q = at(((g + f) / G) * L), r = rt(f), dr = ((rt(Math.min(1, f + 0.004)) - rt(Math.max(0, f - 0.004))) / 0.008) / (L / G); for (let j = 0; j <= SEG; j++) { const a = (j / SEG) * TAU, cs = Math.cos(a), sn = Math.sin(a), n = [q.B[0] * cs + fx * sn, q.B[1] * cs, q.B[2] * cs + fz * sn]; b.vert(q.p[0] + n[0] * r, q.p[1] + n[1] * r, q.p[2] + n[2] * r, n[0] - q.T[0] * dr, n[1] - q.T[1] * dr, n[2] - q.T[2] * dr, i === 0 || i === cut.length - 2 ? seam : c, 0, 0.2); } } for (let j = 0; j < SEG; j++) { const q = o + j, e = q + SEG + 1; b.i.push(q, e, q + 1, q + 1, e, e + 1); } }
    }
    // Vientos con su piqueta, a los cuatro lados
    for (const t of [0.24, 0.76]) for (const d of [-1, 1]) { const q = at(t * L), out = t < 0.5 ? -1 : 1, ex = q.p[0] + rx * out * 2.6 + fx * d * 5, ez = q.p[2] + rz * out * 2.6 + fz * d * 5, ey = hf.at(ex, ez); b.bar([q.p[0] + fx * d * R * 0.9, q.p[1] + R * 0.35, q.p[2] + fz * d * R * 0.9], [ex, ey + 0.12, ez], 0.013, C.orange, 5); b.bar([ex, ey - 0.2, ez], [ex + rx * out * 0.08, ey + 0.26, ez + rz * out * 0.08], 0.022, C.steel, 6); }
    { const e = 1.5, vx = x - rx * (w / 2 + e) + fx * 0.3, vz = z - rz * (w / 2 + e) + fz * 0.3, vy = hf.at(vx, vz); b.push(vx, vy, vz, yaw + Math.PI / 2); b.cyl(0.3, 0.3, 0.34, 16, 0, 0.42, -0.17, C.yellow, { rx: Math.PI / 2 }).cyl(0.22, 0.22, 0.02, 16, 0, 0.42, 0.18, C.black, { rx: Math.PI / 2 }).box(0.5, 0.05, 0.42, 0, 0.06, 0, C.steel).box(0.05, 0.3, 0.3, 0.2, 0.2, 0, C.steel).box(0.05, 0.3, 0.3, -0.2, 0.2, 0, C.steel); b.pop(); b.bar([vx + rx * 0.1, vy + 0.4, vz + rz * 0.1], [vx + rx * (e - 0.5), vy + 0.42, vz + rz * (e - 0.5)], 0.17, C.black, 10); } // ventilador
    const arco = { g: new THREE.Group(), x, y: (yl + yr) / 2, fx, fz, rx, rz, a: 0, va: 0, b: 0, vb: 0 }; arco.g.matrixAutoUpdate = false; this.group.add(arco.g); this.arcos.push(arco); // se cimbrea entero si alguien le da a una pata
    arco.g.add(this._mesh(b.build(), this.k.mTubo)); this._solido([[-1, yl], [1, yr]].map(([k, y]) => ({ x: x + (rx * w * k) / 2, z: z + (rz * w * k) / 2, y, R, h: top - y - 1.5, arco })));
    // Rótulo impreso sobre el tubo, legible al llegar y al salir
    const bw = Math.min(w * 0.6, 12.5), F = 0.72, hh = 2 * F * R, tx = label(text, { w: 1024, h: Math.round((1024 * hh) / bw), k: 0.92, bg: bg || { red: '#d8232a', blue: '#1f6fd6', green: '#2fa84f', orange: '#ff6a13', black: '#17191c', yellow: '#ffc21a' }[col] || '#d8232a', fg: col === 'yellow' ? '#17191c' : '#fff', stripe: '#ffffff' }); this.texs.push(tx);
    const p = [], n = [], u = [], ix = [], NU = 36, NV = 6;
    for (const sd of [-1, 1]) { const o = p.length / 3; for (let i = 0; i <= NU; i++) { const q = at(L / 2 + (i / NU - 0.5) * bw * -sd); for (let j = 0; j <= NV; j++) { const a = (j / NV - 0.5) * 2 * F, cs = Math.cos(a) * sd, sn = Math.sin(a), m = [fx * cs + q.B[0] * sn, q.B[1] * sn, fz * cs + q.B[2] * sn], r = R * 1.022 + 0.012; p.push(q.p[0] + m[0] * r, q.p[1] + m[1] * r, q.p[2] + m[2] * r); n.push(...m); u.push(i / NU, j / NV); } } for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = o + i * (NV + 1) + j, e = a + NV + 1; ix.push(a, e, a + 1, a + 1, e, e + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); const rot = this._mesh(g, signMat(tx), false); this.own.push(rot.material); arco.g.add(rot);
    return top;
  }
  /** Vallas publicitarias a ambos lados entre s0 y s1 de un trazado. */
  boards(track, s0, s1, half, seed = 1) {
    const r = rng(seed), q = {}, by = new Map(), b = new GeoB(), at = (s, sd) => { track.at(clamp(s, 0, track.length), q); const x = q.x - q.dz * half * sd, z = q.z + q.dx * half * sd; return [x, this.hf.at(x, z), z, q.dz * sd, -q.dx * sd]; };
    // Se avanza midiendo sobre la propia fila: en las curvas no se montan unas encima de otras.
    const LN = [], T = []; // de cada vértice de la armadura: hacia dónde mira su tramo y a qué altura está
    for (const sd of [-1, 1]) for (let s = s0; s < s1;) {
      const a = at(s, sd), n0 = b.p.length / 3; let e = s + 1, c = at(e, sd); while (Math.hypot(c[0] - a[0], c[2] - a[2]) < 5.8 && e < s + 24) { e += 0.25; c = at(e, sd); } if (Math.hypot(c[0] - a[0], c[2] - a[2]) < 1.5) break; /* se acabó el trazado: un paño sin largo no tiene lado */ const i = (r() * SPONSORS.length) | 0; (by.get(i) || by.set(i, []).get(i)).push([a, c, sd]); s = e + 0.45;
      for (const k of [0.03, 0.5, 0.97]) { const x = a[0] + (c[0] - a[0]) * k, y = a[1] + (c[1] - a[1]) * k, z = a[2] + (c[2] - a[2]) * k, nx = a[3], nz = a[4]; b.bar([x - nx * 0.03, y - 0.3, z - nz * 0.03], [x - nx * 0.03, y + 1.14, z - nz * 0.03], 0.024, C.steel, 6); b.bar([x - nx * 0.03, y + 0.95, z - nz * 0.03], [x - nx * 0.6, y - 0.1, z - nz * 0.6], 0.018, C.steel, 5); }
      b.tube(Array.from({ length: 11 }, (_, i) => { const k = i / 10; return [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k + 1.12, a[2] + (c[2] - a[2]) * k]; }), 0.035, 6, C.white);
      const l = Math.hypot(c[0] - a[0], c[2] - a[2]), ux = (c[0] - a[0]) / l, uz = (c[2] - a[2]) / l, g = uz * a[3] - ux * a[4] < 0 ? -1 : 1, t = { x: a[0], z: a[2], ux, uz, l, nx: uz * g, nz: -ux * g, y: a[1], k: (c[1] - a[1]) / l, sd }; T.push(t);
      for (let i = n0; i < b.p.length / 3; i++) { const u = (b.p[i * 3] - t.x) * ux + (b.p[i * 3 + 2] - t.z) * uz; LN.push(t.nx, t.nz, b.p[i * 3 + 1] - t.y - t.k * u); }
      by.get(i)[by.get(i).length - 1].push(t);
    }
    for (const sd of [-1, 1]) this._solido(T.filter((t) => t.sd === sd));
    const ar = b.build(); ar.setAttribute('aLona', new THREE.Float32BufferAttribute(LN, 3)); this._mesh(ar, this.k.mPoste, this.k.mLonaS);
    for (const [i, list] of by) {
      const [t, bg, fg] = SPONSORS[i], tx = label(t, { w: 768, h: 128, bg, fg, k: 0.62 }), P = [], N = [], U = [], I = [], NU = 14, NV = 3; this.texs.push(tx);
      for (const [a, c, sd, q] of list) {
        const k = P.length / 3;
        for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = i / NU, v = j / NV, h = 0.12 + 0.98 * v; P.push(a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u + h, a[2] + (c[2] - a[2]) * u); N.push(q.nx, q.nz, h); U.push(sd > 0 ? u : 1 - u, v); }
        for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const o = k + i * (NV + 1) + j, e = o + NV + 1; if (sd > 0) I.push(o, e, o + 1, o + 1, e, e + 1); else I.push(o, o + 1, e, o + 1, e + 1, e); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aLona', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere();
      const m = lonaMat(tx); this.own.push(m); this._mesh(g, m, this.k.mLonaS);
    }
  }
  /** list: [{ x, z, yaw, w }] — dos paños por puerta. */
  setGates(list) {
    const g = this.k.gate.clone(), h = this.k.pano.clone(); this.own.push(g, h); this.gates = inst(g, this.k.mGate, list.length * 2, this.k.mPaloS); this.gl = list; this.group.add(this.gates); this.palos = [];
    this.flex = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 8), 4); this.flex.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aFlex', this.flex); h.setAttribute('aFlex', this.flex);
    const p = inst(h, this.k.mPano, list.length * 2, this.k.mPaloS); p.instanceMatrix = p.children[0].instanceMatrix = this.gates.instanceMatrix; h.setAttribute('aTint', this.gates.tint); this.group.add(p);
    list.forEach((o, i) => { for (const [j, sd] of [[0, -1], [1, 1]]) { const x = o.x - Math.cos(o.yaw) * sd * o.w / 2, z = o.z + Math.sin(o.yaw) * sd * o.w / 2; this.gates.setMatrixAt(i * 2 + j, m4.compose(v3.set(x, this.hf.at(x, z), z), q4.setFromAxisAngle(Y, o.yaw), s3.set(1.15, 1.15, 1.15))); const e = 0.9, H = this.hf; this.palos.push({ x, y: v3.y, z, c: Math.cos(o.yaw), s: Math.sin(o.yaw), gx: ((H.at(x + e, z) - H.at(x - e, z)) * Math.cos(o.yaw) - (H.at(x, z + e) - H.at(x, z - e)) * Math.sin(o.yaw)) / (2 * e), gz: ((H.at(x + e, z) - H.at(x - e, z)) * Math.sin(o.yaw) + (H.at(x, z + e) - H.at(x, z - e)) * Math.cos(o.yaw)) / (2 * e), f: this.flex.array.subarray((i * 2 + j) * 4, (i * 2 + j) * 4 + 4), w: new Float32Array(4), on: false, q: [0, 1, 2].map(() => ({ s: null, x: 0, dx: 0, dz: 0 })) }); } this.gate(i, i & 1 ? 'azul' : 'rojo'); });
    this.gates.instanceMatrix.needsUpdate = true;
    const f = this.k.monton.clone(), mo = inst(f, this.k.mMonton, list.length * 4, false), no = new THREE.Vector3(), r = rng(list.length * 7 + 3); this.own.push(f); this.group.add(mo); let c = 0;
    for (const o of list) for (const sd of [-1, 1]) for (const e of [-0.71, 0.71]) {
      const l = -sd * o.w / 2 + e, x = o.x + Math.cos(o.yaw) * l, z = o.z - Math.sin(o.yaw) * l, a = 0.8 + r() * 0.45; this.hf.normal(x, z, 0.8, no);
      mo.setMatrixAt(c++, m4.compose(v3.set(x, this.hf.at(x, z), z), q5.setFromUnitVectors(Y, no).multiply(q4.setFromAxisAngle(Y, r() * TAU)), s3.set(a, 0.8 + r() * 0.5, a * (0.8 + r() * 0.4))));
    }
    s3.set(1, 1, 1);
  }
  gate(i, c) { const t = TINT[c]; if (!this.gates || !t) return; for (const j of [0, 1]) this.gates.tint.setXYZ(i * 2 + j, ...t); this.gates.tint.needsUpdate = true; }
  /** list: [{ x, y, z, r, dir:[x,y,z] }] */
  setRings(list) {
    const g = this.k.ring.clone(); this.own.push(g); this.rings = inst(g, this.k.mRing, list.length, false); this.rl = list; this.group.add(this.rings);
    list.forEach((o, i) => { this._ring(i, 1); this.ring(i, 'azul'); });
  }
  _ring(i, k) { const o = this.rl[i]; this.rings.setMatrixAt(i, m4.compose(v3.set(o.x, o.y, o.z), q4.setFromUnitVectors(Z, new THREE.Vector3(...o.dir).normalize()), s3.setScalar(o.r * k))); this.rings.instanceMatrix.needsUpdate = true; }
  ring(i, c) { const t = TINT[c]; if (!this.rings || !t || !this.rl[i]) return; this.rings.tint.setXYZ(i, ...t); this.rings.tint.needsUpdate = true; }
  /** Diana pintada sobre la nieve. */
  target(x, z, R = 24) {
    const b = new GeoB(), hf = this.hf, bands = [[0.12, C.yellow], [0.34, C.red], [0.56, C.white], [0.78, C.blue], [1, C.white]], S = 56; let r0 = 0;
    for (const [k, c] of bands) { const n = Math.max(1, Math.round((k - r0) * 12)); for (let i = 0; i < n; i++) { const a = R * (r0 + ((k - r0) * i) / n), e = R * (r0 + ((k - r0) * (i + 1)) / n); for (let j = 0; j < S; j++) { const u = (j / S) * TAU, w = ((j + 1) / S) * TAU, P = (r, g) => { const X = x + Math.cos(g) * r, Zz = z + Math.sin(g) * r; return [X, hf.at(X, Zz) + 0.05, Zz]; }; b.quad(P(a, w), P(e, w), P(e, u), P(a, u), c.map((v) => v * 0.8), 0.05); } } r0 = k; }
    const m = pintura(); this.own.push(m);
    const o = this._mesh(b.build(), m, false); o.renderOrder = 20; return o;
  }
  /** Empujón de alguien en una valla: a metros hacia fuera, v a qué velocidad iba. */
  _golpe(x, z, a, v) {
    let q = null, m = 1e9; for (const g of this.golpes) { const c = (Math.abs(g.a) + g.r > 0.002 || g.on) ? Math.hypot(g.x - x, g.z - z) < 1.3 ? -1 : 1 + Math.abs(g.a) + (g.on ? 9 : 0) : 0; if (c < m) { m = c; q = g; } } if (m > 9) return; // cuatro a la vez de sobra
    if (m >= 0) q.a = q.v = q.r = 0; q.x = x; q.z = z; q.v = 0; q.a = Math.abs(a) > Math.abs(q.on ? q.a : 0) ? a : q.a; q.on = true; q.r = Math.max(q.r, Math.min(0.055, v * 0.006));
  }
  /** Quién se apoya ahora en las vallas y en los arcos. Sale de dónde está cada uno, así que la repetición las mueve igual. */
  _tocan(slots, dt) {
    if (!this.W?.vallas.length) return;
    for (const s of slots) {
      const r = s.r; if (s.hide || r.static || s.dist > 160) continue; const m = (s.roza ||= { o: null, d: 0, s: 1, nx: 0, nz: 0, kind: '' }), ya = m.o; if (!this.W.blando(r.p, r.v, 0.34, dt, m)) continue;
      const t = m.o, vn = Math.max(0, -(r.v.x * m.nx + r.v.z * m.nz)); if (m.kind === 'arco') { if (!ya) t.arco.va = clamp(t.arco.va + (r.v.x * t.arco.fx + r.v.z * t.arco.fz) * 0.02, -0.3, 0.3), t.arco.vb = clamp(t.arco.vb + (r.v.x * t.arco.rx + r.v.z * t.arco.rz) * 0.02, -0.3, 0.3); continue; }
      const e = (r.p.x - t.x) * t.nx + (r.p.z - t.z) * t.nz; this._golpe(r.p.x - t.nx * e, r.p.z - t.nz * e, Math.min(m.d, 0.32) * (m.nx * t.nx + m.nz * t.nz < 0 ? -1 : 1), vn);
    }
  }
  /** Puertas: quien pasa por encima se lleva palos y paño por delante hasta tumbarlos; al soltarlos vuelven con un par de oscilaciones. No frenan ni tiran a nadie. */
  _palos(slots, dt) {
    const { palos: L } = this; if (!L) return; const u = Math.min(dt, 0.04), A = 0.713, C = 0.34, H = 0.95; let ch = false; // A: medio ancho; C: medio cuerpo; H: a qué altura les da, contada desde la bisagra
    for (const s of slots) {
      const { p, v, static: fijo } = s.r, sp = Math.hypot(v.x, v.z); if (s.hide || fijo || sp < 0.4 || s.dist > 140 || s.ghost !== undefined) continue; const g = dt + 0.26 / sp, X = p.x + v.x * g, Z = p.z + v.z * g; // manos y pecho van por delante de los pies
      for (const q of L) {
        const dx = X - q.x, dz = Z - q.z; if (dx * dx + dz * dz > 9) continue; const al = p.y - q.y; if (al > 2.1 || al < -2) continue;
        const x = dx * q.c - dz * q.s, z = dx * q.s + dz * q.c, vx = v.x * q.c - v.z * q.s, vz = v.x * q.s + v.z * q.c, x0 = x - vx * dt, z0 = z - vz * dt; let k = null, h = null; for (const e of q.q) if (e.s === s) k = e; else if (!e.s) h = e; if (k || !h) continue;
        const xm = z * z0 < 0 ? x0 + ((x - x0) * z0) / (z0 - z) : Math.abs(z) < Math.abs(z0) ? x : x0, zm = z * z0 < 0 ? 0 : Math.min(Math.abs(z), Math.abs(z0)); if (Math.hypot(Math.max(0, Math.abs(xm) - A), zm) > C) continue;
        h.s = s; h.x = xm; h.dx = vx / sp; h.dz = vz / sp; q.on = true; this.avisa?.(s, sp, q);
      }
    }
    for (const q of L) if (q.on) {
      const { f, w } = q; let vivo = false; ch = true;
      for (let j = 0; j < 4; j += 2) {
        const m = Math.hypot(f[j], f[j + 1]); for (const e of [j, j + 1]) { w[e] -= (f[e] * 165 + w[e] * 7.6) * u; f[e] += w[e] * u; } const M = 1.4 - 0.95 * Math.atan((q.gx * f[j] + q.gz * f[j + 1]) / (m || 1)); if (m > M) { const k = M / m; f[j] *= k; f[j + 1] *= k; w[j] *= -0.2; w[j + 1] *= -0.2; } // tumbado del todo: la nieve no deja más, y ladera abajo hay más sitio
        if (Math.abs(f[j]) + Math.abs(f[j + 1]) + (Math.abs(w[j]) + Math.abs(w[j + 1])) * 0.07 > 0.006) vivo = true;
      }
      for (const e of q.q) if (e.s) {
        const { p, v } = e.s.r, g = dt + 0.26 / Math.max(1, Math.hypot(v.x, v.z)), dx = p.x + v.x * g - q.x, dz = p.z + v.z * g - q.z, x = dx * q.c - dz * q.s - e.x, z = dx * q.s + dz * q.c, l = x * e.dx + z * e.dz + C, h = p.y - q.y + H, a = Math.min(1.4 - 0.95 * Math.atan(q.gx * e.dx + q.gz * e.dz), Math.atan2(Math.max(0, l), h)); vivo = true;
        for (let j = 0; j < 4; j += 2) { const k = clamp(1.35 - Math.abs(e.x - (j ? A : -A)) * 0.5, 0.5, 1) * a, y = f[j] * e.dx + f[j + 1] * e.dz; if (y < k) { f[j] += e.dx * (k - y); f[j + 1] += e.dz * (k - y); const g = Math.min(9, (k - y) / u); w[j] = e.dx * g; w[j + 1] = e.dz * g; } }
        if (l * l + h * h > 4.4 || l < -0.15 || Math.abs(x * e.dz - z * e.dx) > 0.9 || e.s.hide) e.s = null; // la punta ya se le escapa por debajo, o se ha apartado
      }
      if (!vivo) { q.on = false; f.fill(0); w.fill(0); }
    }
    if (ch) this.flex.needsUpdate = true;
  }
  /** Lonas y arcos vuelven a su sitio con unas cuantas oscilaciones. */
  _muelles(dt) {
    const u = Math.min(dt, 0.04); for (const q of this.golpes) { if (!q.on && (q.a || q.r)) { q.v -= (q.a * 420 + q.v * 5.5) * u; q.a += q.v * u; q.r *= Math.exp(-3.2 * u); if (Math.abs(q.a) + Math.abs(q.v) * 0.05 + q.r < 0.002) q.a = q.v = q.r = 0; } q.on = false; q.g.set(q.x, q.z, q.a, q.r); }
    for (const o of this.arcos) {
      const w = Math.sin(this.t * 1.1 + o.x) * 0.0025; o.va -= (o.a * 90 + o.va * 2.6) * u; o.a += o.va * u; o.vb -= (o.b * 110 + o.vb * 2.6) * u; o.b += o.vb * u; const x = o.fx * (o.a + w) + o.rx * o.b, z = o.fz * (o.a + w) + o.rz * o.b;
      o.g.matrix.set(1, x, 0, -x * o.y, 0, 1, 0, 0, 0, z, 1, -z * o.y, 0, 0, 0, 1); o.g.matrixWorldNeedsUpdate = true; // se inclina sin despegar los pies
    }
  }
  update(dt, next = -1, slots = null) { this.t += dt; if (slots && dt > 1e-4) { this._tocan(slots, dt); this._palos(slots, dt); this._muelles(dt); } if (this.rings && next >= 0 && next < this.rl.length) { this._ring(next, 1 + 0.05 * Math.sin(this.t * 5)); } }
  dispose() { this.group.removeFromParent(); if (this.W) this.W.vallas = this.W.vallas.filter((g) => g.c !== this); this.texs.forEach((t) => t.dispose()); this.own.forEach((o) => o.dispose()); }
}

const TOPE = { cabeza: 9, pecho: 16, base: 24, brazo: 14, bufanda: 8, hat: 10, carrot: 10 }, m4v = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0); // trozos de cada clase a la vez: los más viejos dejan su sitio
/** Muñecos de nieve que se rompen, y los trozos que saltan. */
export class Snowmen {
  constructor(world, list, fx) {
    this.W = world; this.fx = fx; this.k = kit(); this.list = list; this.fell = []; this.group = new THREE.Group(); this.left = list.length;
    this.g = this.k.man.clone(); this.m = inst(this.g, this.k.mBall, list.length); this.group.add(this.m);
    this.gf = this.k.manF.clone(); this.f = inst(this.gf, this.k.mBall, CERCA); this.sitio = Array(CERCA).fill(null); this.group.add(this.f); // los que se ven de cerca, con todo el detalle
    this.gp = this.k.falda.clone(); this.p = inst(this.gp, this.k.mMonton, list.length, false); this.group.add(this.p); // montón del pie, tumbado como la ladera; al reventar crece y se queda
    const cols = Object.values(TINT); list.forEach((o, i) => { o.y = world.hf.at(o.x, o.z); o.n = new THREE.Vector3(); world.hf.normal(o.x, o.z, 1.2, o.n); o.on = true; o.i = i; o.f = -1; o.s ||= 1; o.col = cols[i % cols.length]; this.m.tint.setXYZ(i, ...o.col); this._set(o); }); this.m.instanceMatrix.needsUpdate = true;
    this.pools = [['ball', 90, null], ...TROZOS.map((q) => [q[0], TOPE[q[0]], q])].map(([n, c, q]) => { const g = this.k[n].clone(), m = inst(g, q ? this.k.mBall : this.k.mTerron, c); m.visible = false; this.group.add(m); return { m, g, n: c, i: 0, it: Array(c).fill(null), q, F: new Map() }; });
  }
  _set(o) { const M = o.on ? m4.compose(v3.set(o.x, o.y - 0.08, o.z), q4.setFromAxisAngle(Y, o.yaw || 0), s3.setScalar(o.s)) : HIDE; this.m.setMatrixAt(o.i, o.f < 0 ? M : HIDE); if (o.f >= 0) { this.f.setMatrixAt(o.f, M); this.f.instanceMatrix.needsUpdate = true; }
    const k = o.on ? 1 : 1.12; this.p.setMatrixAt(o.i, m4.compose(v3.set(o.x, o.y - 0.03, o.z), q5.setFromUnitVectors(Y, o.n).multiply(q4.setFromAxisAngle(Y, (o.yaw || 0) + o.i * 1.7)), s3.set(o.s * k, o.s * (o.on ? 1 : 1.4), o.s * k))); this.p.instanceMatrix.needsUpdate = true; }
  /** Cambia por el modelo fino a los que están a menos de 24 m de la cámara. */
  _cerca() {
    const c = U.uCam.value, S = this.sitio; let ch = false;
    for (const o of this.list) { const d = (o.x - c.x) ** 2 + (o.z - c.z) ** 2; if (o.f >= 0 && d > 28 * 28) { const k = o.f; o.f = -1; S[k] = null; this.f.setMatrixAt(k, HIDE); this._set(o); this.f.instanceMatrix.needsUpdate = ch = true; } else if (o.f < 0 && d < 24 * 24) { const k = S.indexOf(null); if (k < 0) continue; S[k] = o; o.f = k; this.f.tint.setXYZ(k, ...o.col); this.f.tint.needsUpdate = true; this._set(o); ch = true; } }
    if (ch) this.m.instanceMatrix.needsUpdate = true;
  }
  _bit(x, y, z, vx, vy, vz, s) { const P = this.pools[0], i = P.i; P.i = (i + 1) % P.n; P.it[i] = { x, y, z, vx, vy, vz, s, t: 0, a: Math.random() * 6, w: (Math.random() - 0.5) * 14, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize() }; }
  /** Se parte por donde se hizo: la cabeza rueda entera, el pecho se abre en dos y la bola de abajo en tres; ramas, bufanda, chistera y zanahoria salen cada una por su lado. Lo de abajo se lleva el golpe y lo de arriba cae detrás. */
  smash(o, v) {
    o.on = false; this.left--; this._set(o); this.m.instanceMatrix.needsUpdate = true; const R = () => Math.random() - 0.5, s = o.s, sp = Math.hypot(v.x, v.z), ux = sp > 0.1 ? v.x / sp : 0, uz = sp > 0.1 ? v.z / sp : 1, a = o.yaw || 0, S = Math.sin(a), C = Math.cos(a), f = Math.min(1, sp / 16), baja = (x, z) => -Math.max(0, (o.n.x * x + o.n.z * z) / Math.max(0.4, o.n.y)); // el golpe va ladera abajo: lo que sale, también
    for (const P of this.pools) if (P.q) for (const [x0, y0, z0, g] of P.q[2]) {
      const x = (x0 * C + z0 * S) * s, z = (z0 * C - x0 * S) * s, h = y0 / 2, d = P.q[0], leve = d === 'hat' || d === 'carrot' || d === 'brazo' || d === 'bufanda', k = (leve ? 0.5 : 0.58) * (0.8 + 0.4 * Math.random()), l = Math.hypot(x, z) || 1, r = (1 + 2.2 * f) * (0.5 + Math.random()), al = ((x * ux + z * uz) / l) * r * 0.4, la = (x * uz - z * ux) / l, lz = (la < 0 ? -1 : 1) * r * (0.6 + 0.8 * Math.abs(la)), sig = P.i; P.i = (sig + 1) % P.n; let F = P.F.get(s); if (!F) P.F.set(s, (F = forma(P.q[3].map((c) => c.map((e) => e * s)), ...P.q[4].map((e) => e * s), { roza: leve ? 1.7 : 1.25, bota: leve ? 0.25 : 0.05 })));
      v3.set(v.x * k + ux * al + uz * lz + R() * 1.2, (0.5 + 1.1 * h) * (1 + 1.9 * f) * (0.7 + 0.6 * Math.random()) + (leve ? 1.4 : 0) + baja(v.x, v.z) * k * 0.9, v.z * k + uz * al - ux * lz + R() * 1.2); // se abren hacia los lados: delante no estorban la vista
      s3.set(uz, 0, -ux).multiplyScalar((leve ? 3 : 1.5 + 3 * h) * f * (0.4 + Math.random())); s3.x += R() * 4; s3.y += R() * 5; s3.z += R() * 4;
      q4.setFromAxisAngle(Y, a + g); if (d === 'carrot') q4.multiply(q5.setFromAxisAngle(X, 1.57)); P.it[sig] = { S: new Suelto(F, m4v.set(o.x + x, o.y - 0.08 + y0 * s, o.z + z), q4, v3, s3), s, leve, t: 0 }; P.m.tint.setXYZ(sig, ...o.col); P.m.tint.needsUpdate = true;
    }
    for (let i = 0; i < 9; i++) this._bit(o.x + R() * 0.6, o.y + (0.3 + Math.random() * 1.6) * s, o.z + R() * 0.6, v.x * (0.5 + Math.random() * 0.6) + R() * 6, 1.5 + Math.random() * 4 + baja(v.x, v.z) * 0.7, v.z * (0.5 + Math.random() * 0.6) + R() * 6, (0.05 + 0.15 * Math.random() ** 2) * s);
    s3.set(1, 1, 1); this.fx.burst(o.x, o.y + 0.7, o.z, v.x, v.z, 1.1, 1, 0.8);
  }
  /** Devuelve los que toca el deportista en este paso. */
  touch(r, rad = 1.0) {
    const h = this.fell; this.fell = [];
    for (const o of this.list) if (o.on) { const dx = o.x - r.p.x, dz = o.z - r.p.z; if (dx * dx + dz * dz < (rad + 0.5 * o.s) ** 2 && r.p.y - o.y < 2.4 * o.s && r.p.y - o.y > -1.5) { this.smash(o, r.v); h.push(o); this._domino(o, r.v); } }
    return h;
  }
  /** El que revienta se lleva por delante a los que tiene pegados: bolos y muros caen en cadena. */
  _domino(o, v) { for (const b of this.list) if (b.on && !b.due) { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz); if (d < 2.7 && dx * v.x + dz * v.z > -0.25 * d * Math.hypot(v.x, v.z)) { b.due = 0.05 + d * 0.035; b.dv = { x: v.x * 0.72 + (dx / d) * 5, z: v.z * 0.72 + (dz / d) * 5 }; } } }
  reset() { this.fell = []; this.list.forEach((o) => (o.due = 0)); this.left = this.list.length; for (const o of this.list) { o.on = true; this._set(o); } this.m.instanceMatrix.needsUpdate = true; for (const P of this.pools) { P.it.forEach((b, i) => b && P.m.setMatrixAt(i, HIDE)); P.it.fill(null); P.m.instanceMatrix.needsUpdate = true; } }
  update(dt) {
    this._cerca(); for (const o of this.list) if (o.due) { o.due -= dt; if (o.due <= 0) { o.due = 0; if (o.on) { this.smash(o, o.dv); this.fell.push(o); if (Math.hypot(o.dv.x, o.dv.z) > 4) this._domino(o, o.dv); } } }
    const hf = this.W.hf, h = (x, z) => hf.at(x, z);
    for (const P of this.pools) {
      let ch = false, hay = false;
      for (let i = 0; i < P.n; i++) {
        const b = P.it[i]; if (!b) continue; hay = true; b.t += dt; const fin = b.S ? 16 : 7; if (b.t > fin) { P.it[i] = null; P.m.setMatrixAt(i, HIDE); ch = true; continue; } const baja = Math.max(0, b.t - fin + 1.5) * 0.4;
        if (b.S) {
          const S = b.S, p = S.p, quieto = S.quieto > 0.5; if (quieto && !baja) continue; const pol = 1 - hf.mask(p.x, p.z, 1); S.step(dt, h, 0.5 + 0.35 * pol, 0.05 * pol); ch = true;
          if (S.golpe > 1.6 && dt > 1e-4) { const w = 0.34 * b.s, vh = Math.hypot(S.v.x, S.v.z) || 1; this.fx.tr.stamp(p.x, p.z, S.v.x / vh, S.v.z / vh, w * 1.5, w, (b.leve ? 0.015 : 0.05) * (0.5 + pol), 0.02 * (0.3 + pol), 1, HUELLA.GOLPE); if (!b.leve && S.golpe > 4.6 && P.q[0] !== 'cabeza' && Math.random() < 0.5) { P.it[i] = null; P.m.setMatrixAt(i, HIDE); for (let j = 0; j < 4; j++) this._bit(p.x, p.y, p.z, S.v.x * 0.7 + (Math.random() - 0.5) * 4, 1 + Math.random() * 2.4, S.v.z * 0.7 + (Math.random() - 0.5) * 4, (0.09 + 0.12 * Math.random()) * b.s); this.fx.burst(p.x, p.y, p.z, S.v.x * 0.5, S.v.z * 0.5, 0.22, 1, 0.4); continue; } } // el gajo que cae fuerte se deshace en terrones
          P.m.setMatrixAt(i, m4.compose(v3.set(p.x, p.y - baja, p.z), S.q, s3.setScalar(b.s))); continue;
        }
        b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; const y = hf.at(b.x, b.z) + b.s * 0.5; ch = true;
        if (b.y < y) { b.y = y; if (b.vy < 0) b.vy *= -0.32; const k = Math.exp(-2.4 * dt); b.vx *= k; b.vz *= k; b.w *= k; }
        P.m.setMatrixAt(i, m4.compose(v3.set(b.x, b.y - baja, b.z), q4.setFromAxisAngle(b.ax, b.a), s3.setScalar(b.s)));
      }
      P.m.visible = hay; if (ch) P.m.instanceMatrix.needsUpdate = true;
    }
    s3.set(1, 1, 1);
  }
  dispose() { this.group.removeFromParent(); this.g.dispose(); this.gf.dispose(); this.gp.dispose(); this.pools.forEach((P) => P.g.dispose()); }
}
