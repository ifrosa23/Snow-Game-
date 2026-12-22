// Banco de juego: simula a un deportista con el piloto automático y dibuja el resultado con huellas y partículas.
import { Riders } from '../src/rider/riders.js';
import { cargaCaras } from '../src/rider/cara.js';
import { cargaPelo } from '../src/rider/pelo.js';
import { cargaRopa } from '../src/rider/ropa.js';
import { OUTFITS } from '../src/rider/outfits.js';
import { World } from '../src/game/world.js';
import { Rider } from '../src/game/physics.js';
import { Driver } from '../src/game/driver.js';
import { Trails } from '../src/gfx/trails.js';
import { Particles, Snowfall } from '../src/gfx/particles.js';
import { CloudSea } from '../src/world/mar.js';
import { Fx } from '../src/game/fx.js';
import { Track } from '../src/core/util.js';
import { Forest, TreeIndex } from '../src/world/forest.js';
import { Props } from '../src/world/props.js';
window.extend = async (V) => {
  await cargaRopa('../');
  const T = V.THREE;
  if (!location.search.includes('vacio')) {
    const f = (V.forest = new Forest(V.hf, V.renderer)); f.setRange(95, 2300); V.scene.add(f.group);
    V.trees = new TreeIndex(f); V.props = new Props(V.hf, V.trees); V.scene.add(V.props.group);
    V.hooks.push((cam) => { f.update(cam.position); V.props.update(V.U.uTime.value + 40, cam.position); });
  }
  await Promise.all([cargaCaras('../'), cargaPelo('../')]);
  const W = (V.W = new World(V.hf, V.trees || null, V.props || null)), R = (V.R = new Riders(48));
  const tr = (V.tr = new Trails()), pt = (V.pt = new Particles()), sn = (V.sn = new Snowfall()), cs = (V.cs = new CloudSea(V.clouds.vol)), fx = (V.fx = new Fx(tr, pt));
  V.scene.add(R.group, pt.mesh, sn.mesh, cs.mesh); V.OUTFITS = OUTFITS;
  if (V.trees) tr.occ = (x, z, R, put) => V.trees.around(x, z, R, put);
  const pistes = Object.fromEntries(V.hf.world.pistes.map((p) => [p.id, p.pts]));
  { const w = V.hf.world, L = w.pistes.map((p) => ({ track: new Track(p.pts), w: p.w, n: 16, deep: 0.55 })); for (const k in w.routes) L.push({ track: new Track(w.routes[k]), w: 34, n: k === 'alud' ? 2 : 7, deep: 1 }); let q = 7; tr.seed(L, () => ((q = (q * 16807) % 2147483647) / 2147483647)); }
  /** Simula `sport` por `route` hasta el segundo `sec` y deja la cámara detrás. */
  V.sim = (sport, route, sec, o = {}) => {
    for (const s of [...R.slots]) R.remove(s); tr.clear(); pt.clear();
    const track = new Track(pistes[route] || V.hf.world.routes[route]), r = new Rider(W, { sport }), d = new Driver(track, { skill: o.skill ?? 0.75, seed: o.seed ?? 3, tricks: o.tricks ?? 1 }), a = track.at(o.s ?? 0, {});
    r.place(a.x, a.z, Math.atan2(a.dx, a.dz), 6); d.reset(o.s ?? 0);
    const s = R.add(r, OUTFITS[o.outfit || 'valle']), ev = []; r.onEvent = (t, e) => { ev.push(t); if (t === 'land') fx.land(s, e, true); };
    V.light.setWeather(o.weather || 'despejado', true); V.light.setHour(o.hour ?? 10);
    const cam = V.cam, dt = 1 / 60; let n = Math.round(sec * 60), i = 0, stop = 0; cam.position.set(r.p.x, r.p.y + 3, r.p.z);
    const pc = new T.Vector3().copy(cam.position), look = new T.Vector3();
    for (; i < n; i++) {
      if (o.input) Object.assign(r.in, o.input(r, i * dt)); else d.drive(r, dt);
      r.step(dt / 2); r.step(dt / 2);
      s.dist = 6; s.av.update(r, dt, i * dt); R.rig.begin(); R._gear(s, i * dt, dt); fx.rider(s, dt, true); pt.update(dt); tr.t += dt;
      const yaw = Math.atan2(r.v.x, r.v.z) + ((o.ang || 0) * Math.PI) / 180, D = o.dist ?? 6.5, H = o.up ?? 2.4;
      pc.lerp(new T.Vector3(r.p.x - Math.sin(yaw) * D, r.p.y + H, r.p.z - Math.cos(yaw) * D), 0.12); if (o.rigid) pc.set(r.p.x - Math.sin(yaw) * D, r.p.y + H, r.p.z - Math.cos(yaw) * D);
      pc.y = Math.max(pc.y, V.hf.at(pc.x, pc.z) + 0.7);
      if (o.until && o.until(r) && !stop) stop = i + (o.after ?? 0); if (stop && i >= stop) break;
    }
    cam.position.copy(pc); look.copy(r.p); look.y += 1; cam.fov = o.fov ?? 58; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.lookAt(look); cam.updateMatrixWorld(true);
    V.focus = look; V.t = i * dt; tr.rings.forEach((q) => { q.lo = 0; q.hi = q.n; }); pt.lo = 0; pt.hi = pt.max; V.frame();
    return `${r.mode} ${(r.speed * 3.6) | 0} km/h t=${(i * dt).toFixed(1)} s=${d.s | 0} pow ${r.sf.pow.toFixed(2)} [${[...new Set(ev)]}]`;
  };
  V.hooks.push((cam, f) => {
    if (V.focus) f.copy(V.focus); V.light.adapt(cam, 0);
    R.update(1e-5, V.t ?? 3, cam); pt.update(0); sn.update(0, V.light, cam); cs.update(V.light);
    const g = new T.Vector3(); cam.getWorldDirection(g); tr.dirty = 1; tr.update(V.renderer, 0, cam.position.x + g.x * 14, cam.position.z + g.z * 14);
  });
};
