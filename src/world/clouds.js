// Nubes con volumen: se calculan por trozos en una cúpula (marcha de rayos con luz propia) y el cielo solo las consulta.
import { THREE, U, mat } from '../gfx/shared.js';
import { rng, lerp } from '../core/util.js';

/** Ruido celular periódico en 3D: da el aspecto de coliflor. */
function billows(N = 64) {
  const d = new Uint8Array(N * N * N), oct = [[4, 0.62], [8, 0.27], [16, 0.11]].map(([c, w], i) => { const r = rng(31 + i), P = new Float32Array(c * c * c * 3); for (let k = 0; k < P.length; k++) P[k] = r(); return { c, w, P }; });
  const V = [0, -1, 1], sum = new Float64Array(N * N * N); // primero la casilla propia: con un punto ya cerca, las vecinas que no pueden mejorarlo se saltan enteras
  for (const { c, w, P } of oct) for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const px = (x / N) * c, py = (y / N) * c, pz = (z / N) * c, ix = px | 0, iy = py | 0, iz = pz | 0, fx = px - ix, fy = py - iy, fz = pz - iz; let m = 9;
    for (let a = 0; a < 3; a++) {
      const k = V[a], gz = k < 0 ? fz : k > 0 ? 1 - fz : 0, z2 = gz * gz; if (z2 >= m) continue; const qz = ((iz + k + c) % c) * c * c;
      for (let b = 0; b < 3; b++) {
        const j = V[b], gy = j < 0 ? fy : j > 0 ? 1 - fy : 0, y2 = z2 + gy * gy; if (y2 >= m) continue; const qy = qz + ((iy + j + c) % c) * c;
        for (let e = 0; e < 3; e++) { const i = V[e], gx = i < 0 ? fx : i > 0 ? 1 - fx : 0; if (y2 + gx * gx >= m) continue; const q = (qy + ((ix + i + c) % c)) * 3, dx = ix + i + P[q] - px, dy = iy + j + P[q + 1] - py, dz = iz + k + P[q + 2] - pz, l = dx * dx + dy * dy + dz * dz; if (l < m) m = l; }
      }
    }
    sum[o] += w * Math.max(0, 1 - Math.sqrt(m) * 0.92);
  }
  for (let o = 0; o < d.length; o++) d[o] = Math.min(255, sum[o] * 300);
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const TILES = 48;

export class Clouds {
  constructor(renderer, w = 2048, h = 512) {
    this.R = renderer; this.w = 0; this.wind = new THREE.Vector2();
    this.uDome0 = { value: null }; this.uDome1 = { value: null }; this.uDomeK = { value: 0 };
    this.uCov = { value: 0.6 }; this.uDir = { value: new THREE.Vector3(0, 1, 0) }; this.uOff = { value: new THREE.Vector2() }; this.uSteps = { value: 96 }; this.uJit = { value: 0 }; this.uWind = { value: this.wind }; this.uTop = { value: 1200 };
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mat = mat({
      depthTest: false, depthWrite: false, defines: { SHADOWS: 0 },
      uniforms: { uVol: { value: (this.vol = billows()) }, uCov: this.uCov, uDir: this.uDir, uOff: this.uOff, uSteps: this.uSteps, uTop: this.uTop, uJit: this.uJit },
      vs: 'out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fs: /* glsl */ `
      precision highp sampler3D;
      in vec2 vUv; uniform sampler3D uVol; uniform float uCov, uSteps, uJit; uniform vec3 uDir; uniform vec2 uOff;
      uniform float uTop; const float R = 6.371e6, H0 = 1500.0;
      #define H1 (H0 + uTop)
      float along(float y, float h){ return R * (-y + sqrt(y * y + 2.0 * h / R)); } // distancia hasta una altura, con la curvatura de la Tierra
      float cover(vec2 xz){ vec2 q = xz / 24000.0 + uOff; float a = textureLod(uNoiseT, q, 0.0).r * 0.70 + textureLod(uNoiseT, q * 2.3 + 0.21, 0.0).r * 0.30; return smoothstep(uCov - 0.02, uCov + 0.24, a); }
      float dens(vec3 p, float h, float c, float fine){
        if (h < 0.0) return 0.0; vec3 q = p + vec3(uOff.x, 0.0, uOff.y) * 24000.0; float bh = textureLod(uVol, vec3(q.xz / 3600.0, 0.37), 0.0).r * 0.13 + textureLod(uVol, vec3(q.xz / 1250.0, 0.81), 0.0).r * 0.06; // panza abultada
        float top = 0.42 + 0.58 * c, b = min(1.0, c * 1.35) * smoothstep(bh, bh + 0.09, h) * (1.0 - smoothstep(top * 0.30, top, h)); if (b <= 0.02) return 0.0;
        float e = textureLod(uVol, q * vec3(1.0, 1.9, 1.0) / 5200.0, 0.0).r * 0.60 + textureLod(uVol, q * vec3(1.0, 1.4, 1.0) / 1900.0 + 0.3, 0.0).r * 0.40, k = e - 1.0 + b * 0.92; // el volumen manda en la forma: bultos redondos, no columnas
        if (fine > 0.0 && k > -0.16) { // coliflor: bultos pequeños que se comen el borde y dejan entera la masa
          float f = textureLod(uVol, q / 980.0 + 0.6, 0.0).r * 0.66 + textureLod(uVol, q / 330.0 + 0.15, 0.0).r * 0.34; k += (f - 0.70) * 0.80 * fine * (1.0 - smoothstep(0.08, 0.50, k));
        }
        return clamp(k * 4.2, 0.0, 1.0);
      }
      void main(){
        float ph = (vUv.x - 0.5) * 6.2831853, y = vUv.y * vUv.y, r = sqrt(max(0.0, 1.0 - y * y)) * smoothstep(0.999, 0.965, y); vec3 d = normalize(vec3(sin(ph) * r, y, cos(ph) * r)); // junto al cénit las columnas se juntan: todas miran al mismo punto
       
        float t0 = along(y, H0), t1 = min(along(y, H1), t0 + 26000.0), n = floor(mix(uSteps, uSteps * 0.5, sat(y * 2.0))), ds = (t1 - t0) / n, t = t0 + ds * fract(uJit + 52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float T = 1.0, sun = 0.0, amb = 0.0, far = 0.0, A = 0.0, in_ = 0.0, miss = 0.0, dt = ds; const float S = 0.0170;
        for (float i = 0.0; i < n * 2.5; i++) {
          if (t > t1) break;
          vec3 p = d * t; float alt = p.y + dot(p.xz, p.xz) / (2.0 * R), h = (alt - H0) / (H1 - H0), c = cover(p.xz), k = 0.0, fine = 1.0 - smoothstep(9000.0, 24000.0, t) * 0.85;
          if (c > 0.0) k = dens(p, h, c, fine);
          if (k > 0.0) {
            if (in_ < 0.5) { in_ = 1.0; dt = ds * 0.25; t -= ds * 0.75; continue; } // ha entrado: vuelve atrás y afina
            miss = 0.0; float od = 0.0, l = 26.0; vec3 q = p;
            for (int j = 0; j < 6; j++) { q += uDir * l; float hq = h + (q.y - p.y) / (H1 - H0); if (hq > 1.0) break; od += dens(q, hq, c, j < 4 ? fine : 0.0) * l; l *= 1.8; }
            float a = 1.0 - exp(-k * S * dt), L = exp(-od * S) * 0.62 + exp(-od * S * 0.28) * 0.42 + exp(-od * S * 0.06) * 0.14, w = T * a;
            sun += w * L * (0.40 + 0.60 * (1.0 - exp(-k * 4.0))); float dn = dens(p - vec3(0.0, 150.0, 0.0), h - 150.0 / (H1 - H0), c, 0.0); amb += w * (0.38 + 0.32 * sat(h * 1.4) + 0.34 * exp(-dn * 1.6)) * (0.80 + 0.20 * (1.0 - k)); far += w * t; A += w; T *= 1.0 - a; if (T < 0.012) break; // por debajo la nieve del suelo devuelve luz
          } else if (in_ > 0.5 && ++miss > 5.0) { in_ = 0.0; dt = ds; }
          t += dt;
        }
        outColor = vec4(sun, amb, sat(far / max(A, 1e-3) / 60000.0) , 1.0 - T);
      }`,
    });
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.scene.add(m);
    this.setSize(w, h);
  }
  setSize(w, h, steps = 96) {
    this.steps = steps; if (w === this.w && this.rt) return; this.rt?.forEach((r) => r.dispose()); this.w = w; this.h = h;
    this.rt = [0, 1, 2].map(() => { const r = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); r.texture.wrapS = THREE.RepeatWrapping; r.scissorTest = true; return r; });
    this.cutNow = true;
  }
  /** Tras un salto de hora o de tiempo: se recalcula entera de una vez. */
  cut() { this.cutNow = true; }
  _begin(L) { const c = L.w.cloud; this.uCov.value = lerp(0.72, 0.05, Math.pow(c, 1.6)) - 0.45 * Math.min(1, Math.max(0, (c - 0.8) / 0.14)); // nevando, el cielo se cierra del todo
     this.uTop.value = lerp(700, 2100, Math.min(1, c * 1.35)); this.uDir.value.copy(L.sun); if (this.uDir.value.y < 0.06) { this.uDir.value.y = 0.06; this.uDir.value.normalize(); } this.uOff.value.copy(this.wind); this.uJit.value = (this.uJit.value + 0.618034) % 1; this.tile = 0; }
  _tiles(rt, n) {
    const R = this.R, a = R.autoClear, w = this.w / TILES; R.autoClear = false; rt.scissor.set(Math.floor(this.tile * w), 0, Math.ceil(w * n) + 1, this.h); rt.viewport.set(0, 0, this.w, this.h);
    R.setRenderTarget(rt); R.render(this.scene, this.cam); R.autoClear = a; this.tile += n;
  }
  /** a, b = fotogramas en pantalla; c = el que se está calculando. */
  update(L, dt) {
    this.wind.x += L.windX * dt * 0.0000011 + dt * 0.0000016; this.wind.y += L.windZ * dt * 0.0000011;
    if (L.jump) { L.jump = false; this.cutNow = true; } this.since = (this.since ?? 9) + dt;
    // Si el salto se repite muchas veces seguidas (el control de hora del modo foto) se va calculando por tandas.
    if (this.cutNow && this.since < 0.5) { if (!this.rush) this._begin(L); this.rush = true; this.cutNow = false; }
    if (this.rush) { this.uSteps.value = this.steps * 0.6; this._tiles(this.rt[2], 8); if (this.tile >= TILES) { const [a, b, c] = this.rt; this.rt = [c, a, b]; this.uDome0.value = this.uDome1.value = c.texture; this.uDomeK.value = 0; this.fresh = true; this.rush = false; this.since = 9; this._begin(L); } return; }
    if (this.cutNow) { this.cutNow = false; this.since = 0; this._begin(L); this.uSteps.value = this.steps * 0.6; this._tiles(this.rt[0], TILES); this.uDome0.value = this.uDome1.value = this.rt[0].texture; this.uDomeK.value = 0; this.fresh = true; this._begin(L); return; }
    this.paso = Math.min(1, (this.paso || 0) + dt * 62); if (this.paso < 1) return; this.paso = 0; // un trozo por fotograma a 60; en pantallas más rápidas, el mismo trabajo por segundo
    this.uSteps.value = this.steps; this._tiles(this.rt[2], 1); this.uDomeK.value = this.fresh ? 0 : this.tile / TILES;
    if (this.tile >= TILES) { const [a, b, c] = this.rt; this.rt = this.fresh ? [a, c, b] : [b, c, a]; this.fresh = false; this.uDome0.value = this.rt[0].texture; this.uDome1.value = this.rt[1].texture; this.uDomeK.value = 0; this._begin(L); }
  }
}
void U;
