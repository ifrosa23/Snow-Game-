// El alud: un frente que persigue al jugador ladera abajo, con cuerpo denso, nube de polvo y bolas que ruedan por delante.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { Particles, P } from '../gfx/particles.js';
import { inst, HIDE } from '../world/course.js';
import { rockGeometry } from '../gfx/geo.js';
import { clamp, lerp, smooth, damp } from '../core/util.js';

const NC = 132, NR = 15, DEEP = 34, NS = 150, NB = 96, R = Math.random, S = () => R() - 0.5;
const PRE = 150, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), ax = new THREE.Vector3();

export class Avalanche {
  constructor(world, track, { half = 38, density = 1 } = {}) {
    this.W = world; this.track = track; this.half = half; this.group = new THREE.Group(); this.pt = new Particles(3400); this.pt.k = density; this.group.add(this.pt.mesh);
    // Cuerpo: una cinta que recorre el borde del frente (los dos brazos y el fondo) y se mete hacia dentro.
    const g = (this.g = new THREE.BufferGeometry()), I = []; this.pos = new Float32Array(NC * NR * 3); this.nor = new Float32Array(NC * NR * 3); this.hh = new Float32Array(NC * NR * 4); this.dd = new Float32Array(NC * NR * 2);
    for (let j = 0; j < NC - 1; j++) for (let i = 0; i < NR - 1; i++) { const a = j * NR + i, b = a + NR; I.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setAttribute('aH', new THREE.BufferAttribute(this.hh, 4)); g.setAttribute('aD', new THREE.BufferAttribute(this.dd, 2)); g.setIndex(I);
    this.cl = new Float32Array(NS); this.cs = new Float32Array(NS); this.cc = new Float32Array(NS);
    this.mesh = new THREE.Mesh(g, mat({
      side: THREE.DoubleSide, transparent: true,
      vs: /* glsl */ `
      in vec4 aH; in vec2 aD; out vec3 vW, vN; out vec4 vH; out vec2 vD; out float vB;
      // Lóbulos: cimas redondas y grietas estrechas, como la nieve que hierve en el frente.
      float lob(vec2 q){ float a = abs(textureLod(uNoiseT, q * 0.0105, 2.0).g * 2.0 - 1.0), b = abs(textureLod(uNoiseT, q.yx * 0.024 + vec2(0.0, uTime * 0.02), 3.0).g * 2.0 - 1.0); return sqrt(a) * 0.62 + sqrt(b) * 0.38; } // con el ruido filtrado: la malla no llega a los detalles finos
      void main(){
        float e = 1.3, k = aH.x * 1.05, b = lob(aH.zw), bx = lob(aH.zw + vec2(e, 0.0)), by = lob(aH.zw + vec2(0.0, e));
        vec2 g = vec2(bx - b, by - b) * k / e; vec3 F = vec3(aD.x, 0.0, aD.y), L = vec3(-aD.y, 0.0, aD.x);
        vN = normalize(normal - (L * g.x + F * g.y) * 0.8); vB = b; vD = aD; vH = vec4(aH.x, aH.y, aH.zw);
        vW = position + vec3(0.0, aH.x * 0.42 + k * b * 0.95, 0.0); vH.x = vW.y - position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
      fs: LIT + /* glsl */ `
      in vec3 vW, vN; in vec4 vH; in vec2 vD; in float vB;
      void main(){
        vec3 N = normalize(vN); vec2 q = vH.zw, w = vec2(q.y * 0.8 + q.x * 0.6, vW.y * 1.15 + 7.0); float k = smoothstep(0.80, 0.55, N.y); // en las paredes el dibujo se pega de lado en vez de estirarse
        vec4 s0 = mix(texture(uNoiseT, q * 0.045 + uTime * 0.03), texture(uNoiseT, w * 0.045 + uTime * 0.03), k), s1 = mix(texture(uSnowT, q.yx * 0.105 + uTime * 0.05), texture(uSnowT, w * 0.105 + uTime * 0.05), k), s2 = mix(texture(uSnowT, q * 0.37 - uTime * 0.09), texture(uSnowT, w * 0.37 - uTime * 0.09), k);
        vec2 b = (s0.gb - 0.5) * 0.9 + (s1.rg - 0.5) * 1.1 + (s2.rg - 0.5) * 0.7;
        vec3 F = vec3(vD.x, 0.0, vD.y), L = vec3(-vD.y, 0.0, vD.x), n = normalize(N - mix(L * b.x + F * b.y, (F * 0.8 + L * 0.6) * b.x + vec3(0.0, b.y, 0.0), k) * 0.85);
        if (dot(n, uCam - vW) < 0.0) n = normalize(n + normalize(uCam - vW) * 0.4);
        float a = smoothstep(0.03, 0.42, vH.y + ((s1.b - 0.5) * 0.8 * (1.0 - smoothstep(0.5, 1.2, vH.y)) + (s0.b - 0.5) * 0.4) * min(1.0, vH.y * 3.0));
        if (a < 0.02) discard;
        float ao = clamp(0.50 + 0.50 * vB + (s1.b - 0.5) * 0.45 + (s2.b - 0.5) * 0.3, 0.42, 1.15), sun = mountainSun(vW.xz, 2.0 + vH.x) * castShadow(vW, n), nl = sat((dot(n, uSunDir) + 0.45) / 1.45);
        vec3 c = vec3(0.80, 0.84, 0.90) * (uSunCol * sun * nl * nl * mix(0.75, 1.0, ao) + ambient(normalize(n + vec3(0.0, 0.8, 0.0)), ao) + headlamp(vW, n));
        outColor = finish(sinQuemar(applyFog(c, vW)), a);
      }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.group.add(this.mesh);
    const bg = clod(); this.bg = bg; this.balls = inst(bg, clodMat(), NB); this.group.add(this.balls); this.bl = [];
    // Eje del alud: el trazado con el rumbo muy suavizado, para que a los lados no se pliegue en las curvas.
    const n = (this.nt = Math.ceil((track.length + 2 * PRE) / 3) + 1), A = (this.axis = new Float32Array(n * 4)), a = {}, b = {}, c = {}; for (let i = 0; i < n; i++) { const s = i * 3 - PRE; T0(track, s, a); T0(track, s - 34, b); T0(track, s + 34, c); const dx = c.x - b.x, dz = c.z - b.z, m = Math.hypot(dx, dz) || 1; A.set([a.x, a.z, dx / m, dz / m], i * 4); }
    this.q = {}; this.acc = 0; this.t = 0; this.roll = 0; this.reset(0);
  }
  reset(s) { this.s = s; this.v = 0; this.on = false; this.roll = 0; this.F = 20; this.rise = 0; this.vp = 18; this.lp = undefined; this.pt.clear(); this.bl = Array.from({ length: NB }, () => null); for (let i = 0; i < NB; i++) this.balls.setMatrixAt(i, HIDE); this.balls.instanceMatrix.needsUpdate = true; this._strip(); }
  /** ps = avance del jugador; push = agresividad 0..1. */
  update(dt, ps, push, hold = false) {
    this.t += dt; const gap = (this.gap = ps - this.s), T = this.track; if (this.lp !== undefined && dt > 0) this.vp = damp(this.vp || 0, clamp((ps - this.lp) / dt, 0, 50), 0.5, dt); this.lp = ps;
    if (this.on && !hold) {
      // Se pega si te escapas y afloja un poco si va a pillarte: siempre hay emoción.
      const want = clamp(lerp(20, 27.5, push) * 0.55 + (this.vp || 0) * 0.45 + (gap - lerp(46, 26, push)) * 0.32, 9, 46); this.v = damp(this.v, want, 1.3, dt); this.s = Math.min(T.length + 40, this.s + this.v * dt); this.roll += this.v * dt * 0.8;
    } else if (this.on) this.roll += this.v * dt * 0.5;
    if (this.on) { this.rise = Math.min(1, this.rise + dt / 2.6); this.F = damp(this.F, hold ? Math.min(gap + 14, 20 + this.rise * 60) : Math.min(150, gap + 56), 1.1, dt); this._emit(dt, ps, hold); }
    this._strip(); this._balls(dt); this.pt.update(dt);
  }
  /** Cuánto se adelanta el frente a los lados: dos brazos corren por los flancos, asoman junto al jugador y dejan un pasillo en medio. */
  flank(l) { const w = Math.min(1, Math.abs(l) / this.half), a = this.t; return smooth(0.38, 0.92, w) * (this.F + (l > 0 ? Math.sin(a * 0.83) * 12 + Math.sin(a * 1.9 + 1) * 5 : Math.sin(a * 0.71 + 2.1) * 12 + Math.sin(a * 2.1) * 5)) + Math.sin(l * 0.42 + a * 1.3) * 1.6 + Math.sin(l * 0.17 - a * 0.9) * 2.2; }
  _pt(s, q) { const A = this.axis, u = clamp((s + PRE) / 3, 0, this.nt - 1.001), i = u | 0, f = u - i, k = i * 4; q.x = A[k] + (A[k + 4] - A[k]) * f; q.z = A[k + 1] + (A[k + 5] - A[k + 1]) * f; q.dx = A[k + 2] + (A[k + 6] - A[k + 2]) * f; q.dz = A[k + 3] + (A[k + 7] - A[k + 3]) * f; return q; }
  _at(s, l) { this._pt(s, this.q); return [this.q.x - this.q.dz * l, this.q.z + this.q.dx * l]; }
  _emit(dt, ps, hold) {
    const pt = this.pt, k = (hold ? 1.3 : clamp(this.v / 22, 0.3, 1.4)) * (0.35 + 0.65 * this.rise), q = this.q, g = 0.45 + 0.55 * this.rise, gap = ps - this.s; this.acc += dt * 215 * pt.k * k;
    while (this.acc > 1) {
      // Las bocanadas salen del borde de la cinta: casi todas de los brazos, a la altura del jugador o por delante, que es donde se ven.
      this.acc--; const u = R(); let l, b, big = 0;
      if (u < 0.56) { const want = gap + 62 * R() - 26 * R(), sd = R() < 0.5 ? -1 : 1; l = sd * (this._lat(want, sd) + R() * 3 - 0.6); b = R() * 2; } else if (u < 0.76) { l = S() * 2 * this.half * 0.5; b = R() * 8 - 2; } else { l = S() * 2 * this.half * 1.15; b = 10 + R() * 62; big = 1; }
      const fl = this.flank(l), [x, z] = this._at(this.s + fl - b, l * (big ? 1 : 1 + Math.max(0, b) * 0.02)), y = this.W.hf.base(x, z), v = this.v * (big ? 0.35 + R() * 0.3 : 0.72 + R() * 0.34), out = l > 0 ? -1 : 1, near = Math.abs(this.s + fl - b - ps) < 34;
      // En los brazos el polvo se echa un poco hacia el pasillo y luego sube.
      const px = -q.dz * out * R() * 3.2, pz = q.dx * out * R() * 3.2, sz = big ? 6 + R() * 5 : near ? 1.9 + R() * 2.6 : 2.6 + R() * 3.6;
      pt.emit(P.ALUD, x, y + ((big ? 5 : 0.9) + R() * (big ? 9 : 3.2)) * g, z, q.dx * v + S() * 5 + px, ((big ? 4 : 2.4) + R() * 6.2) * g, q.dz * v + S() * 5 + pz, sz * g, (big ? 2.2 : 1.3) + R() * 1.4, big ? 0.72 : 1);
      // Terrones que saltan por delante del frente.
      if (!big) for (let n = near ? 3 : 1; n > 0; n--) pt.emit(P.GRANO, x + S() * 3, y + 0.4 + R() * 1.6, z + S() * 3, q.dx * v * 1.3 + S() * 7 + px * 1.6, 2.5 + R() * 8, q.dz * v * 1.3 + S() * 7 + pz * 1.6, 0.04 + R() * R() * 0.2, 0.9 + R() * 0.9, 1);
    }
  }
  /** Distancia lateral a la que el brazo de ese lado alcanza un avance dado. */
  _lat(want, sd) { let a = 0.36, b = 0.96; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (this.flank(sd * m * this.half) < want) a = m; else b = m; } return this.half * (a + b) / 2; }
  /** Recorre el borde del frente a pasos iguales y levanta la cinta hacia dentro, con su altura y su normal. */
  _strip() {
    if (this.lazy) return; const { pos, nor, hh, dd, W, half, cl, cs, cc } = this, q = this.q; this.mesh.visible = this.on; if (!this.on) return;
    for (let i = 0; i < NS; i++) { const l = (cl[i] = ((i / (NS - 1)) * 2 - 1) * half * 0.93); cs[i] = this.flank(l); cc[i] = i ? cc[i - 1] + Math.hypot(l - cl[i - 1], cs[i] - cs[i - 1]) : 0; }
    const len = cc[NS - 1], K = this.rise * clamp(0.5 + this.v / 28, 0.3, 1.15), al = smooth(0.06, 0.5, this.rise); let k = 0;
    for (let j = 0; j < NC; j++) {
      const a = (j / (NC - 1)) * len; while (k < NS - 2 && cc[k + 1] < a) k++;
      const f = clamp((a - cc[k]) / (cc[k + 1] - cc[k] || 1)), l0 = lerp(cl[k], cl[k + 1], f), s0 = lerp(cs[k], cs[k + 1], f), i0 = Math.max(0, k - 3), i1 = Math.min(NS - 1, k + 4), dl = cl[i1] - cl[i0], ds = cs[i1] - cs[i0], m = Math.hypot(dl, ds) || 1, nl = ds / m, ns = -dl / m, end = Math.min(a, len - a);
      const tall = lerp(4.4, 9.2, smooth(this.F * 0.95, 0, s0)) * K; this._pt(this.s + s0, q); const h0 = W.hf.base(q.x - q.dz * l0, q.z + q.dx * l0), lz = l0 + nl * DEEP; this._pt(this.s + s0 + ns * DEEP, q);
      const deep = DEEP * Math.min(1, 20 / (1 + Math.abs(W.hf.base(q.x - q.dz * lz, q.z + q.dx * lz) - h0))); // en los cortados la cinta es más estrecha para no estirarse por la pared
      for (let i = 0; i < NR; i++) {
        const u = i / (NR - 1), d = deep * Math.pow(u, 1.75), n = j * NR + i, l = l0 + nl * d, s = this.s + s0 + ns * d, x3 = n * 3, x4 = n * 4; this._pt(s, q);
        const x = (pos[x3] = q.x - q.dz * l), z = (pos[x3 + 2] = q.z + q.dx * l), e = Math.min(d, end * 0.8), h = tall * (1 - Math.exp(-e / 2.4)) * (1 - 0.45 * u);
        pos[x3 + 1] = W.hf.base(x, z) - 0.05; hh[x4] = h; hh[x4 + 1] = Math.min(e * 0.42, (1 - u) * 4, 1.4) * al; hh[x4 + 2] = l; hh[x4 + 3] = s - this.roll; dd[n * 2] = q.dx; dd[n * 2 + 1] = q.dz;
      }
    }
    // Normal suave de la envolvente (terreno + altura); los bultos los añade el sombreador.
    for (let j = 0; j < NC; j++) for (let i = 0; i < NR; i++) {
      const n = j * NR + i, a = (j ? n - NR : n), b = (j < NC - 1 ? n + NR : n), c = i ? n - 1 : n, d = i < NR - 1 ? n + 1 : n, H = (t) => pos[t * 3 + 1] + hh[t * 4] * 0.95;
      const ux = pos[b * 3] - pos[a * 3], uy = H(b) - H(a), uz = pos[b * 3 + 2] - pos[a * 3 + 2], vx = pos[d * 3] - pos[c * 3], vy = H(d) - H(c), vz = pos[d * 3 + 2] - pos[c * 3 + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const m = (y < 0 ? -1 : 1) / (Math.hypot(x, y, z) || 1); nor[n * 3] = x * m; nor[n * 3 + 1] = y * m; nor[n * 3 + 2] = z * m;
    }
    for (const n of ['position', 'normal', 'aH', 'aD']) this.g.attributes[n].needsUpdate = true;
  }
  _balls(dt) {
    if (!this.on) return;
    for (let i = 0; i < NB; i++) {
      let b = this.bl[i];
      if (!b) { // las primeras ruedan por todas partes y estorban; el resto son bloques menudos que saltan del borde de los brazos
        const wide = i < 32; if (R() > dt * (wide ? 5 : 3)) continue; const sd = R() < 0.5 ? -1 : 1, l0 = wide ? S() * 1.8 * this.half : sd * this._lat(this.gap + 50 * R() - 22, sd) + sd * R() * 2;
        b = this.bl[i] = { s: this.s + this.flank(l0) - (wide ? 4 + R() * 8 : R() * 3), l: l0, y: 0, vy: 3 + R() * (wide ? 6 : 5), h: 1, v: this.v * (1.05 + R() * 0.35) + 2, r: wide ? 0.22 + R() * R() * 1.05 : 0.09 + R() * R() * 0.42, a: R() * 6, t: 0, vl: wide ? S() * 3 : S() * 2 - sd * 0.8 }; }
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
/** Bloque de nieve: terrón compacto con caras rotas; la superficie grumosa la pone el sombreador. */
const clod = () => rockGeometry(91, 4, { cuts: 7, hard: 0.8, flat: 0.9, bump: 2.2 });
const clodMat = () => mat({
  vs: 'out vec3 vW, vN, vO; void main(){ mat3 m = mat3(instanceMatrix); vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; vO = position * (0.6 + length(m[0])); vN = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))); gl_Position = projectionMatrix * viewMatrix * w; }',
  fs: LIT + /* glsl */ `
  in vec3 vW, vN, vO;
  void main(){
    vec3 N = normalize(vN), w = pow(abs(normalize(vO)), vec3(4.0)); w /= w.x + w.y + w.z;
    vec4 t = texture(uSnowT, vO.zy * 0.34) * w.x + texture(uSnowT, vO.xz * 0.34) * w.y + texture(uSnowT, vO.xy * 0.34) * w.z, u = texture(uSnowT, vO.zy * 1.1) * w.x + texture(uSnowT, vO.xz * 1.1) * w.y + texture(uSnowT, vO.xy * 1.1) * w.z;
    vec3 n = normalize(N + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 1.1 + vec3(0.0, u.r - 0.5, u.g - 0.5) * 0.6);
    float ao = clamp(0.80 + 0.22 * N.y + (t.b - 0.5) * 0.5 + (u.b - 0.5) * 0.35, 0.4, 1.15), s = mountainSun(vW.xz, 1.0) * castShadow(vW, N), nl = sat((dot(n, uSunDir) + 0.40) / 1.40);
    vec3 c = vec3(0.80, 0.84, 0.90) * (uSunCol * s * nl * nl * mix(0.8, 1.0, ao) + ambient(normalize(n + vec3(0.0, 0.9, 0.0)), ao) + headlamp(vW, n));
    outColor = finish(applyFog(c, vW), 1.0);
  }`,
});
/** Punto del trazado que también funciona antes del inicio y después del final. */
function T0(t, s, q) { const c = clamp(s, 0.01, t.length - 0.01); t.at(c, q); q.x += q.dx * (s - c); q.z += q.dz * (s - c); return q; }
