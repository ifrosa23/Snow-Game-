// La cabina del teleférico por dentro: suelo de goma, paneles, pasamanos, asideros que se balancean y cristales con su reflejo y su escarcha. Solo se dibuja con quien juega dentro,
// y entonces es ella la que da la sombra: el sol entra por las ventanas y se pasea por el suelo.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { GeoB, ACABADO as K } from '../gfx/geo.js';
import { castShadow, depthInst, SHADOW_LAYER } from '../gfx/shadows.js';
import { porTramos } from '../gfx/lote.js';
import { COL } from './props.js';
import { label, signMat } from './course.js';

export const SUELO = -4.47, BARRA = 0.86, ANILLA = [0.52, 1.76, 0.75]; // de la pinza del cable al suelo; del suelo al pasamanos; el asidero de delante, desde el suelo

let VID = null;
export const vidrio = () => (VID ||= mat({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vs: 'in vec4 aBorde; out vec4 vE; out vec2 vP; out vec3 vW, vN; void main(){ vP = uv; vE = aBorde; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
  fs: LIT + /* glsl */ `in vec4 vE; in vec2 vP; in vec3 vW, vN; void main(){
    vec3 n = normalize(vN), V = normalize(uCam - vW); if (dot(n, V) < 0.0) n = -n;
    float f = pow(1.0 - sat(dot(n, V)), 3.0), a = texture(uNoiseT, vP * 0.37).g, h = 1.0 - abs(texture(uNoiseT, vP * vec2(1.9, 1.4) + a * 0.2).r * 2.0 - 1.0), g = texture(uNoiseT, vP * 6.1).g;
    float d = min(min(vE.x, vE.y), min(vE.z * 0.75, vE.w * 1.5)), e = smoothstep(0.13, 0.0, d + (a - 0.5) * 0.26); // escarcha: crece desde la goma, más por abajo, con sus agujas
    e *= mix(0.25 + 0.75 * h * h, 1.0, smoothstep(0.05, 0.0, d)) * (0.55 + 0.45 * g);
    vec3 c = mix(skyBase(reflect(-V, n)) * 0.55, ambient(-n, 1.0) * vec3(0.72, 0.76, 0.82) + uSunCol * (0.03 + 0.30 * pow(sat(dot(-V, uSunDir)), 5.0)), sat(e * 1.4));
    outColor = finish(c, sat(0.02 + 0.26 * f + 0.66 * e));
  }`,
}));
/** Los ocho cristales, de montante a montante. uv en metros; aBorde: a qué distancia queda cada lado, para la escarcha. */
function lunas() {
  const S = SUELO + 0.82, T = SUELO + 2.10, p = [], u = [], e = [], n = [], ix = [], ab = [[1.16, 1.19], [0.87, 1.44], [-0.87, 1.44], [-1.16, 1.19], [-1.16, -1.19], [-0.87, -1.44], [0.87, -1.44], [1.16, -1.19]], ar = [[0.99, 1.09], [0.78, 1.29], [-0.78, 1.29], [-0.99, 1.09], [-0.99, -1.09], [-0.78, -1.29], [0.78, -1.29], [0.99, -1.09]];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, A = new THREE.Vector3(ab[i][0], S, ab[i][1]), B = new THREE.Vector3(ab[j][0], S, ab[j][1]), C = new THREE.Vector3(ar[j][0], T, ar[j][1]), D = new THREE.Vector3(ar[i][0], T, ar[i][1]), N = B.clone().sub(A).cross(D.clone().sub(A)).normalize(), w = A.distanceTo(B), v = D.distanceTo(C), h = D.distanceTo(A), k = p.length / 3;
    for (const [q, x, y, l] of [[A, 0, 0, w], [B, w, 0, w], [C, (w + v) / 2, h, v], [D, (w - v) / 2, h, v]]) { p.push(q.x, q.y, q.z); n.push(N.x, N.y, N.z); u.push(x + i * 1.7, y); const x0 = y ? (w - v) / 2 : 0; e.push(x - x0, x0 + l - x, y, h - y); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', p, 3], ['normal', n, 3], ['uv', u, 2], ['aBorde', e, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(ix); return g;
}
const E = new THREE.Euler(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), N = new THREE.Matrix4(), UNO = new THREE.Vector3(1, 1, 1);

export class Cabina {
  constructor(G) {
    const b = new GeoB(), m = new GeoB(), P = [0.22, 0.235, 0.25], O = [0.040, 0.042, 0.047], S = SUELO, g = (this.g = new THREE.Group()), { props } = G; b.any = m.any = true;
    // Suelo de goma con sus nervios y zócalo
    b.box(2.14, 0.06, 2.84, 0, S - 0.03, 0, O); for (let i = 0; i < 21; i++) b.box(0.030, 0.007, 2.7, -0.95 + i * 0.095, S + 0.003, 0, [0.075, 0.078, 0.085]);
    // Paneles bajos con su franja, repisa y pasamanos corrido
    const pared = (w, x, z, ry) => { b.push(x, S, z, ry).box(w, 0.80, 0.04, 0, 0.40, 0, P).box(w, 0.13, 0.05, 0, 0.065, 0, O).box(w + 0.02, 0.03, 0.11, 0, 0.81, 0, O).mat(K.ESMALTE).box(w, 0.06, 0.047, 0, 0.67, 0, COL.red).mat(0).pop(); };
    for (const s of [1, -1]) {
      pared(2.38, s * 1.17, 0, Math.PI / 2); pared(1.74, 0, s * 1.455, 0); for (const i of [-1, 0, 1]) b.box(0.043, 0.50, 0.010, s * 1.169, S + 0.37, i * 0.60, O);
      for (const z of [1, -1]) {
        pared(0.42, s * 1.02, z * 1.315, s * z * 0.71);
        b.bar([s * 1.16, S + 0.80, z * 1.19], [s * 0.99, S + 2.12, z * 1.09], 0.030, O, 10).bar([s * 0.87, S + 0.80, z * 1.44], [s * 0.78, S + 2.12, z * 1.29], 0.030, O, 10).bar([s * 1.17, S + 0.80, z * 0.40], [s * 1.00, S + 2.12, z * 0.40], 0.018, O, 8); // montantes
        m.box(0.10, 0.022, 0.03, s * 1.085, S + BARRA - 0.012, z * 0.62, COL.steelD).box(0.03, 0.022, 0.09, s * 0.45, S + BARRA - 0.012, z * 1.385, COL.steelD);
      }
      b.box(0.12, 0.06, 2.24, s * 0.985, S + 2.12, 0, O).box(1.60, 0.06, 0.12, 0, S + 2.12, s * 1.265, O); for (const z of [1, -1]) b.box(0.32, 0.06, 0.12, s * 0.86, S + 2.12, z * 1.175, O, { ry: s * z * 0.71 });
      b.box(0.10, 0.02, 2.0, s * 0.52, S + 2.150, 0, [0.92, 0.83, 0.68], { em: 0.42 }); // tubos de luz
    }
    { const e = (x, z) => [x, S + BARRA, z], p = []; for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const c = [e(sx * 1.045, sz * 1.08), e(sx * 1.035, sz * 1.16), e(sx * 1.0, sz * 1.23), e(sx * 0.93, sz * 1.30), e(sx * 0.82, sz * 1.345)]; p.push(...(sx * sz > 0 ? c : c.reverse())); } m.tube([...p, p[0]], 0.020, 12, [0.62, 0.64, 0.66]); }
    m.cyl(0.021, 0.021, 2.16, 16, 0, S, -0.42, [0.62, 0.64, 0.66]).cyl(0.05, 0.05, 0.012, 16, 0, S, -0.42, COL.steelD); // la barra del medio
    // Techo, con la trampilla de socorro y su tirador
    b.box(2.04, 0.03, 2.64, 0, S + 2.175, 0, [0.42, 0.43, 0.45], { em: 0.03 }).box(0.60, 0.012, 0.60, 0, S + 2.156, 0.30, O).box(0.54, 0.014, 0.54, 0, S + 2.153, 0.30, [0.36, 0.37, 0.39]).mat(K.ESMALTE).box(0.14, 0.014, 0.024, 0, S + 2.135, 0.10, COL.red).mat(0);
    // Puerta: dos hojas en el costado izquierdo, con su goma, su aviso amarillo y negro y el pulsador
    for (const z of [-0.40, 0, 0.40]) b.box(0.046, 0.80, 0.022, 1.168, S + 0.40, z, O); for (let i = 0; i < 10; i++) b.box(0.052, 0.045, 0.079, 1.166, S + 0.155, -0.36 + i * 0.08, i % 2 ? O : COL.yellow); b.box(0.05, 0.15, 0.09, 1.10, S + 1.30, 0.40, COL.steelD).box(0.02, 0.035, 0.035, 1.072, S + 1.33, 0.40, COL.green, { em: 0.5 }).box(0.02, 0.035, 0.035, 1.072, S + 1.27, 0.40, COL.red, { em: 0.5 });
    for (const [o, t] of [[b, props.solid], [m, props.shiny]]) g.add(castShadow(porTramos(new THREE.Mesh(o.build(), t))));
    const v = new THREE.Mesh(lunas(), vidrio()); v.renderOrder = 907; g.add(v);
    const cartel = (w, h, tx, x, y, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tx); o.position.set(x, S + y, z); o.rotation.y = ry; g.add(o); }, letra = (t) => signMat(label(t, { w: 512, h: 62, bg: '#0d1420', fg: '#ffcc00', k: 0.72 }));
    cartel(0.62, 0.075, letra('MÁXIMO 15 PERSONAS'), 0, 2.12, 1.20, Math.PI); cartel(0.62, 0.075, letra('NO ABRIR EN MARCHA'), 0, 2.12, -1.20, 0); if (props.planoMat) cartel(0.80, 0.52, props.planoMat, 0.36, 0.42, -1.428, 0);
    // Asideros: cuelgan de su correa y van por libre cuando la cabina se columpia
    const a = new GeoB(); a.any = true; a.box(0.032, 0.20, 0.006, 0, -0.10, 0, O).mat(K.ESMALTE).tube(Array.from({ length: 25 }, (_, i) => { const w = (i / 24) * Math.PI * 2; return [Math.sin(w) * 0.066, -0.262 + Math.cos(w) * 0.070, 0]; }), 0.0105, 8, COL.yellow); const ga = a.build();
    this.as = []; for (const x of [0.52, -0.52]) for (const z of [0.75, 0, -0.75]) this.as.push([x, z]); const im = new THREE.InstancedMesh(ga, props.copia, 6), is = new THREE.InstancedMesh(ga, depthInst(), 6); is.instanceMatrix = im.instanceMatrix; im.frustumCulled = is.frustumCulled = false; is.layers.set(SHADOW_LAYER); this.im = im; g.add(im, is); this.o = [0, 0, 0, 0];
    this.focos = props.focos; this.luz = { x: 0, z: 0, I: 0.26, R: 1.5, iR: 1 / 2.25, hx: 0, hz: 0, y: 0, g: 0, h: 2, foco: false, halo: false, col: [1.0, 0.83, 0.62], s: 0 }; // de noche, una luz tenue: que se vean las estrellas
    g.visible = false; G.scene.add(g);
  }
  /** M: dónde va la cabina. Los asideros son péndulos cortos que buscan la vertical de verdad. */
  pon(M, ver, dt = 0, t = 0) {
    const g = this.g, o = this.o, L = this.focos.l, z = this.luz, k = L.indexOf(z); g.visible = ver; if (!ver) { if (k >= 0) L.splice(k, 1); return; } if (k < 0) L.push(z); M.decompose(g.position, g.quaternion, g.scale); z.x = z.hx = g.position.x; z.z = z.hz = g.position.z; z.y = g.position.y + SUELO + 2.1;
    A.set(0, 1, 0).applyQuaternion(Q.copy(g.quaternion).invert()); const X = Math.atan2(A.z, A.y), Z = -Math.atan2(A.x, A.y); for (let k = 0; k < 2; k++) { const h = dt / 2; o[2] += (-34 * (o[0] - X) - 0.7 * o[2]) * h; o[3] += (-34 * (o[1] - Z) - 0.7 * o[3]) * h; o[0] += o[2] * h; o[1] += o[3] * h; }
    this.as.forEach(([x, z], i) => { const q = i ? 1 : 0.15; N.compose(A.set(x, SUELO + 2.12, z), Q.setFromEuler(E.set((o[0] + 0.012 * Math.sin(t * 5.6 + i * 2)) * q, 0, (o[1] + 0.016 * Math.sin(t * 5.1 + i * 1.3)) * q)), UNO); this.im.setMatrixAt(i, N); }); this.im.instanceMatrix.needsUpdate = true;
  }
}
