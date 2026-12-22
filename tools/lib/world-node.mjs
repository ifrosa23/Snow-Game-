// Carga el mundo en Node (sin GPU) para simular y calibrar el juego.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePNG } from '../../src/core/png.js';
import { HeightField } from '../../src/world/height.js';
import { sowTrees, TreeIndex } from '../../src/world/forest.js';
import { Props } from '../../src/world/props.js';
import { World } from '../../src/game/world.js';

export async function loadWorld() {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'world');
  const rd = (f) => fs.readFileSync(path.join(dir, f)), [a, b] = await Promise.all([decodePNG(rd('height.png')), decodePNG(rd('masks.png'))]);
  const hf = new HeightField(JSON.parse(rd('world.json')), a.data, b.data);
  const trees = new TreeIndex(sowTrees(hf)), props = new Props(hf, trees);
  return new World(hf, trees, props);
}
