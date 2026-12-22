// Gente que no compite: quienes suben en el telesilla, vecinos de paseo, la clase de esquí, quien descansa al borde de la pista y la chiquillería a bolazos.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { GeoB } from '../gfx/geo.js';
import { clamp, damp, wrapPi, TAU } from '../core/util.js';

// ---------------------------------------------------------------- Telesillas
const CHA = 0, PAN = 1, CAS = 2, PIEL = 3, NEG = 4, TAB = 5, BRA = 1, PIE = 2; // prenda; miembro que se mueve
/** Cuatro ocupantes sentados en el marco de la silla. aCol = prenda, plaza y miembro; aMat = 1 solo esquí, 2 solo tabla. */
function ocupantes(hi) {
  const b = new GeoB(), c = (p, k, m = 0) => [p, k, m], t = (em) => ({ em }); let k;
  for (k = 0; k < 4; k++) {
    const X = (k - 1.5) * 0.505, dx = [0.02, -0.015, 0.01, -0.02][k];
    if (!hi) { b.box(0.34, 0.58, 0.24, X, -2.18, -0.12, c(CHA, k)).box(0.21, 0.26, 0.23, X, -1.70, -0.08, c(CAS, k)).box(0.30, 0.15, 0.52, X, -2.42, 0.18, c(PAN, k)).box(0.27, 0.52, 0.14, X, -2.66, 0.45, c(PAN, k, PIE)).box(0.30, 0.03, 1.62, X, -2.97, 0.62, c(TAB, k, PIE)); continue; }
    b.bar([X, -2.47, -0.07], [X, -2.20, -0.12], 0.178, c(CHA, k), 9, { r1: 0.168 }).bar([X, -2.20, -0.12], [X, -1.95, -0.13], 0.168, c(CHA, k), 9, { r1: 0.182 }).ball(0.192, X, -1.95, -0.13, c(CHA, k), { sy: 0.62, sz: 0.80, seg: 10 }).bar([X, -1.90, -0.11], [X, -1.78, -0.09], 0.092, c(PAN, k), 8, { r1: 0.082 });
    b.ball(0.112, X + dx, -1.70, -0.07, c(PIEL, k), { sy: 1.1, seg: 8 }).ball(0.142, X + dx, -1.665, -0.095, c(CAS, k), { sz: 1.08, seg: 10 }).box(0.17, 0.085, 0.05, X + dx, -1.70, 0.035, c(NEG, k), { taper: 0.9 });
    for (const s of [1, -1]) {
      const br = s < 0 ? BRA : 0; b.bar([X + s * 0.165, -1.93, -0.13], [X + s * 0.215, -2.21, -0.03], 0.078, c(CHA, k, br), 7, { r1: 0.066 }).ball(0.067, X + s * 0.215, -2.21, -0.03, c(CHA, k, br), { seg: 6 }).bar([X + s * 0.215, -2.21, -0.03], [X + s * 0.13, -2.13, 0.32], 0.066, c(CHA, k, br), 7, { r1: 0.050 }).ball(0.056, X + s * 0.125, -2.115, 0.37, c(NEG, k, br), { seg: 6 });
      b.bar([X + s * 0.085, -2.45, -0.06], [X + s * 0.105, -2.42, 0.40], 0.090, c(PAN, k), 7, { r1: 0.080 }).ball(0.081, X + s * 0.105, -2.42, 0.40, c(PAN, k), { seg: 7 }).bar([X + s * 0.105, -2.42, 0.40], [X + s * 0.105, -2.80, 0.46], 0.078, c(PAN, k, PIE), 7, { r1: 0.074 }).box(0.105, 0.17, 0.27, X + s * 0.105, -2.875, 0.50, c(NEG, k, PIE), { taper: 0.88 });
      b.box(0.088, 0.018, 1.36, X + s * 0.105, -2.972, 0.50, c(TAB, k, PIE), t(1)).box(0.086, 0.016, 0.22, X + s * 0.105, -2.945, 1.27, c(TAB, k, PIE), { em: 1, rx: -0.28 }).box(0.05, 0.05, 0.12, X + s * 0.105, -2.945, 0.66, c(NEG, k, PIE), t(1)).box(0.05, 0.05, 0.10, X + s * 0.105, -2.945, 0.31, c(NEG, k, PIE), t(1));
      b.bar([X + s * 0.12, -2.10, 0.41], [X + s * 0.20, -2.62, 0.30], 0.008, c(NEG, k), 3, t(1));
    }
    b.push(X, -2.975, 0.50, 0.42, 0, 0.10).box(0.265, 0.02, 1.10, 0, 0, 0, c(TAB, k, PIE), t(2)); for (const s of [1, -1]) b.box(0.23, 0.018, 0.20, 0, 0.022, s * 0.63, c(TAB, k, PIE), { em: 2, rx: -s * 0.30 }); b.box(0.2, 0.05, 0.12, 0, 0.03, 0.18, c(NEG, k, PIE), t(2)).box(0.2, 0.05, 0.12, 0, 0.03, -0.24, c(NEG, k, PIE), t(2)).pop();
  }
  return b.build();
}

class Viajeros {
  constructor(max, geo, m) {
    this.max = max; this.n = 0; const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'aCol', 'aMat']) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); this.V = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.V.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iV', this.V);
    this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  end() { const v = this.n > 0; this.mesh.visible = v; this.mesh.count = this.n; if (v) for (const [a, k] of [[this.mesh.instanceMatrix, 16], [this.V, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; } }
}

const MAT_VIAJE = () => mat({
  vs: /* glsl */ `in vec3 aCol; in vec2 aMat; in vec4 iV; out vec3 vN, vW; flat out vec3 vC; flat out float vP;
  float az(float a){ return fract(sin(a * 91.7 + iV.x * 47.3) * 4375.5); }
  void main(){
    float k = aCol.y, s = az(k + 1.0), tabla = step(0.62, az(k + 11.0)); // ¿va alguien en esta plaza?, ¿esquí o tabla?
    if (s > iV.y || (aMat.x > 0.5 && abs(aMat.x - 1.0 - tabla) > 0.5)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec3 p = position, n = normal; int m = int(aCol.z + 0.5), q = int(aCol.x + 0.5); float X = (k - 1.5) * 0.505, u = uTime + s * 40.0;
    if (m == ${PIE}) { float a = 0.10 * sin(u * 1.3) * smoothstep(-2.42, -2.7, p.y) * (0.5 + az(k + 3.0)), c = cos(a), e = sin(a); mat2 R = mat2(c, e, -e, c); p.yz = vec2(-2.42, 0.40) + R * (p.yz - vec2(-2.42, 0.40)); n.yz = R * n.yz; }
    if (m == ${BRA}) { float h = iV.z * step(0.35, az(k + 5.0)), a = -2.0 * h, c = cos(a), e = sin(a); mat2 R = mat2(c, e, -e, c); p.yz = vec2(-1.95, -0.13) + R * (p.yz - vec2(-1.95, -0.13)); n.yz = R * n.yz; p.x += h * (0.16 * sin(u * 9.0) - 0.05) * smoothstep(-1.95, -1.3, p.y); }
    if (p.y > -1.84) { float a = 0.7 * sin(u * 0.37) * smoothstep(0.2, 0.9, abs(sin(u * 0.21))), c = cos(a), e = sin(a); mat2 R = mat2(c, e, -e, c); p.xz = vec2(X, -0.09) + R * (p.xz - vec2(X, -0.09)); n.xz = R * n.xz; }
    vec3 J[8] = vec3[8](vec3(0.62, 0.035, 0.03), vec3(0.03, 0.17, 0.50), vec3(0.85, 0.48, 0.02), vec3(0.05, 0.36, 0.20), vec3(0.60, 0.60, 0.62), vec3(0.42, 0.05, 0.32), vec3(0.02, 0.40, 0.46), vec3(0.05, 0.055, 0.07)), T[5] = vec3[5](vec3(0.03, 0.033, 0.04), vec3(0.05, 0.07, 0.13), vec3(0.32, 0.30, 0.26), vec3(0.16, 0.17, 0.18), vec3(0.30, 0.04, 0.03));
    float a = az(k + 7.0), b = az(k + 8.0), d = az(k + 9.0); vC = q == ${CHA} ? J[int(a * 7.99)] : q == ${PAN} ? T[int(b * 4.99)] : q == ${CAS} ? (d < 0.35 ? vec3(0.03) : d < 0.6 ? vec3(0.62) : J[int(fract(d * 7.0) * 7.99)]) : q == ${PIEL} ? mix(vec3(0.62, 0.36, 0.24), vec3(0.26, 0.13, 0.08), step(0.72, b)) : q == ${TAB} ? J[int(fract(a * 5.0) * 7.99)] : vec3(0.02, 0.021, 0.024);
    vP = float(q); vec4 w = instanceMatrix * vec4(p, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w;
  }`,
  fs: LIT + 'in vec3 vN, vW; flat in vec3 vC; flat in float vP; void main(){ vec3 n = normalize(vN); float h = step(1.5, vP) * step(vP, 2.5) + step(3.5, vP); outColor = finish(applyFog(lit(vC, n, vW, 12.0, 0.62 + 0.38 * smoothstep(-0.7, 0.4, n.y), mix(0.85, 0.3, h), mix(0.04, 0.35, h), 0.12), vW), 1.0); }',
});

const q = {}, R = Math.random;

export class Gente {
  constructor(G) {
    this.G = G; this.group = new THREE.Group(); const m = MAT_VIAJE(); this.vc = new Viajeros(26, ocupantes(true), m); this.vl = new Viajeros(150, ocupantes(false), m); this.group.add(this.vc.mesh, this.vl.mesh); G.scene.add(this.group); this.hola = 0; G.props.viaja = (M, l, i) => this._viaja(M, i + l.x0);
  }
  /** Llega cada silla que sube con su matriz: decide si lleva a alguien y con cuánto detalle se dibuja. */
  _viaja(M, sem) {
    const e = M.elements, c = this.G.camera.position, d = Math.hypot(e[12] - c.x, e[13] - c.y, e[14] - c.z); if (d > 700) return; const L = d < (this.G.quality.q.hq ? 95 : 40) ? this.vc : this.vl; if (L.n >= L.max) return; const s = Math.abs(Math.sin(sem * 12.9898) * 43758.5453) % 1; if (s < 0.16) return;
    const i = L.n++, p = this.G.player.r.p, V = L.V.array, h = Math.hypot(e[12] - p.x, e[14] - p.z) < 26 || this.hola > 0 ? 1 : 0; M.toArray(L.mesh.instanceMatrix.array, i * 16); V[i * 4] = s * 10; V[i * 4 + 1] = (0.25 + 0.75 * ((s * 7.3) % 1)) * (1 - 0.75 * U.uNight.value); V[i * 4 + 2] = h * Math.min(1, d / 6);
  }
  update(dt) { this.hola -= dt; }
  /** Después de que props haya colocado las sillas. */
  render() { this.vc.end(); this.vl.end(); this.vc.n = this.vl.n = 0; }
}
