// Carga el mundo en Node (sin GPU) para simular y calibrar el juego.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HeightField } from '../../src/world/height.js';
import { mapa } from '../../src/world/mapa.js';
import { sowTrees } from '../../src/world/siembra.js';
import { TreeIndex } from '../../src/world/arboles.js';
import { Props } from '../../src/world/props.js';
import { World } from '../../src/game/world.js';
import { M } from '../../src/motor/gl.js';

// Aquí no hay tarjeta gráfica: todo lo que se le mande se pierde.
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : nada), apply: () => nada, set: () => true });
M.gl = nada; globalThis.document ||= { createElement: () => nada };

export async function loadWorld() {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'world');
  const rd = (f) => fs.readFileSync(path.join(dir, f)), W = JSON.parse(rd('world.json')), hf = new HeightField(W, await mapa(rd('height.png'), rd('masks.png'), W.min, W.scale));
  const trees = new TreeIndex(sowTrees(hf)), props = new Props(hf, trees);
  return new World(hf, trees, props);
}
