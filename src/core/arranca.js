// Lo primero que corre en la página, antes de que llegue el resto del juego: abre el taller con sitio para las cuentas largas y empieza a bajar el mapa. A la izquierda, lo que viene a costar cada cosa.
import { abre, guarda } from './taller.js';

abre([[54, ['mapa'], true], [90, ['suelo'], true], [58, ['siembra'], true]]);
guarda('mundo', import('../world/height.js').then(({ HeightField }) => HeightField.mundo('assets/world/')).catch(() => null));
