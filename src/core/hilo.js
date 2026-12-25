// Un banco del taller (taller.js): hace los trabajos que le llegan y devuelve los datos. Solo importa módulos de cuentas: ni página ni motor gráfico.
import { micro, nieve, piedra, billows, cordillera } from '../gfx/cuentas.js';
import { obra } from '../gfx/obra.js';
import { ramas } from '../world/ramas.js';
import { figura } from '../world/bichos_forma.js';
import { suelo } from '../world/suelo.js';
import { bodyGeometry, costumeGeometry } from '../rider/body.js';
import { guantes } from '../rider/manos.js';

const HACE = { micro, nieve, piedra, nubes: billows, cordillera, obra, ramas, figura, suelo, cuerpo: bodyGeometry, traje: costumeGeometry, manos: guantes };
/** Los búferes de un resultado: se ceden en vez de copiarse. */
const cede = (o, S = new Set()) => { if (ArrayBuffer.isView(o)) S.add(o.buffer); else if (o && typeof o === 'object') for (const k in o) cede(o[k], S); return S; };

onmessage = ({ data }) => { for (const [k, nombre, a] of data) { const r = HACE[nombre](...a); postMessage([k, r], [...cede(r)]); } };
postMessage(0); // en marcha
