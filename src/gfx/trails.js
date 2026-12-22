// Huellas en la nieve: cintas y pisadas pintadas en tres mapas: uno nítido junto al jugador y, juntos en otra textura, el de media distancia y el amplio.
import { THREE, U, mat } from './shared.js';
import { smooth } from '../core/util.js';

const NEAR = 64, MID = 180, FAR = 720, SNAP = 2.8125, MIN = [0.045, 0.12, 0.45]; // SNAP es múltiplo de texel en todos los mapas y tamaños; MIN = medio ancho mínimo que se distingue en cada uno

class Ring {
  constructor(n, life) {
    this.n = n; this.life = life; this.i = 0; this.a = new Float32Array(n * 8); this.lo = n; this.hi = 0; this.count = 0;
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, 8); this.buf.setUsage(THREE.DynamicDrawUsage);
    this.reset();
  }
  reset() { for (let k = 0; k < this.n; k++) this.a[k * 8 + 7] = -1e4; this.lo = 0; this.hi = this.n; this.i = this.count = 0; }
  push(x0, z0, x1, z1, w, d, b, t) {
    const k = this.i, o = k * 8, a = this.a; this.i = (k + 1) % this.n; this.count++;
    a[o] = x0; a[o + 1] = z0; a[o + 2] = x1; a[o + 3] = z1; a[o + 4] = w; a[o + 5] = d; a[o + 6] = b; a[o + 7] = t;
    if (k < this.lo) this.lo = k; if (k + 1 > this.hi) this.hi = k + 1;
  }
  /** Olvida lo pintado después de una hora (al rebobinar). */
  undo(t) { const a = this.a; for (let k = 0; k < this.n; k++) if (a[k * 8 + 7] > t) a[k * 8 + 7] = -1e4; this.lo = 0; this.hi = this.n; }
  flush() {
    if (this.hi <= this.lo) return false;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(this.lo * 8, (this.hi - this.lo) * 8); this.buf.needsUpdate = true; this.lo = this.n; this.hi = 0; return true;
  }
}

export class Trails {
  constructor(size = 2048, n = 14000) {
    this.t = 0; this.hold = false; this.frame = 0; this.cx = 1e9; this.cz = 1e9; this.dirty = 0; this.cc = new THREE.Color();
    this.rings = [new Ring(n, 95), new Ring(n >> 1, 26)]; // jugador, resto
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.uRect = { value: new THREE.Vector4() }; this.uNow = { value: 0 };
    this.old = new Ring(26000, 1e9); this.old.cells = new Map(); this.oc = ''; // huellas de otros días, por celdas
    this.meshes = [...this.rings, this.old].map((r) => { // en las huellas viejas el último dato no es la hora: es el ancho al final del tramo
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aA', new THREE.InterleavedBufferAttribute(r.buf, 4, 0)); g.setAttribute('aB', new THREE.InterleavedBufferAttribute(r.buf, 4, 4)); g.instanceCount = r.n;
      const m = new THREE.Mesh(g, mat({
        uniforms: { uRect: this.uRect, uNow: this.uNow, uLife: { value: r.life }, uOld: { value: r === this.old ? 1 : 0 } }, defines: { TONEMAP_INLINE: 0, SHADOWS: 0 },
        depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        vs: /* glsl */ `
        in vec4 aA, aB; uniform vec4 uRect; uniform float uNow, uLife, uOld;
        out vec2 vP; flat out vec4 vS, vK;
        void main(){
          float age = uOld > 0.5 ? 0.0 : (uNow - aB.w) / uLife;
          if (age > 1.0 || age < 0.0) { gl_Position = vec4(3.0); return; }
          vec2 d = aA.zw - aA.xy; float L = length(d); vec2 t = L > 1e-4 ? d / L : vec2(0.0, 1.0), n = vec2(-t.y, t.x);
          float hw = max(aB.x * 0.5, uRect.w), hf = uOld > 0.5 ? max(aB.w * 0.5, uRect.w) : hw, e = max(hw, hf) * 1.7;
          vP = (position.y < 0.0 ? aA.xy : aA.zw) + t * e * position.y + n * e * position.x;
          float f = 1.0 - smoothstep(0.7, 1.0, age);
          vS = aA; vK = vec4(hw, aB.y * f * min(1.0, aB.x * 0.5 / uRect.w + 0.25), aB.z * f, hf);
          gl_Position = vec4((vP - uRect.xy) * uRect.z * 2.0, 0.0, 1.0);
        }`,
        fs: /* glsl */ `
        in vec2 vP; flat in vec4 vS, vK;
        void main(){
          vec2 a = vP - vS.xy, b = vS.zw - vS.xy; float h = clamp(dot(a, b) / max(dot(b, b), 1e-6), 0.0, 1.0), d = length(a - b * h) / mix(vK.x, vK.w, h);
          float nz = texture(uNoiseT, vP * 0.9).b - 0.5, q = d + nz * 0.35;
          outColor = vec4(vK.y * (1.0 - smoothstep(0.45, 1.02, q)) * (0.9 + nz * 0.5), vK.z * smoothstep(0.75, 1.1, q) * (1.0 - smoothstep(1.15, 1.6, q)), 0.0, 1.0);
        }`,
      }));
      m.frustumCulled = false; this.scene.add(m); return m;
    });
    // Oclusión y hoyo alrededor de troncos y piedras: canal B y algo de cordón.
    this.occ = null; this.on = 6000; this.oa = new Float32Array(this.on * 4); this.ob = new THREE.InstancedBufferAttribute(this.oa, 4); this.ob.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aO', this.ob); g.instanceCount = 0;
    this.om = new THREE.Mesh(g, mat({
      uniforms: { uRect: this.uRect }, defines: { TONEMAP_INLINE: 0, SHADOWS: 0 }, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vs: 'in vec4 aO; uniform vec4 uRect; out vec2 vP; flat out vec2 vK; void main(){ vP = position.xy; vK = aO.zw; gl_Position = vec4((aO.xy + position.xy * aO.z - uRect.xy) * uRect.z * 2.0, 0.0, 1.0); }',
      fs: 'in vec2 vP; flat in vec2 vK; void main(){ float r = length(vP), nz = texture(uNoiseT, vP * 0.21 + vK).b - 0.5, q = r + nz * 0.25; float o = pow(max(0.0, 1.0 - r), 1.6); if (vK.y < 0.5) outColor = vec4(0.45 * smoothstep(0.36, 0.10, q), 0.55 * smoothstep(0.24, 0.40, q) * smoothstep(0.62, 0.44, q), o, 1.0); else outColor = vec4(0.0, 0.5 * smoothstep(1.0, 0.7, q) * smoothstep(0.45, 0.65, q), min(1.0, o * 1.5), 1.0); }',
    }));
    this.om.frustumCulled = false; this.scene.add(this.om);
    this.setSize(size);
  }
  /** list(x, z, R, put) debe llamar put(x, z, radio, tipo) por cada obstáculo cercano (0 = árbol, 1 = piedra). */
  _occ(cx, cz) {
    if (!this.occ || Math.abs(cx - (this.ox ?? 1e9)) + Math.abs(cz - this.oz) < 24) return;
    this.ox = cx; this.oz = cz; let n = 0; const a = this.oa, m = this.on;
    this.occ(cx, cz, 235, (x, z, r, k) => { if (n < m) { const o = n++ * 4; a[o] = x; a[o + 1] = z; a[o + 2] = r; a[o + 3] = k; } });
    this.om.geometry.instanceCount = n; this.ob.clearUpdateRanges(); this.ob.addUpdateRange(0, n * 4); this.ob.needsUpdate = true;
  }
  setSize(size) {
    if (this.rt) this.rt.forEach((r) => r.dispose());
    const mk = (w, h) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt = [mk(size, size), mk(2048, 1024)]; this.rt[1].scissorTest = true; this.size = size;
    U.uTrail0.value = this.rt[0].texture; U.uTrail1.value = this.rt[1].texture; this.cx = 1e9;
  }
  clear() { this.rings.forEach((r) => r.reset()); this.dirty = 2; }
  undo(t) { this.rings[0].undo(t); this.dirty = 2; }

  /** Siembra bajadas ya hechas: eses de esquí y tabla por pistas y rutas. list = [{ pts: Track, w, n, deep }] */
  seed(list, rnd) {
    const C = this.old.cells, put = (x0, z0, x1, z1, w, d, b, e) => { const k = Math.floor(x0 / 128) * 4096 + Math.floor(z0 / 128); let a = C.get(k); if (!a) C.set(k, (a = [])); a.push(x0, z0, x1, z1, w, d, b, e); };
    const q = {}, q1 = {}, q2 = {};
    for (const { track, w, n, deep } of list) for (let i = 0; i < n; i++) {
      const L = track.length, s0 = rnd() * L * 0.75, s1 = Math.min(L - 4, s0 + (0.15 + rnd() * 0.6) * L), base = (rnd() - 0.5) * w * 0.62, lam = 30 + rnd() * 52, A = Math.min(1.2 + rnd() * Math.min(9, w * 0.22), lam * 0.115), ph = rnd() * 6.283, two = rnd() < 0.62, dp = deep * (0.55 + rnd() * 0.45);
      let px = 0, pz = 0, pw = 0, on = false;
      for (let s = s0; s < s1; s += 1.25) {
        const e = s + Math.sin(s * 0.021 + ph) * 9, o = base + A * Math.sin((e / lam) * 6.283 + ph) + Math.sin(s * 0.013 + ph * 2) * w * 0.1; track.at(s, q); track.at(Math.max(0, s - 7), q1); track.at(Math.min(L, s + 7), q2); // rumbo medio de 14 m: sin quiebros en los vértices del trazado
        const ax = q2.x - q1.x, az = q2.z - q1.z, al = Math.hypot(ax, az) || 1, x = (q.x * 2 + q1.x + q2.x) / 4 - (az / al) * o, z = (q.z * 2 + q1.z + q2.z) / 4 + (ax / al) * o;
        const cv = 0.5 - 0.5 * Math.cos(((e / lam) * 6.283 + ph) * 2), wd = (two ? 0.12 : 0.2) + smooth(0.35, 1, cv) * (two ? 0.13 : 0.36); // en plena curva la huella se ensancha
        if (on) {
          const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
          const dq = dp * Math.min(1, (s - s0) / 16, (s1 - s) / 16); // empieza y acaba sin corte
          if (two) for (const k of [-0.17, 0.17]) put(px + nx * k, pz + nz * k, x + nx * k, z + nz * k, pw, dq * (0.5 + 0.4 * cv), dq * (0.25 + 0.4 * cv), wd); else put(px, pz, x, z, pw, dq * (0.55 + 0.4 * cv), dq * (0.3 + 0.4 * cv), wd);
        }
        px = x; pz = z; pw = wd; on = true;
      }
    }
  }
  _old(cx, cz) {
    const i0 = Math.floor((cx - 350) / 128), i1 = Math.floor((cx + 350) / 128), j0 = Math.floor((cz - 350) / 128), j1 = Math.floor((cz + 350) / 128), id = `${i0},${j0},${i1},${j1}`, O = this.old;
    if (id === this.oc) return; this.oc = id;
    const a = O.a, m = O.n; let n = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = O.cells.get(i * 4096 + j); if (!c) continue; for (let k = 0; k < c.length && n < m; k += 8, n++) { const o = n * 8; for (let q = 0; q < 8; q++) a[o + q] = c[k + q]; } }
    this.meshes[2].geometry.instanceCount = n; this.meshes[2].visible = n > 0; O.lo = 0; O.hi = Math.max(1, n); O.flush();
  }

  /** Continúa una cinta hasta (x,z). rb = objeto con memoria del último punto. */
  line(rb, x, z, w, d, b, step = 0.4, ring = 0) {
    if (this.hold) return; // en la repetición las huellas ya están: aparecen según su hora
    if (!rb.on) { rb.x = x; rb.z = z; rb.on = true; return; }
    const L = Math.hypot(x - rb.x, z - rb.z);
    if (L < step) return;
    if (L < 14) this.rings[ring].push(rb.x, rb.z, x, z, w, d, b, this.t);
    rb.x = x; rb.z = z;
  }
  lift(rb) { rb.on = false; }
  stamp(x, z, dx, dz, len, w, d, b, ring = 0) { if (this.hold) return; const h = len / 2; this.rings[ring].push(x - dx * h, z - dz * h, x + dx * h, z + dz * h, w, d, b, this.t); }

  update(renderer, dt, x, z) {
    this.t += dt; this.frame++; this.uNow.value = this.t;
    const cx = Math.round(x / SNAP) * SNAP, cz = Math.round(z / SNAP) * SNAP, moved = cx !== this.cx || cz !== this.cz;
    let fresh = this.hold; this.rings.forEach((r, i) => { fresh = r.flush() || fresh; const m = this.meshes[i]; m.geometry.instanceCount = Math.min(r.n, r.count); m.visible = r.count > 0; }); // solo lo ya pintado
    if (!moved && !fresh && !this.dirty && this.frame % 30) return;
    this.cx = cx; this.cz = cz; this._old(cx, cz); this._occ(cx, cz);
    const old = renderer.getRenderTarget(), cc = renderer.getClearColor(this.cc), ca = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 1);
    const all = moved || this.dirty || this.frame % 30 === 0;
    for (let i = 0; i < 3; i++) {
      if (!all && this.frame % [1, 2, 8][i]) continue; // sin moverse, los mapas amplios se refrescan menos
      const rt = this.rt[i ? 1 : 0]; if (i) { rt.viewport.set((i - 1) * 1024, 0, 1024, 1024); rt.scissor.copy(rt.viewport); }
      this.uRect.value.set(cx, cz, 1 / [NEAR, MID, FAR][i], MIN[i]);
      renderer.setRenderTarget(rt); renderer.clear(true, false, false); renderer.render(this.scene, this.cam);
    }
    renderer.setRenderTarget(old); renderer.setClearColor(cc, ca);
    U.uTrailR.value.set(cx, cz, 1 / NEAR, 1 / FAR);
    this.dirty = 0;
  }
}
