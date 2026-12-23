// Luz artificial de la noche. Todas las farolas y focos van horneados en un mapa del suelo; los pocos que quedan junto a quien juega se calculan además uno a uno:
// de dónde viene su rayo, qué sombra deja cada cuerpo y el haz que dibujan en el aire frío.
import { THREE, U, DEF, mat } from './shared.js';
import { SHADOW_LAYER, SHADOW_NEAR } from './shadows.js';
import { LUZ_TOPE, LUZ_MAX, PUEBLO, CALIDA, BLANCA, charco } from './focos_glsl.js';
import { approach, clamp } from '../core/util.js';

const SIZE = 8192, HALF = 4096, NB = 2048, CB = SIZE / NB;

const F = new THREE.Vector3(), H = new THREE.Vector3(), PM = new THREE.Matrix4(), SES = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class Focos {
  constructor(hf) {
    this.hf = hf; this.l = []; this.sitios = Array.from({ length: LUZ_MAX }, () => ({ l: null, w: 0, s: 0 }));
    this.cam = [0, 1].map(() => { const c = new THREE.PerspectiveCamera(60, 1, 0.8, 90); c.layers.set(SHADOW_LAYER); c.layers.enable(SHADOW_NEAR); return c; });
    this.tiras = [0, 1].map(() => ({ q: null, k: 0 })); // qué lámpara pinta sombra en cada recuadro y con cuánta fuerza
  }

  /** x, z: centro del charco de luz; I: fuerza; R: radio. `o`: altura `h` de la lámpara y sitio (hx, hz) si no cuelga encima, su color y si lleva destello (`halo`). */
  pon(x, z, I, R, { h = 4.1, hx = x, hz = z, col = null, foco = false, halo = true } = {}) {
    const g = this.hf.at(hx, hz); this.l.push({ x, z, I, R, iR: 1 / (R * R), hx, hz, y: g + h, g, h, foco, halo, col: col || (Math.hypot(x - PUEBLO[0], z - PUEBLO[1]) < 520 ? CALIDA : BLANCA), s: 0 });
  }

  /** Suma todas en el mapa del suelo. Se guarda la raíz: así los bordes oscuros de cada charco no salen a escalones. */
  hornea() {
    const f = new Float32Array(NB * NB), d = (this.mapa = new Uint8Array(NB * NB));
    for (const l of this.l) {
      const r = l.R * 3, i0 = Math.max(0, Math.floor((l.x - r + HALF) / CB)), i1 = Math.min(NB - 1, Math.ceil((l.x + r + HALF) / CB)), j0 = Math.max(0, Math.floor((l.z - r + HALF) / CB)), j1 = Math.min(NB - 1, Math.ceil((l.z + r + HALF) / CB));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = (i + 0.5) * CB - HALF - l.x, b = (j + 0.5) * CB - HALF - l.z; f[j * NB + i] += l.I * charco((a * a + b * b) * l.iR); }
    }
    for (let k = 0; k < f.length; k++) if (f[k] > 0) d[k] = Math.min(255, Math.round(Math.sqrt(f[k] / LUZ_TOPE) * 255));
    const t = new THREE.DataTexture(d, NB, NB, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uLampT.value = t;
  }
  /** Luz artificial en un punto del suelo. */
  en(x, z) { if (!this.mapa) return 0; const i = clamp(Math.floor((x + HALF) / CB), 0, NB - 1), j = clamp(Math.floor((z + HALF) / CB), 0, NB - 1), v = this.mapa[j * NB + i] / 255; return v * v * LUZ_TOPE; }

  /** Reparte los sitios entre las lámparas que más pintan alrededor de `f` (lo que se mira); `p`: el cuerpo que hará sombra. */
  elige(f, dx, dz, p, dt, corte) {
    const N = DEF.HQ > 1 ? 5 : DEF.HQ ? 4 : 3, on = U.uLuces.value > 0.01, S = this.sitios, fx = f.x + dx * 14, fz = f.z + dz * 14, top = (this.top ||= []); top.length = 0;
    if (on) for (const l of this.l) {
      const d2 = (l.x - fx) ** 2 + (l.z - fz) ** 2; if (d2 > 14400) continue; const r2 = l.R * l.R; l.s = l.I * r2 * (1 / (r2 + d2) + (p ? 1.5 / (r2 + (l.x - p.x) ** 2 + (l.z - p.z) ** 2) : 0)) * (l.en ? 1.18 : 1); // la que le da de lleno a quien juega, antes que las de lejos
      let i = top.length; while (i > 0 && top[i - 1].s < l.s) i--; if (i < N) { top.splice(i, 0, l); if (top.length > N) top.pop(); }
    }
    for (const q of S) { const va = q.l && top.includes(q.l); q.w = corte ? (va ? 1 : 0) : approach(q.w, va ? 1 : 0, dt * 2.2); if (q.l && !va && q.w <= 0) { q.l.en = false; q.l = null; q.s = 0; } }
    for (const l of top) if (!l.en) { const q = S.find((o, i) => i < N && !o.l); if (!q) break; q.l = l; l.en = true; q.w = corte ? 1 : 0.001; q.s = 0; }
    // Las dos que más luz le dan a quien juega le ponen sombra.
    const T = this.tiras; let a = null, b = null, ea = 0.02, eb = 0.02;
    if (p) for (const q of S) { if (!q.l || q.w < 0.4 || q.l.R < 4.5) continue; let e = q.l.I * charco(((q.l.x - p.x) ** 2 + (q.l.z - p.z) ** 2) * q.l.iR) * (T.some((t) => t.q === q) ? 1.2 : 1); if (q.l.y < p.y + 1.5) e = 0; if (e > ea) { b = a; eb = ea; a = q; ea = e; } else if (e > eb) { b = q; eb = e; } }
    if (!DEF.HQ) b = null; if (!DEF.SHADOWS) a = null; // en baja, una sola sombra
    for (const t of T) { const va = t.q && (t.q === a || t.q === b) && t.q.l; t.k = corte ? (va ? 1 : 0) : approach(t.k, va ? 1 : 0, dt * 3.5); if (t.q && !va && t.k <= 0) { t.q.s = 0; t.q = null; } }
    for (const q of [a, b]) if (q && !T.some((t) => t.q === q)) { const t = T.find((o) => !o.q); if (t) { t.q = q; t.k = corte ? 1 : 0.001; } }
    T.forEach((t, i) => { if (t.q) t.q.s = (i ? -1 : 1) * t.k; });
    // Al sombreador
    let n = 0; const P = U.uLzP.value, Q = U.uLzQ.value, C = U.uLzC.value;
    for (let i = 0; i < LUZ_MAX; i++) { const q = S[i], l = q.l; if (!l || i >= N) { P[i].w = 0; continue; } n++; P[i].set(l.hx, l.y, l.hz, q.w); Q[i].set(l.x, l.z, l.iR, l.I); C[i].set(...l.col, q.s); }
    U.uLzN.value = n;
  }
  /** Encara cada recuadro de sombra desde su lámpara hacia el cuerpo; `rho`: metros alrededor de él que interesan. */
  apunta(p, dx, dz, rho) {
    this.tiras.forEach((t, i) => {
      const l = t.q?.l; if (!l) return; const c = this.cam[i]; H.set(l.hx, l.y - 0.25, l.hz); F.set(p.x + dx * 2.5, p.y + 0.4, p.z + dz * 2.5); const D = H.distanceTo(F), a = clamp(Math.asin(Math.min(0.93, rho / D)), 0.16, 0.98);
      c.fov = (a * 360) / Math.PI; c.near = 0.8; c.far = D + rho * 2.4; c.updateProjectionMatrix(); c.position.copy(H); const y = Math.abs(H.y - F.y) / D; c.up.set(0, y > 0.94 ? 0 : 1, y > 0.94 ? 1 : 0); c.lookAt(F); c.updateMatrixWorld(true);
      U.uLzV.value[i].multiplyMatrices(SES, PM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    });
  }

  /** Destello de cada lámpara: de lejos es un punto con rayos; de cerca, un resplandor que ciega si te mira. Un solo dibujo para todas. */
  destellos() {
    const L = this.l.filter((l) => l.halo && (l.I > 0.3 || l.foco)), g = new THREE.InstancedBufferGeometry(), n = L.length; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 3);
    L.forEach((l, i) => { A.set([l.hx, l.y, l.hz, l.foco ? 1 : 0.42], i * 4); const x = l.x - l.hx, y = l.g - l.y, z = l.z - l.hz, m = Math.hypot(x, y, z) || 1; B.set([x / m, y / m, z / m, l.foco ? 1 : 0], i * 4); C.set(l.col, i * 3); });
    g.setAttribute('aL', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
    const m = new THREE.Mesh(g, mat({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vs: /* glsl */ `in vec4 aL, aD; in vec3 aC; out vec2 vQ; flat out vec3 vC; flat out float vK;
      void main(){
        vec3 v = uCam - aL.xyz; float d = length(v); v /= d; float cara = mix(1.0, 0.12 + 0.88 * smoothstep(-0.15, 0.55, dot(v, aD.xyz)), aD.w);
        if (uLuces < 0.02 || d > 7000.0) { gl_Position = vec4(3.0); return; }
        float s = (1.1 + 0.030 * d / (1.0 + d / 900.0)) * aL.w * (0.55 + 0.45 * cara); // de lejos no baja de unos pocos píxeles
        vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Uu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vQ = position.xy; vC = aC * cara * uLuces * exp(-d * (uFog.w * 1.4 + uWhite * 0.0009)); vK = smoothstep(260.0, 30.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(aL.xyz + v * min(0.9, d * 0.3) + (R * position.x + Uu * position.y) * s, 1.0);
      }`,
      fs: /* glsl */ `in vec2 vQ; flat in vec3 vC; flat in float vK;
      void main(){
        float r = length(vQ); if (r >= 1.0) discard; float b = 1.0 - r, a = atan(vQ.y, vQ.x), h = exp(-r * r * 26.0) * 1.6 + b * b * b * 0.16; // núcleo y halo
        h += (pow(abs(cos(a * 2.0 + 0.35)), 90.0) + 0.6 * pow(abs(cos(a * 3.0 + 1.2)), 140.0)) * b * b * exp(-r * 3.2) * 0.55 * (0.35 + 0.65 * vK); // rayos del objetivo
        outColor = finish(vC * h * 1.5, 1.0);
      }`,
    }));
    m.frustumCulled = false; m.renderOrder = 935; return m;
  }
}
