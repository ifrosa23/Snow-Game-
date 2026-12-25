// Niveles de calidad y resolución adaptable: el juego se ajusta solo hasta ir fluido.
import { setDefines, compila } from '../gfx/shared.js';
import { clamp } from '../core/util.js';
import { vista } from '../gfx/vista.js';
import { VP } from '../core/pantalla.js';

export const TIERS = {
  baja: { name: 'Baja', dpr: 1, min: 0.55, msaa: 0, tol: 1.4, r0: 70, cerca: 36, fine: 0, near: 42, far: 1250, matas: [26, 0.6], trees: 0.55, gente: [6, 12, 45, 12, 2], shadow: 1024, casc: 1, parts: 0.4, snow: 2200, trail: 768, hq: 0, aniso: 2, crowd: 0.4, amb: 5, rays: false, cloud: [1024, 256, 40] },
  media: { name: 'Media', dpr: 1.25, min: 0.6, msaa: 2, tol: 1.1, r0: 84, cerca: 24, fine: 1, near: 60, far: 1750, matas: [38, 0.85], trees: 0.8, gente: [9, 18, 60, 16, 3], shadow: 1536, casc: 2, parts: 0.7, snow: 6000, trail: 1024, hq: 1, aniso: 4, crowd: 0.7, amb: 8, rays: true, cloud: [1792, 448, 60] },
  alta: { name: 'Alta', dpr: 1.5, min: 0.7, msaa: 4, tol: 0.8, r0: 112, fine: 2, near: 85, far: 2300, matas: [48, 1], trees: 1, gente: [21, 53, 140, 21, 8], shadow: 2048, casc: 2, parts: 1, snow: 11000, trail: 1536, hq: 2, aniso: 8, crowd: 1, amb: 11, rays: true, cloud: [2560, 640, 80] },
  ultra: { name: 'Ultra', dpr: 2, min: 0.8, msaa: 4, tol: 0.6, r0: 150, fine: 3, near: 120, far: 3000, matas: [62, 1], trees: 1, gente: [21, 53, 140, 21, 8], shadow: 3072, casc: 2, parts: 1.35, snow: 15000, trail: 2048, hq: 2, aniso: 8, crowd: 1, amb: 14, rays: true, cloud: [3584, 896, 100] },
};
const ORDER = ['baja', 'media', 'alta', 'ultra'];

// Fuerza aproximada de cada gráfica: megapíxeles que mueve a 60 imágenes por segundo en calidad baja. Vale la primera que case.
const FUERZA = [
  [/swiftshader|llvmpipe|software|basic render/, 0.2], [/rtx|radeon rx [6-9]\d{3}|arc.{0,6}[ab]7/, 40], [/apple m\d+ (pro|max|ultra)/, 22], [/gtx 1[06][6-8]0|radeon rx|arc.{0,6}[ab]\d/, 16], [/apple m[2-9]/, 13], [/apple m1/, 10],
  [/iris.{0,6}xe|intel.{0,8}arc|radeon.{0,12}[678][4-9]0m/, 7], [/gtx|geforce|quadro|nvidia/, 6], [/iris|vega|radeon/, 4], [/intel|uhd|hd graphics/, 1.7],
  [/adreno.{0,6}(7[3-9]|8\d)\d|immortalis|mali-g7\d\d|xclipse/, 7], [/adreno.{0,6}(6[4-9]|7\d)\d|mali-g7/, 3.2], [/adreno.{0,6}6|mali-g[56]/, 1.5], [/adreno|mali|powervr/, 0.9],
];
const GASTO = { baja: [0.5, 1], media: [1.3, 2.5], alta: [2.4, 4.2] }; // en la misma unidad: lo fijo (geometría y sombras) y lo de cada megapíxel

/** Densidad máxima de píxeles de un nivel: en pantallas pequeñas, que se miran de cerca, se permite algo más. */
export const densidad = (q, w, h, dpr) => Math.min(dpr || 1, q.dpr * clamp(Math.sqrt(1.1e6 / (w * h)), 1, 1.5));

/** Nivel y resolución de partida para un aparato. */
export function elige({ gpu = '', w, h, dpr = 1, movil = false, nucleos = 8 }) {
  const P = FUERZA.find(([re]) => re.test(gpu.toLowerCase()))?.[1] ?? (movil ? (/apple/i.test(gpu) ? 6 : 1.5) : /apple/i.test(gpu) ? 10 : 6), px = (id) => (w * h * densidad(TIERS[id], w, h, dpr) ** 2) / 1e6;
  for (const id of ['alta', 'media']) if (GASTO[id][0] + GASTO[id][1] * px(id) <= P && !(movil && (nucleos < 6 || id === 'alta'))) return { id, escala: 1 };
  return { id: 'baja', escala: clamp(Math.sqrt(Math.max(0.1, P - GASTO.baja[0]) / px('baja')), 0.6, 1) };
}
const movil = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
let nombre = null; // preguntarlo obliga a esperar a que la tarjeta acabe todo lo que tenga pendiente: una vez y al principio
export function tarjeta(renderer) { return (nombre ??= leeTarjeta(renderer)); }
function leeTarjeta(renderer) { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ''; } }
/** Su nombre a secas, sin lo que añaden el controlador y el navegador. */
export const apodo = (s) => (s.replace(/\((tm|r)\)/gi, ' ').match(/(adreno|mali|immortalis|xclipse|powervr|apple|geforce|radeon|iris|intel|swiftshader)[^,()]*/gi) || ['']).sort((a, b) => b.length - a.length)[0].replace(/direct3d.*|device/i, '').replace(/\s+/g, ' ').trim();
export const guess = (renderer) => elige({ gpu: tarjeta(renderer), w: VP.w, h: VP.h, dpr: devicePixelRatio, movil: movil(), nucleos: navigator.hardwareConcurrency || 4 });

/** Regulador. Decide dos cosas: cuántos refrescos de la pantalla dura cada imagen (`cada`) y con cuánto detalle se dibuja. Primero, que todas duren lo mismo: 40 por segundo iguales se ven mejor que 50 a saltos.
 *  `R` es lo que tarda la pantalla en refrescarse; `tope`, el ritmo que impone el equipo (ahorro de batería). */
export class Quality {
  constructor(G) {
    this.G = G; this.auto = true; this.id = 'media'; this.scale = this.min = this.D = 1; this.cap = 0; this.turno = 0; this.quieta = this.parado = false; this.v = []; this.dur = this.visto = 0;
    this.js = this.jsP = this.gpu = this.lat = this.fps = 0; this.dato = null; this.nM = 0; this.marca = null; this.tr = this.td = -1e9; this.nR = this.sR = 0; this.dm = 1e9; this.nL = 0; this._refresco(1000 / 60, true); this._limpia(); this._calma(4);
  }
  _limpia() { this.mal = this.bien = this.tir = this.holg = this.sobra = 0; this.caida = this.prueba = null; this.subio = -1e9; this.techo = 9; this.antes = 1; this.hasta = 0; this.pausa = 20e3; this.tope = this.topes = this.rap = 0; this.vuelve = 0; this.vuelta = -1e9; this.pausaR = 30e3; this.cada = this.base; }
  /** Segundos sin medir: tras una carga, un cambio de tamaño o de nivel, los primeros fotogramas no dicen nada. */
  _calma(s) { this.espera = Math.max(this.espera || 0, s); this.v.length = 0; this.dur = 0; }
  /** La pantalla se refresca cada R ms. En el móvil se parte de unas 60 imágenes por segundo aunque dé más: calienta menos y todas duran igual. */
  _refresco(R, nuevo = false) { const P = this.cada * this.R; this.R = R; this.base = movil() ? Math.max(1, Math.floor(16.9 / R)) : 1; this.cada = nuevo ? this.base : Math.max(this.base, Math.round(P / R)); }
  /** Cadencia de la pantalla con el juego parado: así se distingue ir lento de un equipo que solo da 30 por segundo. */
  async pulso(n = 14) {
    const v = []; await new Promise((ok) => { let a = 0; const f = (t) => { if (a) v.push(t - a); a = t; if (v.length < n) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); setTimeout(ok, 700); });
    if (v.length > 5) this._refresco(clamp(v.sort((a, b) => a - b)[1], 4, 50), true);
  }
  /** Se llama en cada refresco y dice si toca dibujar: cada imagen dura en pantalla un número fijo de refrescos. */
  toca(t) {
    const d = t - this.tr; this.tr = t; if (d > 3) this.dm = Math.min(this.dm, d); if (d > 3 && d < this.R * 0.85) { this.sR += d; if (++this.nR > 11) { this._refresco(this.sR / this.nR); this.nR = this.sR = 0; } } else this.nR = this.sR = 0; // la pantalla corre más de lo que se creía (algunas aceleran al tocarlas)
    if (t - this.td < (this.cada - 0.4) * this.R) return false; this.td = t; return true;
  }
  /** Al acabar una imagen: lo que ha tardado el procesador y, de vez en cuando, una marca para saber cuándo termina la tarjeta. */
  mide(t0) {
    const js = performance.now() - t0; let s = null; if (!this.marca && ++this.nM % 8 === 0) { const gl = this.G.renderer.getContext(); s = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) { gl.flush(); this.marca = s; const mira = () => { const d = performance.now() - t0; if (d < 90 && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) { setTimeout(mira, 1); return; } gl.deleteSync(s); this.marca = null; this.mideS(js, d); }; setTimeout(mira, 0); } }
    if (!s) this.mideS(js, 0);
  }
  /** js: milisegundos de procesador; fin: desde que empieza la imagen hasta que la tarjeta la acaba (0: no se ha mirado). `jsP`, `gpu` y `lat` son de los tiempos altos, no de la media. */
  mideS(js, fin) { this.js += (js - this.js) * 0.05; this.jsP += (js - this.jsP) * (js > this.jsP ? 0.12 : 0.02); if (fin && js < this.js * 1.8 + 2) { const g = Math.max(1, fin - js * 0.4), sube = (a, x) => (a ? a + (x - a) * (x > a ? 0.25 : 0.08) : x); this.gpu = sube(this.gpu, g); this.lat = sube(this.lat, fin); } }
  _de(mode) { return TIERS[mode] ? { id: mode, escala: 1 } : guess(this.G.renderer); }
  /** Antes de crear nada: deja puestas las definiciones del nivel con que se va a empezar. */
  previo(mode) { const q = TIERS[this._de(mode).id]; setDefines({ HQ: q.hq, SHADOWS: q.casc }); }
  /** mode: 'auto' o un nivel concreto. suave: sigue dibujando con el de antes mientras se compila lo del nuevo. */
  set(mode, suave = false) { this.auto = !TIERS[mode]; const e = this._de(mode); this.turno++; this.cap = ORDER.indexOf(e.id) + (this.auto ? 1 : 0); this._limpia(); if (suave && e.id !== this.id) this._cambia(e.id, e.escala); else this.apply(e.id, e.escala); }
  apply(id, escala = 1) {
    const q = (this.q = TIERS[id]), G = this.G; this.id = id; this.scale = escala; this._calma(3);
    vista.tol = q.tol; G.post.samples = q.msaa; G.post.w = 0; G.post.rays2 = q.rays; G.terrain.setDetail(q.r0, q.fine, q.cerca); G.terrain.nitidez(q.aniso); G.forest.setRange(q.near, q.far, q.trees); G.matas.setRange(...q.matas); G.props.rockNear = q.hq ? 420 : 0; G.shadows.enabled = q.casc; if (G.shadows.size !== q.shadow) G.shadows.setSize(q.shadow); G.parts.k = q.parts; G.snow.k = q.snow / G.snow.n; if (G.trails.size !== q.trail) G.trails.setSize(q.trail);
    G.clouds.setSize(...q.cloud); G.trails.dirty = 2; setDefines({ HQ: q.hq, SHADOWS: q.casc }); G.riders.near = q.hq ? 16 : 9; G.riders.fino = q.gente; this.resize();
  }
  /** Cambio de nivel en marcha: se preparan sus programas sin dejar de jugar y, cuando están, se salta. */
  async _cambia(id, escala, luego) {
    const n = ++this.turno, q = TIERS[id]; this.quieta = true; try { await compila(this.G, { HQ: q.hq, SHADOWS: q.casc }); } finally { this.quieta = false; } if (n === this.turno) { this.apply(id, escala); luego?.(); }
  }
  resize() {
    const G = this.G, w = VP.w, h = VP.h, D = (this.D = densidad(this.q, w, h, devicePixelRatio)); this.min = Math.min(1, (this.q.min * Math.min(devicePixelRatio || 1, this.q.dpr)) / D); this.scale = clamp(this.scale, this.min, 1);
    const d = Math.max(0.4, D * this.scale); G.renderer.setPixelRatio(d); G.renderer.setSize(w, h); G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); G.pw = Math.max(2, Math.floor(w * d)); G.ph = vista.alto = Math.max(2, Math.floor(h * d)); this.gpu = this.lat = 0; this._calma(0.3);
  }
  _escala(s) { this.scale = clamp(s, this.min, 1); this.resize(); }
  /** Lo que tardaría la tarjeta con otra resolución: una parte no depende de los píxeles. */
  _coste(s) { return this.gpu * (0.35 + 0.65 * (s / this.scale) ** 2); }
  /** Hasta dónde se pierde nitidez por mantener este ritmo antes que dar menos imágenes. Importa cuántas se perderían: de 60 a 40 se nota menos que de 60 a 30. */
  _suelo(cada = this.cada) { const P = cada * this.R, N = P + this.R; return N > 34.5 ? this.min : clamp((P < 14 ? 0.95 : N < 26 ? 0.85 : P < 20 ? 0.65 : 0.78) / this.D, this.min, 1); }
  /** En cada fotograma, con los milisegundos desde el anterior. Baja enseguida si no se llega; sube con cautela. */
  tick(ms, t = performance.now()) {
    if ((ms > 250 || t - this.visto > 400) && !this.parado) this._calma(1.2); this.visto = t; this.parado = ms > 250; // carga, pestaña oculta o ventana tapada: eso no es ir lento (si se repite fotograma tras fotograma, sí)
    if (this.quieta) return; if (this.espera > 0) { this.espera -= Math.min(ms, 250) / 1000; return; }
    this.v.push(ms); this.dur += ms; if (this.dur < 500 || this.v.length < 8) return;
    if (this.cada > 1 && this.dm > this.R * 1.5 && this.dm < 17.5 && this.lat && this.lat < this.dm * 0.9) { if (++this.nL > 3) { this.nL = 0; this._refresco(this.dm); } } else this.nL = 0; this.dm = 1e9; // la pantalla ha bajado de ritmo
    const v = this.v.sort((a, b) => a - b), n = v.length, dur = this.dur, m = v[n >> 1], p20 = v[Math.floor(n * 0.2)], p85 = v[Math.floor(n * 0.85)], P = this.cada * this.R; let suma = 0, salta = 0;
    for (const x of v) suma += Math.min(x, Math.max(P, m) * 3); const media = suma / n; this.dur = 0; this.v = []; this.fps = 1000 / media; if (this.G.state === 'free' || this.G.state === 'event') this.dato = { fps: this.fps, js: this.js, gpu: this.gpu }; // lo último que se midió jugando: se enseña en los ajustes
    if (this.tope && media < this.tope * 0.85) { if (++this.rap > this.topes * 12) this.tope = this.rap = 0; } else this.rap = 0; // ya no hay tope
    const meta = Math.max(P, this.tope); for (const x of v) if (x > meta * 1.45) salta++; this.tir += (salta / n - this.tir) * 0.12;
    if (m > meta * 1.2 || salta > n * 0.14 || this.tir > 0.07) {
      this.bien = this.holg = this.sobra = 0; this.mal += m > meta * 1.45 ? 2 : 1; if (this.mal < 2) return; // un par de tirones sueltos no bastan: o va lento medio segundo entero o salta dos ventanas seguidas
      this.mal = 0; this.tir = Math.min(this.tir, 0.03); const firme = p85 - p20 < m * 0.12; if (P < 11 || !this.auto) { if (!firme || t < this.vuelve || this.lat > P * 0.9) this._mas(t); } else this._baja(media, meta, t, firme);
    } else {
      this.mal = 0; this.caida = null; this.bien += dur; if (this.prueba && t > this.prueba.t) this.prueba = null; if (this._vuelta(dur, t) || !this.auto) return;
      const sobra = this.gpu ? Math.max(this.gpu, this.jsP) < P * 0.6 : P < 14 && m < 11.5; // se ve cuánto margen queda
      if (this.scale < 0.995) { const s = Math.min(1, this.scale * 1.09), cabe = !this.gpu || this._coste(s) + this.lat - this.gpu < P * (P > 24 ? 0.8 : 0.9) || this.bien > (P > 24 ? 90e3 : 40e3); if (cabe && this.bien > (sobra ? 2000 : 4000) && (s < this.techo - 0.005 || t > this.hasta)) { this.bien = 0; this.subio = t; this.antes = this.scale; this._escala(s); } } else this._sube(t, sobra);
    }
  }
  /** Un refresco más para cada imagen: menos por segundo, pero iguales y con más nitidez, que ahora hay tiempo. */
  _mas(t, s = 0) {
    const P = this.cada * this.R; if (P + this.R > 34.5) return false; this.pausaR = t - this.vuelta < 60e3 ? Math.min(this.pausaR * 2, 900e3) : 30e3; this.vuelve = 0; this.cada++; this.caida = null; this.mal = this.bien = this.tir = this.holg = 0; this.techo = 9;
    if (this.auto && P >= 11) this._escala(s || Math.min(1, this.scale * Math.sqrt((0.8 * (P + this.R)) / P))); this._calma(0.4); return true;
  }
  /** ¿Cabría cada imagen en un refresco menos? Lo dicen los tiempos del procesador y de la tarjeta, quizá con algo menos de nitidez. Como un móvil sobrado baja de velocidad y parece justo, de tarde en tarde se prueba sin más. */
  _vuelta(dur, t) {
    const P = (this.cada - 1) * this.R, g = this.gpu, G = this.G; if (this.cada <= this.base || this.jsP > P * 1.05) { this.holg = 0; return false; } this.holg += dur;
    const suelo = this.auto && P >= 11 ? Math.min(this.scale, this._suelo(this.cada - 1) * 1.12) : this.scale, s = g ? Math.min(this.scale, this.scale * Math.sqrt(Math.max(0, ((P * 0.75) / g - 0.35) / 0.65))) : 0, cabe = s >= suelo && this.jsP < P * 0.7;
    if (!cabe) this.sobra = 0; else this.sobra += dur; const calma = G.state !== 'event' && G.state !== 'replay' && !(G.state === 'free' && G.player.r.speed > 3);
    if (!(this.sobra > 12e3 && t - this.vuelta > this.pausaR) && !(this.holg > this.pausaR * (calma ? 1 : 3))) return false;
    this.holg = this.bien = this.sobra = 0; this.cada--; this.vuelta = t; this.vuelve = t + 12e3; const e = cabe ? s : suelo; if (e < this.scale) this._escala(e); this._calma(0.4); return true;
  }
  _baja(media, meta, t, firme) {
    const i = ORDER.indexOf(this.id), P = this.prueba; if (P) { this.cap = i - 1; this.prueba = null; this._cambia(P.id, 1); return; } // el nivel de más no ha salido bien: vuelta al anterior y no se insiste
    if (t < this.vuelve && this._mas(t)) return; // el refresco que se le había quitado hacía falta
    if (t - this.subio < 9000) { this.techo = this.scale; this.hasta = t + this.pausa; this.pausa = Math.min(this.pausa * 2, 600e3); this.subio = -1e9; this._escala(this.antes); return; } // el último escalón era de más: se deshace y cada fallo retrasa el siguiente intento
    const C = (this.caida ||= { media, escala: this.scale }), igual = C.escala > this.scale * 1.15 && media > C.media * 0.95, suelo = i ? this.min : this._suelo(); // igual: con bastantes menos píxeles no ha mejorado nada
    if (this.scale > suelo + 0.01 && !(igual && this.js > media * 0.6)) { this._escala(Math.max(suelo, this.scale * clamp((meta / media) * 0.97, 0.7, 0.93))); return; }
    // Con muchos menos píxeles va exactamente igual y a ritmo fijo: no es lentitud, es un tope (ahorro de batería, pantalla más lenta). Si no es fijo y ya no hay nivel más bajo, es el procesador: menos imágenes, pero iguales. Y se devuelve la nitidez.
    if (igual && (i === 0 || (firme && media < 42 && this.js < media * 0.6))) { const e = C.escala; if (!firme && this._mas(t, e)) return; this.tope = media; this.topes++; this.caida = null; this._escala(e); return; }
    if (i > 0) { this.cap = i - 1; this.caida = null; this._cambia(ORDER[i - 1], 0.9); } else this._mas(t);
  }
  /** Prueba el nivel siguiente, solo en un momento tranquilo y tras un buen rato yendo sobrado. */
  _sube(t, sobra) {
    const G = this.G, i = ORDER.indexOf(this.id); if (i >= this.cap || i > 2 || this.cada > this.base || this.bien < (sobra ? 15e3 : 45e3) || (this.gpu && !sobra) || this.js > 6 || G.state === 'event' || G.state === 'replay' || (G.state === 'free' && G.player.r.speed > 2)) return;
    this.bien = 0; const antes = this.id; this._cambia(ORDER[i + 1], 1, () => { this.prueba = { id: antes, t: performance.now() + 18e3 }; });
  }
}
