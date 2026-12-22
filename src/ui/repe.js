// Barra de la repetición: línea de tiempo, cámara lenta y elección de plano.
import { el, $, $$, txt, html, cls, esc, num, clock, pulse } from './dom.js';
import { icon } from './icons.js';
import { LABEL } from '../game/input.js';
import { PLANOS } from '../game/repeticion.js';

const VEL = [1, 0.5, 0.25], VT = ['×1', '×½', '×¼'];

export class Repe {
  constructor(ui, orbit) {
    const G = (this.G = ui.G), n = (this.n = el(`<section class="pant re-p" id="repe" aria-label="Repetición" hidden><p class="rp-t"><i></i><b>Repetición</b><span id="rp-e"></span></p><p class="rp-a" id="rp-a"></p><p class="rp-k" id="rp-k" aria-hidden="true"></p>
      <div class="rp panel" id="rp"><div class="rp-l"><button type="button" class="bt" id="rp-j" aria-label="Pausa"></button><input type="range" id="rp-r" min="0" max="1" step="0.001" value="0" aria-label="Momento de la repetición"><output id="rp-c"></output><button type="button" class="bt" id="rp-v" aria-label="Velocidad"></button><button type="button" class="bt" id="rp-x">${icon('back')} Volver</button></div>
      <div class="chips rp-p" role="group" aria-label="Cámara">${PLANOS.map(([k, t]) => `<button type="button" class="chip" data-p="${k}">${t}</button>`).join('')}</div></div></section>`)); ui.root.append(n);
    const q = (i) => $('#rp-' + i, n); this.e = { j: q('j'), r: q('r'), c: q('c'), v: q('v'), k: q('k'), e: q('e'), a: q('a'), p: $('.rp-p', n) };
    q('j').addEventListener('click', () => { G.rep.toggle(); this.pinta(); }); q('x').addEventListener('click', () => G.closeReplay()); q('v').addEventListener('click', () => this.lenta());
    // Línea de tiempo: con el dedo o el ratón se arrastra y al soltar sigue; con las flechas salta de segundo en segundo.
    const r = this.e.r, suelta = () => { if (!G.rep.arr) return; G.rep.suelta(); this.pinta(); }; r.addEventListener('input', () => { const R = G.rep; R.tira(R.T0 + +r.value * (R.T1 - R.T0)); this.pinta(); }); r.addEventListener('change', suelta); r.addEventListener('blur', suelta);
    r.addEventListener('keydown', (e) => { const s = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key]; if (!s) return; e.preventDefault(); e.stopPropagation(); this.despierta(); G.rep.seek(G.rep.now + s); });
    for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { suelta(); if (document.activeElement === r) setTimeout(() => r.blur(), 0); });
    // Lo que se pulsa con el dedo o el ratón no se queda con el foco: si no, Espacio repetiría ese botón y la barra no se escondería nunca.
    n.addEventListener('click', (e) => { const p = e.target.closest('[data-p]')?.dataset.p; if (p) { G.rep.setPlano(p); G.audio.tick(); this.pinta(); } if (e.detail) document.activeElement?.blur?.(); });
    // Un toque enseña la barra o la esconde; arrastrar con el dedo para mirar alrededor la deja como está.
    orbit(n, () => { this.t = this.visto ? 99 : 0; }); addEventListener('pointerdown', (e) => { this.visto = !this.fuera; if (e.pointerType !== 'touch' || this.visto) this.despierta(); }, { capture: true, passive: true }); addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' || !this.fuera) this.despierta(); }, { capture: true, passive: true }); addEventListener('keydown', () => this.despierta(), { capture: true, passive: true });
  }
  /** La barra se esconde sola mientras se mira y vuelve al mover el ratón, tocar o pausar. */
  despierta() { this.t = 0; }
  lenta() { const R = this.G.rep; R.vel = VEL[(VEL.indexOf(R.vel) + 1) % 3]; this.G.audio.tick(); this.pinta(); }
  otra(d = 1) { const R = this.G.rep, n = PLANOS.length, i = PLANOS.findIndex((p) => p[0] === R.plano); R.setPlano(PLANOS[(i + d + n) % n][0]); this.pinta(); }
  entra() { const G = this.G; this.despierta(); this.fuera = false; txt(this.e.e, G.run ? G.ev.name : 'Tu última bajada'); this.e.k.className = 'rp-k'; this.pinta(); }
  pinta() { const R = this.G.rep, s = R.fin ? 'restart' : R.play ? 'pause' : 'play'; if (this.ic !== s) { this.ic = s; this.e.j.innerHTML = icon(s); this.e.j.setAttribute('aria-label', { restart: 'Verla otra vez', pause: 'Pausa', play: 'Seguir' }[s]); } txt(this.e.v, VT[VEL.indexOf(R.vel)]); if (this.pl === R.plano) return; this.pl = R.plano; const P = this.e.p; for (const b of $$('[data-p]', P)) { const on = b.dataset.p === R.plano; b.setAttribute('aria-pressed', on); if (on) P.scrollLeft = b.offsetLeft - (P.clientWidth - b.offsetWidth) / 2; } }
  /** Rótulo con el truco que se acaba de ver. */
  truco(o) { const k = this.e.k; k.innerHTML = `<b>${esc(o.name)}</b> ${num(o.pts)}`; pulse(k, 'on'); }
  update(dt) {
    const R = this.G.rep, I = this.G.input; if (!R.on) return; if (I.edge.size) this.despierta(); this.t += dt; this.fuera = R.play && this.t > 3.2 && !$('.rp :focus-visible', this.n); cls(this.n, 'solo', this.fuera); if (!R.arr) this.e.r.value = R.k;
    const t = `${clock(R.now - R.T0, false)} / ${clock(R.T1 - R.T0, false)}`; if (t !== this.ct) { this.ct = t; txt(this.e.c, t); this.e.r.setAttribute('aria-valuetext', t.replace('/', 'de')); }
    if (this.dev !== I.device) { this.dev = I.device; const L = LABEL[I.device], T = I.device === 'kb' ? [['Espacio', 'Pausa'], ['←→', '3 s'], [L.camera, 'Cámara'], [L.boost, 'Velocidad'], [L.pause, 'Volver']] : [[L.jump, 'Pausa'], [L.rewind + L.shout, '3 s'], ['LB RB', 'Cámara'], ['Y', 'Velocidad'], ['B', 'Volver']]; html(this.e.a, I.device === 'touch' ? '' : T.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('')); }
    if (R.fin !== this.f || R.play !== this.p) { this.f = R.fin; this.p = R.play; this.pinta(); }
  }
}
