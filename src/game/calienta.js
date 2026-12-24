// Una muestra de cada cosa que aparecerá más tarde (alud y su nube, puertas, aros, rótulos, muñecos, montones de nieve). No se dibujan ni se liberan nunca: así sus programas
// se preparan durante la carga, y en cada cambio de calidad, y nada da un tirón la primera vez que sale.
import { THREE } from '../gfx/shared.js';
import { Track } from '../core/util.js';
import { kit, inst, pintura, signMat, lonaMat } from '../world/course.js';
import { Avalanche } from './avalanche.js';
import { vidrio } from '../world/cabina.js';

export function muestras(G) {
  const K = kit(), g = new THREE.Group(), pieza = new THREE.BufferGeometry(); pieza.setAttribute('position', new THREE.Float32BufferAttribute(9, 3));
  g.add(new Avalanche(G.world, new Track(G.hf.world.routes.alud), { vol: G.clouds.vol }).group, ...[signMat(new THREE.Texture()), lonaMat(new THREE.Texture()), pintura(), K.mPoste, K.mTubo, K.mLonaS].map((m) => new THREE.Mesh(pieza, m))); for (const m of [K.mGate, K.mPano, K.mPaloS, K.mMonton, K.mRing, K.mBall, G.riders.rig.mz, G.riders.rig.pz]) g.add(inst(pieza.clone(), m, 1));
  g.add(new THREE.Mesh(pieza, G.post.lente.m.material), new THREE.Mesh(pieza, vidrio())); // la nieve que se pega al cristal y las ventanas de la cabina
  return g;
}
