// El alud: un frente que persigue al jugador ladera abajo, con su nube de polvo (nube.js), salpicaduras en el borde y bolas que ruedan por delante.
import { THREE, mat, LIT, ALUD_GLSL } from '../gfx/shared.js';
import { Particles, P } from '../gfx/particles.js';
import { inst, HIDE } from '../world/course.js';
import { Nube } from './nube.js';
import { rockGeometry } from '../gfx/geo.js';
import { clamp, lerp, smooth, damp } from '../core/util.js';

const NB = 96, R = Math.random, S = () => R() - 0.5;
const PRE = 150, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), ax = new THREE.Vector3();

export class Avalanche {
  constructor(world, track, { half = 38, density = 1, vol } = {}) {
    this.W = world; this.track = track; this.half = half; this.group = new THREE.Group(); this.pt = new Particles(3400); this.pt.k = density; this.group.add(this.pt.mesh);
    const bg = clod(); this.bg = bg; this.balls = inst(bg, clodMat(), NB); this.group.add(this.balls); this.bl = [];
    // Eje del alud: el trazado con el rumbo muy suavizado, para que a los lados no se pliegue en las curvas.
    const n = (this.nt = Math.ceil((track.length + 2 * PRE) / 3) + 1), A = (this.axis = new Float32Array(n * 4)), a = {}, b = {}, c = {}; for (let i = 0; i < n; i++) { const s = i * 3 - PRE; T0(track, s, a); T0(track, s - 34, b); T0(track, s + 34, c); const dx = c.x - b.x, dz = c.z - b.z, m = Math.hypot(dx, dz) || 1; A.set([a.x, a.z, dx / m, dz / m], i * 4); }
    this.q = {}; this.acc = 0; this.t = 0; this.roll = 0; this.nube = new Nube(this, vol); this.group.add(this.nube.mesh); this.reset(0);
  }
  reset(s) { this.s = s; this.v = 0; this.on = false; this.roll = 0; this.F = 20; this.rise = 0; this.vp = 18; this.lp = undefined; this.pt.clear(); this.nube.reset(); this.bl = Array.from({ length: NB }, () => null); for (let i = 0; i < NB; i++) this.balls.setMatrixAt(i, HIDE); this.balls.instanceMatrix.needsUpdate = true; this.nube.update(); }
  /** ps = avance del jugador; push = agresividad 0..1. */
  update(dt, ps, push, hold = false) {
    this.t += dt; const gap = (this.gap = ps - this.s), T = this.track; if (this.lp !== undefined && dt > 0) this.vp = damp(this.vp || 0, clamp((ps - this.lp) / dt, 0, 50), 0.5, dt); this.lp = ps;
    if (this.on && !hold) {
      // Se pega si te escapas y afloja un poco si va a pillarte: siempre hay emoción.
      const want = clamp(lerp(20, 27.5, push) * 0.55 + (this.vp || 0) * 0.45 + (gap - lerp(46, 26, push)) * 0.32, 9, 46); this.v = damp(this.v, want, 1.3, dt); this.s = Math.min(T.length + 40, this.s + this.v * dt); this.roll += this.v * dt * 0.8;
    } else if (this.on) this.roll += this.v * dt * 0.5;
    if (this.on) { this.rise = Math.min(1, this.rise + dt / 2.6); this.F = damp(this.F, hold ? Math.min(gap + 14, 20 + this.rise * 60) : Math.min(150, gap + 56), 1.1, dt); this._emit(dt, ps, hold); }
    if (!this.lazy) this.nube.update(); this._balls(dt); this.pt.update(dt);
  }
  /** Cuánto se adelanta el frente a los lados: dos brazos corren por los flancos, asoman junto al jugador y dejan un pasillo en medio. */
  flank(l) { const w = Math.min(1, Math.abs(l) / this.half), a = this.t; return smooth(0.38, 0.92, w) * (this.F + (l > 0 ? Math.sin(a * 0.83) * 12 + Math.sin(a * 1.9 + 1) * 5 : Math.sin(a * 0.71 + 2.1) * 12 + Math.sin(a * 2.1) * 5)) + Math.sin(l * 0.42 + a * 1.3) * 1.6 + Math.sin(l * 0.17 - a * 0.9) * 2.2; }
  _pt(s, q) { const A = this.axis, u = clamp((s + PRE) / 3, 0, this.nt - 1.001), i = u | 0, f = u - i, k = i * 4; q.x = A[k] + (A[k + 4] - A[k]) * f; q.z = A[k + 1] + (A[k + 5] - A[k + 1]) * f; q.dx = A[k + 2] + (A[k + 6] - A[k + 2]) * f; q.dz = A[k + 3] + (A[k + 7] - A[k + 3]) * f; return q; }
  _at(s, l) { this._pt(s, this.q); return [this.q.x - this.q.dz * l, this.q.z + this.q.dx * l]; }
  _emit(dt, ps, hold) {
    const pt = this.pt, k = (hold ? 1.3 : clamp(this.v / 22, 0.3, 1.4)) * (0.35 + 0.65 * this.rise), q = this.q, g = 0.45 + 0.55 * this.rise, gap = ps - this.s; this.acc += dt * 163 * pt.k * k;
    while (this.acc > 1) {
      // El volumen lo pone la nube; esto son las bocanadas del borde: casi todas en los brazos, a la altura del jugador o por delante, que es donde se ven.
      this.acc--; let l, b;
      if (R() < 0.74) { const want = gap + 62 * R() - 26 * R(), sd = R() < 0.5 ? -1 : 1; l = sd * (this._lat(want, sd) + R() * 3 - 0.6); b = R() * 2; } else { l = S() * 2 * this.half * 0.5; b = R() * 8 - 2; }
      const fl = this.flank(l), [x, z] = this._at(this.s + fl - b, l * (1 + Math.max(0, b) * 0.02)), y = this.W.hf.base(x, z), v = this.v * (0.72 + R() * 0.34), out = l > 0 ? -1 : 1, near = Math.abs(this.s + fl - b - ps) < 34;
      // En los brazos el polvo se echa un poco hacia el pasillo y luego sube.
      const px = -q.dz * out * R() * 3.2, pz = q.dx * out * R() * 3.2, sz = near ? 1.2 + R() * 1.6 : 1.6 + R() * 2.2;
      pt.emit(P.ALUD, x, y + (0.9 + R() * 3.2) * g, z, q.dx * v + S() * 5 + px, (2.4 + R() * 6.2) * g, q.dz * v + S() * 5 + pz, sz * g, 1.3 + R() * 1.4, 1);
      // Terrones que saltan por delante del frente.
      for (let n = near ? 3 : 1; n > 0; n--) pt.emit(P.GRANO, x + S() * 3, y + 0.4 + R() * 1.6, z + S() * 3, q.dx * v * 1.3 + S() * 7 + px * 1.6, 2.5 + R() * 8, q.dz * v * 1.3 + S() * 7 + pz * 1.6, 0.04 + R() * R() * 0.2, 0.9 + R() * 0.9, 1);
    }
  }
  /** Distancia lateral a la que el brazo de ese lado alcanza un avance dado. */
  _lat(want, sd) { let a = 0.36, b = 0.96; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (this.flank(sd * m * this.half) < want) a = m; else b = m; } return this.half * (a + b) / 2; }
  _balls(dt) {
    if (!this.on) return;
    for (let i = 0; i < NB; i++) {
      let b = this.bl[i];
      if (!b) { // las primeras ruedan por todas partes y estorban; el resto son bloques menudos que saltan del borde de los brazos
        const wide = i < 32; if (R() > dt * (wide ? 5 : 3)) continue; const sd = R() < 0.5 ? -1 : 1, l0 = wide ? S() * 1.8 * this.half : sd * this._lat(this.gap + 50 * R() - 22, sd) + sd * R() * 2;
        b = this.bl[i] = { s: this.s + this.flank(l0) - (wide ? 4 + R() * 8 : R() * 3), l: l0, y: 0, vy: 2 + R() * (wide ? 4.5 : 5), h: 1, v: this.v * (1.05 + R() * 0.35) + 2, r: wide ? 0.17 + R() * R() * 0.72 : 0.08 + R() * R() * 0.36, a: R() * 6, t: 0, vl: wide ? S() * 3 : S() * 2 - sd * 0.8 }; }
      b.t += dt; b.s += b.v * dt; b.l += b.vl * dt; b.vy -= 14 * dt; b.h += b.vy * dt; if (b.h < 0) { b.h = 0; b.vy = Math.abs(b.vy) * 0.42 + R() * 2.5; }
      if (b.s < this.s - 25 || b.s > this.s + 115 || b.t > 6 || b.s > this.track.length) { this.bl[i] = null; this.balls.setMatrixAt(i, HIDE); continue; }
      const [x, z] = this._at(b.s, b.l), y = this.W.hf.base(x, z) + b.r * 0.8 + b.h; b.x = x; b.y = y; b.z = z; b.a += (b.v / Math.max(0.3, b.r)) * dt * 0.8;
      this.balls.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(v3.clone().set(this.q.dz, 0, -this.q.dx), b.a), s3.set(b.r, b.r * 0.86, b.r * 1.08)));
    }
    this.balls.instanceMatrix.needsUpdate = true;
  }
  /** Bola que toca al deportista, si la hay. */
  hit(p) { for (let i = 0; i < NB; i++) { const b = this.bl[i]; if (b && b.x !== undefined && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < (b.r + 0.4) ** 2 && Math.abs(b.y - p.y - 0.6) < b.r + 1) { this.bl[i] = null; this.balls.setMatrixAt(i, HIDE); return b; } } return null; }
  dispose() { this.group.removeFromParent(); for (const o of [this.nube.mesh, this.balls, this.pt.mesh]) o.material.dispose(); this.nube.dispose(); this.bg.dispose(); this.pt.mesh.geometry.dispose(); }
}
/** Bloque de nieve: terrón compacto con caras rotas; la superficie grumosa la pone el sombreador. */
export const clod = (detalle = 4) => rockGeometry(91, detalle, { cuts: 7, hard: 0.8, flat: 0.9, bump: 2.2 });
export const clodMat = () => mat({
  vs: ALUD_GLSL + 'out vec3 vW, vN, vO; out float vA; void main(){ mat3 m = mat3(instanceMatrix) * smoothstep(1.3, 3.6, distance(instanceMatrix[3].xyz, uCam)); vec4 w = vec4(m * position + instanceMatrix[3].xyz, 1.0); vW = w.xyz; vA = aludVer(vW.xz, 0.8); vO = position * (0.6 + length(m[0])); vN = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))); gl_Position = projectionMatrix * viewMatrix * w; }',
  fs: LIT + /* glsl */ `
  in vec3 vW, vN, vO; in float vA;
  void main(){
    gAlud = vA;     vec3 N = normalize(vN), w = pow(abs(normalize(vO)), vec3(4.0)); w /= w.x + w.y + w.z;
    vec4 t = texture(uSnowT, vO.zy * 0.34) * w.x + texture(uSnowT, vO.xz * 0.34) * w.y + texture(uSnowT, vO.xy * 0.34) * w.z, u = texture(uSnowT, vO.zy * 1.1) * w.x + texture(uSnowT, vO.xz * 1.1) * w.y + texture(uSnowT, vO.xy * 1.1) * w.z;
    vec3 n = normalize(N + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 1.1 + vec3(0.0, u.r - 0.5, u.g - 0.5) * 0.6);
    float ao = clamp(0.80 + 0.22 * N.y + (t.b - 0.5) * 0.5 + (u.b - 0.5) * 0.35, 0.4, 1.15), s = mountainSun(vW.xz, 1.0) * castShadow(vW, N), nl = sat((dot(n, uSunDir) + 0.40) / 1.40);
    vec3 c = vec3(0.80, 0.84, 0.90) * (uSunCol * s * nl * nl * mix(0.8, 1.0, ao) + ambient(normalize(n + vec3(0.0, 0.9, 0.0)), ao) + headlamp(vW, n));
    outColor = finish(applyFog(c, vW), 1.0);
  }`,
});
/** Punto del trazado que también funciona antes del inicio y después del final. */
function T0(t, s, q) { const c = clamp(s, 0.01, t.length - 0.01); t.at(c, q); q.x += q.dx * (s - c); q.z += q.dz * (s - c); return q; }
