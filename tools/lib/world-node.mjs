// Carga el mundo en Node (sin GPU) para simular y calibrar el juego.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HeightField } from '../../src/world/height.js';
import { mapa } from '../../src/world/mapa.js';
import { sowTrees } from '../../src/world/siembra.js';
import { TreeIndex } from '../../src/world/forest.js';
import { Props } from '../../src/world/props.js';
import { World } from '../../src/game/world.js';

export async function loadWorld() {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'world');
  const rd = (f) => fs.readFileSync(path.join(dir, f)), W = JSON.parse(rd('world.json')), hf = new HeightField(W, await mapa(rd('height.png'), rd('masks.png'), W.min, W.scale));
  const trees = new TreeIndex(sowTrees(hf)), props = new Props(hf, trees);
  return new World(hf, trees, props);
}
