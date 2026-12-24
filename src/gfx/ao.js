// Oclusión ambiental: lo que está metido en un rincón, bajo un alero o pegado al suelo ve menos cielo y recibe menos luz de alrededor.
// Se mide sobre la profundidad ya dibujada, a media resolución: en cada punto se busca, a un lado y a otro de un corte que cambia de píxel a píxel, cuánto sube lo de alrededor sobre la propia cara,
// y luego se promedian los dieciséis cortes de cada bloque sin mezclar lo de delante con lo de detrás.
import { THREE, mat } from './shared.js';

const VS = 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Profundidad del dibujo → metros desde la cámara. */
const Z = /* glsl */ `uniform highp sampler2D uDepth; uniform vec2 uLen;
  float zm(ivec2 p){ return uLen.x * uLen.y / (uLen.y - texelFetch(uDepth, p, 0).r * (uLen.y - uLen.x)); }
`;
/** r = cielo que se ve; gb = inverso de los metros en 16 bits: sobre un plano cambia por igual de píxel a píxel, por muy tumbado que se vea. */
const CLAVE = /* glsl */ `
  vec2 mete(float i){ float v = clamp(i, 0.0, 1.0) * 255.0, a = floor(v); return vec2(a / 255.0, v - a); }
  float saca(vec4 t){ return t.g + t.b / 255.0; }
`;
export const LEJOS_AO = 120;

export class Oclusion {
  constructor() {
    this.uDepth = { value: null }; this.uLen = { value: new THREE.Vector2(0.3, 3e4) }; this.uPr = { value: new THREE.Vector4() }; this.uTam = { value: new THREE.Vector4() }; this.uAo = { value: null }; this.a = this.b = null;
    const M = (fs, uniforms) => mat({ vs: VS, fs, uniforms, depthTest: false, depthWrite: false, defines: { TONEMAP_INLINE: 0 } });
    this.mide = M(Z + CLAVE + /* glsl */ `
      uniform vec4 uPr, uTam; // uPr: paso de pantalla a metros (escala y corrimiento); uTam: tamaño entero y píxeles por metro a un metro
      #define CORTES (HQ > 1 ? 2 : 1)
      #define PASOS 4
      vec3 en(ivec2 p, float z){ return vec3(((vec2(p) + 0.5) / uTam.xy * 2.0 - 1.0 + uPr.zw) * uPr.xy * z, z); }
      void main(){
        ivec2 h = ivec2(gl_FragCoord.xy), T = ivec2(uTam.xy) - 1, p = min(h * 2, T); float z = zm(p);
        outColor = vec4(1.0, mete(1.0 / z), 1.0); if (z > ${LEJOS_AO.toFixed(1)}) return;
        vec3 P = en(p, z); const ivec2 X = ivec2(1, 0), Y = ivec2(0, 1);
        float l = zm(max(p - X, 0)), r = zm(min(p + X, T)), d = zm(max(p - Y, 0)), u = zm(min(p + Y, T));
        vec3 a = abs(l - z) < abs(r - z) ? P - en(p - X, l) : en(p + X, r) - P, b = abs(d - z) < abs(u - z) ? P - en(p - Y, d) : en(p + Y, u) - P;
        vec3 N = normalize(cross(b, a)); N *= dot(N, P) > 0.0 ? -1.0 : 1.0;
        float R = 1.5 + 0.02 * z, px = clamp(R * uTam.w / z, 3.0, 84.0), ruA = 0.0625 * float((((h.x + h.y) & 3) << 2) + (h.x & 3)), ruD = 0.25 * float((h.y - h.x) & 3) + 0.125, tapa = 0.0; R = min(R, px * z / uTam.w * 1.15);
        for (int i = 0; i < CORTES; i++) {
          float f = 3.14159265 * (ruA + float(i)) / float(CORTES), s0 = 0.0, s1 = 0.0; vec2 o = vec2(cos(f), sin(f)); // s0, s1: seno de lo que levanta sobre la propia cara lo más alto que hay a cada lado
          for (int j = 0; j < PASOS; j++) {
            float t = (float(j) + ruD) / float(PASOS); ivec2 q = ivec2(round(o * (t * t * px + 1.0))), pa = clamp(p + q, ivec2(0), T), pb = clamp(p - q, ivec2(0), T);
            vec3 A = en(pa, zm(pa)) - P, B = en(pb, zm(pb)) - P; float la = length(A) + 1e-4, lb = length(B) + 1e-4;
            s0 = max(s0, (dot(A, N) / la - 0.06) * clamp(2.0 - 2.0 * la / R, 0.0, 1.0)); s1 = max(s1, (dot(B, N) / lb - 0.06) * clamp(2.0 - 2.0 * lb / R, 0.0, 1.0));
          }
          tapa += s0 * s0 + s1 * s1; // un muro que sube un ángulo a tapa sen²(a) de la luz de su lado
        }
        float vis = 1.0 - tapa * 0.68 / float(CORTES);
        float bruma = exp(-(uFog.x * exp(min((uFog.z - uCam.y) * uFog.y, 0.8)) + uFog.w) * z); // lo que tapa la niebla no tiene rincones
        outColor.r = mix(1.0, clamp(vis, 0.0, 1.0), bruma * smoothstep(${LEJOS_AO.toFixed(1)}, ${(LEJOS_AO * 0.55).toFixed(1)}, z));
      }`, { uDepth: this.uDepth, uLen: this.uLen, uPr: this.uPr, uTam: this.uTam });
    this.alisa = M(CLAVE + /* glsl */ `uniform sampler2D uAo;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy), T = textureSize(uAo, 0) - 1; vec4 c = texelFetch(uAo, p, 0); float z = saca(c), s = 0.0, w = 0.0; outColor = c; if (z < ${(1 / LEJOS_AO).toFixed(5)}) return;
        #define L(x, y) saca(texelFetch(uAo, clamp(p + ivec2(x, y), ivec2(0), T), 0))
        float l = z - L(-1, 0), r = L(1, 0) - z, d = z - L(0, -1), u = L(0, 1) - z; vec2 g = vec2(abs(l) < abs(r) ? l : r, abs(d) < abs(u) ? d : u); // cuánto cambia de un píxel al siguiente sobre la misma cara
        for (int j = -2; j < 2; j++) for (int i = -2; i < 2; i++) { vec4 t = texelFetch(uAo, clamp(p + ivec2(i, j), ivec2(0), T), 0); float k = max(0.0, 1.0 - abs(saca(t) - z - g.x * float(i) - g.y * float(j)) / z * 22.0) + 1e-3; s += t.r * k; w += k; }
        outColor.r = s / w;
      }`, { uAo: this.uAo });
  }
  resize(w, h) {
    const a = Math.max(1, (w + 1) >> 1), b = Math.max(1, (h + 1) >> 1); if (this.a && this.a.width === a && this.a.height === b) return; this.dispose();
    [this.a, this.b] = [0, 1].map(() => new THREE.WebGLRenderTarget(a, b, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }));
  }
  dispose() { this.a?.dispose(); this.b?.dispose(); this.a = this.b = null; }
  /** Mide sobre la profundidad de `rt` lo dibujado con `cam` y deja el resultado listo para el revelado. */
  render(pinta, rt, cam) {
    const e = cam.projectionMatrix.elements, w = rt.width, h = rt.height; this.uDepth.value = rt.depthTexture; this.uLen.value.set(cam.near, cam.far); this.uPr.value.set(1 / e[0], 1 / e[5], e[8], e[9]); this.uTam.value.set(w, h, 0, e[5] * h * 0.5);
    this.mide.uniformsNeedUpdate = true; pinta(this.mide, this.a); this.uAo.value = this.a.texture; this.alisa.uniformsNeedUpdate = true; pinta(this.alisa, this.b);
  }
}
/** Lectura a tamaño entero: las cuatro medidas de alrededor, más las que están a la misma distancia que el píxel. */
export const LEE_AO = Z + CLAVE + /* glsl */ `uniform sampler2D uOcl;
  float oclusion(vec2 uv){
    ivec2 T = textureSize(uDepth, 0), H = textureSize(uOcl, 0) - 1, p = clamp(ivec2(uv * vec2(T)), ivec2(0), T - 1); float z = 1.0 / zm(p); if (z < ${(1 / LEJOS_AO).toFixed(5)}) return 1.0;
    vec2 q = vec2(p) * 0.5, f = fract(q); ivec2 b = ivec2(floor(q)); float s = 0.0, w = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) { vec4 t = texelFetch(uOcl, min(b + ivec2(i, j), H), 0); float k = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) + 0.02; k *= max(0.0, 1.0 - abs(saca(t) - z) / z * 14.0) + 1e-3; s += t.r * k; w += k; }
    return s / w;
  }
`;
