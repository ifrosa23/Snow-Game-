// La cabina del teleférico por dentro: suelo de goma, paneles, pasamanos, asideros y ventanas con su reflejo y su escarcha. Solo se dibuja con quien juega dentro.
import { THREE, mat, LIT } from '../gfx/shared.js';
import { GeoB } from '../gfx/geo.js';
import { COL } from './props.js';
import { label, signMat } from './course.js';

export const SUELO = -4.47, BARRA = 0.86; // de la pinza del cable al suelo, y del suelo al pasamanos

const VIDRIO = () => mat({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vs: 'out vec2 vUv; out vec3 vW, vN; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
  fs: LIT + /* glsl */ `in vec2 vUv; in vec3 vW, vN; void main(){
    vec3 n = normalize(vN), V = normalize(uCam - vW); if (dot(n, V) < 0.0) n = -n;
    float f = pow(1.0 - sat(dot(n, V)), 3.0), a = texture(uNoiseT, vUv * vec2(2.6, 1.7)).g, b = texture(uNoiseT, vUv * vec2(13.0, 8.0)).r;
    vec2 q = abs(vUv - 0.5) * 2.0; float e = smoothstep(0.84, 1.02, max(q.x, q.y * 0.97) + (a - 0.5) * 0.30) * (0.35 + 0.65 * b); // escarcha en los bordes
    vec3 c = mix(ambient(n, 0.35) * 0.30, ambient(-n, 1.0) * vec3(0.70, 0.74, 0.80), e);
    outColor = finish(c, sat(0.035 + 0.30 * f + 0.62 * e));
  }`,
});

export class Cabina {
  constructor(G) {
    const b = new GeoB(), P = [0.40, 0.41, 0.43], O = [0.045, 0.047, 0.052], S = SUELO, g = (this.g = new THREE.Group()); b.any = true; this.G = G;
    b.box(2.14, 0.06, 2.84, 0, S - 0.03, 0, O); for (let i = 0; i < 11; i++) b.box(0.045, 0.008, 2.7, -0.95 + i * 0.19, S + 0.004, 0, [0.075, 0.078, 0.085]);
    // Paneles bajos con su franja, repisa y pasamanos corrido
    for (const s of [1, -1]) {
      b.box(0.04, 0.80, 2.36, s * 1.17, S + 0.40, 0, P).box(0.045, 0.07, 2.36, s * 1.168, S + 0.66, 0, COL.red).box(0.09, 0.03, 2.42, s * 1.16, S + 0.81, 0, O);
      b.box(1.72, 0.80, 0.04, 0, S + 0.40, s * 1.455, P).box(1.72, 0.07, 0.045, 0, S + 0.66, s * 1.452, COL.red).box(1.78, 0.03, 0.09, 0, S + 0.81, s * 1.445, O);
      for (const z of [1, -1]) {
        b.box(0.44, 0.80, 0.04, s * 1.02, S + 0.40, z * 1.315, P, { ry: s * z * 0.70 }).box(0.46, 0.03, 0.09, s * 1.01, S + 0.81, z * 1.305, O, { ry: s * z * 0.70 });
        b.bar([s * 1.16, S + 0.80, z * 1.19], [s * 0.99, S + 2.10, z * 1.09], 0.034, O, 8).bar([s * 0.87, S + 0.80, z * 1.44], [s * 0.78, S + 2.10, z * 1.29], 0.034, O, 8); // montantes de las esquinas
        b.bar([s * 1.17, S + 0.80, z * 0.40], [s * 1.02, S + 2.10, z * 0.40], 0.022, O, 7);
        b.box(0.10, 0.09, 0.05, s * 1.075, S + BARRA, z * 0.62, COL.steelD).box(0.05, 0.09, 0.10, s * 0.45, S + BARRA, z * 1.36, COL.steelD);
      }
      b.box(0.11, 0.05, 2.20, s * 0.99, S + 2.11, 0, O).box(1.56, 0.05, 0.11, 0, S + 2.11, s * 1.27, O);
      b.box(0.09, 0.015, 2.0, s * 0.52, S + 2.145, 0, [0.80, 0.84, 0.90], { em: 0.42 }); // tubos de luz
      for (const z of [-0.75, 0, 0.75]) { b.box(0.034, 0.24, 0.007, s * 0.52, S + 2.02, z, O); b.push(s * 0.52, S + 1.83, z).tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.sin(a) * 0.066, Math.cos(a) * 0.070, 0]; }), 0.011, 6, COL.yellow).pop(); } // asideros
    }
    { const e = (x, z) => [x, S + BARRA, z], p = []; for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const c = [e(sx * 1.04, sz * 1.10), e(sx * 1.00, sz * 1.24), e(sx * 0.86, sz * 1.34)]; p.push(...(sx * sz > 0 ? c : c.reverse())); } b.tube([...p, p[0]], 0.021, 9, COL.steel); }
    b.cyl(0.022, 0.022, 2.14, 12, 0, S, -0.42, COL.steel); b.box(2.06, 0.03, 2.66, 0, S + 2.17, 0, [0.52, 0.53, 0.55]);
    g.add(new THREE.Mesh(b.build(), G.props.solid));
    const v = (this.vidrio = VIDRIO()), luna = (w, x, z, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.31), v); o.position.set(x, S + 1.455, z); o.rotation.set(0, ry, 0, 'YXZ'); o.rotateX(0.125); o.renderOrder = 907; g.add(o); };
    luna(1.70, 0, 1.375, 0); luna(1.70, 0, -1.375, Math.PI); luna(2.34, 1.09, 0, Math.PI / 2); luna(2.34, -1.09, 0, -Math.PI / 2);
    for (const [t, x, z, r] of [['MÁXIMO 15 PERSONAS', 0, 1.205, Math.PI], ['NO ABRIR EN MARCHA', 0, -1.205, 0]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.075), signMat(label(t, { w: 512, h: 62, bg: '#0d1420', fg: '#ffcc00', k: 0.72 }))); o.position.set(x, S + 2.10, z); o.rotation.y = r; g.add(o); }
    g.visible = false; G.scene.add(g);
  }
  pon(M, ver) { const g = this.g; g.visible = ver; if (ver) M.decompose(g.position, g.quaternion, g.scale); }
}
