// Lo que se monta para cada evento: arcos, puertas, aros, dianas, vallas con patrocinadores del valle y muñecos de nieve.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { GeoB, propMaterial, rgb } from '../gfx/geo.js';
import { castShadow, SHADOW_LAYER } from '../gfx/shadows.js';
import { rng, clamp, TAU } from '../core/util.js';

const C = { red: rgb(0xd8232a), blue: rgb(0x1f6fd6), white: rgb(0xf2f4f5), black: rgb(0x17191c), yellow: rgb(0xffc21a), orange: rgb(0xff6a13), green: rgb(0x2fa84f), steel: rgb(0x9aa4ad), snow: [0.74, 0.76, 0.80], navy: rgb(0x14233c), pink: rgb(0xe64a9b) };
export const TINT = { rojo: C.red, azul: C.blue, amarillo: C.yellow, verde: C.green, naranja: C.orange, gris: rgb(0x8b95a0) };

/** Material con textura (letreros). Las caras traseras muestran el mismo rótulo sin invertir. */
export function signMat(tex, { alpha = 1 } = {}) {
  return mat({
    side: THREE.DoubleSide, uniforms: { uTex: { value: tex }, uAl: { value: alpha } }, transparent: alpha < 1,
    vs: 'out vec2 vUv; out vec3 vW, vN; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fs: LIT + 'uniform sampler2D uTex; uniform float uAl; in vec2 vUv; in vec3 vW, vN; void main(){ vec3 n = normalize(vN); vec2 u = vUv; if (!gl_FrontFacing) { n = -n; u.x = 1.0 - u.x; } vec4 t = texture(uTex, u); if (t.a < 0.4) discard; vec3 a = pow(t.rgb, vec3(2.2)); vec3 c = lit(a, n, vW, 2.5, 1.0, 0.7, 0.1, 0.25) + a * uNight * 0.35; outColor = finish(applyFog(c, vW), uAl); }',
  });
}
/** Lienzo con texto; devuelve textura. */
export function label(text, { w = 1024, h = 128, bg = '#d8232a', fg = '#fff', font = 'italic 800 {h}px "Barlow Condensed", sans-serif', k = 0.78, stripe = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (stripe) { g.fillStyle = stripe; for (const x of [0, w - h * 1.5]) for (let i = 0; i < 3; i++) { g.beginPath(); const o = x + i * h * 0.5; g.moveTo(o + h * 0.3, 0); g.lineTo(o + h * 0.55, 0); g.lineTo(o + h * 0.25, h); g.lineTo(o, h); g.fill(); } }
  let s = h * k; g.font = font.replace('{h}', s | 0); const max = w - (stripe ? h * 3.4 : h * 0.6), m = g.measureText(text).width; if (m > max) { s *= max / m; g.font = font.replace('{h}', s | 0); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h * 0.53);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export const SPONSORS = [['QUESOS ROYA', '#f0b429', '#22180a'], ['HOTEL IBÓN HELADO', '#12497a', '#eaf6ff'], ['CHOCOLATES UMBRÍA', '#4a2413', '#ffe2b8'], ['ESQUÍS LOBATO', '#f2f4f5', '#c3162b'], ['RADIO VALDENIEVE 97.3', '#c3162b', '#fff'], ['CALDO DE LA ABUELA', '#2f7d4c', '#fff4cf'], ['GUANTES MARMOTA', '#e8590c', '#fff'], ['SOCORRO ALUD 112', '#14233c', '#ffd23a']];

const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

function inst(geo, material, n, shadow = true) {
  const m = new THREE.InstancedMesh(geo, material, n); m.frustumCulled = false; const col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); geo.setAttribute('aTint', col); m.tint = col;
  for (let i = 0; i < n; i++) m.setMatrixAt(i, HIDE);
  if (shadow) { const d = new THREE.InstancedMesh(geo, mat({ side: THREE.DoubleSide, colorWrite: false, defines: { SHADOWS: 0 }, vs: 'void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' }), n); d.instanceMatrix = m.instanceMatrix; d.frustumCulled = false; d.layers.set(SHADOW_LAYER); m.add(d); }
  return m;
}
const T_ = (k = 1) => [-k, 0, 0]; // color que se sustituye por el tinte de la instancia

/** Aro hinchable de radio 1: doce gajos con la costura hundida y un ribete blanco a cada lado. */
function aro() {
  const b = new GeoB(), G = 12, SEG = 14, k = 0.054, rt = (f) => { const d = Math.min(f, 1 - f) / 0.055; return k * (1 - 0.2 * Math.exp(-d * d) + 0.05 * Math.sin(f * Math.PI)); };
  // Cada tramo repite sus bordes para que el cambio de color salga limpio.
  const cut = [[0, 0.016, T_(0.22)], [0.016, 0.06, T_(0.9)], [0.06, 0.13, C.white], [0.13, 0.3, T_()], [0.3, 0.5, T_()], [0.5, 0.7, T_()], [0.7, 0.87, T_()], [0.87, 0.94, C.white], [0.94, 0.984, T_(0.9)], [0.984, 1, T_(0.22)]];
  for (let g = 0; g < G; g++) for (const [f0, f1, col] of cut) {
    const o = b.p.length / 3, n = f1 - f0 > 0.1 ? 2 : 1;
    for (let i = 0; i <= n; i++) {
      const f = f0 + ((f1 - f0) * i) / n, a = ((g + f) / G) * TAU, r = rt(f), dr = ((rt(Math.min(1, f + 0.004)) - rt(Math.max(0, f - 0.004))) / 0.008) * (G / TAU), ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j <= SEG; j++) { const h = (j / SEG) * TAU, c = Math.cos(h), s = Math.sin(h); b.vert(ca * (1 + r * c), sa * (1 + r * c), r * s, ca * c + sa * dr, sa * c - ca * dr, s, col, 0.8, 0.2); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < SEG; j++) { const q = o + i * (SEG + 1) + j, w = q + SEG + 1; b.i.push(q, w, q + 1, q + 1, w, w + 1); }
  }
  return b.build();
}
/** Geometrías que comparten todos los eventos; se crean una vez. */
let K = null;
function kit() {
  if (K) return K; K = {};
  { const b = new GeoB(); // palo de puerta con paño: el origen es la base; el paño mira a ±z
    b.cyl(0.045, 0.035, 2.5, 6, -0.62, -0.5, 0, T_(0.9)); b.cyl(0.045, 0.035, 2.5, 6, 0.62, -0.5, 0, T_(0.9));
    for (const s of [1, -1]) b.quad([-0.6 * s, 0.75, 0.02 * s], [0.6 * s, 0.75, 0.02 * s], [0.6 * s, 1.75, 0.02 * s], [-0.6 * s, 1.75, 0.02 * s], T_(), 0.1, 0);
    for (const s of [1, -1]) b.quad([-0.6 * s, 1.18, 0.03 * s], [0.6 * s, 1.18, 0.03 * s], [0.6 * s, 1.36, 0.03 * s], [-0.6 * s, 1.36, 0.03 * s], C.white, 0.1, 0);
    K.gate = b.build(); }
  K.ring = aro();
  { const b = new GeoB(); b.ball(0.62, 0, 0.5, 0, C.snow, { sy: 0.92, seg: 14 }).ball(0.44, 0, 1.28, 0, C.snow, { seg: 14 }).ball(0.31, 0, 1.86, 0, C.snow, { seg: 14 });
    b.cyl(0.05, 0.005, 0.34, 7, 0, 1.86, 0.27, C.orange, { rx: Math.PI / 2 }); for (const x of [-0.11, 0.11]) b.ball(0.035, x, 1.95, 0.275, C.black, { seg: 6 }); for (const y of [1.15, 1.32, 1.48]) b.ball(0.032, 0, y, 0.43 - Math.abs(y - 1.3) * 0.2, C.black, { seg: 6 });
    b.cyl(0.38, 0.38, 0.05, 14, 0, 2.08, 0, C.black); b.cyl(0.24, 0.22, 0.34, 14, 0, 2.1, 0, C.black); b.cyl(0.245, 0.24, 0.07, 14, 0, 2.13, 0, T_());
    b.tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return [Math.cos(a) * 0.32, 1.6 + Math.sin(a * 2) * 0.02, Math.sin(a) * 0.32]; }), 0.075, 6, T_()); b.box(0.13, 0.5, 0.05, 0.2, 1.36, 0.36, T_(), { rx: -0.2 });
    for (const s of [1, -1]) b.bar([s * 0.38, 1.36, 0], [s * 0.95, 1.72, 0.12], 0.026, rgb(0x4a3020), 5); K.man = b.build(); }
  { const b = new GeoB(); b.ball(1, 0, 0, 0, C.snow, { seg: 18 }); K.ball = b.build(); }
  { const b = new GeoB(); b.cyl(0.38, 0.38, 0.05, 12, 0, -0.1, 0, C.black); b.cyl(0.24, 0.22, 0.34, 12, 0, -0.08, 0, C.black); K.hat = b.build(); }
  { const b = new GeoB(); b.cyl(0.055, 0.005, 0.4, 7, 0, -0.2, 0, C.orange); K.carrot = b.build(); }
  { const b = new GeoB(); // cencerro
    b.lathe([[0.02, 0.34], [0.1, 0.33], [0.15, 0.24], [0.17, 0.1], [0.23, 0], [0.2, 0.01], [0.14, 0.1]], 14, C.yellow, { em: 0.35 }).ball(0.05, 0, -0.01, 0, C.steel, { seg: 8 }); b.tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; return [Math.cos(a) * 0.1, 0.34 + Math.sin(a) * 0.1, 0]; }), 0.02, 5, C.steel); K.bell = b.build(); }
  K.mGate = propMaterial({ instanced: true, tint: true, rough: 0.6, spec: 0.15, double: true, day: 0.12 }); K.mRing = propMaterial({ instanced: true, tint: true, rough: 0.42, spec: 0.4, day: 0.2, above: 60 }); K.mSolid = propMaterial({ rough: 0.55, spec: 0.2, double: true }); K.mBall = propMaterial({ instanced: true, tint: true, rough: 0.9, spec: 0.03 });
  return K;
}
export { kit, inst, HIDE };

/** Conjunto de piezas de un evento. Todo cuelga de `group` y se libera con dispose(). */
export class Course {
  constructor(hf) { this.hf = hf; this.group = new THREE.Group(); this.k = kit(); this.gates = null; this.rings = null; this.texs = []; this.own = []; this.t = 0; }
  _mesh(g, m, shadow = true) { const o = new THREE.Mesh(g, m); if (shadow) castShadow(o); this.group.add(o); this.own.push(g); return o; }

  /** Arco hinchable de lado a lado con rótulo. */
  arch(x, z, yaw, w, text, col = 'red', bg = null) {
    const { hf } = this, rx = -Math.cos(yaw), rz = Math.sin(yaw), h = clamp(w * 0.34, 5.6, 8), A = C[col] || C.red, b = new GeoB(), yl = hf.at(x - rx * w / 2, z - rz * w / 2), yr = hf.at(x + rx * w / 2, z + rz * w / 2), y0 = hf.at(x, z), pts = [], base = Math.min(yl, yr);
    const top = Math.max(y0, (yl + yr) / 2) + h; void base;
    for (let i = 0; i <= 28; i++) { const t = i / 28, a = t * Math.PI, cx = -Math.cos(a), sx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.42), sy = Math.pow(Math.sin(a), 0.5), g = t < 0.5 ? yl : yr; pts.push([x + rx * sx * w / 2, g - 0.5 + (top - g + 0.5) * sy, z + rz * sx * w / 2]); }
    b.tube(pts, 0.72, 14, (t) => { const k = Math.abs(t - 0.5); return k > 0.40 ? C.black : k > 0.27 ? C.white : A; }, { sn: 0.25 });
    this._mesh(b.build(), this.k.mSolid);
    const tx = label(text, { bg: bg || { red: '#d8232a', blue: '#1f6fd6', green: '#2fa84f', orange: '#ff6a13', black: '#17191c', yellow: '#ffc21a' }[col] || '#d8232a', fg: col === 'yellow' ? '#17191c' : '#fff', stripe: '#ffffff' }); this.texs.push(tx);
    const bw = Math.min(w * 0.72, 13), bh = bw / 8, pg = new THREE.PlaneGeometry(bw, bh), p = this._mesh(pg, signMat(tx), true); p.position.set(x, top - 1.05 - bh / 2, z); p.rotation.y = yaw + Math.PI; this.own.push(p.material);
    return top;
  }
  /** Vallas publicitarias a ambos lados entre s0 y s1 de un trazado. */
  boards(track, s0, s1, half, seed = 1) {
    const r = rng(seed), q = {}, by = new Map();
    for (let s = s0; s < s1; s += 6.2) for (const sd of [-1, 1]) { const i = (r() * SPONSORS.length) | 0; (by.get(i) || by.set(i, []).get(i)).push([s, sd]); }
    for (const [i, list] of by) {
      const [t, bg, fg] = SPONSORS[i], tx = label(t, { w: 768, h: 128, bg, fg, k: 0.62 }), P = [], N = [], U = [], I = []; this.texs.push(tx);
      for (const [s, sd] of list) {
        const p = [s - 2.9, s + 2.9].map((e) => { track.at(clamp(e, 0, track.length), q); const x = q.x - q.dz * half * sd, z = q.z + q.dx * half * sd; return [x, this.hf.at(x, z), z, q.dz * sd, -q.dx * sd]; }), k = P.length / 3, fl = sd > 0 ? 1 : 0;
        for (const [j, a] of p.entries()) for (const h of [0.12, 1.1]) { P.push(a[0], a[1] + h, a[2]); N.push(a[3], 0.05, a[4]); U.push(j ? fl : 1 - fl, h > 1 ? 1 : 0); }
        if (sd > 0) I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); else I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere();
      const m = signMat(tx); this.own.push(m); this._mesh(g, m);
    }
  }
  /** list: [{ x, z, yaw, w }] — dos paños por puerta. */
  setGates(list) {
    const g = this.k.gate.clone(); this.own.push(g); this.gates = inst(g, this.k.mGate, list.length * 2); this.gl = list; this.group.add(this.gates);
    list.forEach((o, i) => { for (const [j, sd] of [[0, -1], [1, 1]]) { const x = o.x - Math.cos(o.yaw) * sd * o.w / 2, z = o.z + Math.sin(o.yaw) * sd * o.w / 2; this.gates.setMatrixAt(i * 2 + j, m4.compose(v3.set(x, this.hf.at(x, z), z), q4.setFromAxisAngle(Y, o.yaw), s3.set(1.15, 1.15, 1.15))); } this.gate(i, i & 1 ? 'azul' : 'rojo'); });
    this.gates.instanceMatrix.needsUpdate = true;
  }
  gate(i, c) { const t = TINT[c]; if (!this.gates || !t) return; for (const j of [0, 1]) this.gates.tint.setXYZ(i * 2 + j, ...t); this.gates.tint.needsUpdate = true; }
  /** list: [{ x, y, z, r, dir:[x,y,z] }] */
  setRings(list) {
    const g = this.k.ring.clone(); this.own.push(g); this.rings = inst(g, this.k.mRing, list.length, false); this.rl = list; this.group.add(this.rings);
    list.forEach((o, i) => { this._ring(i, 1); this.ring(i, 'azul'); });
  }
  _ring(i, k) { const o = this.rl[i]; this.rings.setMatrixAt(i, m4.compose(v3.set(o.x, o.y, o.z), q4.setFromUnitVectors(Z, new THREE.Vector3(...o.dir).normalize()), s3.setScalar(o.r * k))); this.rings.instanceMatrix.needsUpdate = true; }
  ring(i, c) { const t = TINT[c]; if (!this.rings || !t || !this.rl[i]) return; this.rings.tint.setXYZ(i, ...t); this.rings.tint.needsUpdate = true; }
  /** Diana pintada sobre la nieve. */
  target(x, z, R = 24) {
    const b = new GeoB(), hf = this.hf, bands = [[0.12, C.yellow], [0.34, C.red], [0.56, C.white], [0.78, C.blue], [1, C.white]], S = 56; let r0 = 0;
    for (const [k, c] of bands) { const n = Math.max(1, Math.round((k - r0) * 12)); for (let i = 0; i < n; i++) { const a = R * (r0 + ((k - r0) * i) / n), e = R * (r0 + ((k - r0) * (i + 1)) / n); for (let j = 0; j < S; j++) { const u = (j / S) * TAU, w = ((j + 1) / S) * TAU, P = (r, g) => { const X = x + Math.cos(g) * r, Zz = z + Math.sin(g) * r; return [X, hf.at(X, Zz) + 0.05, Zz]; }; b.quad(P(a, w), P(e, w), P(e, u), P(a, u), c.map((v) => v * 0.8), 0.05); } } r0 = k; }
    const m = propMaterial({ rough: 0.9, spec: 0.02, transparent: true, double: true }); m.uniforms.uFade.value = 0.82; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6; m.depthWrite = false; this.own.push(m);
    const o = this._mesh(b.build(), m, false); o.renderOrder = 20; return o;
  }
  update(dt, next = -1) { this.t += dt; if (this.rings && next >= 0 && next < this.rl.length) { this._ring(next, 1 + 0.05 * Math.sin(this.t * 5)); } }
  dispose() { this.group.removeFromParent(); this.texs.forEach((t) => t.dispose()); this.own.forEach((o) => o.dispose()); }
}

/** Muñecos de nieve que revientan, y los trozos que saltan. */
export class Snowmen {
  constructor(world, list, fx) {
    this.W = world; this.fx = fx; this.k = kit(); this.list = list; this.fell = []; this.group = new THREE.Group(); this.left = list.length;
    this.g = this.k.man.clone(); this.m = inst(this.g, this.k.mBall, list.length); this.m.material.side = THREE.DoubleSide; this.group.add(this.m);
    const cols = Object.values(TINT); list.forEach((o, i) => { o.y = world.hf.at(o.x, o.z); o.on = true; o.i = i; o.s ||= 1; this.m.tint.setXYZ(i, ...cols[i % cols.length]); this._set(o); }); this.m.instanceMatrix.needsUpdate = true;
    this.bits = []; this.pools = [['ball', 90], ['hat', 14], ['carrot', 14]].map(([n, c]) => { const g = this.k[n].clone(), m = inst(g, this.k.mBall, c); this.group.add(m); return { m, g, n: c, i: 0, it: Array(c).fill(null) }; });
  }
  _set(o) { if (o.on) this.m.setMatrixAt(o.i, m4.compose(v3.set(o.x, o.y - 0.08, o.z), q4.setFromAxisAngle(Y, o.yaw || 0), s3.setScalar(o.s))); else this.m.setMatrixAt(o.i, HIDE); }
  _bit(k, x, y, z, vx, vy, vz, s) { const P = this.pools[k], i = P.i; P.i = (i + 1) % P.n; P.it[i] = { x, y, z, vx, vy, vz, s, t: 0, a: Math.random() * 6, w: (Math.random() - 0.5) * 14, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize() }; }
  smash(o, v) {
    o.on = false; this.left--; this._set(o); this.m.instanceMatrix.needsUpdate = true; const R = () => Math.random() - 0.5, s = o.s;
    for (let i = 0; i < 9; i++) this._bit(0, o.x + R() * 0.5, o.y + (0.4 + Math.random() * 1.6) * s, o.z + R() * 0.5, v.x * (0.5 + Math.random() * 0.5) + R() * 6, 2.5 + Math.random() * 5, v.z * (0.5 + Math.random() * 0.5) + R() * 6, (0.1 + Math.random() * 0.22) * s);
    this._bit(1, o.x, o.y + 2.2 * s, o.z, v.x * 0.35 + R() * 3, 6 + Math.random() * 4, v.z * 0.35 + R() * 3, s); this._bit(2, o.x, o.y + 1.8 * s, o.z, v.x * 0.8 + R() * 4, 4 + Math.random() * 3, v.z * 0.8 + R() * 4, s);
    this.fx.burst(o.x, o.y + 0.7, o.z, v.x, v.z, 1.1, 1, 0.8);
  }
  /** Devuelve los que toca el deportista en este paso. */
  touch(r, rad = 1.0) {
    const h = this.fell; this.fell = [];
    for (const o of this.list) if (o.on) { const dx = o.x - r.p.x, dz = o.z - r.p.z; if (dx * dx + dz * dz < (rad + 0.5 * o.s) ** 2 && r.p.y - o.y < 2.4 * o.s && r.p.y - o.y > -1.5) { this.smash(o, r.v); h.push(o); this._domino(o, r.v); } }
    return h;
  }
  /** El que revienta se lleva por delante a los que tiene pegados: bolos y muros caen en cadena. */
  _domino(o, v) { for (const b of this.list) if (b.on && !b.due) { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz); if (d < 2.7 && dx * v.x + dz * v.z > -0.25 * d * Math.hypot(v.x, v.z)) { b.due = 0.05 + d * 0.035; b.dv = { x: v.x * 0.72 + (dx / d) * 5, z: v.z * 0.72 + (dz / d) * 5 }; } } }
  reset() { this.fell = []; this.list.forEach((o) => (o.due = 0)); this.left = this.list.length; for (const o of this.list) { o.on = true; this._set(o); } this.m.instanceMatrix.needsUpdate = true; this.pools.forEach((P) => P.it.fill(null)); }
  update(dt) {
    for (const o of this.list) if (o.due) { o.due -= dt; if (o.due <= 0) { o.due = 0; if (o.on) { this.smash(o, o.dv); this.fell.push(o); if (Math.hypot(o.dv.x, o.dv.z) > 4) this._domino(o, o.dv); } } }
    for (const P of this.pools) {
      let ch = false;
      for (let i = 0; i < P.n; i++) {
        const b = P.it[i]; if (!b) continue; ch = true; b.t += dt; if (b.t > 7) { P.it[i] = null; P.m.setMatrixAt(i, HIDE); continue; }
        b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.w * dt; const h = this.W.hf.at(b.x, b.z) + b.s * 0.5;
        if (b.y < h) { b.y = h; if (b.vy < 0) b.vy *= -0.32; const k = Math.exp(-2.4 * dt); b.vx *= k; b.vz *= k; b.w *= k; }
        P.m.setMatrixAt(i, m4.compose(v3.set(b.x, b.y - Math.max(0, b.t - 5.5) * 0.3, b.z), q4.setFromAxisAngle(b.ax, b.a), s3.setScalar(b.s)));
      }
      if (ch) P.m.instanceMatrix.needsUpdate = true;
    }
  }
  dispose() { this.group.removeFromParent(); this.g.dispose(); this.pools.forEach((P) => P.g.dispose()); }
}
