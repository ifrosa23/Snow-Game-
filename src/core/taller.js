// Taller: lo que sale siempre igual (nieve, roca, ramas, nubes, cuerpos, animales) y las cuentas largas del suelo y de las casas se hacen en otros núcleos mientras aquí se levanta la montaña.
// Si el navegador no deja abrir hilos, o alguno falla, cada cosa se hace aquí cuando se pide y sale lo mismo. Los hilos, en hilo.js; lo primero que se encarga, en arranca.js.
const listas = new Map(), faltan = new Map(), clave = (n, a) => [n, ...a].join(' '); let bancos = [], serie = 0;

/** Un módulo y todo lo que importa, enlazado en direcciones de memoria: dentro de la app de Android un hilo no puede pedir ficheros por su cuenta. */
async function enlaza(url) {
  const M = new Map(), uno = (u) => M.get(u) || M.set(u, lee(u)).get(u);
  const lee = async (u) => {
    const r = await fetch(u); if (!r.ok) throw new Error(u); let t = await r.text(); const L = [...t.matchAll(/^import\s[^;]*?from\s*'([^']+)'/gm)].map((m) => m[1]), D = await Promise.all(L.map((m) => uno(new URL(m, u).href)));
    L.forEach((m, i) => (t = t.replaceAll(`'${m}'`, `'${D[i]}'`))); return URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
  };
  const u = await uno(url); return [u, await Promise.all(M.values())];
}
/** Apunta un trabajo al banco que antes vaya a acabar. */
function manda(coste, k, nombre, a) {
  const b = bancos.reduce((x, y) => (y.carga < x.carga ? y : x)), t = { b, coste, a, f: null, pon: null }; t.p = new Promise((ok) => (t.ok = ok)); b.carga += coste; faltan.set(k, t);
  if (b.w) b.w.postMessage([[k, nombre, a]]); else b.L.push([k, nombre, a]); return t;
}
/** Un banco que no va: de lo suyo, lo que ya se haya pedido se hace aquí, y el resto cuando se pida. */
function suelta(b) {
  bancos = bancos.filter((x) => x !== b); b.w?.terminate();
  for (const [k, t] of faltan) if (t.b === b) { faltan.delete(k); if (t.pon) t.pon(t.f(...t.a)); t.ok(); }
}

/** Abre el taller. Cada encargo: lo que viene a costar y [obra, ...medidas], por orden de cuándo hará falta. */
export async function abre(encargos) {
  const n = Math.min(3, (navigator.hardwareConcurrency || 4) - 1); if (typeof Worker === 'undefined' || n < 1 || bancos.length) return;
  const B = (bancos = Array.from({ length: n }, () => ({ carga: 0, L: [], w: null, vivo: false }))); for (const [coste, [nombre, ...a]] of encargos) manda(coste, clave(nombre, a), nombre, a);
  try {
    const [u, todas] = await enlaza(new URL('./hilo.js', import.meta.url).href); let faltanVivos = n;
    for (const b of B) {
      const w = (b.w = new Worker(u, { type: 'module' })); w.onerror = (e) => { e.preventDefault?.(); suelta(b); };
      w.onmessage = ({ data }) => {
        if (!data) { b.vivo = true; if (!--faltanVivos) todas.forEach((x) => URL.revokeObjectURL(x)); return; }
        const [k, r] = data, t = faltan.get(k); if (!t) return; faltan.delete(k); b.carga -= t.coste; if (t.pon) t.pon(r); else listas.set(k, r); t.ok();
      };
      w.postMessage(b.L); b.L = null;
    }
  } catch { B.forEach(suelta); }
}
/** Espera a que esté hecho todo lo que se llame así o, sin nombres, todo. Si un banco no ha llegado ni a arrancar, no se cuenta con él. */
export async function espera(...nombres) {
  const L = [...faltan].filter(([k]) => !nombres.length || nombres.includes(k.split(' ')[0])); if (!L.length) return;
  const t = setTimeout(() => bancos.forEach((b) => b.vivo || suelta(b)), 2500); await Promise.all(L.map(([, x]) => x.p)); clearTimeout(t);
}
/** Lo que el taller tenga hecho con ese nombre y esas medidas o, si no lo tiene, lo que salga de f. */
export function hecho(nombre, f, ...a) { const k = clave(nombre, a), r = listas.get(k); listas.delete(k); return r || f(...a); }
/** Lo mismo, pero sin prisa: `pon` lo recibe en cuanto esté, como muy tarde al cerrar. */
export function luego(pon, nombre, f, ...a) { const t = faltan.get(clave(nombre, a)); if (t) { t.f = f; t.pon = pon; } else pon(hecho(nombre, f, ...a)); }
/** Encarga ahora una cuenta con sus datos, que se copian. Lo que cuesta y `pon`, como arriba. */
export function encarga(coste, pon, nombre, f, ...a) { if (!bancos.length) { pon(f(...a)); return; } const t = manda(coste, `${nombre} n${++serie}`, nombre, a); t.f = f; t.pon = pon; }
/** Espera a lo que quede y cierra. */
export async function cierra() { await espera(); bancos.forEach((b) => b.w?.terminate()); bancos = []; listas.clear(); }
