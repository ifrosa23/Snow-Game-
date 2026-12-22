// El alud: un frente que persigue al jugador ladera abajo, con cuerpo denso, nube de polvo y bolas que ruedan por delante.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { Particles, P } from '../gfx/particles.js';
import { kit, inst, HIDE } from '../world/course.js';
import { clamp, lerp, smooth, damp } from '../core/util.js';

const NU = 44, NV = 35, LEN = 190, NB = 34, R = Math.random, S = () => R() - 0.5;
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();

export class Avalanche {
  constructor(world, track, { half = 38, density = 1 } = {}) {
    this.W = world; this.track = track; this.half = half; this.group = new THREE.Group(); this.pt = new Particles(2200); this.pt.k = density; this.group.add(this.pt.mesh);
    const g = (this.g = new THREE.BufferGeometry()), I = []; this.pos = new Float32Array(NU * NV * 3); this.hh = new Float32Array(NU * NV * 2);
    for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV - 1; j++) { const a = i * NV + j, b = a + NV; I.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aH', new THREE.BufferAttribute(this.hh, 2)); g.setIndex(I);
    this.uF = { value: new THREE.Vector4() };
    this.mesh = new THREE.Mesh(g, mat({
      side: THREE.DoubleSide, transparent: true, uniforms: { uF: this.uF },
      vs: /* glsl */ `
      in vec2 aH; uniform vec4 uF; out vec3 vW; out vec2 vH; out float vN;
      void main(){
        vec2 q = position.xz - uF.xy * uTime * 9.0;
        float n = textureLod(uNoiseT, q * 0.0085, 0.0).g * 0.6 + textureLod(uNoiseT, q * 0.031 + uTime * 0.05, 0.0).b * 0.4;
        vN = n; vH = aH; vW = position + vec3(0.0, aH.x * (0.35 + n * 1.35), 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + /* glsl */ `
      uniform vec4 uF; in vec3 vW; in vec2 vH; in float vN;
      void main(){
        vec2 q = vW.xz - uF.xy * uTime * 9.0; vec3 g = normalize(cross(dFdx(vW), dFdy(vW))); if (g.y < 0.0) g = -g;
        q += vec2(vW.y, -vW.y) * 0.8 * (1.0 - g.y); // en las paredes el dibujo sube con la altura en vez de estirarse
        vec2 b = texture(uNoiseT, q * 0.06).gb - 0.5, b2 = texture(uNoiseT, q.yx * 0.19 + uTime * 0.12).gb - 0.5, b3 = texture(uNoiseT, q * 0.53 - uTime * 0.2).gb - 0.5;
        vec3 n = normalize(g + vec3(b.x + b2.x * 0.8 + b3.x * 0.5, 0.45, b.y + b2.y * 0.8 + b3.y * 0.5) * 1.25);
        float a = smoothstep(0.02, 0.45, vH.y + (vN - 0.5) * 0.55 + b2.x * 0.5);
        if (a < 0.02) discard;
        vec3 c = lit(vec3(0.62, 0.64, 0.68) * (0.72 + 0.5 * vN), n, vW, 3.0, 0.55 + 0.6 * vN, 1.0, 0.0, 0.5);
        outColor = finish(applyFog(c, vW), a);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.group.add(this.mesh);
    const bg = clod(); this.bg = bg; this.balls = inst(bg, kit().mBall, NB); this.group.add(this.balls); this.bl = [];
    this.q = {}; this.acc = 0; this.t = 0; this.reset(0);
  }
  reset(s) { this.s = s; this.v = 0; this.on = false; this.F = 20; this.rise = 0; this.vp = 18; this.lp = undefined; this.pt.clear(); this.bl = Array.from({ length: NB }, () => null); for (let i = 0; i < NB; i++) this.balls.setMatrixAt(i, HIDE); this.balls.instanceMatrix.needsUpdate = true; this._strip(); }
  /** ps = avance del jugador; push = agresividad 0..1. */
  update(dt, ps, push, hold = false) {
    this.t += dt; const gap = (this.gap = ps - this.s), T = this.track; if (this.lp !== undefined && dt > 0) this.vp = damp(this.vp || 0, clamp((ps - this.lp) / dt, 0, 50), 0.5, dt); this.lp = ps;
    if (this.on && !hold) {
      // Se pega si te escapas y afloja un poco si va a pillarte: siempre hay emoción.
      const want = clamp(lerp(20, 27.5, push) * 0.55 + (this.vp || 0) * 0.45 + (gap - lerp(46, 26, push)) * 0.32, 9, 46); this.v = damp(this.v, want, 1.3, dt); this.s = Math.min(T.length + 40, this.s + this.v * dt);
    }
    if (this.on) { this.rise = Math.min(1, this.rise + dt / 2.6); this.F = damp(this.F, hold ? Math.min(gap + 14, 20 + this.rise * 60) : Math.min(150, gap + 56), 1.1, dt); this._emit(dt, ps); }
    this._strip(); this._balls(dt); this.pt.update(dt);
  }
  /** Cuánto se adelanta el frente a los lados: dos brazos corren por los flancos, asoman junto al jugador y dejan un pasillo en medio. */
  flank(l) { const w = Math.min(1, Math.abs(l) / this.half), a = this.t; return smooth(0.38, 0.92, w) * (this.F + (l > 0 ? Math.sin(a * 0.83) * 12 + Math.sin(a * 1.9 + 1) * 5 : Math.sin(a * 0.71 + 2.1) * 12 + Math.sin(a * 2.1) * 5)) + Math.sin(l * 0.42 + a * 1.3) * 1.6 + Math.sin(l * 0.17 - a * 0.9) * 2.2; }
  _at(s, l) { T0(this.track, s, this.q); return [this.q.x - this.q.dz * l, this.q.z + this.q.dx * l]; }
  _emit(dt, ps) {
    const pt = this.pt, k = clamp(this.v / 22, 0.3, 1.4) * (0.35 + 0.65 * this.rise); this.acc += dt * 150 * pt.k * k; const q = this.q;
    while (this.acc > 1) {
      // Más bocanadas donde se ven: el frente y, sobre todo, los flancos que asoman junto al jugador.
      this.acc--; const u = R(), front = u < 0.7, fl = front && u < 0.42, l = fl ? (R() < 0.5 ? -1 : 1) * this.half * (0.42 + R() * 0.58) : S() * 2 * this.half * (front ? 0.8 : 0.9), b = front ? R() * 9 - 3 : 8 + R() * 70, [x, z] = this._at(this.s + this.flank(l) - b, l), y = this.W.hf.base(x, z), e = 1 - Math.abs(l / this.half) * 0.25, v = this.v * (front ? 0.8 + R() * 0.3 : 0.35 + R() * 0.3), g = 0.45 + 0.55 * this.rise;
      pt.emit(P.ALUD, x, y + ((front ? 0.8 : 5) + R() * (front ? 3 : 9)) * g, z, q.dx * v + S() * 7, ((front ? 2.8 : 4) + R() * 6.5 * e) * g, q.dz * v + S() * 7, ((front ? 2.8 : 6) + R() * (front ? 3.6 : 5) * e) * g, (front ? 1.5 : 2.2) + R() * 1.4, front ? 1 : 0.72);
      // Terrones que saltan por delante del frente.
      if (front && R() < 0.5) pt.emit(P.GRANO, x, y + 0.6 + R(), z, q.dx * v * 1.35 + S() * 6, 3 + R() * 8, q.dz * v * 1.35 + S() * 6, 0.05 + R() * R() * 0.22, 1.1 + R() * 0.9, 1);
    }
    void ps;
  }
  _strip() {
    const { pos, hh, W, half } = this, q = this.q; T0(this.track, this.s, q); this.uF.value.set(q.dx, q.dz, 0, 0);
    for (let i = 0; i < NU; i++) {
      const u = Math.pow(i / (NU - 1), 1.7), b = u * LEN - 2, head = 1 - Math.exp(-Math.max(0, b) / 5), H = head * lerp(8.5, 1.4, smooth(0, 0.8, u)) * (this.on ? this.rise * clamp(0.45 + this.v / 26, 0.25, 1.15) : 0);
      for (let j = 0; j < NV; j++) {
        const w = (j / (NV - 1)) * 2 - 1, l = w * half * (1 + 0.12 * Math.sin(b * 0.05 + 1)), k = (i * NV + j) * 3; T0(this.track, this.s - b + this.flank(l) * (1 - u), q); const x = (pos[k] = q.x - q.dz * l), z = (pos[k + 2] = q.z + q.dx * l), e = 1 - w * w * w * w;
        pos[k + 1] = W.hf.base(x, z) + 0.05; const o = (i * NV + j) * 2; hh[o] = H * (0.45 + 0.55 * e); hh[o + 1] = Math.min(head * 1.3, (1 - Math.abs(w)) * 3.2, (1 - u) * 5) * (this.on ? smooth(0.1, 0.5, this.rise) : 0);
      }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.aH.needsUpdate = true; this.mesh.visible = this.on;
  }
  _balls(dt) {
    if (!this.on) return;
    for (let i = 0; i < NB; i++) {
      let b = this.bl[i];
      if (!b) { if (R() > dt * 5) continue; const l0 = S() * 1.8 * this.half; b = this.bl[i] = { s: this.s + this.flank(l0) - 4 - R() * 8, l: l0, y: 0, vy: 3 + R() * 6, h: 1, v: this.v * (1.05 + R() * 0.35) + 2, r: 0.22 + R() * R() * 1.05, a: R() * 6, t: 0, vl: S() * 3 }; }
      b.t += dt; b.s += b.v * dt; b.l += b.vl * dt; b.vy -= 14 * dt; b.h += b.vy * dt; if (b.h < 0) { b.h = 0; b.vy = Math.abs(b.vy) * 0.42 + R() * 2.5; }
      if (b.s < this.s - 25 || b.s > this.s + 115 || b.t > 6 || b.s > this.track.length) { this.bl[i] = null; this.balls.setMatrixAt(i, HIDE); continue; }
      const [x, z] = this._at(b.s, b.l), y = this.W.hf.base(x, z) + b.r * 0.8 + b.h; b.x = x; b.y = y; b.z = z; b.a += (b.v / Math.max(0.3, b.r)) * dt * 0.8;
      this.balls.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(v3.clone().set(this.q.dz, 0, -this.q.dx), b.a), s3.set(b.r, b.r * 0.86, b.r * 1.08)));
    }
    this.balls.instanceMatrix.needsUpdate = true;
  }
  /** Bola que toca al deportista, si la hay. */
  hit(p) { for (let i = 0; i < NB; i++) { const b = this.bl[i]; if (b && b.x !== undefined && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < (b.r + 0.4) ** 2 && Math.abs(b.y - p.y - 0.6) < b.r + 1) { this.bl[i] = null; this.balls.setMatrixAt(i, HIDE); return b; } } return null; }
  dispose() { this.group.removeFromParent(); this.g.dispose(); this.bg.dispose(); this.pt.mesh.geometry.dispose(); }
}
/** Bloque de nieve: bola abollada con caras suaves. */
function clod() {
  const g = kit().ball.clone(), p = g.attributes.position.clone(), n = g.attributes.normal.clone(), v = new THREE.Vector3(), f = (a) => 1 + 0.1 * Math.sin(a.x * 3.1 + a.y * 2.3 + 1) + 0.08 * Math.sin(a.y * 5.7 - a.z * 4.1) + 0.05 * Math.sin(a.z * 9.3 + a.x * 7.7);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = f(v), e = 0.05, t = new THREE.Vector3(v.z, 0, -v.x).normalize(), b = new THREE.Vector3().crossVectors(v, t); if (!t.lengthSq()) { t.set(1, 0, 0); b.set(0, 0, 1); } const dt = (f(v.clone().addScaledVector(t, e).normalize()) - k) / e, db = (f(v.clone().addScaledVector(b, e).normalize()) - k) / e; p.setXYZ(i, v.x * k, v.y * k, v.z * k); v.addScaledVector(t, -dt).addScaledVector(b, -db).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  g.setAttribute('position', p); g.setAttribute('normal', n); return g;
}
/** Punto del trazado que también funciona antes del inicio y después del final. */
function T0(t, s, q) { const c = clamp(s, 0.01, t.length - 0.01); t.at(c, q); q.x += q.dx * (s - c); q.z += q.dz * (s - c); return q; }
