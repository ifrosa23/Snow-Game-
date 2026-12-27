// Director de la interfaz: qué pantalla se ve, avisos, rueda de deportes, consejos y navegación con mando o teclado.
import { SPORTS, WHEEL } from '../game/sports.js';
import { EVENTS, goalText } from '../game/events.js';
import { el, $, $$, txt, html, cls, show, esc, pulse } from './dom.js';
import { icon, disc } from './icons.js';
import { Hud, key } from './hud.js';
import { Mapa, legsText } from './mapa.js';
import { Pantallas } from './pantallas.js';
import { Tactil } from './tactil.js';
import { Repe } from './repe.js';
import { VP, caja, completa, dedoX, dedoY, tactil } from '../core/pantalla.js';

const FOC = 'button:not([disabled]):not([hidden]), input:not([disabled]), select, [href], [tabindex="0"]';
const SCREEN = { title: 'portada', pause: 'pausa', map: 'mapa', results: 'resultados', wardrobe: 'vestuario', photo: 'foto', replay: 'repe' };

export class UI {
  constructor(root) { this.root = root; this.wheelOpen = false; this.tips = []; this.tipT = 0; this.cola = []; this.cartel = null; }
  /** Rumbo marcado: un sitio del valle o una marca propia ('marca:2'). Se guarda con la partida. */
  get target() { return this.G?.save.d.rumbo || null; }
  set target(v) { this.G.save.d.rumbo = v || ''; this.G.save.soon(); }
  llega(n, col = '#ffcc00') { this.banner(`<span class="nv" style="background:${col}">${icon('flag')}</span><p><b>${esc(n)}</b><small>Has llegado</small></p>`, 3000); }
  attach(G) {
    this.G = G; this.hud = new Hud(this);
    this.root.append(...[
      `<div class="u-cine" id="u-cine" aria-hidden="true"></div>`, `<div class="u-flash" id="u-flash" aria-hidden="true"></div>`, `<p class="u-cuenta" id="u-cuenta" aria-live="assertive"></p>`,
      `<div class="u-intro" id="u-intro" hidden></div>`, `<div class="u-dep" id="u-dep" aria-hidden="true"></div>`, `<div class="u-avisos" id="u-avisos" role="status" aria-live="polite"></div>`,
      `<div class="u-rueda" id="u-rueda" role="dialog" aria-label="Elegir deporte" hidden></div>`,
    ].map(el));
    const q = (i) => $('#' + i, this.root); this.e = { cine: q('u-cine'), flash: q('u-flash'), cuenta: q('u-cuenta'), intro: q('u-intro'), dep: q('u-dep'), avisos: q('u-avisos'), rueda: q('u-rueda') }; this._wheel();
    addEventListener('pointermove', (e) => { if (!this.wheelOpen || this.sticky) return; const x = dedoX(e) - VP.w / 2, y = dedoY(e) - VP.h / 2; if (Math.hypot(x, y) > 40) this._pick(Math.atan2(x, -y)); });
  }
  _lazy() { if (this.scr) return; this.scr = new Pantallas(this); this.rep = new Repe(this, (n, f) => this.scr._orbit(n, f)); this.map = new Mapa(this); this.touch = new Tactil(this); const dev = (this.G.input.onDevice = () => { this.tipK = null; document.documentElement.dataset.mando = this.G.input.device; }); dev(); }

  // ----- Pantallas
  state(s, prev) {
    this._lazy(); this.scr.sub = null; this._closeWheel(false); this.cur = SCREEN[s] || null; if (s === 'title') this.scr.title(); if (s === 'pause') this.scr.pause(); if (s === 'wardrobe') this.scr.wardrobe(); if (s === 'photo') setTimeout(() => this.scr.photoIn(), 0); if (s === 'map') this.map.open(); document.body.dataset.estado = s; this.refresh(); void prev;
    if (this.cur && this.cur !== 'mapa' && this.cur !== 'foto' && this.cur !== 'repe') setTimeout(() => { const n = $('#' + this.cur, this.root); (n && ($('.pri', n) || $(FOC, n)))?.focus({ preventScroll: true }); }, 40); else if (!this.cur) document.activeElement?.blur?.();
  }
  refresh() { this.show(this.scr.sub || this.cur); }
  show(id) {
    for (const n of $$('.pant', this.root)) show(n, n.id === id); const I = this.G.input; I.tabs = id === 'mapa' || id === 'foto' || id === 'repe'; if (!id) { I.nav = null; return; }
    if (id === 'mapa' || id === 'foto' || id === 'repe') { I.nav = null; return; }
    I.nav = { move: (d) => this._move(d), ok: () => document.activeElement?.click?.(), back: () => this.goBack(), key: () => {} }; if (this.scr.sub) setTimeout(() => $(FOC, $('#' + id, this.root))?.focus({ preventScroll: true }), 30);
  }
  goBack() { const G = this.G, S = G.state; if (this.scr.sub) this.scr.close(); else if (S === 'pause') G.resume(); else if (S === 'wardrobe') G.closeWardrobe(); else if (S === 'results') G.quit(); }
  /** Navegación espacial: salta al control más cercano en esa dirección. */
  _move(d) {
    const n = $('#' + (this.scr.sub || this.cur), this.root); if (!n) return; const a = document.activeElement, L = $$(FOC, n).filter((x) => x.offsetParent); if (!L.length) return; if (!L.includes(a)) { L[0].focus(); return; }
    if ((a.type === 'range' || a.tagName === 'SELECT') && (d === 'left' || d === 'right')) { if (a.type === 'range') { a.value = +a.value + (d === 'left' ? -1 : 1) * (+a.max - +a.min) * 0.05; } else a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + (d === 'left' ? -1 : 1))); a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const r = caja(a), x = r.left + r.width / 2, y = r.top + r.height / 2; let best = null, bd = 1e9; for (const b of L) { if (b === a) continue; const q = caja(b), dx = q.left + q.width / 2 - x, dy = q.top + q.height / 2 - y, f = d === 'left' ? -dx : d === 'right' ? dx : d === 'up' ? -dy : dy, s = d === 'left' || d === 'right' ? Math.abs(dy) : Math.abs(dx); if (f < 6) continue; const k = f + s * 2.2; if (k < bd) { bd = k; best = b; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); this.G.audio.tick(0.4); }
  }
  /** En el móvil, jugar es a pantalla completa y en horizontal (si el navegador deja). */
  llena() { if (tactil() && this.G.save.d.cfg.full) completa(); }
  start() { const G = this.G; this.llena(); G.audio.unlock(); G.audio.sting('sitio'); this.flash(); G.play(); this._tutorial(); G.estrena(); }
  select(sel) { if (sel) { this.map.open(sel); } }

  // ----- Avisos
  toast(t, kind = '') { const A = this.e.avisos; if (t === null) { A.innerHTML = ''; this.cola.length = 0; return; } const V = [...A.querySelectorAll('.aviso')].filter((x) => x.dataset.t !== t || x.remove()); if (V.length > 1) V[0].remove(); const n = el(`<p class="aviso ${kind}">${kind === 'gold' ? icon('bell') : ''}${esc(t)}</p>`); n.dataset.t = t; A.append(n); setTimeout(() => n.classList.add('fuera'), kind === 'warn' ? 3600 : 2600); setTimeout(() => n.remove(), kind === 'warn' ? 4000 : 3000); }
  /** Carteles grandes: de uno en uno, que varios seguidos taparían al jugador. Con otro esperando, el que está dura menos. */
  banner(h, ms = 3800) { this.cola.push([h, ms]); if (!this.cartel) this._cartel(); }
  _cartel() {
    const q = this.cola.shift(); if (!q) { this.cartel = null; return; } const n = (this.cartel = el(`<div class="cartel">${q[0]}</div>`)), t0 = performance.now(); this.e.avisos.prepend(n);
    const mira = () => { if (n.isConnected && performance.now() - t0 < (this.cola.length ? Math.min(q[1], 2300) : q[1])) { setTimeout(mira, 150); return; } n.classList.add('fuera'); setTimeout(() => { n.remove(); this._cartel(); }, 380); }; mira();
  }
  discover(name, n, of) { this.banner(`${icon('map')}<p><b>${esc(name)}</b><small>Sitio descubierto · ${n} de ${of}</small></p>`); }
  level(n, un) { if (this.G.state === 'results') { this.scr.gained(un); return; } this.banner(`<span class="nv">${n}</span><p><b>Nivel ${n}</b><small>${un.length ? `Ropa nueva: ${un.map(esc).join(', ')}` : 'Sigue así'}</small></p>`, 4400); }
  flash() { pulse(this.e.flash, 'on'); }
  count(n) { const c = this.e.cuenta; txt(c, n || '¡Ya!'); c.className = `u-cuenta${n ? '' : ' ya'}`; pulse(c, 'on'); if (n === 3) show(this.e.intro, false); }
  event(e) { this.hud.event(e); this.ev = e; this.e.intro.innerHTML = `${disc(e.dif, e.sport, 'gr')}<div><h2>${esc(e.name)}</h2><p class="in-l">${esc(legsText(e))}</p><p>${esc(e.desc)}</p><ul class="metas">${e.goals.map((g, i) => `<li class="${(this.G.save.d.stars[e.id] || [])[i] ? 'on' : ''}">${icon('star')}<span>${goalText(g, e)}</span></li>`).join('')}</ul><p class="in-s">${this.G.input.device === 'touch' ? 'Toca para empezar' : `${key('jump', this.G.input.device)} Empezar ya`}</p></div>`; show(this.e.intro, true); pulse(this.e.intro, 'on'); }
  gate(ok, pen) { if (!ok) this.toast(`Puerta fallada: +${pen} s`, 'warn'); }
  smash(n) { if (n > 2) this.hud.trick('trick', { name: `¡Racha de ${n}!`, pts: n * 50, mult: 1, n: 1, pot: 0 }), this.hud.trT = 1.2; }
  land(q) { this.hud.quality(q); }
  crash(why) { this.toast({ árbol: 'Contra un árbol', roca: 'Demasiada roca', casa: 'Contra una casa', máquina: 'Contra la pisanieves', impacto: 'Demasiado fuerte', alud: 'Sepultado', choque: 'Choque', valla: 'Contra la valla', poste: 'Contra un poste', arco: 'Contra el arco', barra: 'Contra el raíl', cerca: 'Contra la cerca' }[why] || 'Caída', 'warn'); if (this.G.save.d.falls < 5) this.tips.unshift({ h: () => `${key('rewind', this.G.input.device)} Mantén pulsado para rebobinar y evitar la caída.`, t: 5, done: () => this.G.rewOn }); }
  trick(t, d) { this.hud.trick(t, d); }
  sportBig(id) { this.e.dep.innerHTML = `${icon(id)}<b>${SPORTS[id].name}</b>`; pulse(this.e.dep, 'on'); }
  sport(id, auto) { if (!auto && !this.G.run) this.sportBig(id); if (!this.seen) this.seen = {}; if (!this.seen[id] && TIPS[id]) { this.seen[id] = 1; const u = this.G.save.d.tut; if ((u[id] || 0) < 2) { u[id] = (u[id] || 0) + 1; const D = this.G.input.device; const r = this.G.player.r; setTimeout(() => { if (r.sport === id) this.tips.unshift({ h: TIPS[id](D), t: 7, done: () => r.sport !== id }); }, 900); } } }

  // ----- Rueda de deportes
  _wheel() {
    const n = WHEEL.length, R = 150, r0 = 66, pt = (a, r) => [170 + Math.sin(a) * r, 170 - Math.cos(a) * r].map((x) => x.toFixed(1)).join(' '), S = WHEEL.map((id, i) => { const a = ((i - 0.5) / n) * Math.PI * 2 + 0.012, b = ((i + 0.5) / n) * Math.PI * 2 - 0.012, m = (i / n) * Math.PI * 2, [x, y] = pt(m, 108).split(' '); return `<g class="sec" data-s="${id}"><path d="M${pt(a, r0)}L${pt(a, R)}A${R} ${R} 0 0 1 ${pt(b, R)}L${pt(b, r0)}A${r0} ${r0} 0 0 0 ${pt(a, r0)}z"/><g transform="translate(${x - 17} ${y - 17}) scale(1.42)">${icon(id).replace('<svg', '<svg width="24" height="24"')}</g><text x="${pt(m, 140).split(' ')[0]}" y="${+pt(m, 140).split(' ')[1] + 4}">${(i + 1) % 10}</text></g>`; }).join('');
    this.e.rueda.innerHTML = `<div class="ru"><svg viewBox="0 0 340 340" role="listbox" aria-label="Deportes">${S}</svg><p id="ru-n"></p></div>`; this.secs = $$('.sec', this.e.rueda); this.ruN = $('#ru-n', this.e.rueda);
    for (const s of this.secs) s.addEventListener('click', (e) => { e.stopPropagation(); this.hov = s.dataset.s; this._closeWheel(true); }); this.e.rueda.addEventListener('click', () => this._closeWheel(false));
  }
  _pick(a) { const n = WHEEL.length, i = ((Math.round((a / (Math.PI * 2)) * n) % n) + n) % n; this._hover(WHEEL[i]); }
  _hover(id) { if (this.hov === id) return; this.hov = id; for (const s of this.secs) s.classList.toggle('on', s.dataset.s === id); txt(this.ruN, SPORTS[id].name); this.G.audio.tick(0.3); }
  wheel(on, sticky = false) {
    if (sticky) { this.sticky = true; on = true; } if (on === this.wheelOpen) { if (on && !this.sticky) { const I = this.G.input, x = I.vx, y = I.vy; if (Math.hypot(x, y) > 0.5) this._pick(Math.atan2(x, y)); } return; } if (!on && this.sticky) return; if (on) { this.wheelOpen = true; this.hov = null; this._hover(this.G.player.r.sport); show(this.e.rueda, true); this.G.audio.whoosh(0.3); } else this._closeWheel(true);
  }
  _closeWheel(ok) { if (!this.wheelOpen) return; this.wheelOpen = false; this.sticky = false; show(this.e.rueda, false); if (ok && this.hov && (this.G.state === 'free')) this.G.setSport(this.hov); }

  // ----- Consejos
  tip(h, t = 6, done = null) { this.tips.push({ h, t, done }); }
  _tutorial() {
    const u = this.G.save.d.tut, G = this.G, D = () => G.input.device, r = G.player.r, cam = { h: () => `${key('camera', D())} Cambia de cámara: con las gafas puestas, la montaña se te echa encima.`, t: 11, done: () => { if (G.cam.mode === 2) u.camara = 1; return u.camara; } }; if (u.base) { if (!u.camara) { u.camara = 1; G.save.soon(); this.tips = [{ ...cam, done: () => G.cam.mode === 2 }]; } return; } let y0 = null, tk = 0;
    this.tips = [
      { h: () => `${key('fwd', D())} Tírate cuesta abajo.`, t: 14, done: () => r.speed > 8 }, { h: () => `${D() === 'kb' ? '<kbd>A</kbd><kbd>D</kbd>' : key('steer', D())} Inclínate para girar. Más rápido, curva más ancha.`, t: 12, done: () => { if (y0 === null) y0 = r.yaw; tk += Math.abs(G.input.steer) * 0.016; return tk > 1.3; } },
      { h: () => `${key('jump', D())} Mantén para cargar el salto y suelta para despegar.`, t: 14, done: () => r.mode === 'air' && r.airT > 0.35 }, { h: () => (D() === 'touch' ? 'En el aire, mueve la palanca para rotar y pulsa un agarre.' : `En el aire: ${D() === 'kb' ? '<kbd>A</kbd><kbd>D</kbd> giras, <kbd>W</kbd><kbd>S</kbd> volteas y <kbd>J</kbd><kbd>K</kbd><kbd>L</kbd><kbd>I</kbd> agarras.' : 'palanca para girar o voltear y X, B, Y o RB para agarrar.'}`), t: 14, done: () => G.tricks.count > 0 },
      { h: () => `${key('boost', D())} Gasta el impulso para salir disparado.`, t: 10, done: () => r.boosting }, cam, { h: () => `${key('wheel', D())} ${D() === 'touch' ? 'Toca y elige' : `Mantén, señala ${D() === 'kb' ? 'con el ratón' : 'con la palanca'} y suelta`} para cambiar de deporte, hasta en el aire.`, t: 12, done: () => r.sport !== 'ski' }, { h: () => `${key('map', D())} Abre la Vista de Montaña para ir a cualquier prueba.`, t: 12, done: () => { if (G.state === 'map') { u.base = 1; G.save.soon(); return true; } return false; } },
    ];
  }
  _tips(dt) {
    const G = this.G, n = this.hud.e.tip, live = !this.wheelOpen && (G.state === 'free' || (G.state === 'event' && G.run?.state === 'go')), T = this.tips[0], sube = G.silla.on && !T?.silla; if (!T || !live || sube || this.cartel) { if (n._v !== false) show(n, false); if (!sube && T?.done?.()) this.tips.shift(); return; } // las lecciones esperan a bajarse de la silla y a que se quite el cartel que haya
    if (this.tipO !== T) { this.tipO = T; this.tipT = 0; this.tipK = null; } const D = G.input.device; if (this.tipK !== D) { this.tipK = D; html(n, typeof T.h === 'function' ? T.h() : T.h); } this.tipT += dt; show(n, true); if (this.tipT > T.t || (this.tipT > 1.2 && T.done?.())) { this.tips.shift(); show(n, false); if (!this.tips.length && !G.save.d.tut.base && G.save.d.time > 60) { G.save.d.tut.base = 1; G.save.soon(); } }
  }

  // ----- Metas de navegación
  targetPos() { const t = this.target; if (!t) return null; const m = this.G.marcas.una(t); if (m) return this.G.marcas.sitio(m); const s = this.G.spots[t]; if (!s) { this.target = null; return null; } const p = this.G.player.r.p; if (Math.hypot(s.px - p.x, s.pz - p.z) < 40) { this.target = null; this.llega(s.name); return null; } return { x: s.px, y: (s.y ?? this.G.hf.base(s.px, s.pz)) + 8, z: s.pz, label: this.G.known(this.target) ? s.name : 'Marca' }; }
  results(R, x) { this.scr.results(R, x); }
  cut() { this.flash(); }
  update(dt) {
    const G = this.G; this.hud.update(dt); this.touch?.update(); this._tips(dt); if (G.state === 'map') this.map.update(dt); if (G.state === 'replay') this.rep.update(dt);
    const R = G.run, intro = G.state === 'event' && R && R.state === 'intro'; if (!intro) show(this.e.intro, false); cls(this.e.cine, 'on', !!(intro || (R && R.state === 'end' && G.state === 'event')) || G.state === 'title'); if (G.state !== 'event' && this.e.cuenta.className !== 'u-cuenta') this.e.cuenta.className = 'u-cuenta';
    void EVENTS;
  }
}
const TIPS = {
  wing: (d) => `${key('brake', d)} levanta el morro, ${key('fwd', d)} pica para ganar velocidad. ${d === 'touch' ? 'Para frenar, toca «Abrir el parapente».' : `${key('use', d)} abre el parapente.`}`, rocket: (d) => `${d === 'touch' ? '<kbd>Gas</kbd>' : key('boost', d)} enciende los motores. El combustible vuelve solo si sueltas.`, para: (d) => `${key('brake', d)} frena. Tira a fondo justo antes de tocar la nieve.`, speed: (d) => `${key('brake', d)} despega de la nieve, ${key('fwd', d)} te vuelve a pegar a ella.`,
  sled: () => 'El trineo pesa: entra pronto en las curvas y usa todo el ancho.', moto: (d) => `${key('fwd', d)} es el gas. Puede subir casi cualquier cuesta.`, bike: () => 'Pedalea en llano y no frenes de golpe en el hielo.', board: (d) => `${key('jump', d)} con carga llega más alto que con esquís.`,
};
