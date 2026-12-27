// Indicadores de juego: velocidad, impulso, brújula, panel de la prueba, clasificación, trucos y avisos.
import { Vector3 } from '../motor/mates.js';
import { clamp, wrapPi } from '../core/util.js';
import { SPORTS } from '../game/sports.js';
import { EVENTS } from '../game/events.js';
import { LABEL } from '../game/input.js';
import { Save } from '../game/save.js';
import { el, $, txt, html, sty, cls, show, esc, pulse, num, dec, clock, dist } from './dom.js';
import { icon, disc } from './icons.js';
import { COLOR } from '../game/marcas.js';
import { VP } from '../core/pantalla.js';

const v = new Vector3(), CARD = ['N', 'NO', 'O', 'SO', 'S', 'SE', 'E', 'NE'];
const WEATHER = { despejado: 'Despejado', mar: 'Mar de nubes', nubes: 'Nubes', nevada: 'Nevando', ventisca: 'Ventisca' };
const DIB = { rewind: 'rewind', map: 'map', wheel: 'ski', camera: 'camera', pause: 'pause' };
/** Tecla o botón tal como se ve: con el dedo, los que solo llevan dibujo salen con su dibujo. */
export const key = (k, dev) => `<kbd>${dev === 'touch' && DIB[k] ? icon(DIB[k]) : LABEL[dev][k] ?? k}</kbd>`;

export class Hud {
  constructor(ui) {
    this.ui = ui; this.G = ui.G; this.t = 0; this.slow = 0;
    this.root = el(`<div id="hud" hidden>
      <div class="h-brujula"><canvas id="h-comp" width="10" height="10" aria-hidden="true"></canvas></div>
      <section class="h-ev panel" aria-label="Prueba en curso"><header><span id="h-disc"></span><h2 id="h-name"></h2></header><div id="h-body"></div></section>
      <section class="h-libre" aria-label="Paseo libre"><p class="h-sitio" id="h-sitio"></p><p class="h-hora"><span id="h-hora"></span><span id="h-tiempo"></span></p><p class="h-est"><span>${icon('star')}<b id="h-est"></b></span><span>Nivel <b id="h-niv"></b></span><i class="h-xp"><i id="h-xp"></i></i></p></section>
      <ol class="h-rank" id="h-rank" aria-label="Clasificación"></ol>
      <div class="h-ruta" id="h-ruta" aria-hidden="true"></div>
      <section class="h-vel" aria-label="Velocidad">
        <p class="h-dep" id="h-dep"></p>
        <p class="h-kmh"><b id="h-v">0</b><span>km/h</span></p>
        <p class="h-alt"><span id="h-alt"></span><span id="h-vz"></span></p>
        <div class="h-bar h-imp" id="h-imp"><i></i><span id="h-impt">Impulso</span></div>
        <div class="h-bar h-fuel" id="h-fuel" hidden><i></i><span>Combustible</span></div>
      </section>
      <div class="h-stab" id="h-stab" aria-hidden="true"><i></i></div>
      <div class="h-carga" id="h-salto" aria-hidden="true"><i></i></div>
      <div class="h-truco" id="h-truco" aria-live="polite"><p class="tk-n" id="tk-n"></p><p class="tk-p" id="tk-p"></p><p class="tk-c" id="tk-c"></p></div>
      <p class="h-cal" id="h-cal" aria-hidden="true"></p>
      <button class="h-usar" id="h-usar" type="button" hidden></button>
      <div class="h-mk" id="h-mk" aria-hidden="true" hidden><svg viewBox="0 0 40 40"><path d="M6 9 20 25 34 9v9L20 34 6 18z"/></svg><b></b></div>${COLOR.map((c, i) => `<div class="h-pin" style="--c:${c}" aria-hidden="true" hidden><i>${i + 1}</i><b></b></div>`).join('')}
      <p class="h-rew" id="h-rew" hidden>${icon('rewind')} Rebobinando</p>
      <div class="h-spy" id="h-spy" aria-hidden="true" hidden><span></span></div>
      <div class="h-tip panel" id="h-tip" role="status" hidden></div>
    </div>`);
    ui.root.append(this.root); const q = (id) => $('#' + id, this.root);
    this.e = { comp: q('h-comp'), ev: $('.h-ev', this.root), libre: $('.h-libre', this.root), disc: q('h-disc'), name: q('h-name'), body: q('h-body'), sitio: q('h-sitio'), hora: q('h-hora'), tiempo: q('h-tiempo'), est: q('h-est'), niv: q('h-niv'), xp: q('h-xp'), rank: q('h-rank'), ruta: q('h-ruta'), dep: q('h-dep'), v: q('h-v'), alt: q('h-alt'), vz: q('h-vz'), imp: q('h-imp'), impt: q('h-impt'), fuel: q('h-fuel'), stab: q('h-stab'), salto: q('h-salto'), truco: q('h-truco'), n: q('tk-n'), p: q('tk-p'), c: q('tk-c'), cal: q('h-cal'), usar: q('h-usar'), mk: q('h-mk'), rew: q('h-rew'), spy: q('h-spy'), tip: q('h-tip') };
    this.cx = this.e.comp.getContext('2d'); this.mkT = $('b', this.e.mk); this.mkS = $('svg', this.e.mk); this.pins = [...this.root.querySelectorAll('.h-pin')];
    this.e.usar.addEventListener('click', () => { if (this.G.input.device !== 'kb') this.G._use(); else this.G._use(); });
    this.kind = null; this.trT = 0; this.calT = 0; this.tip = null; this.dt = 0; this.sinB = 0; this.cw = 0; this.yB = NaN;
    new ResizeObserver(([x]) => { this.cw = x.contentRect.width; this.ch = x.contentRect.height; this.yB = NaN; this._compass(); }).observe(this.e.comp); // preguntar la medida en cada fotograma obliga a maquetar a destiempo
  }
  get dev() { return this.G.input.device; }

  // ----- Panel de la prueba
  event(e) { html(this.e.disc, disc(e.dif, e.sport)); txt(this.e.name, e.name); this.kind = null; html(this.e.rank, ''); html(this.e.ruta, ''); this.e.ruta._n = 0; }
  _goalBar(id) { return `<div class="gb" id="${id}"><i></i>${[0, 1, 2].map((i) => `<span style="left:${((i + 1) / 3) * 100}%">${icon('star')}</span>`).join('')}</div>`; }
  _goal(n, val, goals, low = false) {
    let k = 0; if (low) { for (let i = 0; i < 3; i++) if (val <= goals[i]) k = i + 1; else break; } else { let a = 0; for (let i = 0; i < 3; i++) { const b = goals[i]; if (val >= b) { k = i + 1; a = b; } else { k += clamp((val - a) / (b - a)); break; } } }
    sty(n, '--k', (k / 3).toFixed(4)); const s = n.children; for (let i = 0; i < 3; i++) cls(s[i + 1], 'on', k >= i + 0.999);
  }
  _build(k, h) {
    const B = {
      race: `<p class="big">${h.pos ? '<b id="r-p"></b><i id="r-o"></i>' : ''}<span id="r-t"></span></p><p class="sub"><span id="r-g"></span><span id="r-pen" class="bad"></span><b id="r-d" class="dif"></b></p>`,
      score: `<p class="big"><b id="r-s"></b><i>puntos</i></p>${this._goalBar('r-b')}<p class="sub"><span id="r-l"></span></p>`,
      air: `<p class="big"><b id="r-s"></b><i>mejor</i></p>${this._goalBar('r-b')}<p class="sub"><span id="r-l"></span></p>`,
      prox: `<p class="big"><b id="r-s"></b><i>puntos</i></p>${this._goalBar('r-b')}<p class="sub"><span id="r-l"></span></p>`,
      land: `<p class="big"><b id="r-s"></b><i>hasta la diana</i></p><p class="sub"><span id="r-l"></span></p>`,
      climb: `<p class="big"><b id="r-s"></b><i>ganados</i></p>${this._goalBar('r-b')}<p class="sub"><span id="r-l"></span></p>`,
      alud: `<p class="big"><b id="r-s"></b><i>de ventaja</i></p><div class="av" id="r-av"><i></i><span>${icon('ski')}</span></div><p class="sub"><span id="r-l"></span></p>`,
      smash: `<p class="big"><b id="r-s"></b><i>muñecos</i></p>${this._goalBar('r-b')}<p class="sub"><span id="r-l"></span></p>`,
      speed: `<p class="big"><b id="r-s"></b><i>km/h</i></p>${this._goalBar('r-b')}<p class="sub"><span id="r-l"></span></p>`,
    }[k];
    this.e.body.innerHTML = B; this.r = {}; for (const n of this.e.body.querySelectorAll('[id]')) this.r[n.id.slice(2)] = n; this.kind = k;
  }
  _event(h) {
    if (this.kind !== h.kind) this._build(h.kind, h); const r = this.r;
    switch (h.kind) {
      case 'race': if (r.p) { txt(r.p, h.pos + '.º'); txt(r.o, `de ${h.of}`); } txt(r.t, clock(h.time)); txt(r.g, h.gates ? `Puerta ${h.gate}/${h.gates}` : ''); txt(r.pen, h.pen ? `+${h.pen} s` : ''); txt(r.d, h.dif === null ? '' : `${h.dif > 0 ? '+' : '−'}${Math.abs(h.dif).toFixed(2).replace('.', ',')}`); cls(r.d, 'mal', h.dif > 0); break;
      case 'score': txt(r.s, num(h.score)); this._goal(r.b, h.score, h.goals); txt(r.l, `Quedan ${clock(h.left, false)}`); cls(r.l, 'bad', h.left < 10); break;
      case 'air': txt(r.s, num(h.best)); this._goal(r.b, h.best, h.goals); txt(r.l, `Intento ${h.n} de ${h.tries}`); break;
      case 'prox': txt(r.s, num(h.score)); this._goal(r.b, h.score, h.goals); txt(r.l, h.safe ? 'Puntos asegurados' : h.tip ? 'Abre el parapente' : h.prox < 26 ? `Pared a ${Math.round(h.prox)} m` : 'Acércate a la roca'); cls(r.l, 'bad', h.tip && !h.safe); break;
      case 'land': txt(r.s, dist(h.dist)); txt(r.l, `${Math.max(0, Math.round(h.alt))} m sobre el lago`); break;
      case 'climb': txt(r.s, `${h.alt < 0 ? '−' : '+'}${Math.abs(Math.round(h.alt))} m`); this._goal(r.b, h.top, h.goals); txt(r.l, `Quedan ${clock(h.left, false)}`); break;
      case 'alud': txt(r.s, `${Math.round(h.gap)} m`); cls(r.s, 'bad', h.gap < 16); sty(r.av, '--k', clamp(1 - h.gap / 80).toFixed(3)); txt(r.l, `A salvo en ${dist(Math.max(0, h.left))}`); break;
      case 'smash': txt(r.s, h.hits); this._goal(r.b, h.hits, h.goals); txt(r.l, h.chain > 1 ? `¡Racha de ${h.chain}!` : clock(h.time)); break;
      case 'speed': txt(r.s, Math.round(h.kmh)); this._goal(r.b, h.kmh, h.goals); txt(r.l, `Radar en ${dist(h.left)}`); break;
    }
    // Clasificación y recorrido, a menor ritmo
    if (h.list && (this.slow <= 0 || h.pos !== this.pos0)) { this.pos0 = h.pos;
      const L = h.list, me = L.findIndex((a) => a.me), n = L.length, rows = VP.h < 480 || VP.w < 620 ? 3 : 6, pick = new Set([0]); let a = me; pick.add(a); for (let d = 1; pick.size < Math.min(rows, n); d++) { if (me - d >= 0) pick.add(me - d); if (pick.size < rows && me + d < n) pick.add(me + d); }
      const P = L[me]; html(this.e.rank, [...pick].sort((x, y) => x - y).map((i) => { const b = L[i], g = b.prog - P.prog, t = i === me ? '' : b.done && P.done ? `${b.done > P.done ? '+' : '−'}${dec(Math.abs(b.done - P.done))} s` : b.done ? 'meta' : `${g > 0 ? '+' : '−'}${Math.abs(Math.round(g))} m`; return `<li class="${b.me ? 'yo' : ''}"><b>${i + 1}</b><span>${esc(b.name)}</span><i>${t}</i></li>`; }).join(''));
    }
    if (h.dots) { const R = this.e.ruta; if (R._n !== h.dots.length) { R._n = h.dots.length; R.innerHTML = h.dots.map((d) => `<i class="${d[0] === 2 ? 'fan' : d[0] ? 'yo' : ''}"></i>`).join(''); } h.dots.forEach((d, i) => sty(R.children[i], '--k', clamp(d[1]).toFixed(4))); }
    show(this.e.ruta, !!h.dots); show(this.e.rank, !!h.list);
  }

  // ----- Trucos
  trick(t, d) {
    const E = this.e; if (t === 'trick') { txt(E.n, d.name); html(E.p, `+${num(d.pts)}${d.mult > 1.01 ? ` <i>×${dec(d.mult)}</i>` : ''}${d.note ? ` <em>${esc(d.note)}</em>` : ''}`); txt(E.c, d.n > 1 ? `Combo de ${d.n} · ${num(d.pot)}` : ''); E.truco.className = 'h-truco on'; pulse(E.n, 'pop'); this.trT = 9; } else if (t === 'bank') { if (d.n > 1) { txt(E.n, `Combo de ${d.n}`); txt(E.c, ''); } html(E.p, `<b>+${num(d.pts)}</b>`); E.truco.className = 'h-truco on bank'; this.trT = 1.5; } else { txt(E.c, ''); html(E.p, `<s>${num(d.pts)}</s>`); E.truco.className = 'h-truco on lost'; this.trT = 1.4; }
  }
  quality(q) { const E = this.e.cal; txt(E, ['¡Tortazo!', 'Justito', 'Buena recepción', '¡Clavado!'][q]); E.className = 'h-cal q' + q; pulse(E, 'pop'); this.calT = 1.1; }

  update(dt) {
    const { G, e: E } = this, S = G.state, on = (S === 'free' || S === 'event') && G.save.d.cfg.hud && !G.binoc, r = G.player.r; show(this.root, on || (G.binoc && S === 'free')); cls(this.root, 'bino', G.binoc && !G.run); if (this.root.hidden) return;
    // Lo escrito se repasa unas quince veces por segundo, todo en el mismo fotograma; la flecha, en todos; la brújula, en los que quedan libres.
    const R = G.run, dev = this.dev, intro = R && R.state === 'intro', toca = (this.dt += dt) > 0.048 || S !== this.S0 || R !== this.R0 || intro !== this.I0;
    this._marker(R && !intro ? R.marker() : this.ui.target ? this.ui.targetPos() : null, toca); this._pines(!R && !G.rewOn, toca); this.sinB++; if (!toca) { if (this.sinB > 1) this._compass(); return; } if (this.sinB > 2) this._compass();
    dt = this.dt; this.dt = 0; this.S0 = S; this.R0 = R; this.I0 = intro; this.t += dt; this.slow -= dt;
    cls(this.root, 'quieto', intro || (R && R.state === 'end'));
    show(E.ev, !!R && !intro); show(E.libre, !R); if (!R) { show(E.rank, false); show(E.ruta, false); } else if (!intro) this._event(R.hud());
    // Velocidad y altura
    const fly = r.mode === 'fly'; txt(E.v, Math.round(r.speed * 3.6)); txt(E.alt, `${num(r.p.y)} m`); txt(E.vz, fly ? `${r.v.y >= 0 ? '▲' : '▼'} ${dec(Math.abs(r.v.y))} m/s` : ''); html(E.dep, r.mode === 'silla' ? `${icon('lift')}<span>${G.silla.l.cab ? 'Teleférico' : 'Telesilla'}</span>` : `${icon(r.sport)}<span>${SPORTS[r.sport].name}</span>`);
    sty(E.imp, '--k', G.flow.toFixed(3)); cls(E.imp, 'gas', r.boosting && !fly); cls(E.imp, 'reb', G.draft); txt(E.impt, G.draft ? 'Rebufo' : 'Impulso'); show(E.imp, r.S.kind !== 'fly' && r.sport !== 'foot' && r.mode !== 'silla'); show(E.fuel, r.sport === 'rocket'); if (r.sport === 'rocket') { sty(E.fuel, '--k', clamp(r.fuel).toFixed(3)); cls(E.fuel, 'gas', r.boosting); }
    const st = r.mode === 'ground' ? 1 - clamp(r.stab / 100) : 0; sty(E.stab, '--k', st.toFixed(3)); cls(E.stab, 'on', st > 0.12);
    const ch = r.mode === 'ground' && r.charge > 0.02 ? clamp(r.charge) : 0; sty(E.salto, '--k', ch.toFixed(3)); cls(E.salto, 'on', ch > 0.05); cls(E.salto, 'top', ch > 0.98);
    if (this.trT > 0) { this.trT -= dt; if (this.trT <= 0) E.truco.className = 'h-truco'; } if (this.calT > 0) { this.calT -= dt; if (this.calT <= 0) E.cal.className = 'h-cal'; }
    show(E.rew, G.rewOn);
    // En calma: bajando por libre, los rótulos se apartan a los pocos segundos y vuelven si cambia el sitio, si hay un objetivo o al pararse.
    { const si = E.sitio._t; if (si !== this.siA || r.speed < 4 || this.ui.target || G.binoc || G.rewOn || R) { this.siA = si; this.cal = 0; } else this.cal = (this.cal || 0) + dt; cls(document.documentElement, 'calma', (this.calma = !R && this.cal > 6 && G.save.d.cfg.calma !== false)); cls(document.documentElement, 'mirador', !!G.mirador && G.cam.mira > 0.08); }
    // Acción contextual
    const c = G.ctx, u = c && !(c.soft && dev !== 'touch' && this.seenSoft?.[c.k] > 6); if (c?.soft && u) { (this.seenSoft ||= {})[c.k] = (this.seenSoft[c.k] || 0) + dt; }
    show(E.usar, !!u && !G.binoc); if (u) { html(E.usar, c.k === 'lock' ? `${icon('lock')}<span>${esc(c.text)}</span>` : `${dev === 'touch' ? '' : key('use', dev)}<span>${esc(c.text)}</span>`); cls(E.usar, 'no', c.k === 'lock'); cls(E.usar, 'ev', c.k === 'ev'); E.usar.disabled = c.k === 'lock'; }
    if (G.binoc) { const s = G.spy; show(E.spy, true); txt(E.spy.firstElementChild, s ? `${s[1].name} · ${dist(s[2])}` : dev === 'kb' ? 'Busca sitios nuevos con el ratón · E pone una marca' : 'Busca sitios nuevos'); cls(E.spy, 'on', !!s); } else show(E.spy, false);
    if (this.slow <= 0) {
      this.slow = 0.24; const s = G.save, L = Save.levelOf(s.d.xp); if (!R) {
        let near = null, bd = 520; for (const id in G.spots) { const o = G.spots[id], d = Math.min(Math.hypot(o.px - r.p.x, o.pz - r.p.z), Math.hypot(o.x - r.p.x, o.z - r.p.z)); if (d < bd && !o.balloon) { bd = d; near = o; } } txt(E.sitio, near ? near.name : 'Valle de Valdenieve'); const h = G.light.hour; txt(E.hora, `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`); txt(E.tiempo, WEATHER[G.light.weather] || ''); txt(E.est, s.stars); txt(E.niv, L.n); sty(E.xp, '--k', L.k.toFixed(3));
      }
    }
  }
  /** Flecha hacia el siguiente objetivo; si queda fuera de cuadro se pega al borde. */
  _marker(m, toca) {
    const E = this.e.mk; if (!m || this.G.rewOn) { show(E, false); return; } sty(E, '--c', m.col || '#ffcc00'); const c = this.G.camera, W = VP.w, H = VP.h, p = this.G.player.r.p, d = Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z); v.set(m.x, m.y, m.z).project(c); const behind = v.z > 1; let x = v.x, y = v.y; if (behind) { x = -x; y = -Math.abs(y) - 0.4; }
    const lx = 1 - 74 / W, ly = 1 - 150 / H, out = behind || Math.abs(x) > lx || Math.abs(y) > ly; let a = 0; if (out) { const k = Math.min(lx / Math.max(1e-3, Math.abs(x)), ly / Math.max(1e-3, Math.abs(y))); a = Math.atan2(-y * H, x * W) - Math.PI / 2; x *= k; y *= k; }
    show(E, d > 7); const X = (x * 0.5 + 0.5) * W, Y = (0.5 - y * 0.5) * H; E.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; this.mkS.style.transform = out ? `rotate(${a.toFixed(2)}rad)` : ''; if (toca) txt(this.mkT, m.label ? `${m.label} · ${dist(d)}` : dist(d)); cls(E, 'fin', m.fin);
  }
  /** Las demás marcas, más discretas: solo se ven si caen dentro del cuadro. */
  _pines(on, toca) {
    const G = this.G, L = G.marcas.L, W = VP.w, H = VP.h, p = G.player.r.p; for (let k = 0; k < this.pins.length; k++) {
      const n = this.pins[k], m = on ? L.find((q) => q.k === k) : null; if (!m || G.marcas.id(m) === this.ui.target) { show(n, false); continue; } const y = G.hf.base(m.x, m.z) + 5; v.set(m.x, y, m.z).project(G.camera); const ve = v.z < 1 && Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.84; show(n, ve); if (!ve) continue;
      n.style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - v.y * 0.5) * H).toFixed(1)}px)`; if (toca) txt(n.lastChild, dist(Math.hypot(m.x - p.x, y - p.y, m.z - p.z)));
    }
  }
  /** Brújula con las pruebas y sitios cercanos. */
  _compass() {
    const C = this.e.comp, g = this.cx, k = Math.min(2, devicePixelRatio || 1), w = this.cw, h = this.ch, F = 2.1; if (!w || (this.calma && this.cal > 7.5)) return; // en calma no se ve
    const y = this.G.binoc && this.G.bi ? this.G.bi.yaw : this.G.cam.yaw + this.G.cam.az; if (this.sinB < 15 && Math.abs(wrapPi(y - this.yB)) * w < F * 0.35) return; this.yB = y; this.sinB = 0;
    if (C.width !== Math.round(w * k)) { C.width = Math.round(w * k); C.height = Math.round(h * k); } g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    // El rumbo crece hacia la izquierda: norte es −z.
    const X = (a) => w / 2 - (wrapPi(a - y) / F) * w, fade = (x) => clamp(Math.min(x, w - x) / (w * 0.16));
    g.lineWidth = 2; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, x = X(a); if (x < 2 || x > w - 2 || i % 3 === 0) continue; g.globalAlpha = 0.7 * fade(x); g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(x, 6); g.lineTo(x, 12); g.stroke(); }
    for (let q = 0; q < 2; q++) { g.font = `italic 800 ${q ? 14 : 19}px "Barlow Condensed", sans-serif`; for (let i = q; i < 8; i += 2) { const x = X(Math.PI + i * Math.PI / 4); if (x < 4 || x > w - 4) continue; g.globalAlpha = fade(x); g.fillStyle = i ? '#fff' : '#ffcc00'; g.fillText(CARD[i], x, 10); } }
    const p = this.G.player.r.p, dot = (x, z, col, s, tri) => { const q = X(Math.atan2(x - p.x, z - p.z)); if (q < 4 || q > w - 4) return; g.globalAlpha = fade(q); g.fillStyle = col; g.beginPath(); if (tri) { g.moveTo(q - 6, 21); g.lineTo(q + 6, 21); g.lineTo(q, 29); } else g.arc(q, 25, s, 0, 7); g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#0d1420'; g.stroke(); };
    if (!this.G.run) { for (const e of EVENTS) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < 1500 && d > 20 && this.G.unlocked(e)) dot(e.x, e.z, { verde: '#1f9d4d', azul: '#1c6fd0', roja: '#d8232a', negra: '#14171c' }[e.dif], 4.5); } for (const b of this.G.amb.bells) if (b.on && Math.hypot(b.x - p.x, b.z - p.z) < 240) dot(b.x, b.z, '#ffcc00', 3.4); }
    const m = this.G.run ? this.G.run.marker() : this.ui.target ? this.ui.targetPos() : null; if (!this.G.run) for (const q of this.G.marcas.L) if (this.G.marcas.id(q) !== this.ui.target) dot(q.x, q.z, COLOR[q.k], 5, true); if (m) dot(m.x, m.z, m.col || '#ffcc00', 5, true); g.globalAlpha = 1;
  }
}
