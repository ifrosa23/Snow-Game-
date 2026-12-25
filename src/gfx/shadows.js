// Sombras en dos cascadas: una nítida alrededor del jugador y otra amplia para el bosque.
import { THREE, U, mat } from './shared.js';
import { vista } from './vista.js';
import { CUERPOS, CONTACTO_GLSL } from './contacto.js';

// Capa 1: en ambas cascadas; 2: solo en la nítida; 3: solo en la amplia.
export const SHADOW_LAYER = 1, SHADOW_NEAR = 2, SHADOW_FAR = 3;
const ARRIBA = new THREE.Vector3(0, 1, 0), PM = new THREE.Matrix4();

export class Shadows {
  constructor(size = 2048) {
    this.setSize(size);
    this.r = [30, 260];
    this.cam = [0, 1].map((i) => {
      const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1600);
      c.layers.set(SHADOW_LAYER);
      c.layers.enable(i ? SHADOW_FAR : SHADOW_NEAR);
      return c;
    });
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.t = new THREE.Vector3(); this.x = new THREE.Vector3(); this.y = new THREE.Vector3();
    this.frame = 0; this.toca1 = false;
    this.enabled = 2; this.focos = null; // focos.js: lámparas cercanas que también dan sombra
  }
  setSize(size) {
    if (this.rt) this.rt.forEach((r) => { r.depthTexture.dispose(); r.dispose(); });
    this.size = size; this.nueva = true; // recién creadas hay que pintar las dos antes de que nadie las lea
    this.rt = [0, 1].map((i) => {
      const alto = i ? size : size * 1.5, d = new THREE.DepthTexture(size, alto, THREE.UnsignedIntType); // sobre la nítida del sol van, a media escala, las de dos focos
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      return new THREE.WebGLRenderTarget(size, alto, { depthTexture: d, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); // el color no se usa: un canal basta
    });
    U.uSM0.value = this.rt[0].depthTexture; U.uSM1.value = this.rt[1].depthTexture;
    U.uSMp.value.x = 1 / size; U.uSMp.value.z = 2 / 3;
  }
  /** Encara las dos cascadas a lo que se mira; `cerca` es el medio lado de la nítida. Va antes de decidir qué se dibuja. */
  apunta(focus, sun, cerca) {
    this.r[0] = cerca; U.uSMp.value.y = 0.5 / cerca; this.frame++;
    this.x.crossVectors(ARRIBA, sun).normalize(); this.y.crossVectors(sun, this.x);
    for (let i = 0; i < 2; i++) {
      const v = vista.sombra[i]; v.on = false; if (i >= this.enabled) continue;
      if (i === 1 && this.frame % 2 && !this.nueva) { this.toca1 = false; continue; } // la amplia, en fotogramas alternos
      if (i) this.toca1 = true;
      const r = this.r[i], c = this.cam[i], D = 800;
      c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = D * 2; c.updateProjectionMatrix();
      // Encaja el centro en la rejilla de texeles para que las sombras no tiemblen.
      const px = (2 * r) / this.size, fx = focus.dot(this.x), fy = focus.dot(this.y);
      this.t.copy(focus).addScaledVector(this.x, Math.round(fx / px) * px - fx).addScaledVector(this.y, Math.round(fy / px) * px - fy);
      vista.caja(i, this.t, this.x, this.y, r);
      c.position.copy(this.t).addScaledVector(sun, D); c.lookAt(this.t); c.updateMatrixWorld(true);
    }
  }
  _recuadro(x, y, l) { const r = this.rt[0]; r.scissorTest = true; r.viewport.set(x, y, l, l); r.scissor.set(x, y, l, l); return r; }
  render(renderer, scene) {
    const gl = renderer.getContext(), pinta = (c) => { renderer.render(scene, c); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); }; // del mapa solo vale la profundidad
    for (let i = 0; i < this.enabled; i++) {
      if (i) { if (!this.toca1) continue; this.nueva = false; }
      const c = this.cam[i]; renderer.setRenderTarget(i ? this.rt[1] : this._recuadro(0, 0, this.size)); pinta(c);
      (i ? U.uSV1 : U.uSV0).value.multiplyMatrices(this.bias, PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    }
    if (this.focos) this.focos.tiras.forEach((t, k) => { if (!t.q) return; const l = this.size / 2; renderer.setRenderTarget(this._recuadro(k * l, this.size, l)); pinta(this.focos.cam[k]); });
    renderer.setRenderTarget(null);
  }
}

/**
 * Sombra arrojada sobre la nieve. El borde se abre con los metros que separan el suelo de lo que lo tapa: nítido en el contacto, blando lejos.
 * El mapa solo contesta «¿hay algo más cerca del sol que este punto?», así que se parte en dos preguntas: lo pegado al suelo (tapa en su sitio pero ya no un metro más arriba)
 * se mira en el propio píxel, y lo alto (tapa también desde más arriba) se promedia en un disco ancho. Junto a un deportista no hace falta partir nada:
 * los metros por el rayo del sol hasta su eje se saben, y todas las tomas van con ese radio.
 * El suelo no se pinta en los mapas: basta con levantarlo menos de un téxel, lo justo para que unos esquís tumbados sobre él no lo peinen de rayas.
 */
export const SUELO_GLSL = CONTACTO_GLSL + /* glsl */ `
#if SHADOWS > 0
#define METRO (1.0 / 1599.0)
#define SOL(v) texture(uSM0, (v) * vec3(1.0, uSMp.z, 1.0))
#define TOMA(x, y) SOL(vec3(a.xy + vec2(x, y) * p, z + dot(g, vec2(x, y))))
#if SHADOWS > 1
float sombraAmplia(vec3 wp, vec3 n){
  vec3 a = (uSV1 * vec4(wp + n * 0.2, 1.0)).xyz, f = abs(a - 0.5); float q = max(f.x, f.y), p = uSMp.x * 1.25; if (q > 0.499 || a.z > 1.0) return 1.0;
  float s = texture(uSM1, a + vec3(-0.50, -0.43, 0.0) * p) + texture(uSM1, a + vec3(0.43, -0.50, 0.0) * p) + texture(uSM1, a + vec3(0.50, 0.43, 0.0) * p) + texture(uSM1, a + vec3(-0.43, 0.50, 0.0) * p);
  return mix(s * 0.25, 1.0, smoothstep(0.42, 0.499, q));
}
#endif
float sombraSuelo(vec3 wp, vec3 n){
  vec3 a = (uSV0 * vec4(wp + n * (0.75 * uSMp.x / uSMp.y), 1.0)).xyz, e = abs(a - 0.5); float m = max(e.x, e.y), s = 1.0;
  vec2 g = (mat3(uSV0) * n).xy * METRO / (uSMp.y * uSMp.y * max(dot(n, uSunDir), 0.12)); // lo que sube y baja el suelo de un sitio a otro del mapa
  if (m < 0.49 && a.z < 1.0) {
    float r = HQ > 1 ? 3.0 : HQ > 0 ? 2.2 : 1.8, u = METRO; // r = radio en téxeles de lo que está lejos; u = un metro hacia el sol
    vec2 h = uSunDir.xz; float ih = 1.0 / max(dot(h, h), 0.02), k = 0.03 * uSMp.y / uSMp.x;
    for (int i = 0; i < ${CUERPOS}; i++) {
      vec3 q = uBlob[i].xyz - wp; float t = dot(q.xz, h) * ih, y = uSunDir.y * t - q.y; q.xz -= h * t; // t = metros hasta él; y = a qué altura pasa el rayo
      float w = uBlob[i].w * smoothstep(1.9, 1.1, length(q.xz)) * smoothstep(-1.4, -0.7, y) * smoothstep(3.2, 2.2, y);
      r = mix(r, clamp(t * k, 1.0, HQ > 1 ? 6.0 : HQ > 0 ? 4.5 : 3.0), w); u *= 1.0 - w;
    }
    a.z += min(1.4 * uSMp.x * max(abs(g.x), abs(g.y)), 0.16 * METRO - 0.11 * u); // las piezas se pintan algo hondas para no mancharse a sí mismas: sin devolverlo, una tabla a ras de nieve perdería el arranque de su sombra
    float p = r * uSMp.x, z = a.z; g *= p; // cada toma compara con la altura del suelo en su sitio
#if HQ > 1
    vec3 b = vec3(0.25, 0.42, 0.0) * uSMp.x; float c = SOL(a + b), d = SOL(a - b), f = c, j = d; // c, d = luz en su sitio; f, j = luz más arriba
    if (c + d < 1.999) { f = SOL(a + b - vec3(0.0, 0.0, 1.1 * u)); j = SOL(a - b - vec3(0.0, 0.0, 1.9 * u)); }
    z -= 0.7 * u;
    s = (1.0 - 0.5 * (f - c + j - d)) * (0.063 * (f + j) + 0.112 * (TOMA(-0.029, -0.484) + TOMA(0.314, 0.403) + TOMA(-0.418, -0.033) + TOMA(0.409, -0.124) + TOMA(-0.147, 0.484)) + 0.0785 * (TOMA(-0.507, -0.497) + TOMA(0.776, 0.219) + TOMA(-0.661, 0.401) + TOMA(0.484, -0.586)));
#elif HQ > 0
    float c = SOL(a), f = c; if (c < 0.999) f = SOL(vec3(a.xy, a.z - 1.3 * u));
    z -= 0.6 * u;
    s = (1.0 - f + c) * (f + TOMA(-0.504, -0.513) + TOMA(0.331, -0.635) + TOMA(0.708, 0.116) + TOMA(0.107, 0.712) + TOMA(-0.642, 0.321)) / 6.0;
#else
    s = (TOMA(-0.465, -0.429) + TOMA(0.428, -0.467) + TOMA(0.466, 0.427) + TOMA(-0.431, 0.467)) * 0.25;
#endif
#if SHADOWS > 1
    if (m > 0.40) s = mix(s, sombraAmplia(wp, n), (m - 0.40) / 0.09);
#else
    s = mix(s, 1.0, smoothstep(0.34, 0.488, m)); // con un solo mapa la sombra se deshace antes de llegar a su borde
#endif
    return s;
  }
#if SHADOWS > 1
  return sombraAmplia(wp, n);
#endif
  return 1.0;
}
#else
float sombraSuelo(vec3 wp, vec3 n){ return 1.0; }
#endif
`;

let basic = null, skinned = null, copias = null;
const depthFS = 'void main(){ outColor = vec4(1.0); }';
export const depthMaterial = () => (basic ||= mat({
  side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
  vs: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fs: depthFS,
}));
/** Lo mismo para mallas con copias. */
export const depthInst = () => (copias ||= mat({ side: THREE.DoubleSide, colorWrite: false, defines: { SHADOWS: 0 }, vs: 'void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }', fs: depthFS }));
export const depthSkinned = () => (skinned ||= mat({
  side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
  vs: `#include <skinning_pars_vertex>
  void main(){
    #include <skinbase_vertex>
    vec3 transformed = position;
    #include <skinning_vertex>
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  }`, fs: depthFS,
}));

/** Añade un gemelo que solo ven las cámaras de sombra. */
export function castShadow(mesh, material) {
  let t;
  if (mesh.isSkinnedMesh) {
    t = new THREE.SkinnedMesh(mesh.geometry, material || depthSkinned());
    t.bind(mesh.skeleton, mesh.bindMatrix);
    t.bindMode = mesh.bindMode;
  } else t = new THREE.Mesh(mesh.geometry, material || depthMaterial());
  t.frustumCulled = mesh.frustumCulled;
  t.layers.set(SHADOW_LAYER);
  mesh.add(t);
  mesh.userData.shadow = t;
  return mesh;
}
