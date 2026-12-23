// Una muestra de cada cosa que aparecerá más tarde (alud y su nube, puertas, aros, rótulos, muñecos, montones de nieve). Sus materiales no se liberan nunca: así los programas
// que se compilan durante la carga siguen a mano cuando cada prueba monta los suyos, y nada da un tirón la primera vez que sale.
import { THREE, compila } from '../gfx/shared.js';
import { Track } from '../core/util.js';
import { kit, inst, pintura, signMat } from '../world/course.js';
import { Avalanche } from './avalanche.js';

export async function calienta(G) {
  const K = kit(), g = new THREE.Group(), pieza = new THREE.BufferGeometry(); pieza.setAttribute('position', new THREE.Float32BufferAttribute(9, 3));
  g.add(new Avalanche(G.world, new Track(G.hf.world.routes.alud), { vol: G.clouds.vol }).group, ...[signMat(new THREE.Texture()), pintura(), K.mSolid].map((m) => new THREE.Mesh(pieza, m))); for (const m of [K.mGate, K.mPano, K.mMonton, K.mRing, K.mBall, G.riders.rig.mz, G.riders.rig.pz]) g.add(inst(pieza.clone(), m, 1));
  G.scene.add(g); await compila(G); G.scene.remove(g);
}
