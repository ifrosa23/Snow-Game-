// Lo primero que corre en la página, antes de que llegue el resto del juego: abre el taller con lo que va a hacer falta seguro. A la izquierda, lo que viene a costar cada cosa.
import { abre } from './taller.js';
import { VP } from './pantalla.js';
import { FINO, LEJOS } from '../rider/finura.js';

const hq = +(VP.w > 700);
abre([
  [23, ['micro', 256]], [48, ['piedra']],
  [22, ['cuerpo', FINO.cuerpo[hq], true]], [14, ['manos', FINO.manos[hq]]], [7, ['traje', 'botas', FINO.traje[hq], 0]], [3, ['cuerpo', LEJOS.cuerpo, true]], [3, ['manos', LEJOS.manos]],
  [16, ['figura', 'perro']], [7, ['figura', 'rebeco']], [7, ['figura', 'zorro']], [4, ['figura', 'liebre']], [1, ['figura', 'pinguino']],
  [83, ['ramas', 'abeto']], [39, ['nieve']], [25, ['nubes', 64]], [11, ['ramas', 'alerce']],
]);
