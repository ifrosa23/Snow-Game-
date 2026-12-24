// Gente que no compite: quienes suben en el telesilla, vecinos de paseo, la clase de esquí, quien descansa al borde de la pista y la chiquillería a bolazos.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { GeoB, propMaterial } from '../gfx/geo.js';
import { P } from '../gfx/particles.js';
import { Track, rng, clamp, lerp, damp, smooth, wrapPi, TAU } from '../core/util.js';
import { OUTFITS, NINOS, randomOutfit } from '../rider/outfits.js';
import { raiz, pon, desde, palma } from '../rider/pose.js';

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

// ---------------------------------------------------------------- Posturas (retocan los objetivos del esqueleto de src/rider/pose.js)
const anda = (r) => Math.hypot(r.v.x, r.v.z);
/** En cuña: puntas juntas, colas abiertas y rodillas hacia dentro. La chiquillería lleva los brazos en avión, una bandeja imaginaria o las manos en los muslos; la monitora va erguida y se vuelve a mirarla. Parados, esperan como cualquiera. */
function cuna(T, t, rot, av) {
  if (anda(this) < 0.3) return false; const s = this.semilla, n = av.esc < 0.9, u = Math.sin(t * 1.9 + s) * (n ? 0.03 : 0.012), g = this.lean / -0.06, m = n ? 0 : smooth(0.3, 0.75, Math.sin(t * 0.36 + s)), k = n ? Math.floor(s * 7) % 3 : 3;
  T.pel.set(u - 0.05 * g, n ? 0.77 : 0.83, -0.07); T.fL.set(0.26, 0.15, 0.02); T.fR.set(-0.26, 0.15, 0.02); rot(T.fqL, 0, -0.27, 0.09); rot(T.fqR, 0, 0.27, -0.09); T.kL.set(-0.1, 0, 1); T.kR.set(0.1, 0, 1);
  rot(T.pq, 0.22, 0.1 * g + 0.25 * m, 0.06 * g); rot(T.cq, (n ? 0.42 : 0.3) + 0.12 * (k === 2), 0.12 * g + 0.65 * m, u * 2 + 0.06 * g); rot(T.hq, 0.04, 0.3 * g + 1.45 * m, 0); av.hombros();
  for (const [B, l] of T.dos) { if (k === 2) { pon(B, 1, l * 0.24, 0.60, 0.20, l, -0.2, -0.6); palma(B, l, 1, -l * 0.1, -0.5, 0.8, -l * 0.2, -0.8, -0.5); B.dr = 1; } else desde(B, l, 1, l * [0.3, 0.03, 0, 0.13][k], -0.24 - 0.07 * (k === 3) + u * l, [0.14, 0.40, 0, 0.34][k], l * 0.6, -0.7, -0.45); }
}
/** Sentado en la nieve con la tabla puesta, de espaldas a la ladera: los antebrazos en las rodillas o una mano atrás, y a ratos cambia. */
function sentado(T, t, rot, av) {
  const s = this.semilla, e = av.es, a = Math.atan2(av.N.x, av.N.y), k = smooth(-0.1, 0.1, Math.sin(t * 0.14 + s * 1.7)), h = s % 2 < 1 ? 1 : -1; raiz(); // a: lo que hay que echarse atrás para quedar a plomo
  T.gy = 0; T.pel.set(0.60, 0.085, 0); rot(T.pq, -0.12, -1.5, -a * 0.5); rot(T.cq, 0.26 - 0.36 * k + 0.012 * Math.sin(t * 1.5 + s), -1.45 + e.c * 0.35, -a * 0.9); rot(T.hq, 0.04 + e.y, -1.4 + e.x, -a * 0.9);
  T.fL.set(-0.02, 0.075, 0.25); T.fR.set(-0.02, 0.075, -0.25); rot(T.fqL, -0.42, -1.25, 0); rot(T.fqR, -0.42, -1.55, 0); T.kL.set(-0.5, 1, 0.25); T.kR.set(-0.5, 1, -0.25);
  for (const [B, l] of T.dos) { pon(B, 1, 0.10 + 0.03 * l * h, 0.44, l * 0.09, 0.5, -0.8, l * 0.7); palma(B, l, 1, -0.5, -0.8, -l * 0.3, 0.6, -0.4, -l * 0.5); if (l === h) { pon(B, k, 0.88, 0.075, l * 0.34, 0.4, 0.2, l); palma(B, l, k, 0.5, -0.2, l * 0.8, 0, -1, 0); } }
}
sentado.suelo = 1;
/** Chiquillería: hace la bola en cuclillas y la lanza por encima del hombro. que: 0 mira, 1 amasa, 2 lanza (k de 0 a 1,3). */
function bolazo(T, t, rot, av) {
  const k = this.k; if (!this.que) return false; raiz();
  if (this.que === 1) {
    const a = Math.sin(t * 9); T.pel.set(0, 0.50, -0.15); rot(T.pq, 0.45, 0, 0); rot(T.cq, 0.88, 0.05 * a, 0); rot(T.hq, 0.5, 0, 0); T.fL.set(0.13, 0.09, 0.15); T.fR.set(-0.13, 0.12, -0.17); rot(T.fqL, 0, 0.2, 0); rot(T.fqR, 0.5, -0.2, 0); T.kL.set(0.45, 0, 1); T.kR.set(-0.5, 0, 1);
    for (const [B, l] of T.dos) { pon(B, 1, l * 0.055, 0.42 + 0.022 * a * l, 0.36 + 0.015 * a, l * 0.9, -0.4, -0.2); palma(B, l, 1, -l * 0.15, 0.1 + 0.3 * a * l, 1, -l, 0, 0); } return;
  }
  const a = smooth(0, 0.45, k), b = smooth(0.5, 0.72, k), c = smooth(0.7, 1.2, k), y = -0.8 * a + 1.45 * b - 0.65 * c, D = T.R;
  T.pel.set(-0.05 * a + 0.09 * b, 0.915 - 0.03 * b, -0.10 * a + 0.20 * b - 0.08 * c); rot(T.pq, 0.04 + 0.12 * b, y * 0.6, 0); rot(T.cq, -0.14 * a + 0.55 * b - 0.3 * c, y, 0.1 * a - 0.15 * b); rot(T.hq, 0.02, 0, 0); T.fL.set(0.13, 0.09 + 0.14 * Math.sin(clamp(k / 0.6) * Math.PI), 0.05 + 0.24 * smooth(0.2, 0.6, k)); T.fR.set(-0.14, 0.09 + 0.05 * b, -0.17); rot(T.fqL, 0, 0.1, 0); rot(T.fqR, 0.5 * b, -0.4, 0);
  pon(D, 1, -0.30, 1.22, 0.10, -0.8, -0.5, -0.3); pon(D, a, -0.44, 1.52, -0.26, -0.8, -0.2, -0.6); pon(D, b, -0.22, 1.74, 0.40, -1, -0.1, 0); pon(D, c, 0.02, 1.02, 0.40, -0.8, -0.6, -0.2); palma(D, -1, 1, 0.1, 1 - 1.6 * b, 0.9 * b - 0.3, 0, -0.7 * b, 1);
  pon(T.L, 1, 0.20, lerp(1.40, 1.10, b), lerp(0.50, -0.02, b), 0.8, -0.6, -0.3);
}
/** Quien tira del trineo: el brazo se queda atrás con la cuerda y el cuerpo se vence un poco hacia delante. */
function tira(T, t, rot) { const k = smooth(0.1, 0.8, anda(this)); raiz(); pon(T.L, 1, 0.26, lerp(0.86, 0.93, k), lerp(-0.08, -0.36, k), 0.5, -0.2, -1); palma(T.L, 1, 1, -0.1, -0.9, -0.4, -0.3, 0.3, -1); T.pq.multiply(rot(q4, 0.04 * k, 0, 0)); T.cq.multiply(rot(q4, 0.10 * k, -0.1 * k, 0)); }
/** Público: aplaude, alza los brazos, agita el puño, saluda en alto o vocea, cada cual a su aire. animo: de 0 a 1. */
function anima(T, t, rot) {
  const n = this.animo || 0; if (n < 0.02) return false; const s = this.semilla, u = (t + s * 3.7) / 6.5, f = u - Math.floor(u), k = n * smooth(0, 0.1, f) * (1 - smooth(0.89, 0.99, f)), m = Math.floor(Math.abs(Math.sin((Math.floor(u) + s) * 78.2)) * 4.99), b = Math.abs(Math.sin(t * (5.4 + s * 0.1) + s));
  T.hom += 0.015 * k; if (m === 1 || m === 2) T.pel.y -= 0.035 * (1 - b) * k;
  if (m === 0) { const c = Math.abs(Math.sin(t * 10.5 + s)); for (const [B, l] of T.dos) { pon(B, k, l * (0.04 + 0.12 * c), 1.28 + 0.01 * l, 0.29, l * 0.85, -0.7, -0.2); palma(B, l, k, -l * 0.25, 0.75, 0.6, -l, 0, 0); } }
  else if (m === 1) for (const [B, l] of T.dos) { pon(B, k, l * 0.36, 1.80 + 0.10 * b, 0.08, l, -0.3, -0.2); palma(B, l, k, l * 0.15, 1, 0, 0, 0, 1); }
  else if (m === 2) { pon(T.R, k, -0.30, 1.50 + 0.34 * b, 0.20, -0.9, -0.5, 0); palma(T.R, -1, k, 0, 1, 0.1, 0.7, 0, 0.7); }
  else if (m === 3) { const a = 0.4 * Math.sin(t * 6.4 + s), l = s % 2 < 1 ? 1 : -1, B = l > 0 ? T.L : T.R; pon(B, k, l * (0.34 + 0.25 * Math.sin(a)), 1.60 + 0.26 * Math.cos(a), 0.1, l, -0.4, -0.1); palma(B, l, k, l * Math.sin(a), Math.cos(a), 0, 0, 0, 1); }
  else { for (const [B, l] of T.dos) { pon(B, k, l * 0.078, 1.475, 0.185, l * 0.85, -0.75, 0); palma(B, l, k, -l * 0.12, 0.95, 0.28, -l * 0.75, 0, -0.65); } T.hq.multiply(rot(q4, -0.14 * k, 0, 0)); T.cq.multiply(rot(q4, -0.08 * k, 0, 0)); }
}
export const GESTOS = { cuna, sentado, bolazo, tira, anima };

const q = {}, R = Math.random, v = new THREE.Vector3(), w = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), EJE = new THREE.Vector3(1, 1, 1).normalize(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), PLAZA = [-112, 2104], NB = 6;

export class Gente {
  constructor(G) {
    this.G = G; this.group = new THREE.Group(); const m = MAT_VIAJE(); this.vc = new Viajeros(26, ocupantes(true), m); this.vl = new Viajeros(150, ocupantes(false), m); this.group.add(this.vc.mesh, this.vl.mesh); G.scene.add(this.group); this.hola = 0; G.props.viaja = (M, l, i) => this._viaja(M, i + l.x0);
    this.t = this.paz = 0; this.vec = []; this.crios = []; this.clase = []; this.bolas = []; this.gorros = []; this.trineo = null; this.rng = rng(515); this._pasos(); this._asientos(); this.loma = new Track(G.hf.world.pistes.find((p) => p.id === 'loma').pts); this.sc = this.tc = 0; const mt = propMaterial({ instanced: true, rough: 0.9, spec: 0.03 });
    const b = new GeoB().ball(0.055, 0, 0, 0, [0.72, 0.74, 0.78], { seg: 7 }), g = new GeoB().lathe([[0.125, -0.06], [0.138, -0.05], [0.138, 0.0], [0.128, 0.01], [0.130, 0.06], [0.105, 0.125], [0.055, 0.165], [0.001, 0.175]], 14, (j, i) => (i < 3 ? [0.62, 0.62, 0.62] : i === 4 && j % 2 ? [0.62, 0.62, 0.62] : [0.62, 0.035, 0.03])).ball(0.045, 0, 0.19, 0, [0.66, 0.66, 0.66], { seg: 7 }), c = new GeoB().cyl(0.008, 0.008, 1, 5, 0, 0, 0, [0.35, 0.22, 0.08]);
    [this.mb, this.mg, this.mc] = [[b, NB], [g, 3], [c, 1]].map(([x, n]) => { const o = new THREE.InstancedMesh(x.build(), mt, n); o.frustumCulled = false; o.visible = false; o.count = 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(o); return o; });
  }
  /** Llega cada silla que sube con su matriz: decide si lleva a alguien y con cuánto detalle se dibuja. */
  _viaja(M, sem) {
    const e = M.elements, c = this.G.camera.position, d = Math.hypot(e[12] - c.x, e[13] - c.y, e[14] - c.z); if (d > 700) return; const L = d < (this.G.quality.q.hq ? 95 : 40) ? this.vc : this.vl; if (L.n >= L.max) return; const s = Math.abs(Math.sin(sem * 12.9898) * 43758.5453) % 1; if (s < 0.16) return;
    const i = L.n++, p = this.G.player.r.p, V = L.V.array, h = (Math.hypot(e[12] - p.x, e[14] - p.z) < 26 && !this.G.silla.on) || this.hola > 0 ? 1 : 0; M.toArray(L.mesh.instanceMatrix.array, i * 16); V[i * 4] = s * 10; V[i * 4 + 1] = (0.25 + 0.75 * ((s * 7.3) % 1)) * (1 - 0.75 * U.uNight.value); V[i * 4 + 2] = h * Math.min(1, d / 6);
  }
  _libre(x, z, r = 0.8) { return !this.G.world.hit(x, this.G.hf.base(x, z) + 0.8, z, r, q); }
  /** Se puede ir en línea recta de un punto a otro. */
  _linea(a, b, r) { const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z); for (let s = 0.9; s < l; s += 0.9) if (!this._libre(a.x + (x * s) / l, a.z + (z * s) / l, r)) return false; return true; }
  /** Red de paseo del pueblo: puntos libres unidos por tramos sin nada en medio. */
  _pasos() {
    const r = this.rng, N = []; for (let k = 0; k < 500 && N.length < 46; k++) { const a = r() * TAU, d = 12 + r() * 52, x = PLAZA[0] + Math.cos(a) * d, z = PLAZA[1] + Math.sin(a) * d; if (this._libre(x, z, 1.3) && N.every((n) => (n.x - x) ** 2 + (n.z - z) ** 2 > 30)) N.push({ x, z, v: [] }); }
    N.forEach((a, i) => { for (const b of N.slice(i + 1)) if (Math.hypot(a.x - b.x, a.z - b.z) < 24 && this._linea(a, b, 1.1)) { a.v.push(b); b.v.push(a); } }); this.red = N.filter((n) => n.v.length > 1);
    let bd = 1e9; this.patio = null; for (const n of this.red) { let ok = true; for (let k = 0; k < 10 && ok; k++) ok = this._libre(n.x + Math.cos(k * 0.628) * 4.2, n.z + Math.sin(k * 0.628) * 4.2, 0.6); const d = Math.abs(Math.hypot(n.x - PLAZA[0], n.z - PLAZA[1]) - 19); if (ok && d < bd) { bd = d; this.patio = n; } }
  }
  /** Rincones justo fuera de la pista (por el borde pasa la pisanieves) donde alguien se sienta con la tabla a mirar el paisaje. */
  _asientos() {
    const r = this.rng, { hf } = this.G; this.sit = []; for (const p of hf.world.pistes) { const t = new Track(p.pts); for (let s = 150 + r() * 80; s < t.length - 90; s += 210 + r() * 170) { const o = (r() < 0.5 ? 1 : -1) * (p.w / 2 + 0.6 + r()); t.at(s, q); const x = q.x - q.dz * o, z = q.z + q.dx * o, gx = (hf.base(x + 2, z) - hf.base(x - 2, z)) / 4, gz = (hf.base(x, z + 2) - hf.base(x, z - 2)) / 4, g = Math.hypot(gx, gz); if (g < 0.1 || g > 0.6 || hf.featureAt(x, z) || !this._libre(x, z, 1.6)) continue; this.sit.push({ x, z, yaw: Math.atan2(-gz / g, gx / g), n: r() < 0.45 ? 2 : 1, L: [] }); } }
  }
  /** Una persona del montón (null si no quedan plazas). k: talla. */
  _pers(sport, k, gesto, outfit = randomOutfit(R, 0.12)) {
    if (!outfit.costume) { if (k < 0.9) outfit.cara = NINOS[(R() * NINOS.length) | 0]; if (sport === 'foot' && R() < 0.4) { outfit.helmet = outfit.gafas = false; outfit.add = R() < 0.45 ? ['gorro'] : []; } } // por el pueblo se va sin casco
    const b = this.G.spawnBot('', outfit, sport); if (!b) return null; b.static = true; b.r.semilla = R() * 10; b.r.gesto = gesto; b.slot.av.esc = k; return b; }
  _quita(L) { for (const b of L) this.G.removeBot(b); L.length = 0; }
  /** Al empezar una prueba hacen falta la pista y las plazas. */
  fuera() { for (const L of [this.vec, this.crios, this.clase, ...this.sit.map((s) => s.L)]) this._quita(L); this.bolas.length = 0; this.trineo = null; }
  /** Coloca a alguien que se mueve por su cuenta. */
  _lleva(b, x, z, yaw, vel, dt, lean = 0) { const r = b.r; r.place(x, z, yaw, vel); r.lean = lean; r.dist += vel * dt; r.invul = 0; }
  /** ¿Está en pie? A quien han tirado se le espera, y sigue a lo suyo desde donde cayó. */
  _enPie(b) { const { r } = b; if (b.static) return true; if (r.mode === 'crash') return false; b.static = b.cayo = true; b.amb = false; b.x = r.p.x; b.z = r.p.z; b.yw = r.yaw; r.place(b.x, b.z, b.yw); return true; }
  /** Salto a un lado (m/s, en w) si quien juega viene lanzado hacia esa persona. */
  _aparta(b, p, vp) { const x = b.x - p.x, z = b.z - p.z, V = this.G.player.r.v, l = x * V.z - z * V.x; w.set(0, 0, 0); if (vp < 5 || x * x + z * z > 170 || x * V.x + z * V.z < 0) return false; if (Math.abs(l) < 2.6 * vp) w.set(V.z, 0, -V.x).multiplyScalar((l < 0 ? -3.2 : 3.2) / vp); return true; }

  // ----- Pueblo
  _vecinos(dt, p, vp) {
    const { G } = this, L = this.vec; if (Math.hypot(p.x - PLAZA[0], p.z - PLAZA[1]) > (L.length ? 175 : 130)) { if (L.length) { this._quita(L); this._quita(this.crios); this.bolas.length = 0; this.trineo = null; } return; }
    if (!L.length) { const N = this.red.filter((n) => Math.hypot(n.x - p.x, n.z - p.z) > 7), n = Math.round(6 * (G.quality.q.crowd ?? 1)); while (L.length < n && N.length) { const [a] = N.splice((R() * N.length) | 0, 1), b = this._pers('foot', L.length % 3 === 2 ? 0.86 : 1, null); if (!b) break; Object.assign(b, { x: a.x, z: a.z, yw: R() * TAU, v: 0, a, de: a, t: R() * 2, vm: 1.15 + R() * 0.4 }); L.push(b); } if (L.length && G.light.night < 0.4) { this._trineo(L[0]); this._crios(); } }
    for (const b of L) {
      if (b === this.trineo || !this._enPie(b)) continue; const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); let vt = 0, yw = b.yw; b.t -= dt;
      if (this._aparta(b, p, vp)) { yw = Math.atan2(-dx, -dz); b.t = 1.2; if (d < 6) b.slot.av.wave = 0.4; }
      else if (d < 6.5 && vp < 5 && (b.ho ??= 3) > 0) { yw = Math.atan2(-dx, -dz); b.ho -= dt; b.t = Math.max(b.t, 0.2); if (b.ho > 0.8) { b.slot.av.wave = 0.3; b.slot.ge.risa = 1; } } // se para, saluda y sigue su camino
      else { if (d > 14) b.ho = null; b.r.ojo = d < 10 ? p : null; if (b.t < 0) { const n = b.a, X = n.x - b.de.x, Z = n.z - b.de.z, D = Math.hypot(X, Z) || 1, x = n.x - (Z / D) * 0.5 - b.x, z = n.z + (X / D) * 0.5 - b.z; yw = Math.atan2(x, z); vt = b.vm; if (x * x + z * z < ((n.x - p.x) ** 2 + (n.z - p.z) ** 2 < 4 ? 6 : 0.4)) { const o = n.v.filter((e) => e !== b.de); b.a = o[(R() * o.length) | 0] || b.de; b.de = n; if (R() < 0.3 && b !== L[0]) b.t = 2 + R() * 5; } } } // por su derecha, para no chocar con quien viene
      for (const M of [L, this.crios, G.amb.folk]) for (const e of M) if (e !== b && (e !== this.trineo || b !== L[0])) { const X = b.x - e.r.p.x, Z = b.z - e.r.p.z, D = Math.hypot(X, Z); if (D < 1 && D > 0.01) { w.x += (X / D) * (1 - D) * 4; w.z += (Z / D) * (1 - D) * 4; } }
      for (const e of [p, b === L[0] && this.trineo]) if (e) { const X = b.x - e.x, Z = b.z - e.z, D = Math.hypot(X, Z) || 1, k = Math.max(0, 1.6 - D) / D; w.x += (X * 1.5 - Z * 2.5) * k; w.z += (Z * 1.5 + X * 2.5) * k; } // rodea a quien juega y, al dar la vuelta, su propio trineo
      const g = wrapPi(yw - b.yw); b.yw = wrapPi(b.yw + clamp(g, -3 * dt, 3 * dt)); b.v = damp(b.v, vt * clamp(1.4 - Math.abs(g)), 5, dt); const x = b.x + (Math.sin(b.yw) * b.v + w.x) * dt, z = b.z + (Math.cos(b.yw) * b.v + w.z) * dt;
      if (this._libre(x, z, 0.4)) { b.x = x; b.z = z; } else { b.v = 0; if (b.t < 0) { const n = [...this.red].sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z)).find((n) => this._linea(b, n, 0.5)); if (n) { b.a = n; b.de = { x: b.x, z: b.z }; } b.t = 1 + R(); } }
      this._lleva(b, b.x, b.z, b.yw, b.v, dt);
    }
    const c = this.trineo, a = L[0]; if (c && this._enPie(c) && a.static) { const x = a.x - c.x, z = a.z - c.z, l = Math.hypot(x, z) || 1, k = Math.max(0, l - 2.05); c.x += (x / l) * k; c.z += (z / l) * k; this._lleva(c, c.x, c.z, Math.atan2(x, z), Math.min(4, k / Math.max(dt, 1e-3)), dt); if (a.ho > 0.8 && a.ho < 3) c.slot.av.wave = 0.3; }
    this._bolazos(dt, p, vp);
  }
  /** La primera persona de paseo lleva a una criatura en trineo. */
  _trineo(a) { const n = a.a.v[0], l = Math.hypot(n.x - a.x, n.z - a.z), c = this._pers('sled', 0.66, null); if (!c) return; a.r.gesto = tira; a.vm = 1.05; c.x = a.x + ((n.x - a.x) / l) * 2; c.z = a.z + ((n.z - a.z) / l) * 2; this.trineo = c; this.vec.push(c); }
  _crios() { const n = this.patio; for (let i = 0; n && i < 3; i++) { const b = this._pers('foot', 0.62 + i * 0.07, bolazo); if (!b) return; const a = i * 2.1 + 0.4; b.r.que = b.r.k = 0; Object.assign(b, { x: n.x + Math.cos(a) * 3.6, z: n.z + Math.sin(a) * 3.6, yw: 0, t: 1 + R() * 3 }); this.crios.push(b); } }
  _bolazos(dt, p, vp) {
    const L = this.crios, { G } = this, otro = (b) => L[(L.indexOf(b) + 1 + ((R() * (L.length - 1)) | 0)) % L.length]; this.paz -= dt;
    for (const b of L) {
      if (!this._enPie(b)) continue; const r = b.r, dp = Math.hypot(p.x - b.x, p.z - b.z), aTi = this.paz < 0 && dp > 3 && dp < 17, huye = this._aparta(b, p, vp); b.t -= dt; b.bl ||= otro(b); const o = b.bl === 'tu' ? p : b.bl, dx = o.x - b.x, dz = o.z - b.z, l = Math.hypot(dx, dz) || 1; b.yw = wrapPi(b.yw + clamp(wrapPi(Math.atan2(dx, dz) - b.yw), -6 * dt, 6 * dt));
      if (huye) { r.que = 0; b.t = 0.8; } else if (r.que === 0 && b.t < 0) { r.que = 1; b.t = 0.9 + R() * 0.8; b.bl = aTi && R() < 0.6 ? 'tu' : otro(b); } else if (r.que === 1 && b.t < 0) { r.que = 2; r.k = 0; b.sol = false; }
      else if (r.que === 2) { r.k += dt / 0.75; if (r.k > 0.68 && !b.sol) { b.sol = true; const V = b.bl === 'tu' ? G.player.r.v : w, T = 0.25 + l / 15, y = G.hf.at(b.x, b.z) + 1.25; if (l > 1 && this.bolas.length < NB) this.bolas.push({ x: b.x, y, z: b.z, vx: dx / T + V.x * 0.9 + R() - 0.5, vz: dz / T + V.z * 0.9 + R() - 0.5, vy: (G.hf.at(o.x, o.z) + 0.9 - y) / T + 4.9 * T, a: b.bl, de: b, t: 0 }); } if (r.k > 1.3) { r.que = 0; b.t = 0.5 + R() * 2.2; } }
      const s = r.que === 0 && b.t > 0.4 && !huye && Math.sin(this.t * 1.3 + r.semilla) > 0.4 ? (Math.sin(this.t * 0.9 + r.semilla * 3) > 0 ? 1.4 : -1.4) : 0, x = b.x + (Math.cos(b.yw) * s + w.x) * dt, z = b.z + (w.z - Math.sin(b.yw) * s) * dt, n = this.patio; if ((huye || Math.hypot(x - n.x, z - n.z) < Math.max(4.6, Math.hypot(b.x - n.x, b.z - n.z))) && this._libre(x, z, 0.4)) { b.x = x; b.z = z; } b.yv = wrapPi((b.yv ?? b.yw) + clamp(wrapPi(b.yw + Math.sign(s) * 1.45 - (b.yv ?? b.yw)), -9 * dt, 9 * dt)); this._lleva(b, b.x, b.z, b.yv, Math.abs(s), dt); // corre mirando hacia donde va
    }
    for (let i = this.bolas.length - 1; i >= 0; i--) {
      const b = this.bolas[i]; b.t += dt; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const tu = b.a === 'tu', o = tu ? p : b.a, h = b.y - (tu ? p.y : G.hf.at(o.x, o.z)), da = Math.hypot(b.x - o.x, b.z - o.z) < 0.45 && h > 0 && h < 1.8; if (!da && b.t < 4 && b.y > G.hf.at(b.x, b.z) && !G.world.hit(b.x, b.y, b.z, 0.05, q)) continue;
      this.bolas.splice(i, 1); for (let k = 0; k < 9; k++) G.parts.emit(k < 6 ? P.POLVO : P.GRANO, b.x, b.y, b.z, b.vx * 0.12 + (R() - 0.5) * 2, R() * 1.8, b.vz * 0.12 + (R() - 0.5) * 2, k < 6 ? 0.10 : 0.03, 0.6, 0.8); if (!da || !tu || G.state !== 'free') continue;
      this.paz = 5 + R() * 6; b.de.slot.av.wave = 1.6; G.audio.thud(0.25); G.input.buzz(0.3, 60); G.cam.bump(0.12); if (!this.dado) { this.dado = true; G.ui.toast('¡Bolazo! Esto no se queda así', 'gold'); }
    }
  }

  // ----- Pistas
  /** Clase de esquí en la pista verde: la monitora delante y la fila detrás, en cuña y haciendo eses. Aparece lejos y por delante de quien baja. */
  _escuela(dt, p) {
    const { G } = this, T = this.loma, C = this.clase, fin = T.length - 90, V = this.sc > fin ? 0 : 2.6; this.sc += dt * V;
    if (!C.length) { this.tc -= dt; if (this.tc > 0 || G.light.night > 0.4) return; this.tc = 1; T.nearest(p.x, p.z, -1, 0, q); this.sc = Math.max(150, q.s + 165); if (Math.abs(q.d) > 90 || this.sc > fin - 60) return; for (let i = 0; i < 5; i++) { const b = this._pers('ski', i ? 0.62 + ((i * 7) % 4) * 0.05 : 1, cuna, i ? undefined : OUTFITS.monitora); if (!b) break; b.i = i; b.gi = 0; C.push(b); } }
    T.at(this.sc, q); if (Math.hypot(q.x - p.x, q.z - p.z) > 230) { this._quita(C); T.nearest(p.x, p.z, -1, 0, q); this.tc = Math.abs(q.d) > 300 ? 0 : 45; return; } // a quien sigue por la pista no le sale otra enseguida
    const en = (u, l, o) => { T.at(u, q); o.x = q.x - q.dz * l; o.z = q.z + q.dx * l; return o; }, lat = (u, s) => 2 + 5.2 * Math.sin(u / 9.5) + 0.35 * Math.sin(u * 0.7 + s);
    for (const b of C) { if (!this._enPie(b) || b.cayo) continue; const u = this.sc - b.i * 3.1, s = b.r.semilla, { x, z } = en(u, lat(u, s), b), c = en(u + 0.7, lat(u + 0.7, s), {}), yw = Math.atan2(c.x - x, c.z - z); b.gi = damp(b.gi, clamp(wrapPi(yw - (b.yw ?? yw)) / Math.max(dt, 1e-3), -1, 1), 4, dt); b.yw = yw; b.cr = damp(b.cr || 0, V ? 0 : b.i ? 1.35 : 1.75, 1.2, dt); b.r.charla = !V; b.r.ojo = V ? null : (b.i ? C[0] : C[1 + (Math.floor(this.t / 3.5) % Math.max(1, C.length - 1))] || b).r.p; this._lleva(b, x, z, yw + b.cr, V, dt, -b.gi * 0.06); if (b.i ? b.i % 2 && Math.hypot(x - p.x, z - p.z) < 14 : Math.sin(this.t * 0.5) > 0.86) b.slot.av.wave = 0.2; }
  }
  _descanso(p, vp) {
    let n = 0; for (const s of this.sit) {
      const d = Math.hypot(s.x - p.x, s.z - p.z), { L } = s; if (L.length) { n++; if (d > 210) this._quita(L); for (const b of L) if (!b.static) { if (this._enPie(b)) b.r.place(b.x, b.z, s.yaw); } else if (d < 13 && vp > 2) b.slot.av.wave = 0.3; }
      else if (d < 165 && d > 30 && n < 3) { n++; const c = Math.cos(s.yaw), e = Math.sin(s.yaw); for (let i = 0; i < s.n; i++) { const b = this._pers('board', 1, sentado); if (!b) break; b.r.place(s.x + e * i * 1.75 + c * i * 0.3, s.z + c * i * 1.75 - e * i * 0.3, s.yaw + i * 0.12); L.push(b); } if (L[1]) for (const i of [0, 1]) { L[i].r.ojo = L[1 - i].r.p; L[i].r.charla = 1; } }
    }
  }
  /** Pasar rozando a alguien con gorro de lana se lo arranca. */
  _gorrazo(p) {
    const { G } = this, V = G.player.r.v; for (const { r, slot } of G.bots) {
      const { o, av } = slot, d = Math.hypot(r.p.x - p.x, r.p.z - p.z); if (d > 1.75 || d < 0.85 || !o.add?.includes('gorro') || r.mode === 'crash' || Math.abs(r.p.y - p.y) > 1.5 || Math.hypot(V.x - r.v.x, V.z - r.v.z) < 6.5) continue;
      v.copy(av.joints[2]).sub(av.O).multiplyScalar(av.esc).add(av.O); G.riders.dress(slot, { ...o, add: o.add.filter((x) => x !== 'gorro') }); if (this.gorros.length > 2) this.gorros.shift(); this.gorros.push({ x: v.x, y: v.y + 0.12, z: v.z, vx: V.x * 0.55 + (R() - 0.5) * 2, vy: 3.6 + R() * 1.6, vz: V.z * 0.55 + (R() - 0.5) * 2, a: 0, w: 9 + R() * 6, t: 0, k: av.esc }); G.tricks.push('¡Gorrazo!', 200, 'gorro'); G.audio.uy(); av.wave = 2;
    }
  }
  /** Gorros por el aire hasta que caen a la nieve. */
  _vuela(dt) { const L = this.gorros, f = Math.exp(-0.9 * dt); for (const g of L) { g.t += dt; const y = this.G.hf.at(g.x, g.z) + 0.06; if (g.y <= y && g.vy <= 0) { g.y = y; continue; } g.vy -= 8 * dt; g.vx *= f; g.vz *= f; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.a += g.w * dt; } while (L.length && L[0].t > 40) L.shift(); }
  update(dt) {
    const { G } = this, r = G.player.r, p = r.p, vp = Math.hypot(r.v.x, r.v.z); this.t += dt; this.hola -= dt; this._vuela(dt); if (G.run) return; this._vecinos(dt, p, vp); this._escuela(dt, p); this._descanso(p, vp); if (vp > 6.5 && G.state === 'free' && r.mode !== 'crash') this._gorrazo(p);
  }
  /** Después de que props haya colocado las sillas. */
  render() {
    this.vc.end(); this.vl.end(); this.vc.n = this.vl.n = 0; const pon = (o, L, f) => { o.count = L.length; o.visible = L.length > 0; L.forEach((x, i) => { f(x); o.setMatrixAt(i, m4); }); if (L.length) o.instanceMatrix.needsUpdate = true; };
    pon(this.mb, this.bolas, (b) => m4.makeTranslation(b.x, b.y, b.z)); pon(this.mg, this.gorros, (g) => m4.compose(v.set(g.x, g.y, g.z), q4.setFromAxisAngle(EJE, g.a), w.setScalar(g.k)));
    const a = this.vec[0], c = this.trineo; pon(this.mc, c?.static && a.static && a.slot.dist < 70 ? [a.slot.av.joints[5]] : [], (m) => { const { p, yaw } = c.r; w.set(p.x + Math.sin(yaw) * 0.42, p.y + 0.24, p.z + Math.cos(yaw) * 0.42); v.copy(m).sub(w); const l = v.length() || 1; m4.compose(w, q4.setFromUnitVectors(Y, v.divideScalar(l)), v.set(1, l, 1)); });
  }
}
