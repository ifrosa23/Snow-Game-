// Niveles de calidad y resolución adaptable: el juego se ajusta solo hasta ir fluido.
import { setDefines, compila } from '../gfx/shared.js';
import { clamp } from '../core/util.js';
import { VP } from '../core/pantalla.js';

export const TIERS = {
  baja: { name: 'Baja', dpr: 1, min: 0.55, msaa: 0, r0: 70, fine: 0, near: 42, far: 1250, matas: [26, 0.6], trees: 0.55, shadow: 1024, casc: 1, parts: 0.4, snow: 2200, trail: 1024, hq: 0, aniso: 2, crowd: 0.4, amb: 5, rays: false, cloud: [1024, 256, 40] },
  media: { name: 'Media', dpr: 1.25, min: 0.6, msaa: 2, r0: 84, fine: 1, near: 60, far: 1750, matas: [38, 0.85], trees: 0.8, shadow: 1536, casc: 2, parts: 0.7, snow: 6000, trail: 1536, hq: 1, aniso: 4, crowd: 0.7, amb: 8, rays: true, cloud: [1792, 448, 60] },
  alta: { name: 'Alta', dpr: 1.5, min: 0.7, msaa: 4, r0: 112, fine: 2, near: 85, far: 2300, matas: [48, 1], trees: 1, shadow: 2048, casc: 2, parts: 1, snow: 11000, trail: 2048, hq: 2, aniso: 8, crowd: 1, amb: 11, rays: true, cloud: [2560, 640, 80] },
  ultra: { name: 'Ultra', dpr: 2, min: 0.8, msaa: 4, r0: 150, fine: 3, near: 120, far: 3000, matas: [62, 1], trees: 1, shadow: 3072, casc: 2, parts: 1.35, snow: 15000, trail: 2048, hq: 2, aniso: 8, crowd: 1, amb: 14, rays: true, cloud: [3584, 896, 100] },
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
export function guess(renderer) {
  let gpu = ''; try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* sin datos */ }
  return elige({ gpu, w: VP.w, h: VP.h, dpr: devicePixelRatio, movil: matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900, nucleos: navigator.hardwareConcurrency || 4 });
}

/** Regulador. `T` es lo que tarda la pantalla en refrescarse (o el tope que ponga el equipo): ir a ese ritmo, o a 60 si la pantalla corre más, es ir bien. */
export class Quality {
  constructor(G) { this.G = G; this.auto = true; this.id = 'media'; this.scale = this.min = 1; this.cap = 0; this.T = 1000 / 60; this.js = 0; this.turno = 0; this.quieta = this.parado = false; this.v = []; this.dur = 0; this.visto = 0; this._limpia(); this._calma(4); }
  _limpia() { this.mal = this.bien = 0; this.caida = this.prueba = null; this.subio = -1e9; this.techo = 9; this.antes = 1; this.hasta = 0; this.pausa = 20e3; this.topes = this.rap = this.rapS = 0; }
  /** Segundos sin medir: tras una carga, un cambio de tamaño o de nivel, los primeros fotogramas no dicen nada. */
  _calma(s) { this.espera = Math.max(this.espera || 0, s); this.v.length = 0; this.dur = 0; }
  /** Cadencia de la pantalla con el juego parado: así se distingue ir lento de un equipo que solo da 30 por segundo. */
  async pulso(n = 14) {
    const v = []; await new Promise((ok) => { let a = 0; const f = (t) => { if (a) v.push(t - a); a = t; if (v.length < n) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); setTimeout(ok, 700); });
    if (v.length > 5) this.T = clamp(v.sort((a, b) => a - b)[1], 4, 50);
  }
  _de(mode) { return TIERS[mode] ? { id: mode, escala: 1 } : guess(this.G.renderer); }
  /** Antes de crear nada: deja puestas las definiciones del nivel con que se va a empezar. */
  previo(mode) { const q = TIERS[this._de(mode).id]; setDefines({ HQ: q.hq, SHADOWS: q.casc }); }
  /** mode: 'auto' o un nivel concreto. suave: sigue dibujando con el de antes mientras se compila lo del nuevo. */
  set(mode, suave = false) { this.auto = !TIERS[mode]; const e = this._de(mode); this.turno++; this.cap = ORDER.indexOf(e.id) + (this.auto ? 1 : 0); this._limpia(); if (suave && e.id !== this.id) this._cambia(e.id, e.escala); else this.apply(e.id, e.escala); }
  apply(id, escala = 1) {
    const q = (this.q = TIERS[id]), G = this.G; this.id = id; this.scale = escala; this._calma(3);
    G.post.samples = q.msaa; G.post.w = 0; G.post.rays2 = q.rays; G.terrain.setDetail(q.r0, q.fine); G.terrain.nitidez(q.aniso); G.forest.setRange(q.near, q.far, q.trees); G.matas.setRange(...q.matas); G.props.rockNear = q.hq ? 420 : 0; G.shadows.enabled = q.casc; if (G.shadows.size !== q.shadow) G.shadows.setSize(q.shadow); G.parts.k = q.parts; G.snow.k = q.snow / G.snow.n; if (G.trails.size !== q.trail) G.trails.setSize(q.trail);
    G.clouds.setSize(...q.cloud); G.trails.dirty = 2; setDefines({ HQ: q.hq, SHADOWS: q.casc }); G.riders.near = q.hq ? 16 : 9; this.resize();
  }
  /** Cambio de nivel en marcha: se preparan sus programas sin dejar de jugar y, cuando están, se salta. */
  async _cambia(id, escala, luego) {
    const n = ++this.turno, q = TIERS[id]; this.quieta = true; try { await compila(this.G, { HQ: q.hq, SHADOWS: q.casc }); } finally { this.quieta = false; } if (n === this.turno) { this.apply(id, escala); luego?.(); }
  }
  resize() {
    const G = this.G, w = VP.w, h = VP.h, D = densidad(this.q, w, h, devicePixelRatio); this.min = Math.min(1, (this.q.min * Math.min(devicePixelRatio || 1, this.q.dpr)) / D); this.scale = clamp(this.scale, this.min, 1);
    const d = Math.max(0.4, D * this.scale); G.renderer.setPixelRatio(d); G.renderer.setSize(w, h); G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); G.pw = Math.max(2, Math.floor(w * d)); G.ph = Math.max(2, Math.floor(h * d)); this._calma(0.3);
  }
  _escala(s) { this.scale = clamp(s, this.min, 1); this.resize(); }
  /** En cada fotograma, con los milisegundos desde el anterior. Baja enseguida si no se llega; sube con cautela. */
  tick(ms, t = performance.now()) {
    if ((ms > 250 || t - this.visto > 400) && !this.parado) this._calma(1.2); this.visto = t; this.parado = ms > 250; // carga, pestaña oculta o ventana tapada: eso no es ir lento (si se repite fotograma tras fotograma, sí)
    if (this.quieta) return; if (this.espera > 0) { this.espera -= Math.min(ms, 250) / 1000; return; }
    this.v.push(ms); this.dur += ms; if (this.dur < 500 || this.v.length < 8) return;
    const v = this.v.sort((a, b) => a - b), n = v.length, dur = this.dur, m = v[n >> 1], p20 = v[Math.floor(n * 0.2)], p85 = v[Math.floor(n * 0.85)]; let suma = 0, salta = 0;
    for (const x of v) suma += Math.min(x, Math.max(this.T, m) * 3); const media = suma / n; this.dur = 0; this.v = []; if (!this.auto) return;
    if (media < this.T * 0.85) { this.rapS += media; if (++this.rap > this.topes * 12) { this.T = Math.max(4, this.rapS / this.rap); this.rap = this.rapS = 0; } } else this.rap = this.rapS = 0; // la pantalla corre más de lo que se creía
    const meta = Math.max(this.T, 1000 / 62); for (const x of v) if (x > meta * 1.45) salta++;
    if (m > meta * 1.2 || salta > n * 0.14) {
      this.bien = 0; this.mal += m > meta * 1.45 ? 2 : 1; if (this.mal < 2) return; // un par de tirones sueltos no bastan: o va lento medio segundo entero o salta dos ventanas seguidas
      this.mal = 0; this._baja(media, meta, t, p85 - p20 < m * 0.12);
    } else {
      this.mal = 0; this.caida = null; this.bien += dur; if (this.prueba && t > this.prueba.t) this.prueba = null;
      const sobra = this.T < 14 && m < 11.5; // en las pantallas rápidas se ve cuánto margen queda
      if (this.scale < 0.995) { const s = Math.min(1, this.scale * 1.09); if (this.bien > (sobra ? 2000 : 4000) && (s < this.techo - 0.005 || t > this.hasta)) { this.bien = 0; this.subio = t; this.antes = this.scale; this._escala(s); } } else this._sube(t, sobra);
    }
  }
  _baja(media, meta, t, firme) {
    const i = ORDER.indexOf(this.id), P = this.prueba; if (P) { this.cap = i - 1; this.prueba = null; this._cambia(P.id, 1); return; } // el nivel de más no ha salido bien: vuelta al anterior y no se insiste
    if (t - this.subio < 9000) { this.techo = this.scale; this.hasta = t + this.pausa; this.pausa = Math.min(this.pausa * 2, 600e3); this.subio = -1e9; this._escala(this.antes); return; } // el último escalón era de más: se deshace y cada fallo retrasa el siguiente intento
    const C = (this.caida ||= { media, escala: this.scale }), igual = C.escala > this.scale * 1.15 && media > C.media * 0.95; // igual: con bastantes menos píxeles no ha mejorado nada
    if (this.scale > this.min + 0.01 && !(igual && this.js > media * 0.6)) { this._escala(this.scale * clamp((meta / media) * 0.97, 0.7, 0.93)); return; }
    // Con muchos menos píxeles va exactamente igual y a ritmo fijo: no es lentitud, es un tope (ahorro de batería, pantalla más lenta); y si ya no hay nivel más bajo, es el procesador. Se acepta y se devuelve la nitidez.
    if (igual && (i === 0 || (firme && media < 42 && this.js < media * 0.6))) { this.T = media; this.topes++; this.caida = null; this._escala(C.escala); return; }
    if (i > 0) { this.cap = i - 1; this.caida = null; this._cambia(ORDER[i - 1], 0.9); }
  }
  /** Prueba el nivel siguiente, solo en un momento tranquilo y tras un buen rato yendo sobrado. */
  _sube(t, sobra) {
    const G = this.G, i = ORDER.indexOf(this.id); if (i >= this.cap || i > 2 || this.bien < (sobra ? 15e3 : 45e3) || this.js > 6 || G.state === 'event' || G.state === 'replay' || (G.state === 'free' && G.player.r.speed > 2)) return;
    this.bien = 0; const antes = this.id; this._cambia(ORDER[i + 1], 1, () => { this.prueba = { id: antes, t: performance.now() + 18e3 }; });
  }
}
