// Posprocesado: HDR con MSAA, desenfoque de fondo en las fotos, resplandor, rayos de sol, desenfoque por velocidad y etalonaje.
import { THREE, U, DEF, mat } from './shared.js';
import { Oclusion, LEE_AO } from './ao.js';
import { Lente, LENTE_GLSL } from './lente.js';
import { clamp } from '../core/util.js';

// Con cuánta fuerza se nota la oclusión: en lo que ya está a la sombra, entera; en la nieve al sol casi nada, que su luz viene de un solo lado y además rebota.
const CUBRE = LEE_AO + /* glsl */ `
  vec3 cubre(vec3 s, float a){
    float l = max(s.r, max(s.g, s.b)) * uExposure, v = mix(1.0, a, 1.0 - 0.82 * smoothstep(mix(0.10, 0.22, 1.0 - uNight), mix(0.42, 0.85, 1.0 - uNight), l));
    return s * pow(vec3(v), mix(vec3(1.42, 1.30, 1.14), vec3(1.5), uNight));
  }
`;

// Revelado: de la luz de la escena (HDR) al color de pantalla, todavía sin pasar a sRGB. revela(luz, sitio en pantalla).
export const REVELA = /* glsl */ `
  uniform sampler2D uZona; uniform vec4 uLoc, uP, uTint; uniform vec3 uBal;
  // Revelado por zonas, como hace el ojo: lo que está mucho más claro que la escena se baja y lo muy oscuro se abre un poco, zona a zona, para que el relieve de cada una se siga viendo. Lo propio de cada píxel pone el límite y así no salen halos.
  vec3 zonas(vec3 s, vec2 uv){
    vec4 Z = 0.25 * (texture(uZona, uv + uLoc.zw) + texture(uZona, uv - uLoc.zw) + texture(uZona, uv + uLoc.zw * vec2(1.0, -1.0)) + texture(uZona, uv + uLoc.zw * vec2(-1.0, 1.0)));
    float m = log2(max(max(s.r, max(s.g, s.b)) * uExposure, 0.01)); vec3 q = clamp((m + vec3(2.8, 0.4, -0.5)) / vec3(2.4, 0.9, 0.9), 0.0, 1.0);
    float z = mix(mix(mix(Z.x, Z.y, q.x), Z.z, q.y), Z.w, q.z), b = m + clamp(z - m, -0.35, 0.9), a = max(b + mix(0.42, 0.95, uNight), 0.0), o = max(-2.1 - b, 0.0); // de noche lo alumbrado se queda a media altura: lo más claro son las lámparas
    s *= exp2(o * o / (o + 0.4) * uLoc.y * (1.0 - uNight) - a * a / (a + 0.25) * uLoc.x);
    return mix(s, vec3(max(s.r, max(s.g, s.b)) * 1.5), 0.94 * smoothstep(2.0, 3.2, m) * (1.0 - uNight)); // de día, el sol y sus reflejos queman: blancos y lo más claro que hay, no una moneda amarilla más apagada que el cielo de alrededor
  }
  vec3 revela(vec3 s, vec2 uv){
    vec2 c = uv - 0.5; s = tonemap(zonas(s, uv) * uBal * (1.0 - dot(c, c) * (uP.z - 0.2)));
    // Contraste: el eje está en la nieve a la sombra. Lo que toca el sol se aclara sin llegar al blanco liso y lo hondo se hunde; más por luz que por color, para que la ropa no cambie de tono.
    const vec3 LU = vec3(0.25, 0.62, 0.13); vec2 K = mix(vec2(2.6, 0.22), vec2(1.7, 0.12), uNight); float l = dot(s, LU), g = l * (1.0 + K.x * (1.0 - l) * (1.0 - l) * max(l - K.y, -0.09));
    s = mix(s * (1.0 + K.x * (1.0 - s) * (1.0 - s) * max(s - K.y, -0.09)), s * (g / max(l, 1e-4)), 0.6);
    s = mix(vec3(g), s, uTint.w * mix(1.12 - 0.08 * smoothstep(0.08, 0.40, g), 0.92, uNight)) * uTint.rgb; // color en las sombras; con poca luz el ojo ve menos color
    s *= 1.0 + smoothstep(0.35, 0.85, g) * vec3(0.014, 0.0, -0.035) * (1.0 - uNight);
    s += (1.0 - smoothstep(0.0, 0.5, g)) * vec3(-0.004, 0.0, 0.010) * (1.0 - 0.75 * uNight); // de noche los negros son negros
    return s;
  }
`;

const VS = 'out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Pase final: mide una sola vez (por vértice) cuánto sol asoma, para el destello de la lente.
const VSF = `out vec2 vUv; flat out float vFl; uniform sampler2D uSrc; uniform vec3 uSun; uniform vec2 uPx;
  void main(){
    vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); vFl = 0.0; vec2 e = min(uSun.xy, 1.0 - uSun.xy);
    if (uSun.z > 0.001 && min(e.x, e.y) > 0.0) {
      for (int i = 0; i < 9; i++) { vec3 q = textureLod(uSrc, uSun.xy + vec2(float(i % 3 - 1) * uPx.x / uPx.y, float(i / 3 - 1)) * 0.0035, 0.0).rgb; vFl += smoothstep(5.0, 16.0, max(q.r, max(q.g, q.b)) * uExposure) / 9.0; }
      vFl *= smoothstep(0.0, 0.05, min(e.x, e.y));
    }
  }`;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.samples = 4;
    this.enabled = true;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g, null);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const M = this.M = (fs, uniforms, extra = {}) => mat({ vs: VS, fs: 'in vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, defines: { TONEMAP_INLINE: 0 }, ...extra });
    this.uSrc = { value: null }; this.uPx = { value: new THREE.Vector2() };
    this.uP = { value: new THREE.Vector4(0, 0, 0, 0) }; // desenfoque radial, aberración, viñeta, destello blanco
    this.uSun = { value: new THREE.Vector3(0.5, 0.5, 0) };
    this.uBloom = { value: null }; this.uRays = { value: null };
    this.uTint = { value: new THREE.Vector4(1, 1, 1, 1) }; // rgb + saturación
    this.uFrost = { value: 0 }; this.lente = new Lente(renderer); // lo que se pega al cristal
    this.uZona = { value: null }; this.uLoc = { value: new THREE.Vector4(1.0, 0.22, 0, 0) }; // cuánto se bajan las luces y se abren las sombras, y tamaño de la mancha
    // Desenfoque de lente (solo en fotos y vestuario): fuerza y distancia de enfoque. Mientras está a cero no se guarda la profundidad.
    this.ocl = new Oclusion(); this.uOcl = { value: null }; this.uOclK = { value: 1 };
    this.dof = 0; this.focus = 5; this.uDepth = this.ocl.uDepth; this.uLen = this.ocl.uLen; this.uDof = { value: new THREE.Vector3() };
    const ZV = `uniform highp sampler2D uDepth; uniform vec2 uLen; // cerca y lejos
      float zv(vec2 uv){ return uLen.x * uLen.y / (uLen.y - textureLod(uDepth, uv, 0.0).r * (uLen.y - uLen.x)); }\n`;
    // Desenfoque de lente en espiral: lo enfocado no se mancha con lo de detrás y los brillos se abren en discos.
    this.lens = M(`
      #if HQ
      ` + CUBRE + `
        float zv(vec2 uv){ return uLen.x * uLen.y / (uLen.y - textureLod(uDepth, uv, 0.0).r * (uLen.y - uLen.x)); }
        #define TOMA(q) min(cubre(textureLod(uSrc, q, 0.0).rgb, textureLod(uOcl, q, 0.0).r), vec3(24.0))
        #define CENTRO min(cubre(textureLod(uSrc, vUv, 0.0).rgb, oclusion(vUv)), vec3(24.0))
      #else
      ` + ZV + `
        #define TOMA(q) min(textureLod(uSrc, q, 0.0).rgb, vec3(24.0))
        #define CENTRO TOMA(vUv)
      #endif
      #if HQ
        #define TOMAS 90
      #else
        #define TOMAS 48
      #endif
      uniform sampler2D uSrc; uniform vec2 uPx; uniform vec3 uDof; // distancia de enfoque, fuerza y radio máximo en píxeles
      float coc(float z){ return min(abs(1.0 / uDof.x - 1.0 / z) * uDof.x * uDof.y, uDof.z); }
      void main(){
        float z = zv(vUv), c = coc(z), tot = 1.0, r = 1.0, an = hash12(gl_FragCoord.xy) * 0.8; vec3 s = CENTRO;
        for (int i = 0; i < TOMAS; i++) {
          if (r > uDof.z) break; an += 2.3999632; vec2 q = vUv + vec2(cos(an), sin(an)) * uPx * r; float zq = zv(q), cq = coc(zq); if (zq > z) cq = min(cq, c * 2.0);
          float m = smoothstep(r - 0.75, r + 0.75, cq); s += mix(s / tot, TOMA(q), m); tot += 1.0; r += uDof.z / float(TOMAS) * uDof.z / r * 0.56;
        }
        outColor = vec4(s / tot, 1.0);
      }`, { uSrc: this.uSrc, uPx: this.uPx, uDepth: this.uDepth, uLen: this.uLen, uDof: this.uDof, uOcl: this.uOcl });
    this.down = M(`uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFirst;
      void main(){
        vec3 a = texture(uSrc, vUv + uPx * vec2(-1., -1.)).rgb, b = texture(uSrc, vUv + uPx * vec2(1., -1.)).rgb;
        vec3 c = texture(uSrc, vUv + uPx * vec2(-1., 1.)).rgb, d = texture(uSrc, vUv + uPx * vec2(1., 1.)).rgb, e = texture(uSrc, vUv).rgb;
        if (uFirst > 0.5) {
          a = min(a, vec3(30.)); b = min(b, vec3(30.)); c = min(c, vec3(30.)); d = min(d, vec3(30.)); e = min(e, vec3(30.));
          float pe = mix(1.0, 0.25, uNight), wa = 1. / (1. + pe * max(a.r, max(a.g, a.b))), wb = 1. / (1. + pe * max(b.r, max(b.g, b.b))), wc = 1. / (1. + pe * max(c.r, max(c.g, c.b))), wd = 1. / (1. + pe * max(d.r, max(d.g, d.b))), we = 1. / (1. + pe * max(e.r, max(e.g, e.b))); // un farol lejano ocupa un punto: de noche no se le quita peso
          vec3 s = (a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we);
          float l = max(s.r, max(s.g, s.b)) * uExposure;
          s *= smoothstep(mix(1.3, 0.9, uNight), mix(4.0, 3.2, uNight), l);
          outColor = vec4(s, log2(max(l, 0.01))); // en el alfa viaja cuánta luz hay en cada zona, en pasos de diafragma
        } else outColor = (texture(uSrc, vUv + uPx * vec2(-1., -1.)) + texture(uSrc, vUv + uPx * vec2(1., -1.)) + texture(uSrc, vUv + uPx * vec2(-1., 1.)) + texture(uSrc, vUv + uPx) + texture(uSrc, vUv)) * 0.2;
      }`, { uSrc: this.uSrc, uPx: this.uPx, uFirst: { value: 0 } });
    this.up = M(`uniform sampler2D uSrc; uniform vec2 uPx;
      void main(){
        vec3 s = texture(uSrc, vUv).rgb * 4.0;
        s += (texture(uSrc, vUv + uPx * vec2(1, 0)).rgb + texture(uSrc, vUv - uPx * vec2(1, 0)).rgb + texture(uSrc, vUv + uPx * vec2(0, 1)).rgb + texture(uSrc, vUv - uPx * vec2(0, 1)).rgb) * 2.0;
        s += texture(uSrc, vUv + uPx).rgb + texture(uSrc, vUv - uPx).rgb + texture(uSrc, vUv + uPx * vec2(1, -1)).rgb + texture(uSrc, vUv + uPx * vec2(-1, 1)).rgb;
        outColor = vec4(s / 16.0 * 0.85, 0.0);
      }`, { uSrc: this.uSrc, uPx: this.uPx }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.rays = M(`uniform sampler2D uSrc; uniform vec3 uSun;
      void main(){
        vec2 d = (uSun.xy - vUv) * 0.9 / 26.0; vec2 p = vUv; vec3 s = vec3(0.0); float w = 1.0;
        p += d * 0.5 * hash12(gl_FragCoord.xy);
        for (int i = 0; i < 26; i++) { s += texture(uSrc, p).rgb * w; w *= 0.95; p += d; }
        outColor = vec4(s / 15.0, 1.0);
      }`, { uSrc: this.uSrc, uSun: this.uSun });
    // Luz de cada zona, medida aparte para cuatro niveles (sombra, medios, claros y muy claros) solo con lo que se parece a cada uno: así algo oscuro no aclara la nieve que tiene al lado.
    this.zona = M(`uniform sampler2D uSrc; uniform vec2 uPx;
      void main(){
        const vec4 L = vec4(-2.8, -0.4, 0.5, 1.4), K = vec4(0.35, 1.0, 1.0, 1.0); vec4 S = L * 0.1, W = vec4(0.1);
        for (int j = -2; j < 3; j++) for (int i = -2; i < 3; i++) { vec2 p = vec2(i, j); float v = textureLod(uSrc, vUv + p * uPx * 2.0, 0.0).a; vec4 d = v - L, w = exp(-d * d * K - dot(p, p) * 0.2); S += w * v; W += w; }
        outColor = S / W;
      }`, { uSrc: this.uSrc, uPx: this.uPx });
    this.final = M(`flat in float vFl; uniform sampler2D uSrc, uBloom, uRays; uniform vec3 uSun; uniform vec2 uPx; uniform float uFrost, uOclK;
      #if HQ
      ` + CUBRE + `
      #endif
      ` + REVELA + LENTE_GLSL + `
      vec3 ghost(vec2 p, float r, vec3 c){ float e = length(p); return c * smoothstep(r, r * 0.88, e) * (0.35 + 0.65 * smoothstep(r * 0.45, r, e)); }
      // Lo que se ve en un punto: nitidez adaptada al contraste (no crea halos en bordes fuertes) y los bordes en escalera alisados, también con cuatro muestras: ramas, vallas y bosque lejano dejan de chispear al moverse.
      float lu(vec3 q){ float l = dot(q, vec3(0.30, 0.59, 0.11)) * uExposure; return sqrt(l / (1.0 + l)); }
      vec3 baja(vec3 q){ return q / (1.0 + max(q.r, max(q.g, q.b)) * uExposure); }
      vec3 sube(vec3 q){ return q / max(1.0 - max(q.r, max(q.g, q.b)) * uExposure, 1e-3); }
      vec3 mira(vec2 uv){
        vec2 e = uPx, f = vec2(e.y * uPx.x / uPx.y, -e.x * uPx.y / uPx.x);
        vec4 S = texture(uSrc, uv), N1 = texture(uSrc, uv + e), N2 = texture(uSrc, uv - e), N3 = texture(uSrc, uv + f), N4 = texture(uSrc, uv - f); vec3 s = S.rgb, n1 = N1.rgb, n2 = N2.rgb, n3 = N3.rgb, n4 = N4.rgb;
        float m = lu(s), a = lu(n2), b = lu(n3), c = lu(n4), d = lu(n1), mi = min(m, min(min(a, b), min(c, d))), ma = max(m, max(max(a, b), max(c, d)));
        if (ma - mi > max(0.04, ma * 0.11) && min(S.a, min(min(N1.a, N2.a), min(N3.a, N4.a))) < 1.5) { // hay borde (en el cielo limpio de noche no se toca: son estrellas): se promedia a lo largo de él
          vec2 q = vec2((a + b) - (c + d), (b + d) - (a + c)); q = clamp(q / (min(abs(q.x), abs(q.y)) + max((a + b + c + d) * 0.03125, 0.0078)), -8.0, 8.0) * uPx;
          vec3 A = 0.5 * (baja(texture(uSrc, uv - q / 6.0).rgb) + baja(texture(uSrc, uv + q / 6.0).rgb)), B = 0.5 * A + 0.25 * (baja(texture(uSrc, uv - q * 0.5).rgb) + baja(texture(uSrc, uv + q * 0.5).rgb));
          vec3 C = sube(B); float l = lu(C); return l < mi || l > ma ? sube(A) : C;
        }
        vec3 mn = min(s, min(min(n1, n2), min(n3, n4))), mx = max(s, max(max(n1, n2), max(n3, n4)));
        vec3 w = sqrt(clamp(min(mn, 2.0 / uExposure - mx) / max(mx, 1e-4), 0.0, 1.0)) * mix(-0.10, -0.035, smoothstep(0.004, 0.030, uP.x)); // corriendo, menos: el ojo ya no lee el detalle y lo fino chispearía
        return max((s + (n1 + n2 + n3 + n4) * w) / (1.0 + 4.0 * w), 0.0);
      }
      void main(){
        vec4 pe = pegado(); vec2 u0 = vUv + pe.xy, c = u0 - 0.5; float r = dot(c, c), k = uP.x > 0.002 ? uP.x * smoothstep(0.02, 0.45, r) : 0.0, kp = k * length(c / uPx); // píxeles que se arrastra
        vec3 s;
        if (kp > 1.0) {
          // Desenfoque radial con dispersión de color suave: solo hacia los bordes y solo con velocidad.
          s = vec3(0.0); vec3 W = vec3(0.0); float j = hash12(gl_FragCoord.xy + fract(uTime) * 61.0);
          for (int i = 0; i < 9; i++) { float t = (float(i) + j) / 9.0; vec3 w = mix(vec3(1.0), clamp(vec3(1.6 - 2.4 * t, 1.4 - 2.2 * abs(t - 0.5), 2.4 * t - 0.8), 0.0, 1.0), min(1.0, uP.y * 60.0)); s += texture(uSrc, 0.5 + c * (1.0 - k * t)).rgb * w; W += w; }
          s /= W; if (kp < 4.0) s = mix(mira(u0), s, smoothstep(1.0, 4.0, kp));
        } else s = mira(u0);
      #if HQ
        if (uOclK > 0.0) s = cubre(s, oclusion(u0));
      #endif
        vec3 bl = texture(uBloom, vUv).rgb; s += bl * mix(0.17, 0.27, uNight);
        s += texture(uRays, vUv).rgb * uSun.z;
        if (vFl > 0.01) { // estrella del diafragma y reflejos entre lentes
          vec2 as = vec2(uPx.y / uPx.x, 1.0), q = (vUv - uSun.xy) * as, ax = (0.5 - uSun.xy) * as, p = c * as; float d = length(q), an = atan(q.y, q.x);
          float st = pow(abs(cos(an * 3.0 + 0.42)), 110.0) * exp(-d * 6.2) + pow(abs(cos(an * 4.0 + 1.15)), 170.0) * exp(-d * 9.5) * 0.7;
          vec3 f = vec3(1.0, 0.87, 0.68) * (st * 0.45 * smoothstep(0.0, 0.03, d) + exp(-d * 6.0) * 0.10);
          f += ghost(p + ax * 0.42, 0.020, vec3(0.050, 0.030, 0.012)) + ghost(p - ax * 0.22, 0.034, vec3(0.030, 0.026, 0.012)) + ghost(p - ax * 0.62, 0.075, vec3(0.008, 0.022, 0.018)) + ghost(p - ax * 1.18, 0.150, vec3(0.008, 0.014, 0.026));
          s += f * vFl / uExposure;
        }
        if (uVid.x + uVid.y + uVid.z > 0.0) s = cristal(s, pe, bl);
        s = marco(revela(s, vUv));
        if (uFrost > 0.0) {
          float n = texture(uNoiseT, vUv * vec2(1.7, 1.0)).g * 0.6 + texture(uRockT, vUv * vec2(1.4, 0.8)).a * 0.5;
          float f = smoothstep(0.62, 1.0, r * 2.6 * uFrost + n * 0.42) * uFrost;
          s = mix(s, vec3(0.86, 0.93, 1.0), f * 0.8);
        }
        s = mix(s, vec3(1.0), uP.w);
        s = toSRGB(clamp(s, 0.0, 1.0));
        s += (hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5) / 140.0;
        outColor = vec4(s, 1.0);
      }`, { uSrc: this.uSrc, uBloom: this.uBloom, uRays: this.uRays, uP: this.uP, uSun: this.uSun, uPx: this.uPx, uTint: this.uTint, uFrost: this.uFrost, uZona: this.uZona, uLoc: this.uLoc, uDepth: this.uDepth, uLen: this.uLen, uOcl: this.uOcl, uOclK: this.uOclK, uLente: this.lente.tex, uVid: this.lente.k }, { vs: VSF });
    this.w = this.h = 0;
  }
  resize(w, h) {
    const lente = this.dof > 0, deep = lente || DEF.HQ > 0;
    if (w === this.w && h === this.h && this.rt && this.rt.samples === this.samples && deep === this.deep && lente === !!this.lensRT) return;
    this.w = w; this.h = h; this.deep = deep;
    if (this.rt) this.dispose();
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: this.samples, resolveDepthBuffer: deep, ...(deep ? { depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) } : {}) });
    this.lensRT = lente ? new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: false }) : null;
    this.chain = [];
    let a = w >> 1, b = h >> 1;
    for (let i = 0; i < 6 && a > 8 && b > 8; i++) { this.chain.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); a >>= 1; b >>= 1; }
    this.rayRT = new THREE.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), { ...o, depthBuffer: false });
    const n = this.chain.length, i = this.chain.findIndex((q) => q.height < 48), z = this.chain[i < 0 ? n - 1 : i]; this.fina = this.chain[Math.max((i < 0 ? n - 1 : i) - 2, 0)]; this.zonaRT = new THREE.WebGLRenderTarget(z.width, z.height, { ...o, depthBuffer: false });
  }
  dispose() { this.ocl.dispose(); if (this.rt?.depthTexture) this.rt.depthTexture.dispose(); [this.rt, this.rayRT, this.lensRT, this.zonaRT, ...this.chain].forEach((r) => r && r.dispose()); this.rt = this.lensRT = null; }
  /** Pintada la escena, su profundidad ya no hace falta: decirlo evita que la tarjeta de un móvil la copie a la memoria. */
  olvida() { if (this.rt.samples || this.rt.depthTexture) return; const gl = this.renderer.getContext(); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); }
  _draw(m, target) {
    this.quad.material = m;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }
  render(cam) {
    const c = this.chain;
    let src = this.rt; this.uOclK.value = 0;
    if (DEF.HQ > 0 && cam) { this.ocl.resize(this.w, this.h); this.ocl.render((m, t) => this._draw(m, t), this.rt, cam); this.uOcl.value = this.ocl.b.texture; this.uOclK.value = this.lensRT ? 0 : 1; }
    if (this.lensRT && cam) {
      this.uDepth.value = this.rt.depthTexture; this.uLen.value.set(cam.near, cam.far); this.uSrc.value = this.rt.texture; this.uPx.value.set(1 / this.w, 1 / this.h);
      const k = this.dof * this.h * 0.016; this.uDof.value.set(this.focus, k, clamp(k, 2, this.h * 0.014)); this.lens.uniformsNeedUpdate = true; this._draw(this.lens, this.lensRT); src = this.lensRT;
    }
    const full = src;
    for (let i = 0; i < c.length; i++) {
      this.uSrc.value = src.texture;
      this.uPx.value.set(1 / src.width, 1 / src.height);
      this.down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      this.down.uniformsNeedUpdate = true;
      this._draw(this.down, c[i]);
      src = c[i];
    }
    this.uSrc.value = this.fina.texture; this.uPx.value.set(1 / this.fina.width, 1 / this.fina.height); this.zona.uniformsNeedUpdate = true; this._draw(this.zona, this.zonaRT);
    const auto = this.renderer.autoClear;
    if (this.uSun.value.z > 0.001) { this.uSrc.value = c[Math.min(1, c.length - 1)].texture; this._draw(this.rays, this.rayRT); }
    this.renderer.autoClear = false;
    for (let i = c.length - 1; i > 0; i--) {
      this.uSrc.value = c[i].texture;
      this.uPx.value.set(1 / c[i].width, 1 / c[i].height);
      this.up.uniformsNeedUpdate = true;
      this._draw(this.up, c[i - 1]);
    }
    this.renderer.autoClear = auto;
    this.lente.render(this.w, this.h); this.uSrc.value = full.texture;
    this.uBloom.value = c[0].texture; const z = this.zonaRT; this.uZona.value = z.texture; this.uLoc.value.z = 0.75 / z.width; this.uLoc.value.w = 0.75 / z.height;
    this.uRays.value = this.rayRT.texture;
    this.uPx.value.set(1 / this.w, 1 / this.h);
    this.final.uniformsNeedUpdate = true;
    this._draw(this.final, null);
  }
}
void U;
