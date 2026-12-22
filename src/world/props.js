// Todo lo construido: pueblo de Valdenieve, remontes, snowpark, raíles, rocas, globos, farolas y balizas de pista.
import { THREE, U, mat, LIT } from '../gfx/shared.js';
import { GeoB, propMaterial, rgb } from '../gfx/geo.js';
import { castShadow, SHADOW_LAYER, depthMaterial } from '../gfx/shadows.js';
import { GROUND_GLSL } from './terrain.js';
import { rng, hash2, clamp, lerp, TAU, Track } from '../core/util.js';
import { HeightField, HALF, SIZE } from './height.js';

const COL = {
  stone: rgb(0x8d8781), stone2: rgb(0x9c9286), cream: rgb(0xd8c7a6), wood: rgb(0x7a4a2b), dark: rgb(0x3b2519), slate: rgb(0x2f343c),
  snow: [0.60, 0.62, 0.66], glass: rgb(0x26313c), warm: [1.0, 0.56, 0.2], steel: rgb(0x9aa4ad), steelD: rgb(0x4a525a), red: rgb(0xd8232a), yellow: rgb(0xffc21a), blue: rgb(0x1f6fd6), green: rgb(0x2fa84f), black: rgb(0x17191c), white: rgb(0xf2f4f5), orange: rgb(0xff6a13),
};
export { COL };

const instDepth = () => mat({ side: THREE.DoubleSide, colorWrite: false, defines: { SHADOWS: 0 }, vs: 'void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }', fs: 'void main(){ outColor = vec4(1.0); }' });

export class Props {
  constructor(hf, trees) {
    this.hf = hf; this.trees = trees;
    this.group = new THREE.Group();
    this.solid = propMaterial({ rough: 0.8, spec: 0.12 });
    this.shiny = propMaterial({ rough: 0.35, spec: 0.5 });
    this.boxes = []; // colisiones orientadas {x,z,a,w,d,y0,y1}
    this.lamps = [];
    this.smoke = [];
    this.rails = [];
    this._village(); this._lifts(); this._features(); this._rails(); this._rocks(); this._balloons(); this._markers();
    this._bakeLamps();
  }
  _add(g, m, shadow = true) { const o = new THREE.Mesh(g, m); if (shadow) castShadow(o); this.group.add(o); return o; }
  _block(x, z, a, w, d, y0, y1) { this.boxes.push({ x, z, s: Math.sin(a), c: Math.cos(a), w: w / 2, d: d / 2, y0, y1, r: Math.hypot(w, d) / 2 }); }

  _house(b, r, w, d, fl, c) {
    const H = fl * 2.7 + 0.9, wall = [COL.stone, COL.cream, COL.stone2, COL.wood, COL.cream][c], roofH = w * 0.52, o = 0.75;
    b.box(w, 2.6, d, 0, -0.9, 0, COL.stone, { sn: 0.2 });
    b.box(w, H - 0.4, d, 0, H / 2 + 0.2, 0, wall);
    if (c !== 3 && fl > 1) b.box(w + 0.06, H * 0.42, d + 0.06, 0, H * 0.79, 0, COL.wood);
    // Hastiales y tejado a dos aguas con manto de nieve.
    for (const s of [1, -1]) { const z = (s * d) / 2; s > 0 ? b.tri([-w / 2, H, z], [w / 2, H, z], [0, H + roofH, z], COL.wood) : b.tri([w / 2, H, z], [-w / 2, H, z], [0, H + roofH, z], COL.wood); }
    const L = Math.hypot(w / 2 + o, roofH + (o * roofH) / (w / 2)), an = Math.atan2(roofH, w / 2);
    for (const s of [1, -1]) {
      const cx = (s * (w / 2 + o)) / 2, cy = H + roofH / 2 - (o * roofH) / w;
      b.box(L, 0.2, d + 1.5, cx, cy + 0.1, 0, COL.slate, { rz: -s * an });
      b.box(L * 0.985, 0.42, d + 1.34, cx + s * Math.sin(an) * 0.3 * 0.9, cy + 0.42, 0, COL.snow, { rz: -s * an, taper: 0.965 });
    }
    // Ventanas: cálidas de noche; contraventanas de color.
    const sh = [rgb(0x9e2b25), rgb(0x2c5d46), rgb(0x2f4f7a), COL.dark][(r() * 4) | 0];
    const win = (x, y, z, ry) => {
      b.push(x, y, z, ry);
      const on = r() < 0.72;
      b.box(0.98, 1.14, 0.06, 0, 0, 0.01, COL.dark); b.quad([-0.4, -0.47, 0.05], [0.4, -0.47, 0.05], [0.4, 0.47, 0.05], [-0.4, 0.47, 0.05], on ? COL.warm : COL.glass, on ? 0.85 : 0);
      for (const s of [-1, 1]) b.box(0.36, 1.1, 0.05, s * 0.68, 0, 0.03, sh);
      b.box(1.2, 0.12, 0.2, 0, -0.62, 0.08, COL.snow);
      b.pop();
    };
    for (let f = 0; f < fl; f++) {
      const y = 1.75 + f * 2.7, n = Math.max(1, Math.floor(w / 3.4)), m = Math.max(1, Math.floor(d / 3.6));
      for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w; if (!(f === 0 && i === (n >> 1))) win(x, y, d / 2 + 0.04, 0); win(x, y, -d / 2 - 0.04, Math.PI); }
      for (let i = 0; i < m; i++) { const z = ((i + 0.5) / m - 0.5) * d; win(w / 2 + 0.04, y, z, Math.PI / 2); win(-w / 2 - 0.04, y, z, -Math.PI / 2); }
    }
    b.box(1.2, 2.1, 0.12, 0, 1.25, d / 2 + 0.05, COL.dark); b.box(2.2, 0.14, 1.1, 0, 2.5, d / 2 + 0.5, COL.wood, { sn: 1 });
    if (fl > 1) { b.box(w * 0.8, 0.14, 1.1, 0, 3.25, d / 2 + 0.55, COL.wood, { sn: 1 }); for (let i = 0; i <= 8; i++) b.box(0.09, 0.9, 0.06, (i / 8 - 0.5) * w * 0.79, 3.75, d / 2 + 1.05, COL.dark); b.box(w * 0.8, 0.09, 0.09, 0, 4.2, d / 2 + 1.05, COL.dark, { sn: 1 }); }
    const cx = w * 0.22, cy = H + roofH * 0.75;
    b.box(0.75, 2.2, 0.75, cx, cy, d * 0.18, COL.stone); b.box(0.9, 0.28, 0.9, cx, cy + 1.2, d * 0.18, COL.snow);
    return { H: H + roofH, cx, cy: cy + 1.5, cz: d * 0.18 };
  }

  _village() {
    const { hf } = this, b = new GeoB(), r = rng(77), V = hf.world.sites.pueblo;
    for (const h of hf.world.houses) {
      const y = hf.at(h.x, h.z);
      b.push(h.x, y, h.z, h.a);
      const q = this._house(b, r, h.w, h.d, h.f, h.c);
      b.pop();
      this._block(h.x, h.z, h.a, h.w + 0.6, h.d + 0.6, y - 2, y + q.H * 0.86);
      if (r() < 0.55) { const s = Math.sin(h.a), c = Math.cos(h.a); this.smoke.push([h.x + q.cx * c + q.cz * s, y + q.cy, h.z - q.cx * s + q.cz * c]); }
      if (r() < 0.6) this.lamps.push([h.x + Math.sin(h.a) * (h.d / 2 + 3), h.z + Math.cos(h.a) * (h.d / 2 + 3), 0.45, 9]);
    }
    // Iglesia románica con campanario.
    {
      const x = -138, z = 2085, y = hf.at(x, z), a = 0.35;
      b.push(x, y, z, a);
      b.box(9, 7, 17, 0, 3, -4, COL.stone2); const o = 0.6, L = Math.hypot(5.1, 4.2), an = Math.atan2(4.2, 4.5);
      for (const s of [1, -1]) { b.box(L, 0.3, 18, s * 2.55, 8.35, -4, COL.slate, { rz: -s * an }); b.box(L, 0.4, 17.8, s * 2.7, 8.7, -4, COL.snow, { rz: -s * an }); s > 0 ? b.tri([-4.5, 6.5, 4.5], [4.5, 6.5, 4.5], [0, 10.7, 4.5], COL.stone2) : b.tri([4.5, 6.5, -12.5], [-4.5, 6.5, -12.5], [0, 10.7, -12.5], COL.stone2); }
      b.box(5, 21, 5, 0, 9.5, 6.4, COL.stone); b.cyl(4.1, 0.05, 8.5, 4, 0, 20, 6.4, COL.slate, { ry: Math.PI / 4, sn: 0.8 });
      for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2; b.push(0, 16.4, 6.4, t); b.box(1.3, 2.6, 0.1, 0, 0, 2.5, COL.warm, { em: 0.6 }); b.box(0.16, 2.6, 0.2, 0, 0, 2.55, COL.stone); b.pop(); }
      b.cyl(1.1, 1.1, 0.1, 16, 0, 12.4, 8.95, COL.white, { rx: Math.PI / 2, em: 0.5 }); b.box(0.1, 0.8, 0.06, 0, 12.7, 9.1, COL.black); b.box(0.6, 0.1, 0.06, 0.25, 12.4, 9.1, COL.black);
      b.pop(); void o;
      this._block(x + Math.sin(a) * 1, z + Math.cos(a) * 1, a, 9, 23, y - 2, y + 20);
    }
    // Árbol de Navidad en la plaza.
    {
      const x = -112, z = 2104, y = hf.at(x, z);
      b.push(x, y, z);
      for (let i = 0; i < 6; i++) b.cyl(3.4 - i * 0.5, 0.5 - i * 0.07, 2.6, 12, 0, 0.8 + i * 1.65, 0, rgb(0x1d4a30), { sn: 0.7, cap: false });
      b.cyl(0.35, 0.3, 1.2, 8, 0, 0, 0, COL.dark);
      const lc = [[1, 0.15, 0.1], [1, 0.6, 0.12], [0.15, 0.5, 1], [0.2, 1, 0.35], [1, 0.85, 0.6]];
      for (let i = 0; i < 90; i++) { const t = i / 90, a = t * 46, R = 3.35 * (1 - t) + 0.12; b.ball(0.11, Math.cos(a) * R, 1.0 + t * 9.6, Math.sin(a) * R, lc[i % 5], { em: 2.2, seg: 5 }); }
      b.ball(0.42, 0, 11.6, 0, [1, 0.75, 0.25], { em: 3, seg: 8 });
      b.pop();
      this.lamps.push([x, z, 0.8, 14]);
      this.trees.add(x, y, z, 0.6, 11);
    }
    // Farolas por las calles y un arco de bienvenida.
    const pole = (x, z) => { const y = hf.at(x, z); b.push(x, y, z); b.cyl(0.08, 0.05, 4.3, 6, 0, 0, 0, COL.black); b.box(0.42, 0.42, 0.42, 0, 4.5, 0, [1, 0.62, 0.28], { em: 2.4 }); b.cyl(0.42, 0.05, 0.3, 6, 0, 4.72, 0, COL.black, { sn: 1 }); b.pop(); this.lamps.push([x, z, 0.75, 12]); this.trees.add(x, y, z, 0.1, 4); };
    const main = new Track([[-355, 2050], [-240, 2095], [-140, 2125], [-40, 2120], [70, 2165]]);
    for (let s = 8, i = 0; s < main.length; s += 26, i++) { const p = main.at(s); pole(p.x + p.dz * (i & 1 ? 5.5 : -5.5), p.z - p.dx * (i & 1 ? 5.5 : -5.5)); }
    const side = new Track([[-150, 2125], [-170, 2200], [-230, 2270]]);
    for (let s = 16; s < side.length; s += 28) { const p = side.at(s); pole(p.x + p.dz * 5, p.z - p.dx * 5); }
    this.village = this._add(b.build(), this.solid);
    void V;
  }

  _lifts() {
    const { hf } = this, b = new GeoB();
    this.lifts = [];
    const station = (x, z, a, big) => {
      const y = hf.at(x, z);
      b.push(x, y, z, a);
      const w = big ? 11 : 7.5, d = big ? 16 : 13, h = big ? 7.5 : 5.2;
      b.box(w, 1.6, d, 0, -0.1, 0, COL.steelD); b.box(w * 0.96, h * 0.55, d * 0.97, 0, h * 0.72 + 0.6, 0, COL.red, { sn: 1 });
      b.box(w * 0.98, h * 0.14, d * 0.985, 0, h * 0.53 + 0.6, 0, COL.white, { em: 0.12 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.55, h * 0.6, 0.55, sx * w * 0.38, h * 0.3 + 0.4, sz * d * 0.4, COL.steelD);
      b.box(w * 0.94, 0.45, d * 0.95, 0, h + 0.72, 0, COL.snow, { taper: 0.95 });
      b.box(3, 2.7, 3, w * 0.5 + 2, 1.3, -d * 0.2, COL.wood); b.box(3.5, 0.4, 3.5, w * 0.5 + 2, 2.85, -d * 0.2, COL.snow, { taper: 0.9 }); b.box(1.6, 1, 0.1, w * 0.5 + 2, 1.6, -d * 0.2 + 1.52, COL.warm, { em: 0.8 });
      b.pop();
      this.lamps.push([x, z, 0.9, 22]);
      this._block(x, z, a, w, d, y - 2, y + h * 0.35);
      return y;
    };
    for (const l of hf.world.lifts) {
      const [x0, z0] = l.from, [x1, z1] = l.to, L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), cab = l.kind === 'cabina', hp = cab ? 17 : 9.5;
      const off = cab ? 3.4 : 2.7, ya = station(x0, z0, a, cab), yb = l.id === 'cab' || l.id === 'cab2' ? station(x1, z1, a, false) : station(x1, z1, a, cab);
      const n = Math.max(2, Math.round(L / (cab ? 210 : 88))), pts = [];
      pts.push([0, ya + 5.6]);
      for (let i = 1; i < n; i++) {
        const s = (i / n) * L, x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n, y = hf.at(x, z);
        pts.push([s, y + hp]);
        b.push(x, y, z, a);
        b.cyl(cab ? 0.85 : 0.42, cab ? 0.5 : 0.3, hp + 2.6, 10, 0, -2, 0, COL.steel); b.box(off * 2 + 1, 0.4, 0.5, 0, hp + 0.55, 0, COL.steelD, { sn: 1 });
        for (const s2 of [-1, 1]) b.box(0.3, 0.45, 2.6, s2 * off, hp + 0.15, 0, COL.yellow);
        b.pop();
        this.trees.add(x, y, z, cab ? 0.8 : 0.42, hp);
      }
      pts.push([L, yb + 5.6]);
      // Curva del cable: catenaria aproximada por parábola entre apoyos.
      const cable = (s) => { let i = 0; while (i < pts.length - 2 && s > pts[i + 1][0]) i++; const [s0, y0] = pts[i], [s1, y1] = pts[i + 1], t = clamp((s - s0) / (s1 - s0)); return lerp(y0, y1, t) - (s1 - s0) * (cab ? 0.045 : 0.035) * 4 * t * (1 - t); };
      for (const sd of [-1, 1]) {
        let prev = null;
        for (let s = 0; s <= L + 0.1; s += Math.min(11, L / 40)) {
          const p = [x0 + Math.sin(a) * s + Math.cos(a) * off * sd, cable(s), z0 + Math.cos(a) * s - Math.sin(a) * off * sd];
          if (prev) b.bar(prev, p, cab ? 0.07 : 0.045, COL.black, 3, { cap: false });
          prev = p;
        }
      }
      this.lifts.push({ ...l, x0, z0, a, L, cable, off, cab, ya, yb, n: Math.round((L * 2) / (cab ? 420 : 24)) });
    }
    this._add(b.build(), this.solid);
    // Sillas y cabinas en movimiento.
    const c = new GeoB();
    c.box(0.09, 2.5, 0.09, 0, -1.2, 0, COL.steelD); c.box(2.1, 0.1, 0.55, 0, -2.5, 0.12, COL.black, { sn: 0.6 }); c.box(2.1, 0.62, 0.08, 0, -2.12, -0.17, COL.red, { rx: 0.16 }); c.box(2.2, 0.06, 0.06, 0, -2.0, 0.5, COL.steel); c.box(0.06, 0.06, 0.7, 1.05, -2.0, 0.15, COL.steel); c.box(0.06, 0.06, 0.7, -1.05, -2.0, 0.15, COL.steel);
    const k = new GeoB();
    k.box(0.16, 2.2, 0.16, 0, -1.1, 0, COL.steelD); k.box(2.5, 2.4, 3.2, 0, -3.3, 0, COL.red, { taper: 0.92 }); k.box(2.56, 1.05, 3.26, 0, -3.0, 0, COL.glass, { em: 0.0 }); k.box(1.9, 0.12, 2.5, 0, -2.05, 0, COL.snow); k.box(1.4, 0.12, 1.8, 0, -2.2, 0, COL.warm, { em: 1.2 });
    const total = (cab) => this.lifts.filter((l) => l.cab === cab).reduce((s, l) => s + l.n, 0);
    const im = propMaterial({ instanced: true, rough: 0.5, spec: 0.3, above: 9 }), dm = instDepth();
    const make = (g, n) => { const m = new THREE.InstancedMesh(g, im, n), s = new THREE.InstancedMesh(g, dm, n); s.instanceMatrix = m.instanceMatrix; m.frustumCulled = s.frustumCulled = false; s.layers.set(SHADOW_LAYER); this.group.add(m, s); return m; };
    this.chairs = make(c.build(), total(false)); this.cabins = make(k.build(), total(true));
  }

  _features() {
    // Saltos y half-pipe: rejilla que copia la superficie esculpida; tinte azul en los labios.
    const { hf } = this;
    this.snowMat = mat({
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      vs: 'in float aInk; out vec3 vW, vN; out float vI; void main(){ vW = position; vN = normal; vI = aInk; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fs: GROUND_GLSL + `in vec3 vW, vN; in float vI;
      void main(){ vec3 n = normalize(vN); vec4 m = texture(uMaskT, vW.xz / 8192.0 + 0.5); m.r = 0.0; m.b = 0.0;
        vec3 c = shadeGround(vW, -n.xz / max(n.y, 0.12), m, 1.0);
        c *= mix(vec3(1.0), vec3(0.10, 0.42, 1.0), smoothstep(0.35, 0.65, vI));
        outColor = finish(applyFog(c, vW), 1.0); }`,
    });
    for (const f of hf.features) {
      const du = f.t === 'pipe' ? 1.2 : 0.5, dv = f.t === 'pipe' ? 0.55 : 0.5, nu = Math.ceil(f.len / du), nv = Math.ceil((f.hw * 2) / dv), P = [], Nn = [], K = [], I = [], q = {};
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = (i / nu) * f.len, v = (j / nv - 0.5) * 2 * f.hw, x = f.x + f.sa * u + f.ca * v, z = f.z + f.ca * u - f.sa * v;
        const y = hf.at(x, z), up = HeightField.shape(f, clamp(u, 0.001, f.len - 0.001), v);
        P.push(x, y + (up > 0.02 ? 0.012 : -0.06), z);
        hf.normal(x, z, 0.3, q); Nn.push(q.x, q.y, q.z);
        let ink = 0;
        if (f.t !== 'pipe') { if (Math.abs(u - f.Lr + 0.35) < 0.3 && Math.abs(v) < f.W / 2) ink = 1; if (Math.abs(Math.abs(v) - f.W / 2 + 0.2) < 0.26 && u < f.Lr && u > f.Lr * 0.3) ink = 1; if (f.t === 'mesa' && Math.abs(u - f.Lr - f.T) < 0.3 && Math.abs(v) < f.W / 2) ink = 0.8; }
        else if (Math.abs(Math.abs(v) - f.W / 2) < 0.34 && u > 12 && u < f.len - 8) ink = 0.9;
        K.push(ink);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aInk', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
      // Orientación: que la cara visible sea la de arriba.
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.snowMat); m.material.side = THREE.DoubleSide; m.renderOrder = 4; this.group.add(m);
      f.mesh = m;
    }
  }

  _rails() {
    const { hf } = this, b = new GeoB();
    for (const r of hf.world.rails) {
      const y0 = hf.at(r.x0, r.z0) + r.h0, y1 = hf.at(r.x1, r.z1) + r.h1, A = [r.x0, y0, r.z0], B = [r.x1, y1, r.z1], L = Math.hypot(r.x1 - r.x0, y1 - y0, r.z1 - r.z0), a = Math.atan2(r.x1 - r.x0, r.z1 - r.z0), p = Math.asin((y1 - y0) / L);
      if (r.k === 'tubo') { b.bar(A, B, 0.09, COL.yellow, 8); }
      else if (r.k === 'tronco') b.bar([r.x0, y0 - 0.22, r.z0], [r.x1, y1 - 0.22, r.z1], 0.24, COL.wood, 9, { sn: 0.4 });
      else { b.push((r.x0 + r.x1) / 2, (y0 + y1) / 2 - 0.12, (r.z0 + r.z1) / 2, a, -p); b.box(0.62, 0.22, L, 0, 0, 0, COL.blue); b.box(0.66, 0.05, L, 0, 0.1, 0, COL.white); b.pop(); }
      for (const t of [0.12, 0.5, 0.88]) { const x = lerp(r.x0, r.x1, t), z = lerp(r.z0, r.z1, t), y = lerp(y0, y1, t); b.box(0.12, y - hf.at(x, z) + 1, 0.12, x, (y + hf.at(x, z) - 1) / 2 - 0.08, z, COL.steelD, { ry: a }); }
      this.rails.push({ a: new THREE.Vector3(...A), b: new THREE.Vector3(...B), len: L, k: r.k });
    }
    this._add(b.build(), this.shiny);
  }

  _rocks() {
    const { hf } = this, kinds = 3, lists = Array.from({ length: kinds }, () => new Map());
    const M = 1024;
    this.rockCount = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const h = hash2(i + 333, j - 91);
      if (h > 0.045) continue;
      const x = -HALF + (i + hash2(i, j + 5)) * 8, z = -HALF + (j + hash2(i + 5, j)) * 8, k = ((j * 2 + 1) * 2048 + i * 2 + 1) * 4;
      const ro = hf.masks[k] / 255, gr = hf.masks[k + 1] / 255, tr = hf.masks[k + 2] / 255;
      const p = (ro > 0.08 && ro < 0.85 ? 0.9 : 0) + tr * 0.10;
      if (gr > 0.05 || h > 0.045 * p) continue;
      if (this._nearRoute(x, z)) continue;
      const n = hf.normal(x, z, 3, {}); if (n.y < 0.62) continue;
      const s = 0.7 + Math.pow(hash2(i * 7, j * 3), 2.4) * 4.2, c = Math.floor((x + HALF) / 512) * 100 + Math.floor((z + HALF) / 512), kd = (hash2(i, j * 9) * kinds) | 0;
      if (!lists[kd].has(c)) lists[kd].set(c, []);
      const y = hf.at(x, z) - s * 0.22;
      lists[kd].get(c).push([x, y, z, s, hash2(i * 2, j) * TAU]);
      this.trees.add(x, y, z, s * 0.62, s * 0.75, 1); this.rockCount++;
    }
    const rm = mat({
      vs: 'out vec3 vW, vN; out float vL; void main(){ vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(instanceMatrix) * normal; vL = position.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fs: LIT + `in vec3 vW, vN; in float vL;
      void main(){ vec3 n = normalize(vN); vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
        vec4 t = texture(uRockT, vW.zy * 0.21) * w.x + texture(uRockT, vW.xz * 0.21) * w.y + texture(uRockT, vW.xy * 0.21) * w.z;
        vec3 n2 = normalize(n + vec3(t.r - 0.5, 0.0, t.g - 0.5) * 0.9);
        vec3 a = mix(vec3(0.055, 0.055, 0.064), vec3(0.27, 0.245, 0.225), clamp(t.b * 1.9 - 0.5, 0.0, 1.0));
        float s = smoothstep(0.42, 0.62, n.y + (t.a - 0.5) * 0.5); a = mix(a, vec3(0.585, 0.605, 0.64), s);
        outColor = finish(applyFog(lit(a, mix(n2, n, s), vW, 0.6, 0.6 + 0.4 * smoothstep(-0.3, 0.6, vL), 0.9, 0.05, 0.0), vW), 1.0); }`,
    });
    const dm = instDepth(), q = new THREE.Quaternion(), e = new THREE.Euler(), mm = new THREE.Matrix4();
    this.rockMeshes = [];
    for (let k = 0; k < kinds; k++) {
      const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, r = rng(k + 40), pl = Array.from({ length: 9 }, () => { const v = new THREE.Vector3(r() - 0.5, r() * 0.8 - 0.3, r() - 0.5).normalize(); return [v, 0.55 + r() * 0.3]; });
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of pl) { const t = v.dot(n); if (t > d) v.addScaledVector(n, d - t); } v.y *= 0.8; p.setXYZ(i, v.x, v.y, v.z); }
      g.computeVertexNormals();
      for (const [c, l] of lists[k]) {
        const m = new THREE.InstancedMesh(g, rm, l.length), s = new THREE.InstancedMesh(g, dm, l.length);
        l.forEach((o, i) => { e.set((hash2(i, k) - 0.5) * 0.5, o[4], (hash2(k, i) - 0.5) * 0.5); q.setFromEuler(e); mm.compose(v.set(o[0], o[1] + o[3] * 0.25, o[2]), q, new THREE.Vector3(o[3], o[3] * 0.85, o[3])); m.setMatrixAt(i, mm); });
        m.computeBoundingSphere(); s.instanceMatrix = m.instanceMatrix; s.boundingSphere = m.boundingSphere; s.layers.set(SHADOW_LAYER);
        m.userData.c = new THREE.Vector3((((c / 100) | 0) + 0.5) * 512 - HALF, 0, ((c % 100) + 0.5) * 512 - HALF);
        this.group.add(m, s); this.rockMeshes.push([m, s]);
      }
    }
  }
  _nearRoute(x, z) {
    if (!this._rg) {
      this._rg = new Set();
      const { routes, pistes } = this.hf.world, all = [...Object.values(routes), ...pistes.map((p) => p.pts)];
      for (const l of all) for (const [a, b] of l) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) this._rg.add((Math.floor(a / 8) + i) * 4096 + Math.floor(b / 8) + j);
    }
    return this._rg.has(Math.floor(x / 8) * 4096 + Math.floor(z / 8));
  }

  _balloons() {
    this.balloons = [];
    const spots = [
      { id: 'g1', name: 'Globo del Eco', x: 1700, z: -650, up: 330, c: [0xe8332b, 0xffc21a] }, { id: 'g2', name: 'Globo del Circo', x: -1180, z: -120, up: 420, c: [0x1f6fd6, 0xf2f4f5] },
      { id: 'g3', name: 'Globo del Lago', x: 640, z: 1800, up: 520, c: [0xff6a13, 0x7a2bd6] }, { id: 'g4', name: 'Globo del Lobo', x: -2300, z: 900, up: 360, c: [0x2fa84f, 0xf2f4f5] },
      { id: 'g5', name: 'Globo del Norte', x: 420, z: -2700, up: 560, c: [0xd61f7a, 0xffc21a] },
    ];
    for (const s of spots) {
      const b = new GeoB(), A = rgb(s.c[0]), B = rgb(s.c[1]), pf = [];
      for (let i = 0; i <= 18; i++) { const t = i / 18, a = t * Math.PI * 0.86 + 0.02; pf.push([Math.sin(a) * 9.2 * (t > 0.5 ? 1 - Math.pow((t - 0.5) * 2, 2.2) * 0.22 : 1), 26 + Math.cos(a) * 10.2]); }
      pf.reverse();
      b.lathe(pf, 32, (j, i) => ((j >> 1) & 1 ^ (i > 8 && i < 12 ? 1 : 0) ? A : B), { em: 0.09, sn: 0 });
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.bar([x * 1.0, 2.0, z * 1.0], [x * 2.6, 17.2, z * 2.6], 0.03, COL.black, 3);
      b.box(2.4, 1.3, 2.4, 0, 0.65, 0, COL.wood); b.box(2.55, 0.16, 2.55, 0, 1.32, 0, COL.dark); b.box(2.1, 0.1, 2.1, 0, 1.0, 0, COL.dark);
      b.cyl(0.25, 0.18, 0.6, 8, 0, 3.1, 0, COL.steel); b.cyl(0.16, 0.01, 1.5, 6, 0, 3.7, 0, [1, 0.45, 0.1], { em: 4 });
      const m = this._add(b.build(), propMaterial({ rough: 0.7, spec: 0.12, double: true, above: 300 }), false), y = this.hf.at(s.x, s.z) + s.up;
      m.position.set(s.x, y, s.z); m.frustumCulled = true;
      this.balloons.push({ ...s, y, mesh: m, deck: 1.05 });
    }
  }

  _markers() {
    // Balizas de pista (discos de color cada 60 m a ambos lados) y luces nocturnas en dos pistas.
    const { hf } = this, dif = { verde: COL.green, azul: COL.blue, roja: COL.red, negra: COL.black }, b = new GeoB(), lb = new GeoB();
    for (const p of hf.world.pistes) {
      const t = new Track(p.pts);
      let i = 0;
      for (let s = 40; s < t.length - 30; s += 58, i++) {
        const q = t.at(s), a = Math.atan2(q.dx, q.dz);
        for (const sd of [-1, 1]) {
          const x = q.x + q.dz * sd * (p.w / 2 + 1.5), z = q.z - q.dx * sd * (p.w / 2 + 1.5), y = hf.at(x, z);
          b.push(x, y, z, a);
          b.cyl(0.035, 0.03, 2.1, 5, 0, -0.2, 0, sd > 0 ? COL.orange : COL.black); b.cyl(0.24, 0.24, 0.05, 12, 0, 1.75, 0.02, dif[p.dif], { rx: Math.PI / 2 });
          b.pop();
        }
        if ((p.id === 'directa' || p.id === 'tobogan') && i % 1 === 0) {
          const sd = i & 1 ? 1 : -1, x = q.x + q.dz * sd * (p.w / 2 + 4), z = q.z - q.dx * sd * (p.w / 2 + 4), y = hf.at(x, z);
          lb.push(x, y, z, a); lb.cyl(0.16, 0.09, 11, 7, 0, -1, 0, COL.steel); lb.box(1.5, 0.3, 0.5, -sd * 0.6, 10, 0, [1, 0.86, 0.62], { em: 3 }); lb.pop();
          this.lamps.push([q.x + q.dz * sd * p.w * 0.12, q.z - q.dx * sd * p.w * 0.12, 0.62, 25]); this.trees.add(x, y, z, 0.16, 10);
        }
      }
    }
    // Focos del snowpark.
    const P = hf.world.park, L = Math.hypot(P.to[0] - P.from[0], P.to[1] - P.from[1]), dx = (P.to[0] - P.from[0]) / L, dz = (P.to[1] - P.from[1]) / L;
    for (let s = 20, i = 0; s < L; s += 62, i++) for (const sd of [-1, 1]) {
      const x = P.from[0] + dx * s + dz * sd * 62, z = P.from[1] + dz * s - dx * sd * 62, y = hf.at(x, z);
      lb.push(x, y, z, Math.atan2(dx, dz)); lb.cyl(0.18, 0.1, 13, 7, 0, -1, 0, COL.steel); lb.box(2, 0.4, 0.6, -sd * 0.8, 12, 0, [0.8, 0.9, 1], { em: 3.4 }); lb.pop();
      this.lamps.push([x - dz * sd * 26, z + dx * sd * 26, 0.7, 34]); this.trees.add(x, y, z, 0.18, 12);
    }
    this._add(b.build(), this.solid, false); this._add(lb.build(), this.shiny);
  }

  _bakeLamps() {
    const n = 2048, d = new Uint8Array(n * n), c = SIZE / n;
    for (const [x, z, I, R] of this.lamps) {
      const r = R * 2.1, i0 = Math.floor((x - r + HALF) / c), i1 = Math.ceil((x + r + HALF) / c), j0 = Math.floor((z - r + HALF) / c), j1 = Math.ceil((z + r + HALF) / c);
      for (let j = Math.max(0, j0); j <= Math.min(n - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(n - 1, i1); i++) {
        const q = Math.hypot((i + 0.5) * c - HALF - x, (j + 0.5) * c - HALF - z) / R, k = j * n + i;
        d[k] = Math.min(255, d[k] + 255 * I * Math.exp(-q * q * 1.7));
      }
    }
    const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    U.uLampT.value = t;
  }

  update(time, cam) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
    let ic = 0, ik = 0;
    for (const l of this.lifts) for (let i = 0; i < l.n; i++) {
      const T = l.L * 2, d = (((i / l.n) * T + time * (l.cab ? 7 : 3.2)) % T), up = d < l.L, sd = up ? 1 : -1, t = up ? d : T - d;
      const x = l.x0 + Math.sin(l.a) * t + Math.cos(l.a) * l.off * sd, z = l.z0 + Math.cos(l.a) * t - Math.sin(l.a) * l.off * sd;
      e.set(Math.sin(time * 1.1 + i) * 0.03, l.a + (up ? 0 : Math.PI), 0); m.compose(p.set(x, l.cable(t), z), q.setFromEuler(e), s);
      l.cab ? this.cabins.setMatrixAt(ik++, m) : this.chairs.setMatrixAt(ic++, m);
    }
    this.chairs.instanceMatrix.needsUpdate = this.cabins.instanceMatrix.needsUpdate = true;
    for (const b of this.balloons) { const w = time * 0.21 + b.x; b.mesh.position.y = b.y + Math.sin(w) * 1.6; b.mesh.rotation.set(Math.sin(w * 1.3) * 0.015, w * 0.06, Math.cos(w * 1.1) * 0.015); }
    if (cam) for (const [a, b] of this.rockMeshes) { const d = Math.hypot(a.userData.c.x - cam.x, a.userData.c.z - cam.z); a.visible = d < 1150; b.visible = d < 620; }
    void depthMaterial;
  }

  /** Colisión con casas y estaciones: empuja hacia fuera y devuelve la normal. */
  hitBox(x, y, z, rad, out) {
    for (const b of this.boxes) {
      const dx = x - b.x, dz = z - b.z;
      if (Math.abs(dx) > b.r + rad || Math.abs(dz) > b.r + rad || y > b.y1 || y < b.y0) continue;
      const u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, pu = b.w + rad - Math.abs(u), pv = b.d + rad - Math.abs(v);
      if (pu <= 0 || pv <= 0) continue;
      let nu = 0, nv = 0, d;
      if (pu < pv) { nu = Math.sign(u) || 1; d = pu; } else { nv = Math.sign(v) || 1; d = pv; }
      out.nx = nu * b.c + nv * b.s; out.nz = -nu * b.s + nv * b.c; out.d = d;
      return true;
    }
    return false;
  }
}
