// Portada: tu deportista en la cresta al amanecer, un alud pisándole los talones y varios planos de la montaña.
import { THREE } from '../gfx/shared.js';
import { lerp, damp, wrapPi, Track } from '../core/util.js';
import { Driver } from './driver.js';
import { Avalanche } from './avalanche.js';
import { VP } from '../core/pantalla.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), q = {}, RED = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * h = hora, w = tiempo, f = campo de visión.
 * heroe: [x, z, rumbo] y cámara que gira a su alrededor (az en radianes respecto a la mirada, el, d = distancia).
 * alud: [ruta, avance inicial, ventaja]. Resto: a → b posición [x, z, altura sobre el suelo], la → lb mira [x, z, altura absoluta].
 */
export const PLANOS = [
  { T: 17, h: 8.1, w: 'mar', f: 40, heroe: [-2109, -1570, 1.61], az: [0.10, -0.14], el: [0.02, -0.03], d: [6.4, 5.4], look: -0.02 },
  { T: 12, h: 9.9, f: 50, alud: ['alud', 700, 44] },
  { T: 15, h: 8.7, w: 'mar', f: 48, a: [-1520, 890, 152], b: [-1370, 985, 138], la: [600, 3400, 1500], lb: [720, 3300, 1500] },
  { T: 13, h: 15.4, f: 44, a: [330, 700, 27], b: [262, 690, 23], la: [60, 300, 1960], lb: [120, 330, 1950] },
  { T: 14, h: 17.35, f: 42, a: [-330, 2330, 26], b: [-250, 2380, 20], la: [-80, 1900, 1150], lb: [-60, 1900, 1150] },
  { T: 15, h: 17.1, w: 'mar', f: 46, heroe: [-2263, 630, 0.41], az: [0.10, -0.12], el: [0.0, -0.03], d: [6.6, 5.4], look: -0.2 },
  { T: 13, h: 9.2, f: 46, a: [-2360, -1330, 60], b: [-2240, -1290, 74], la: [-2144, -1716, 3010], lb: [-2060, -1716, 3000] },
  { T: 13, h: 12.4, f: 48, a: [2120, 60, 46], b: [2150, 170, 40], la: [2080, 520, 1660], lb: [1960, 690, 1560] },
];

export class Portada {
  constructor(G) { this.G = G; this.i = -1; this.t = 99; this.av = null; }
  start() { this.i = -1; this.t = 99; }
  /** Al salir se recoge el alud y el deportista queda como estaba. */
  end() { if (this.av) { this.av.dispose(); this.av = null; } this.i = -1; this.t = 99; }

  _cut() {
    const G = this.G; do this.i = (this.i + 1) % PLANOS.length; while (RED.matches && PLANOS[this.i].alud); this.t = 0; const s = PLANOS[this.i], r = G.player.r;
    if (this.av) { this.av.dispose(); this.av = null; } G.light.setWeather(s.w || 'despejado', true); G.light.setHour(s.h); G.eyeCut = true; G.snow.pc = null; G.ui.cut?.();
    if (s.heroe || s.alud) { r.rag = null; r.mode = 'ground'; G.forceSport(r, 'ski'); r.in.steer = r.in.fwd = 0; r.in.jump = r.in.boost = false; }
    if (s.heroe) { r.place(s.heroe[0], s.heroe[1], s.heroe[2], 0); r.v.set(0, 0, 0); r.speed = 0; G.player.slot.quieto = 9; G.player.slot.ge.gaf = 1; }
    if (s.alud) {
      const [id, s0, gap] = s.alud, W = G.hf.world, p = W.pistes.find((x) => x.id === id); this.tr = new Track(p ? p.pts : W.routes[id]); this.tr.at(s0, q); r.place(q.x, q.z, Math.atan2(q.dx, q.dz), 0); r.v.x = Math.sin(r.yaw) * 19; r.v.z = Math.cos(r.yaw) * 19;
      this.drv = new Driver(this.tr, { lane: 0, skill: 0.75, seed: 3, tricks: 0 }); this.drv.reset(s0); this.av = new Avalanche(G.world, this.tr, { density: G.parts.k, vol: G.clouds.vol }); G.scene.add(this.av.group); this.av.reset(s0 - gap); this.av.on = true; this.av.v = 20; this.av.rise = 1; this.av.F = gap + 40;
      this.yw = r.yaw; this.av.lazy = true; for (let i = 0; i < 75; i++) this._run(1 / 30); this.av.lazy = false; // arranca con la nube ya formada
    }
    G.settle(); this.yw = r.yaw;
  }
  _run(dt) { const { player: P, fx } = this.G, r = P.r; this.drv.drive(r, dt); r.step(dt / 2); r.step(dt / 2); fx.rider(P.slot, dt, true); this.av.update(dt, this.drv.s, 0.6); }

  update(dt) {
    const G = this.G, c = G.camera, r = G.player.r; this.t += dt; if (this.t > (PLANOS[this.i]?.T || 0)) this._cut(); const s = PLANOS[this.i], k = RED.matches ? 0.5 : this.t / s.T, e = (a, b) => lerp(a, b, k), hf = G.hf, port = VP.h > VP.w * 1.15;
    c.fov = s.f * (port ? 1.2 : 1); c.up.set(0, 1, 0); if (c.view?.enabled) c.clearViewOffset();
    if (s.heroe || s.alud) {
      let yaw, pt, d, up; const a0 = G.player.slot.av.p[0], p = a0.distanceToSquared(r.p) < 9 ? a0 : r.p;
      if (s.alud) {
        this._run(Math.min(dt, 0.05)); if (r.mode === 'crash') { this.t = 99; } this.yw += wrapPi(Math.atan2(r.v.x, r.v.z) - this.yw) * (1 - Math.exp(-1.8 * dt)); yaw = this.yw + Math.PI + e(0.24, -0.22); d = e(11, 7.4); up = 0; const fx = Math.sin(this.yw), fz = Math.cos(this.yw), sl = Math.atan2(hf.base(p.x - fx * 26, p.z - fz * 26) - hf.base(p.x + fx * 12, p.z + fz * 12), 38); this.sl = this.t === 0 || this.sl === undefined ? sl : damp(this.sl, sl, 2.5, dt); pt = this.sl - 0.015;
      } else { yaw = s.heroe[2] + e(...s.az); d = e(...s.d); up = 0; pt = s.look; }
      // La cámara mira al fondo y deja al deportista en el tercio derecho, lejos de los letreros.
      const th = Math.tan((c.fov * Math.PI) / 360), asp = VP.w / VP.h, nx = port ? 0.12 : 0.36, ny = port ? 0.0 : s.alud ? -0.2 : -0.16, dx = Math.sin(yaw), dz = Math.cos(yaw); if (port) d *= 1.35;
      const cp = Math.cos(pt), sp = Math.sin(pt), ox = nx * d * th * asp, oy = ny * d * th; w.set(p.x, r.p.y + 1.05 + up, p.z); v.set(w.x - dx * cp * d + dz * ox, w.y - sp * d - oy * cp, w.z - dz * cp * d - dx * ox); if (s.heroe) v.y += e(...s.el) * d;
      const g = hf.base(v.x, v.z) + 0.75; if (v.y < g) v.y = g; this.y = this.t === 0 || this.y === undefined ? v.y : damp(this.y, v.y, 6, dt); v.y = Math.max(this.y, g); c.position.copy(v);
      // En vertical los botones tapan la parte baja: se inclina la cámara hasta dejarlo en el hueco libre.
      const pi = port ? Math.atan2(w.y - v.y, Math.hypot(w.x - v.x, w.z - v.z)) - Math.atan(ny * th) : pt; c.lookAt(v.x + dx * Math.cos(pi) * 50, v.y + Math.sin(pi) * 50, v.z + dz * Math.cos(pi) * 50);
    } else {
      const x = e(s.a[0], s.b[0]), z = e(s.a[1], s.b[1]), y = hf.base(x, z) + Math.max(1.4, e(s.a[2], s.b[2])); c.position.set(x, y, z); c.lookAt(v.set(e(s.la[0], s.lb[0]), e(s.la[2], s.lb[2]), e(s.la[1], s.lb[1])));
    }
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  }
}
