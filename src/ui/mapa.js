// Vista de Montaña: el valle entero desde el aire, con pruebas y sitios para saltar a ellos.
import { Vector3 } from '../motor/mates.js';
import { clamp } from '../core/util.js';
import { EVENTS, EV, goalText } from '../game/events.js';
import { SPORTS } from '../game/sports.js';
import { el, $, $$, txt, html, cls, show, esc, num, dec, clock, dist } from './dom.js';
import { icon, disc, stars } from './icons.js';
import { COLOR } from '../game/marcas.js';
import { VP, dedoX, dedoY, caja } from '../core/pantalla.js';

const v = new Vector3(), DIF = { verde: 'Verde', azul: 'Azul', roja: 'Roja', negra: 'Negra' };
const KIND = { race: 'carrera', score: 'truco', bigair: 'truco', prox: 'vuelo', land: 'vuelo', climb: 'vuelo', alud: 'locura', smash: 'locura', speed: 'carrera' };
const kindOf = (e) => (e.mass ? 'locura' : e.legs && ['wing', 'rocket', 'speed'].includes(e.legs[0].sport) ? 'vuelo' : KIND[e.type]);
export function bestText(e, b) { if (b === undefined) return ''; return e.type === 'race' ? clock(b) : e.type === 'land' ? `${dec(b)} m` : e.type === 'speed' ? `${dec(b)} km/h` : e.type === 'smash' ? `${b} muñecos` : e.type === 'alud' ? dist(b) : e.type === 'climb' ? `+${Math.round(b)} m` : `${num(b)} puntos`; }
/** Ficha de una prueba: sirve en el mapa y al llegar al sitio. */
export function legsText(e) { return e.legs ? e.legs.map((l) => SPORTS[l.sport].name).join(' → ') : SPORTS[e.sport].name; }

export class Mapa {
  constructor(ui) {
    this.ui = ui; const G = (this.G = ui.G); this.sel = null; this.filter = 'todo';
    this.root = el(`<section class="pant" id="mapa" aria-label="Vista de Montaña" hidden>
      <div class="m-pan" id="m-pan"></div><div class="m-mks" id="m-mks"></div><div class="m-mira" aria-hidden="true"></div>
      <header class="m-top"><h1>Vista de Montaña</h1><p id="m-res"></p></header>
      <aside class="m-lado panel">
        <div class="m-lista" id="m-lista"><div class="chips" role="group" aria-label="Filtrar pruebas">${[['todo', 'Todo'], ['carrera', 'Carreras'], ['truco', 'Trucos'], ['vuelo', 'Vuelo'], ['locura', 'Locuras']].map(([k, t]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${k === 'todo'}">${t}</button>`).join('')}</div><ul id="m-evs"></ul></div>
        <div class="m-ficha" id="m-ficha" hidden></div>
      </aside>
      <footer class="m-pie"><button type="button" class="bt" id="m-cerrar">${icon('back')} <span>Volver<span class="mas"> a la nieve</span></span></button><p class="m-ayuda" id="m-ayuda"></p></footer>
    </section>`);
    ui.root.append(this.root); const q = (i) => $('#' + i, this.root); this.mk = q('m-mks'); this.lista = q('m-lista'); this.evs = q('m-evs'); this.ficha = q('m-ficha'); this.res = q('m-res'); this.ayuda = q('m-ayuda'); this.side = $('.m-lado', this.root); this.mira = $('.m-mira', this.root); this.fx = this.fy = 0;
    q('m-cerrar').addEventListener('click', () => G.closeMap());
    for (const b of $$('.chip', this.root)) b.addEventListener('click', () => { this.filter = b.dataset.f; $$('.chip', this.root).forEach((x) => x.setAttribute('aria-pressed', x === b)); this.list(); this.G.audio.tick?.(); });
    this.items = [];
    const add = (this.add = (o) => { const b = el(`<button type="button" class="mk ${o.c}" tabindex="-1" aria-label="${esc(o.name)}">${o.html}<span class="mk-t">${esc(o.name)}</span></button>`); b.addEventListener('click', (e) => { e.stopPropagation(); if (this.moved) return; this.pick(o); }); this.mk.append(b); o.b = b; o.sx = o.sy = 0; this.items.push(o); return o; });
    for (const id in G.spots) { const s = G.spots[id]; add({ t: 'sitio', id, name: s.name, x: s.px, z: s.pz, y: (s.y ?? G.hf.base(s.px, s.pz)) + (s.balloon ? 0 : 14), c: 'sitio', html: icon(s.balloon ? 'balloon' : id === 'pueblo' ? 'flag' : 'map') }); }
    for (const e of EVENTS) add({ t: 'ev', id: e.id, name: e.name, x: e.x, z: e.z, y: e.y + 10, c: 'ev', e, html: `${disc(e.dif, e.sport)}<span class="mk-s"></span>` });
    this.me = el(`<div class="mk-yo" aria-hidden="true">${icon('up')}</div>`); this.mk.append(this.me);
    this._gestures(q('m-pan'));
  }
  _gestures(p) {
    const P = new Map(), G = this.G; let d0 = 0, a0 = 0, turn = false;
    p.addEventListener('pointerdown', (e) => { P.set(e.pointerId, [dedoX(e), dedoY(e)]); this.moved = false; this.mv = 0; turn = e.button === 2 || e.ctrlKey; try { p.setPointerCapture(e.pointerId); } catch { /* sin captura */ } if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); a0 = Math.atan2(b[1] - a[1], b[0] - a[0]); } });
    p.addEventListener('pointermove', (e) => {
      const o = P.get(e.pointerId); if (!o) return; const dx = dedoX(e) - o[0], dy = dedoY(e) - o[1]; o[0] = dedoX(e); o[1] = dedoY(e); this.mv += Math.abs(dx) + Math.abs(dy); if (this.mv > 10) this.moved = true;
      if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), n = Math.atan2(b[1] - a[1], b[0] - a[0]); G.map.D = clamp(G.map.D * (d0 / Math.max(20, d)), 260, 5200); G.map.Y += n - a0; d0 = d; a0 = n; G.mapDrag(dx / 2, dy / 2); } else if (turn) G.mapTurn(dx, dy); else G.mapDrag(dx, dy);
    });
    const up = (e) => { P.delete(e.pointerId); if (!this.moved && P.size === 0) { if (this.sel) this.back(); else if (e.button !== 2) this.clava((dedoX(e) / VP.w) * 2 - 1, 1 - (dedoY(e) / VP.h) * 2); } setTimeout(() => (this.moved = false), 0); };
    p.addEventListener('pointerup', up); p.addEventListener('pointercancel', (e) => P.delete(e.pointerId)); p.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('wheel', (e) => { if (e.target.closest('.m-lado')) return; e.preventDefault(); G.map.D = clamp(G.map.D * (1 + Math.sign(e.deltaY) * 0.12), 260, 5200); }, { passive: false });
  }
  /** Pone una marca en el punto de la montaña que hay bajo el dedo (o la mira) y enseña su ficha. */
  clava(x, y) { const G = this.G, p = G.marcas.toca(G.camera, x, y); if (!p) return; const m = G.marcas.pon(p.x, p.z); this._marcas(); this.pick(this.items.find((i) => i.m === m), false); }
  /** Los botones de las marcas, al día con las que hay. */
  _marcas() {
    const G = this.G; this.items = this.items.filter((o) => { if (o.t !== 'marca') return true; o.b.remove(); return false; });
    for (const m of G.marcas.L) this.add({ t: 'marca', id: G.marcas.id(m), m, name: G.marcas.nombre(m), x: m.x, z: m.z, y: G.hf.base(m.x, m.z) + 4, c: 'marca', html: `<i class="pin" style="--c:${COLOR[m.k]}"><span>${m.k + 1}</span></i>` });
  }
  _fMarca(o) {
    const G = this.G, m = o.m, p = G.player.r.p, y = G.hf.base(m.x, m.z), sig = this.ui.target === o.id, dy = Math.round(y - p.y); let de = null, bd = 1e9;
    for (const id in G.spots) { const s = G.spots[id]; if (!G.known(id) || s.balloon) continue; const h = G.hf.base(s.px, s.pz), k = Math.hypot(s.px - m.x, s.pz - m.z) + Math.max(0, y + 15 - h) * 8; if (k < bd) { bd = k; de = [id, s, Math.hypot(s.px - m.x, s.pz - m.z)]; } }
    this.ficha.innerHTML = `<button type="button" class="atras" id="f-atras">${icon('back')} Todas las pruebas</button><div class="f-cab"><i class="pin gr" style="--c:${COLOR[m.k]}"><span>${m.k + 1}</span></i><div><h2>${o.name}</h2><p>${num(y)} m de altitud</p></div></div><p class="f-d">A ${dist(Math.hypot(m.x - p.x, m.z - p.z))} de ti, ${Math.abs(dy) < 15 ? 'a tu altura' : `${num(Math.abs(dy))} m más ${dy > 0 ? 'arriba' : 'abajo'}`}. ${sig ? 'La verás en pantalla hasta que llegues.' : ''}</p><button type="button" class="senal pri" id="f-ir"><span>${sig ? 'Ir hacia allí' : 'Seguir esta marca'}</span></button>${de ? `<button type="button" class="bt" id="f-cerca">${icon('map')} Salir desde ${esc(de[1].name)} (a ${dist(de[2])})</button>` : ''}<button type="button" class="bt" id="f-quita">${icon('close')} Quitar la marca</button>`;
    $('#f-ir', this.ficha).addEventListener('click', () => { if (sig) G.closeMap(); else { this.ui.target = o.id; this.pick(o, false); } }); $('#f-cerca', this.ficha)?.addEventListener('click', () => { this.ui.target = o.id; G.travel(de[0]); }); $('#f-quita', this.ficha).addEventListener('click', () => { G.marcas.quita(m); this.back(); this._marcas(); G.audio.tick?.(); });
  }
  open(sel) {
    this._marcas();
    const G = this.G, S = G.save; txt(this.res, `${S.stars} de ${EVENTS.length * 3} estrellas · ${S.d.places.length} de ${Object.keys(G.spots).length} sitios · ${S.d.bells.length} de ${G.amb.bells.length} cencerros`);
    for (const o of this.items) { if (o.t === 'ev') { const ok = G.unlocked(o.e), s = S.d.stars[o.id]; cls(o.b, 'cerrado', !ok); html($('.mk-s', o.b), ok ? (s ? stars(s) : '') : `${icon('lock')}${o.e.star}`); cls(o.b, 'nuevo', ok && !s); } else { const k = G.known(o.id); cls(o.b, 'cerrado', !k); txt($('.mk-t', o.b), k ? o.name : 'Sin descubrir'); } }
    this.list(); this.sel = null; show(this.ficha, false); show(this.lista, true); txt(this.ayuda, G.input.device === 'touch' ? 'Toca la montaña para poner una marca' : G.input.device === 'pad' ? 'Palancas para moverte y girar, A para elegir o poner una marca' : 'Pulsa en la montaña para poner una marca. Arrastra para moverte, rueda para acercarte');
    this._hueco(); if (sel) { const o = this.items.find((i) => i.t === 'ev' && i.id === sel); if (o) this.pick(o); }
  }
  /** Lo que hay que correr la imagen (en partes de la pantalla) para que lo elegido quede en medio de lo que el panel deja libre. */
  _hueco() { const r = caja(this.side), W = VP.w, H = VP.h; this.fx = r.width && r.left > W * 0.35 ? 0.5 - r.left / W / 2 : 0; this.fy = r.width && !this.fx && r.top > H * 0.35 ? 0.5 - r.top / H / 2 : 0; this.mira.style.left = `${(50 - this.fx * 100).toFixed(1)}%`; this.mira.style.top = `${(50 - this.fy * 100).toFixed(1)}%`; }
  list() {
    const G = this.G, S = G.save.d, L = EVENTS.filter((e) => this.filter === 'todo' || kindOf(e) === this.filter);
    this.evs.innerHTML = L.map((e) => { const ok = G.unlocked(e), s = S.stars[e.id]; return `<li><button type="button" class="fila ${ok ? '' : 'cerrado'}" data-e="${e.id}">${disc(e.dif, e.sport)}<span class="f-n">${esc(e.name)}<small>${ok ? esc(legsText(e)) : `Se abre con ${e.star} estrellas`}</small></span>${ok ? stars(s) : `<span class="f-l">${icon('lock')}${e.star}</span>`}</button></li>`; }).join('');
    for (const b of $$('[data-e]', this.evs)) b.addEventListener('click', () => this.pick(this.items.find((i) => i.t === 'ev' && i.id === b.dataset.e), true));
    for (const o of this.items) if (o.t === 'ev') o.off = this.filter !== 'todo' && kindOf(o.e) !== this.filter;
  }
  pick(o, fly = true) {
    const G = this.G, M = G.map; this.sel = o; G.audio.tick?.(); if (fly) { M.x = clamp(o.x, -3900, 3900); M.z = clamp(o.z, -3900, 3900); M.D = Math.min(M.D, o.t === 'ev' ? 1150 : 1300); }
    if (o.t === 'marca') this._fMarca(o); else if (o.t === 'ev') {
      const e = o.e, ok = G.unlocked(e), s = G.save.d.stars[e.id] || [], b = G.save.d.best[e.id];
      this.ficha.innerHTML = `<button type="button" class="atras" id="f-atras">${icon('back')} Todas las pruebas</button><div class="f-cab">${disc(e.dif, e.sport, 'gr')}<div><h2>${esc(e.name)}</h2><p>${esc(legsText(e))} · ${DIF[e.dif]}</p></div></div><p class="f-d">${esc(e.desc)}</p><ul class="metas">${e.goals.map((g, i) => `<li class="${s[i] ? 'on' : ''}">${icon('star')}<span>${goalText(g, e)}</span></li>`).join('')}</ul>${b !== undefined ? `<p class="f-r">Tu mejor marca: <b>${bestText(e, b)}</b></p>` : ''}${ok ? `<button type="button" class="senal pri" id="f-ir"><span>Empezar</span></button>` : `<p class="f-c">${icon('lock')} Te faltan ${e.star - G.save.stars} estrellas para abrirla.</p>`}`;
      $('#f-ir', this.ficha)?.addEventListener('click', () => G.startEvent(e.id));
    } else {
      const s = G.spots[o.id], k = G.known(o.id); this.ficha.innerHTML = `<button type="button" class="atras" id="f-atras">${icon('back')} Todas las pruebas</button><div class="f-cab"><span class="disc sitio gr">${icon(s.balloon ? 'balloon' : 'map')}</span><div><h2>${k ? esc(s.name) : 'Sin descubrir'}</h2><p>${num(s.y ?? G.hf.base(s.px, s.pz))} m de altitud</p></div></div><p class="f-d">${k ? (s.balloon ? 'Despegas en traje aéreo desde la cesta del globo.' : esc(DESC[o.id] || '')) : 'Pasa cerca o búscalo con los prismáticos para poder aparecer aquí.'}</p>${k ? `<button type="button" class="senal pri" id="f-ir"><span>Ir aquí</span></button>` : ''}<button type="button" class="bt" id="f-seguir">${icon('flag')} ${this.ui.target === o.id ? 'Quitar la marca' : 'Marcar el rumbo'}</button>`;
      $('#f-ir', this.ficha)?.addEventListener('click', () => { G.travel(o.id); }); $('#f-seguir', this.ficha).addEventListener('click', () => { this.ui.target = this.ui.target === o.id ? null : o.id; this.pick(o, false); });
    }
    $('#f-atras', this.ficha).addEventListener('click', () => this.back()); show(this.lista, false); show(this.ficha, true); this.side.scrollTop = 0; for (const i of this.items) cls(i.b, 'sel', i === o); $('#f-ir', this.ficha)?.focus({ preventScroll: true });
  }
  back() { this.sel = null; show(this.ficha, false); show(this.lista, true); for (const i of this.items) cls(i.b, 'sel', false); }
  /** Tecla de acción: abre lo que haya bajo la mira, o arranca la ficha abierta. */
  use() { const b = this.sel && $('#f-ir', this.ficha); if (b) { b.click(); return; } const o = this.near; if (o) this.pick(o, true); else this.clava(-this.fx * 2, this.fy * 2); }
  update(dt) {
    const G = this.G, c = G.camera, W = VP.w, H = VP.h, L = [], far = G.map.d; let best = null, bd = 90; const I = G.input; if (I.hit('use') || I.hit('jump')) this.use(); if (I.hit('g2') || I.hit('back')) { if (this.sel) this.back(); else G.closeMap(); }
    const R = (this.box ||= []); if (!((this.fr = (this.fr || 0) + 1) % 12) || !R.length) { R.length = 0; this._hueco(); for (const n of [this.side, $('.m-top', this.root), $('.m-pie', this.root)]) { const r = caja(n); if (r.width) R.push([r.left - 26, r.top < 60 ? -99 : r.top - 26, r.right + 26, r.bottom > H - 60 ? H + 99 : r.bottom + 34]); } } // nada de marcas bajo los paneles
    const cx = W * (0.5 - this.fx), cy = H * (0.5 - this.fy);
    for (const o of this.items) {
      v.set(o.x, o.y, o.z).project(c); const vis = v.z < 1 && Math.abs(v.x) < 1.08 && Math.abs(v.y) < 1.08 && !o.off && (o.t === 'ev' || far > 0); if (!vis) { show(o.b, false); continue; } o.px = (v.x * 0.5 + 0.5) * W; o.py = (0.5 - v.y * 0.5) * H - 14; o.z1 = v.z; if (o !== this.sel && (o.py < 20 || o.py > H - 22) || o !== this.sel && R.some((r) => o.px > r[0] && o.px < r[2] && o.py > r[1] && o.py < r[3])) { show(o.b, false); continue; } L.push(o);
    }
    // Se apartan unos de otros para que siempre se puedan pulsar.
    const D = W < 620 ? 40 : 46; for (const o of L) { o.x1 = o.px; o.y1 = o.py; } for (let k = 0; k < 4; k++) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; let dx = b.x1 - a.x1, dy = b.y1 - a.y1; const d = Math.hypot(dx, dy); if (d >= D) continue; if (d < 0.5) { dx = Math.cos(i * 2.4); dy = Math.sin(i * 2.4); } else { dx /= d; dy /= d; } const m = (D - d) * 0.5; a.x1 -= dx * m; a.y1 -= dy * m; b.x1 += dx * m; b.y1 += dy * m; }
    const q = Math.min(1, dt * 14); for (const o of L) { const ox = o.x1 - o.px, oy = o.y1 - o.py; o.sx += (ox - o.sx) * q; o.sy += (oy - o.sy) * q; const x = o.px + o.sx, y = o.py + o.sy; show(o.b, true); o.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; o.b.style.zIndex = String(1000 - Math.round(o.z1 * 900) + (o.t === 'ev' ? 50 : o.t === 'marca' ? 400 : 0)); const d = Math.hypot(x - cx + (I.device === 'pad' ? 0 : 0), y - cy); if (d < bd) { bd = d; best = o; } }
    if (this.sel) best = null; if (this.near !== best) { if (this.near) cls(this.near.b, 'cerca', false); this.near = best; if (best) cls(best.b, 'cerca', true); }
    const p = G.player.r; v.copy(p.p).y += 6; v.project(c); if (v.z < 1) { this.me.style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - v.y * 0.5) * H).toFixed(1)}px) rotate(${(-(p.yaw - G.map.yaw)).toFixed(2)}rad)`; show(this.me, true); } else show(this.me, false);
  }
}
const DESC = {
  cima: 'El techo del valle. Desde aquí se ve todo lo que te puedes comer bajando.', aguja: 'Roca negra y aire por los cuatro lados. La mejor rampa de despegue del macizo.', queb: 'Los quebrantahuesos anidan debajo. Tú, mejor, por arriba.', hermanas: 'Dos cumbres gemelas y una pala entre ellas perfecta para la vela.', alta: 'Donde te deja el telesilla de la Reina. Salen La Directa y el Paseo del Íbice.', reina: 'Hielo viejo, grietas tapadas y térmicas a mediodía.', park: 'Cuatro mesas, diez barandillas y un half-pipe.', media: 'Cruce de remontes. Hay caldo en la terraza.', loma: 'Verde, ancha y amable. Hasta que coges una moto.', collado: 'Aquí siempre sopla. Empieza la travesía larga.', circo: 'Nieve virgen a la sombra de la Aguja.', lobo: 'Cortados de roca de todos los tamaños.', bruja: 'Trescientos treinta metros de caída limpia. Se salta con traje.', garganta: 'Un tajo de tres kilómetros. Los cohetes suenan el doble.', roya: 'La cara que nadie pisa, porque hay que saber volver.', urogallo: 'Abetos, troncos y silencio. Si oyes algo, es un trineo.', pueblo: 'Chimeneas, cencerros y la meta de casi todo.', lago: 'Helado de noviembre a abril. Hay una diana pintada en medio.', umbria: 'Nunca le da el sol. Por eso conserva el polvo y el hielo.', norte: 'Fría, empinada y muy cargada de nieve. Tú verás.',
};
void EV;
