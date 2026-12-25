// Taller: lo que sale siempre igual (nieve, roca, ramas, nubes, cuerpos, animales) y las cuentas largas del mapa, del bosque, del suelo y de las casas se hacen en otros núcleos mientras aquí se levanta la montaña.
// Si el navegador no deja abrir hilos, o alguno falla, cada cosa se hace aquí cuando se pide y sale lo mismo. Los hilos, en hilo.js; lo primero que se encarga, en arranca.js.
const listas = new Map(), faltan = new Map(), citas = new Map(), clave = (n, a) => [n, ...a].join(' '); let bancos = [], serie = 0, paciencia = 0;

/** Un módulo y todo lo que importa, enlazado en direcciones de memoria: dentro de la app de Android un hilo no puede pedir ficheros por su cuenta. */
async function enlaza(url) {
  const M = new Map(), uno = (u) => M.get(u) || M.set(u, lee(u)).get(u);
  const lee = async (u) => {
    const r = await fetch(u); if (!r.ok) throw new Error(u); let t = await r.text(); const L = [...t.matchAll(/^import\s[^;]*?from\s*'([^']+)'/gm)].map((m) => m[1]), D = await Promise.all(L.map((m) => uno(new URL(m, u).href)));
    L.forEach((m, i) => (t = t.replaceAll(`'${m}'`, `'${D[i]}'`))); return URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
  };
  const u = await uno(url); return [u, await Promise.all(M.values())];
}
/** El banco que antes vaya a acabar. */
const libre = () => bancos.reduce((x, y) => (y.carga < x.carga ? y : x));
/** Apunta un trabajo al banco con el que tuviera cita o, si no, al que antes vaya a acabar. Con prisa, se pone con él en cuanto suelte lo que tenga entre manos. */
function manda(coste, k, nombre, a, prisa = false) {
  const c = citas.get(nombre); if (c) { citas.delete(nombre); c.b.carga -= c.coste; }
  const b = c && bancos.includes(c.b) ? c.b : libre(), t = { k, b, coste, a, f: null, pon: null }, E = [k, nombre, a]; t.p = new Promise((ok) => (t.ok = ok));
  if (b.w) b.w.postMessage([[E], prisa]); else if (prisa) b.L.unshift(E); else b.L.push(E);
  b.carga += coste; if (prisa) b.cola.splice(b.w ? 1 : 0, 0, t); else b.cola.push(t); faltan.set(k, t); return t;
}
/** Un banco que no va: de lo suyo, lo que ya se haya pedido se hace aquí, y el resto cuando se pida. */
function suelta(b) {
  bancos = bancos.filter((x) => x !== b); b.w?.terminate();
  for (const [k, t] of faltan) if (t.b === b) { faltan.delete(k); if (t.pon) t.pon(t.f(...t.a)); t.ok(); }
}

/** Abre el taller. Cada encargo: lo que viene a costar y [obra, ...medidas], por orden de cuándo hará falta. Con `cita`, los datos llegarán luego (`urge`): solo se le guarda el sitio. */
export async function abre(encargos) {
  const n = Math.min(3, (navigator.hardwareConcurrency || 4) - 1); if (typeof Worker === 'undefined' || n < 1 || bancos.length) return;
  const B = (bancos = Array.from({ length: n }, () => ({ carga: 0, L: [], cola: [], w: null, vivo: false }))); for (const [coste, [nombre, ...a], cita] of encargos) if (cita) { const b = libre(); b.carga += coste; citas.set(nombre, { b, coste }); } else manda(coste, clave(nombre, a), nombre, a);
  try {
    const [u, todas] = await enlaza(new URL('./hilo.js', import.meta.url).href); let faltanVivos = n; paciencia = Math.max(4000, 2 * performance.now()); // lo que se les espera a dar señales de vida: el doble de lo que ha costado llegar aquí, que dice cómo de rápido es el aparato
    for (const b of B) if (bancos.includes(b)) {
      const w = (b.w = new Worker(u, { type: 'module' })); w.onerror = (e) => { e.preventDefault?.(); suelta(b); };
      w.onmessage = ({ data }) => {
        if (!data) { b.vivo = true; if (!--faltanVivos) todas.forEach((x) => URL.revokeObjectURL(x)); return; }
        const [k, r] = data, t = faltan.get(k); if (!t) return; faltan.delete(k); b.carga -= t.coste; b.cola.splice(b.cola.indexOf(t), 1); if (t.pon) t.pon(r); else listas.set(k, r); t.ok();
      };
      w.postMessage([b.L, false]); b.L = null;
    }
  } catch { B.forEach(suelta); }
}
/** Espera a que esté hecho todo lo que se llame así o, sin nombres, todo. Si un banco no ha llegado ni a arrancar, no se cuenta con él. */
export async function espera(...nombres) {
  const L = [...faltan].filter(([k]) => !nombres.length || nombres.includes(k.split(' ')[0])); if (!L.length) return;
  let t = setTimeout(() => { t = setTimeout(() => bancos.forEach((b) => b.vivo || suelta(b)), 200); }, paciencia || 4000 + 2 * performance.now()); // en dos tiempos: si esto estaba ocupado, sus señales pueden seguir en la cola
  await Promise.all(L.map(([, x]) => x.p)); clearTimeout(t);
}
/** Lo que el taller tenga hecho con ese nombre y esas medidas o, si no lo tiene, lo que salga de f. */
export function hecho(nombre, f, ...a) { const k = clave(nombre, a), r = listas.get(k); listas.delete(k); return r || f(...a); }
/** Lo mismo, pero sin prisa: `pon` lo recibe en cuanto esté, como muy tarde al cerrar. */
export function luego(pon, nombre, f, ...a) { const t = faltan.get(clave(nombre, a)); if (t) { t.f = f; t.pon = pon; } else pon(hecho(nombre, f, ...a)); }
/** Encarga ahora una cuenta con sus datos, que se copian. Lo que cuesta y `pon`, como arriba. */
export function encarga(coste, pon, nombre, f, ...a) { cuela(false, coste, pon, nombre, f, ...a); }
/** Lo mismo, por delante de lo que esté en cola. */
export function urge(coste, pon, nombre, f, ...a) { cuela(true, coste, pon, nombre, f, ...a); }
function cuela(prisa, coste, pon, nombre, f, ...a) {
  let t = null; if (bancos.length) try { t = manda(coste, `${nombre} n${++serie}`, nombre, a, prisa); } catch { /* algo de lo que se manda no se deja copiar */ }
  if (t) { t.f = f; t.pon = pon; } else pon(f(...a));
}
/** Deja aquí algo que ya está en marcha, para que otro lo recoja por su nombre. */
export const guarda = (k, p) => { listas.set(k, p); };
export const saca = (k) => { const p = listas.get(k); listas.delete(k); return p; };
/** Espera a lo que quede y cierra. */
export async function cierra() { await espera(); bancos.forEach((b) => b.w?.terminate()); bancos = []; listas.clear(); citas.clear(); }
