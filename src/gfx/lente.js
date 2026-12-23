// Lo que se pega al cristal por el que se mira: copos y pegotes de nieve que se derriten, gotas que el viento de la marcha arrastra y el vaho de la respiración.
// Se pinta en un mapa pequeño (rojo y verde: cuánto se desvía la imagen; azul: nieve; alfa: brillo) que el último pase de la imagen lee una sola vez. Con el cristal limpio no se dibuja nada.
import { THREE, U, DEF, mat } from './shared.js';
import { damp, lerp, smooth } from '../core/util.js';

const MAX = 34, R = Math.random, COLOR = new THREE.Color();

export class Lente {
  constructor(renderer) {
    this.R = renderer; this.on = 1; this.g = []; this.k = { value: new THREE.Vector4(0, 0, 0, 0) }; this.tex = { value: null }; this.asp = 2; this.res = 0; this.pol = 0; this.t = 0; this.vaho = 0; this.exh = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); for (const q of [this.a, this.b]) q.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.instanceCount = 0;
    this.uAs = { value: 2 };
    this.m = new THREE.Mesh(g, mat({
      uniforms: { uAs: this.uAs }, defines: { TONEMAP_INLINE: 0 }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vs: /* glsl */ `in vec4 aA, aB; uniform float uAs; out vec2 vQ; flat out vec4 vB; flat out float vR;
      void main(){
        // aA: sitio en pantalla, radio (en altos de pantalla) y ángulo hacia donde resbala; aB: cuánta nieve le queda, fuerza, alargamiento y semilla
        float c = cos(aA.w), s = sin(aA.w); vec2 q = position.xy * 1.25; vQ = q; vB = aB; vR = aA.z; q *= aA.z * vec2(1.0, 1.0 + aB.z); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        gl_Position = vec4((aA.xy + q / vec2(uAs, 1.0)) * 2.0 - 1.0, 0.0, 1.0);
      }`,
      fs: /* glsl */ `in vec2 vQ; flat in vec4 vB; flat in float vR; uniform float uAs;
      void main(){
        vec2 q = vQ; float r0 = length(q); if (r0 > 1.25) discard; float z = vB.w * 6.283, an = atan(q.y, q.x);
        vec4 n = textureLod(uNoiseT, q * (0.055 + 0.03 * vB.w) + vB.w * 7.0, 0.0), g = textureLod(uNoiseT, q * 0.21 + vB.w * 3.0, 0.0);
        // Nieve: un pegote roto y desenfocado, con huecos; al derretirse encoge por los bordes.
        float ro = r0 * (1.0 + 0.9 * (n.r - 0.5) + 0.5 * (g.g - 0.5) + 0.10 * sin(an * 3.0 + z)), ta = mix(0.45, 0.98, vB.x), nieve = smoothstep(ta, ta - 0.46, ro) * smoothstep(0.0, 0.4, vB.x) * (0.62 + 0.62 * g.r);
        // Gota: contorno de agua, no de canica. Por dentro se ve la escena del revés, con una sombra fina abajo y un brillo arriba.
        float w = smoothstep(0.95, 0.35, vB.x), r = r0 * (1.0 + 0.16 * sin(an * 2.0 + z) + 0.12 * sin(an * 3.0 - z * 1.7) + 0.5 * (n.g - 0.5)), gota = smoothstep(1.02, 0.52, r) * w; vec2 d = -q * vR * 3.4 * gota * (0.35 + 0.65 * r) / vec2(uAs, 1.0);
        float br = gota * (0.34 * smoothstep(0.42, 0.0, distance(q, vec2(-0.22, 0.42))) - 0.22 * smoothstep(0.45, 1.0, r) * (0.3 + 0.7 * sat(0.6 - q.y)));
        outColor = vec4(d, nieve, br) * vB.y;
      }`,
    }));
    this.m.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.m); this.sc.matrixWorldAutoUpdate = false; this.c = new THREE.Camera();
  }

  /** Pega `n` pegotes. `lado` −1…1: de qué lado vienen; `t`: tamaño; `cen`: 0 solo hacia los bordes, 1 también por el centro. */
  salpica(n, t = 1, lado = 0, cen = 0) {
    if (!this.on) return; const tope = Math.round((DEF.HQ > 1 ? MAX : DEF.HQ ? 24 : 12) * this.on);
    for (let i = 0; i < n; i++) {
      if (this.g.length >= tope) { const k = this.g.findIndex((q) => q.n < 0.3); if (k < 0) return; this.g.splice(k, 1); }
      let a = R() * 6.283; if (lado) a = lerp(a, lado > 0 ? (R() - 0.5) * 2.2 : Math.PI + (R() - 0.5) * 2.2, 0.75 * Math.min(1, Math.abs(lado))); const ro = lerp(0.72, 0.12, cen * R()) + R() * 0.30; // casi todo hacia los bordes: no tapa a quien baja ni la línea
      this.g.push({ x: 0.5 + Math.cos(a) * ro * 0.56, y: 0.5 + Math.sin(a) * ro * 0.58, r: t * lerp(0.012, 0.062, Math.pow(R(), 2.8)), a: R() * 6.283, n: 1, k: 0, e: 0, s: R(), t: 0, dur: 0.35 + R() * 1.1, vx: 0, vy: 0 });
    }
  }
  limpia() { this.g.length = 0; this.vaho = 0; }

  /** `o`: { sp: velocidad, nieva, primera, frio, pol: nieve en suspensión que llega por segundo, lado, esf: esfuerzo } */
  update(dt, o) {
    if (dt <= 0) return; const G = this.g, sp = o.sp; this.t += dt;
    this.pol += dt * (o.pol + o.nieva * (0.5 + sp * 0.10)); while (this.pol > 1) { this.pol -= 1; this.salpica(1, o.nieva > 0.3 && R() < 0.6 ? 0.62 : 0.85, o.lado, 0.5); }
    for (let i = G.length - 1; i >= 0; i--) {
      const q = G[i]; q.t += dt; q.k = Math.min(1, q.k + dt * 14);
      if (q.t > q.dur) q.n = Math.max(0, q.n - dt * (o.frio ? 0.8 : 1.25)); // se derrite
      const w = 1 - q.n, ox = q.x - 0.5, oy = q.y - 0.5, l = Math.hypot(ox, oy) || 1, f = smooth(7, 26, sp) * 0.34 * w; // el viento de la marcha empuja hacia fuera; parado, cae
      q.vx = damp(q.vx, (ox / l) * f + Math.sin(q.t * 7 + q.s * 9) * 0.012 * w, 3, dt); q.vy = damp(q.vy, (oy / l) * f * 0.6 + f * 0.4 - 0.045 * w * (1 - smooth(5, 16, sp)) * (0.5 + q.r * 40), 3, dt); q.x += q.vx * dt / this.asp * 1.6; q.y += q.vy * dt;
      const v = Math.hypot(q.vx, q.vy); if (v > 0.012) q.a = Math.atan2(-q.vx, q.vy); q.e = Math.min(1.6, v * 5.5 * w); q.r *= 1 - dt * (0.10 + 0.22 * w);
      if (q.t > q.dur + 1.1) q.k = Math.min(q.k, Math.max(0, 1 - (q.t - q.dur - 1.1) / 1.5)); if (q.k <= 0 && q.t > 0.2 || q.x < -0.1 || q.x > 1.1 || q.y < -0.12 || q.y > 1.12 || q.r < 0.003) { G[i] = G[G.length - 1]; G.pop(); }
    }
    // Vaho: una nube que nace abajo con cada espiración y se va antes cuanto más deprisa se baja.
    this.vaho = damp(this.vaho, o.primera * o.exh * (1 - 0.75 * smooth(3, 18, sp)), o.exh > 0 ? 4 : 1.1 + sp * 0.12, dt);
    const n = G.length; for (let i = 0; i < n; i++) { const q = G[i]; this.a.setXYZW(i, q.x, q.y, q.r, q.a); this.b.setXYZW(i, q.n, q.k, q.e, q.s); } this.m.geometry.instanceCount = n; if (n) { this.a.needsUpdate = this.b.needsUpdate = true; }
    this.k.value.set(n && this.on ? 1 : 0, this.on ? this.vaho : 0, o.primera, o.frio ? 1 : 0);
  }
  render(w, h) {
    if (this.k.value.x < 0.5) return; const H = Math.max(120, Math.round(h * (DEF.HQ > 1 ? 0.6 : 0.42))), W = Math.round((H * w) / h);
    if (!this.rt || this.rt.width !== W || this.rt.height !== H) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); this.tex.value = this.rt.texture; }
    this.asp = this.uAs.value = w / h; const R = this.R, al = R.getClearAlpha(); R.getClearColor(COLOR); R.setClearColor(0x000000, 0); R.setRenderTarget(this.rt); R.render(this.sc, this.c); R.setClearColor(COLOR, al);
  }
}

/** Lo que añade al último pase: dónde se mira, y la nieve, el vaho y el marco de las gafas encima de la imagen todavía sin revelar. */
export const LENTE_GLSL = /* glsl */ `
uniform sampler2D uLente; uniform vec4 uVid; // hay algo pegado, vaho, gafas y frío
vec4 pegado(){ return uVid.x > 0.5 ? texture(uLente, vUv) : vec4(0.0); }
vec3 cristal(vec3 s, vec4 p, vec3 borrosa){
  float ag = uVid.x > 0.5 ? smoothstep(0.0008, 0.010, length(p.xy)) : 0.0;
  if (ag > 0.0) { // el agua está pegada al cristal, a un dedo del ojo: lo que deja ver se sale de foco
    vec3 b = vec3(0.0); vec2 e = vec2(uPx.x / uPx.y, 1.0) * mix(0.004, 0.011, ag); for (int i = 0; i < 9; i++) { float a = float(i) * 2.4; b += min(texture(uSrc, vUv + p.xy + vec2(cos(a), sin(a)) * e * sqrt((float(i) + 0.5) / 9.0)).rgb, vec3(12.0)); }
    s = mix(s, b / 9.0, 0.92 * smoothstep(0.0, 0.35, ag));
  }
  vec3 luz = ambient(vec3(0.0, 0.8, 0.6), 1.0) * 0.85 + uSunCol * 0.10 + borrosa * 0.35; // la nieve pegada recoge la luz de alrededor
  s = mix(s, luz, sat(p.b) * 0.90) * (1.0 + min(p.a, 0.0)); s += luz * max(p.a, 0.0) * 1.3;
  if (uVid.y > 0.003) { float n = texture(uNoiseT, vUv * vec2(0.9, 0.5) + 0.1).r, f = uVid.y * smoothstep(0.62, 0.05, vUv.y + abs(vUv.x - 0.5) * 0.35 + (n - 0.5) * 0.4); s = mix(s, borrosa * 0.8 + luz * 0.16, f * 0.62); }
  return uVid.z > 0.003 ? s * mix(vec3(1.0), vec3(1.05, 0.99, 0.91), uVid.z) : s; // cristal de las gafas, algo cálido
}
// Gafas de ventisca vistas por dentro, ya sobre la imagen revelada: espuma negra desenfocada en las esquinas, hueco de la nariz abajo y el canto del cristal con su reflejo.
vec3 marco(vec3 s){
  if (uVid.z < 0.003) return s; float as = uPx.y / uPx.x; vec2 c = abs(vUv - 0.5) * 2.0; float e = pow(c.x, 4.2) + pow(c.y, 3.4) + exp(-pow((vUv.x - 0.5) * as / 0.17, 2.0)) * smoothstep(0.17, 0.0, vUv.y) * 1.15;
  float ri = smoothstep(0.84, 1.12, e) * (1.0 - smoothstep(1.12, 1.34, e)); s += (s * vec3(0.02, 0.05, 0.10) + vec3(0.006, 0.009, 0.018) * (1.0 - uNight)) * ri * uVid.z;
  return mix(s, vec3(0.009, 0.010, 0.012) * (1.0 + 0.8 * vUv.y), smoothstep(1.00, 1.50, e) * uVid.z);
}
`;
