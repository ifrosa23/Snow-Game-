// Banco de personajes: coloca posturas congeladas de cada deporte sobre una pista.
import { Riders } from '../src/rider/riders.js';
import { cargaCaras } from '../src/rider/cara.js';
import { cargaPelo } from '../src/rider/pelo.js';
import { cargaRopa } from '../src/rider/ropa.js';
import { OUTFITS } from '../src/rider/outfits.js';
import { World } from '../src/game/world.js';
import { Rider } from '../src/game/physics.js';
window.extend = async (V) => {
  await cargaRopa('../');
  const t0 = performance.now();
  await Promise.all([cargaCaras('../'), cargaPelo('../')]);
  const W = (V.W = new World(V.hf, null, null)), R = (V.R = new Riders(48));
  console.warn('personajes', (performance.now() - t0) | 0, 'ms');
  V.scene.add(R.group); V.OUTFITS = OUTFITS;
  /** Añade un deportista congelado: sport, posición, rumbo y campos forzados. */
  V.pose = (sport, x, z, yaw, set = {}, outfit = 'valle', up = 0) => {
    const r = new Rider(W, { sport }), y = W.h(x, z) + up; r.place(x, z, yaw, set.v0 ?? 9, up > 1.5 ? y : null);
    r.p.set(x, y, z); const { in: I, v0, ...f } = set; Object.assign(r, f); Object.assign(r.in, I || {});
    if (r.mode === 'air') { r.F0.copy(r.q); r.predict(); r._airQ(); r.pred.T = set.T ?? 0.9; }
    const s = R.add(r, typeof outfit === 'string' ? OUTFITS[outfit] : outfit); s.frozen = true;
    for (let i = 0; i < 90; i++) s.av.update(r, 1 / 60, (set.t0 ?? 3) + i / 60 * (set.t0 !== undefined ? 0 : 1));
    return s;
  };
  V.clear = () => { for (const s of [...R.slots]) R.remove(s); };
  /** Cámara orbital alrededor de un punto. */
  V.orbit = (x, z, up, dist, ang, el, fov = 40, hour = 10) => {
    const y = V.hf.at(x, z) + up, a = (ang * Math.PI) / 180, e = (el * Math.PI) / 180;
    V.light.setWeather('despejado', true); V.light.setHour(hour);
    V.cam.position.set(x + Math.sin(a) * Math.cos(e) * dist, y + Math.sin(e) * dist, z + Math.cos(a) * Math.cos(e) * dist);
    V.cam.fov = fov; V.cam.aspect = innerWidth / innerHeight; V.cam.updateProjectionMatrix(); V.cam.lookAt(x, y, z); V.cam.updateMatrixWorld(true);
    V.focus = new V.THREE.Vector3(x, y, z); V.frame();
  };
  V.hooks.push((cam, f) => { if (V.focus) f.copy(V.focus); for (const s of R.slots) s.can = s.r.canopy; });
  V.luego.push((cam) => R.update(1e-5, V.t ?? 3, cam, innerHeight));
};
