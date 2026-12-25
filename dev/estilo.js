// Banco de pruebas del motor: la montaña sola, con una cámara que se coloca desde la consola (window.V).
import { M, abre, tamano, empieza, listos, pon, marco } from '../src/motor/gl.js';
import { Camara } from '../src/motor/mates.js';
import { relieve, pistas } from '../src/motor/relieve.js';
import { Suelo } from '../src/motor/suelo.js';
import { Cielo } from '../src/motor/cielo.js';
import { Bosque } from '../src/motor/bosque.js';
import { Light } from '../src/motor/luz.js';
import { HeightField } from '../src/world/height.js';
import { sowTrees } from '../src/world/siembra.js';

const c = document.getElementById('c'), t0 = performance.now(); if (!abre(c, true)) throw new Error('sin webgl2');
const { world, ...m } = await HeightField.mundo('../assets/world/'), hf = new HeightField(world, m), R = { ...relieve(hf.q, hf.masks, hf.esc), pista: pistas(hf) }, suelo = new Suelo(hf, R), luz = new Light(hf), cielo = new Cielo(), bosque = new Bosque(hf, sowTrees(hf)), cam = new Camara(60, innerWidth / innerHeight, 0.3, 30000);
await listos(); const V = (window.V = { M, hf, suelo, luz, cielo, bosque, cam, t: performance.now() - t0 });
V.pinta = () => {
  tamano(Math.round(innerWidth * devicePixelRatio), Math.round(innerHeight * devicePixelRatio)); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const p = cam.position; luz.apply();
  cam.vp.toArray(marco, 0); pon('uCam', p.x, p.y, p.z, (2 * Math.tan((cam.fov * Math.PI) / 360)) / M.h); suelo.prepara(cam); pon('uCal', bosque.r[0], bosque.r[1], bosque.r[3], suelo.K); pon('uVer', p.x, p.y, p.z, suelo.a); pon('uFoc', 0, 0, 0, 0); pon('uFod', 0, 0, 1, 0);
  empieza(); bosque.pinta(suelo, cam); suelo.pinta(); cielo.pinta(cam); bosque.sombras(suelo, cam); M.gl.finish(); return { dibujos: M.dibujos, tris: Math.round(M.tris), vert: M.vert, cuadros: suelo.c, err: M.gl.getError() };
};
/** Se pone a h metros del suelo en (x, z) mirando a un rumbo y una inclinación. */
V.mira = (x, z, h, rumbo, inc = -0.1, fov = 60) => { const y = hf.base(x, z) + h; cam.fov = fov; cam.position.set(x, y, z); cam.lookAt(x + Math.sin(rumbo) * Math.cos(inc), y + Math.sin(inc), z + Math.cos(rumbo) * Math.cos(inc)); return V.pinta(); };
console.log('listo', V.t);
