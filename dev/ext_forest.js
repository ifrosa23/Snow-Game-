import { Forest, TreeIndex } from '../src/world/forest.js';
import { Props } from '../src/world/props.js';
import { Matas } from '../src/world/matas.js';
window.extend = async (V) => {
  let t = performance.now();
  const f = (V.forest = new Forest(V.hf, V.renderer));
  f.setRange(95, 2300);
  V.scene.add(f.group);
  const t1 = performance.now(); V.trees = new TreeIndex(f); const t2 = performance.now();
  V.props = new Props(V.hf, V.trees); V.scene.add(V.props.group);
  V.matas = new Matas(V.hf, f, V.props, (x, z) => V.props.ocupado(x, z)); V.matas.setRange(48, 1); V.scene.add(V.matas.group);
  console.warn('bosque', f.count, (t1 - t) | 0, 'ms; índice', (t2 - t1) | 0, 'ms; objetos', (performance.now() - t2) | 0, 'ms; rocas', V.props.rockCount);
  V.hooks.push((cam) => { f.update(cam.position); V.matas.update(cam.position); V.props.update(V.U.uTime.value + 40, cam.position); });
};
