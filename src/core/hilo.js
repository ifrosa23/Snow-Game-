// Un banco del taller (taller.js): hace los trabajos que le llegan y devuelve los datos. Solo importa módulos de cuentas: ni página ni motor gráfico.
import { micro, nieve, piedra, billows, cordillera } from '../gfx/cuentas.js';
import { obra } from '../gfx/obra.js';
import { ramas } from '../world/ramas.js';
import { figura } from '../world/bichos_forma.js';
import { suelo } from '../world/suelo.js';
import { mapa } from '../world/mapa.js';
import { HeightField } from '../world/height.js';
import { sowTrees } from '../world/siembra.js';
import { bodyGeometry, costumeGeometry } from '../rider/body.js';
import { guantes } from '../rider/manos.js';

const HACE = { micro, nieve, piedra, nubes: billows, cordillera, obra, ramas, figura, suelo, mapa, siembra: (d) => sowTrees(HeightField.de(d)), cuerpo: bodyGeometry, traje: costumeGeometry, manos: guantes };
/** Los búferes de un resultado: se ceden en vez de copiarse. */
const cede = (o, S = new Set()) => { if (ArrayBuffer.isView(o)) S.add(o.buffer); else if (o && typeof o === 'object') for (const k in o) cede(o[k], S); return S; };

// Entre trabajo y trabajo se mira si ha llegado otro con más prisa.
const cola = [], { port1, port2 } = new MessageChannel(), respira = () => new Promise((ok) => { port1.onmessage = ok; port2.postMessage(0); }); let vivo = false;
async function trabaja() { vivo = true; while (cola.length) { const [k, nombre, a] = cola.shift(), r = await HACE[nombre](...a); postMessage([k, r], [...cede(r)]); await respira(); } vivo = false; }
onmessage = ({ data: [L, prisa] }) => { if (prisa) cola.unshift(...L); else cola.push(...L); if (!vivo) trabaja().catch((e) => setTimeout(() => { throw e; })); }; // un fallo se le cuenta a quien lo abrió
postMessage(0); // en marcha
