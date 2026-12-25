// Lo primero que corre en la página, antes de que llegue el resto del juego: abre el taller con lo que va a hacer falta seguro. A la izquierda, lo que viene a costar cada cosa.
import { abre, guarda } from './taller.js';
import { VP } from './pantalla.js';
import { FINO, LEJOS } from '../rider/finura.js';

const hq = +(VP.w > 700);
abre([
  [29, ['micro', 256]], [54, ['mapa'], true], [61, ['piedra']],
  [46, ['cuerpo', FINO.cuerpo[hq], true]], [21, ['manos', FINO.manos[hq]]], [13, ['traje', 'botas', FINO.traje[hq], 0]], [7, ['cuerpo', LEJOS.cuerpo, true]], [9, ['manos', LEJOS.manos]],
  [58, ['siembra'], true], [20, ['figura', 'perro']], [21, ['figura', 'rebeco']], [11, ['figura', 'zorro']], [10, ['figura', 'liebre']], [4, ['figura', 'pinguino']],
  [132, ['ramas', 'abeto']], [60, ['nieve']], [62, ['nubes', 64]], [27, ['ramas', 'alerce']],
]);
guarda('mundo', import('../world/height.js').then(({ HeightField }) => HeightField.mundo('assets/world/')).catch(() => null)); // el mapa, que es lo primero que se espera
