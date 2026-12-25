// Un banco del taller (taller.js): hace los trabajos que le llegan y devuelve los datos. Solo importa módulos de cuentas: ni página ni motor gráfico.
import { mapa } from '../world/mapa.js';
import { HeightField } from '../world/height.js';
import { sowTrees } from '../world/siembra.js';
import { relieve, pistas } from '../motor/relieve.js';

const HACE = { mapa, siembra: (d) => sowTrees(HeightField.de(d)), suelo: (d) => ({ ...relieve(d.q, d.masks, d.esc), pista: pistas(HeightField.de(d)) }) };
/** Los búferes de un resultado: se ceden en vez de copiarse. */
const cede = (o, S = new Set()) => { if (ArrayBuffer.isView(o)) S.add(o.buffer); else if (o && typeof o === 'object') for (const k in o) cede(o[k], S); return S; };

// Entre trabajo y trabajo se mira si ha llegado otro con más prisa.
const cola = [], { port1, port2 } = new MessageChannel(), respira = () => new Promise((ok) => { port1.onmessage = ok; port2.postMessage(0); }); let vivo = false;
async function trabaja() { vivo = true; while (cola.length) { const [k, nombre, a] = cola.shift(), r = await HACE[nombre](...a); postMessage([k, r], [...cede(r)]); await respira(); } vivo = false; }
onmessage = ({ data: [L, prisa] }) => { if (prisa) cola.unshift(...L); else cola.push(...L); if (!vivo) trabaja().catch((e) => setTimeout(() => { throw e; })); }; // un fallo se le cuenta a quien lo abrió
postMessage(0); // en marcha
