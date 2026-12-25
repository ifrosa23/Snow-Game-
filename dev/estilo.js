// Banco de pruebas del motor: la montaña sola, con una cámara que se coloca desde la consola (window.V).
import { M, pincel, abre, tamano, empieza, listos, pon, marco } from '../src/motor/gl.js';
import { Camara } from '../src/motor/mates.js';
import { relieve, pistas } from '../src/motor/relieve.js';
import { Suelo } from '../src/motor/suelo.js';
import { Matas } from '../src/motor/matas.js';
import { Cielo } from '../src/motor/cielo.js';
import { Bosque } from '../src/motor/bosque.js';
import { Light } from '../src/motor/luz.js';
import { HeightField } from '../src/world/height.js';
import { sowTrees } from '../src/world/siembra.js';
import { Riders } from '../src/rider/riders.js';
import { Rider } from '../src/game/physics.js';
import { World } from '../src/game/world.js';
import { OUTFITS, randomOutfit } from '../src/rider/outfits.js';
import { rng } from '../src/core/util.js';
import { Trails } from '../src/motor/surcos.js';
import { Particles, Snowfall, Estelas } from '../src/motor/polvo.js';
import { Props } from '../src/world/props.js';
import { TreeIndex } from '../src/world/arboles.js';
import { Course, Snowmen } from '../src/world/course.js';
import { carteles, pasarela } from '../src/world/senales.js';
import { Track } from '../src/core/util.js';
import { Fx } from '../src/game/fx.js';

const c = document.getElementById('c'), t0 = performance.now(); if (!abre(c, true)) throw new Error('sin webgl2');
const { world, ...m } = await HeightField.mundo('../assets/world/'), hf = new HeightField(world, m), R = { ...relieve(hf.q, hf.masks, hf.esc), pista: pistas(hf) }, suelo = new Suelo(hf, R), luz = new Light(hf), cielo = new Cielo(), matas = new Matas(), S0 = sowTrees(hf), bosque = new Bosque(hf, S0), trees = new TreeIndex(S0), t1 = performance.now(), props = new Props(hf, trees), cam = new Camara(60, innerWidth / innerHeight, 0.3, 30000), gente = new Riders(52), W = new World(hf, trees, props), trails = new Trails(hf), parts = new Particles(), copos = new Snowfall(), est = new Estelas(), fx = new Fx(trails, parts, est);
{ const S = {}, T = (id, s) => { const p = world.pistes.find((x) => x.id === id), t = new Track(p ? p.pts : world.routes[id]), q = {}; t.at(s, q); return { x: q.x, z: q.z, yaw: Math.atan2(q.dx, q.dz) }; }; for (const [k, r, s] of [['cima', 'corredor', 8], ['alta', 'directa', 6], ['loma', 'loma', 6], ['media', 'bosque', 4], ['lobo', 'lobo', 10]]) S[k] = { ...T(k === 'x' ? '' : r, s), name: 'Lugar ' + k }; carteles(props, S); for (const d of hf.decks) pasarela(props, d); }
const t2 = performance.now(); props.cierra(suelo); const t3 = performance.now(); await pincel('../assets/'); await listos(); const V = (window.V = { extra: [], Course, Snowmen, Track, props, trees, tp: [t2 - t1, t3 - t2], M, hf, suelo, luz, cielo, bosque, cam, gente, W, trails, parts, copos, est, fx, OUTFITS, randomOutfit, rng, T: 3, t: performance.now() - t0 });
V.pinta = () => {
  tamano(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio)); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const p = cam.position; luz.apply();
  cam.vp.toArray(marco, 0); pon('uCam', p.x, p.y, p.z, (2 * Math.tan((cam.fov * Math.PI) / 360)) / M.h); suelo.prepara(cam); pon('uCal', bosque.r[0], bosque.r[1], bosque.r[3], suelo.K); pon('uVer', p.x, p.y, p.z, suelo.a); { const e = cam.matrixWorld.elements; pon('uDer', e[0], e[1], e[2], 0); pon('uArr', e[4], e[5], e[6], 0); } pon('uFoc', 0, 0, 0, 0); pon('uFod', 0, 0, 1, 0);
  gente.update(1e-5, V.T, cam, suelo); props.cosas.empieza(); props.update(V.T, cam, suelo); for (const e of V.extra) e.copias(cam.position, suelo); props.cosas.manda(); props.bultos.update(luz.sun, true); empieza(); gente.pinta(); props.pinta(cam, suelo); for (const e of V.extra) e.pinta?.(cam, suelo); bosque.pinta(suelo, cam); matas.pinta(cam, suelo); suelo.pinta(); cielo.pinta(cam); trails.pinta(); bosque.sombras(suelo, cam); props.sombras(cam, suelo); for (const e of V.extra) e.sombras?.(cam, suelo); gente.sombras(); props.focos.pinta(luz.luces); props.hilos.pinta(); props.focos.halos(luz.luces); gente.fantasmas(); est.pinta(); parts.pinta(); copos.pinta(); M.gl.finish(); return { dibujos: M.dibujos, tris: Math.round(M.tris), vert: M.vert, cuadros: suelo.c, err: M.gl.getError() };
};
/** Se pone a h metros del suelo en (x, z) mirando a un rumbo y una inclinación. */
V.mira = (x, z, h, rumbo, inc = -0.1, fov = 60) => { const y = hf.base(x, z) + h; cam.fov = fov; cam.position.set(x, y, z); cam.lookAt(x + Math.sin(rumbo) * Math.cos(inc), y + Math.sin(inc), z + Math.cos(rumbo) * Math.cos(inc)); return V.pinta(); };
/** Congela a alguien en una postura. set: campos de Rider; set.in: mandos; set.v0: velocidad; up: metros sobre la nieve. */
V.pose = (sport, x, z, yaw, set = {}, outfit = 'valle', up = 0) => {
  const r = new Rider(W, { sport }), { in: I, v0, t0, ...f } = set, y = hf.at(x, z); r.place(x, z, yaw, v0 ?? 9, up > 1.5 ? y + up : null); if (up) r.p.y = y + up; Object.assign(r, f); Object.assign(r.in, I || {}); if (r.mode === 'air') { r.F0.copy(r.q); r.predict(); r._airQ(); }
  const s = gente.add(r, typeof outfit === 'string' ? OUTFITS[outfit] : outfit); for (let i = 0; i < 90; i++) s.av.update(r, 1 / 60, (t0 ?? 3) + (t0 === undefined ? i / 60 : 0)); s.can = r.canopy; return s;
};
V.nadie = () => { for (const s of [...gente.slots]) gente.remove(s); };
/** Deja correr n pasos: quien esté en V.mueve se mueve de verdad y deja huella y polvo. */
V.corre = (n, dt = 1 / 60, f = null) => { for (let i = 0; i < n; i++) { V.T += dt; for (const s of gente.slots) if (s.mueve) { f?.(s, i); for (let j = 0; j < 2; j++) s.r.step(dt / 2); } gente.update(dt, V.T, cam, suelo); for (const s of gente.slots) if (s.mueve) fx.rider(s, dt, true); trails.update(dt, cam.position.x, cam.position.z); for (const e of V.extra) e.update(dt, 1, gente.slots); parts.update(dt); est.update(dt); copos.update(dt, luz, cam); } };
/** Cámara alrededor de un punto del suelo. */
V.gira = (x, z, up, dist, ang, el, fov = 35) => { const a = (ang * Math.PI) / 180, e = (el * Math.PI) / 180, y = hf.at(x, z) + up; cam.fov = fov; cam.position.set(x + Math.sin(a) * Math.cos(e) * dist, y + Math.sin(e) * dist, z + Math.cos(a) * Math.cos(e) * dist); cam.lookAt(x, y, z); return V.pinta(); };
console.log('listo', V.t, V.tp);
