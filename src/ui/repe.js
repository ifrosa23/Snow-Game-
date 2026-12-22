// Barra de la repetición: línea de tiempo, cámara lenta y elección de plano.
import { el, $, $$, txt, cls, esc, num, clock, pulse } from './dom.js';
import { icon } from './icons.js';
import { PLANOS } from '../game/repeticion.js';

const VEL = [1, 0.5, 0.25], VT = ['×1', '×½', '×¼'];

export class Repe {
  constructor(ui, orbit) {
    const G = (this.G = ui.G), n = (this.n = el(`<section class="pant re-p" id="repe" aria-label="Repetición" hidden><p class="rp-t"><i></i><b>Repetición</b><span id="rp-e"></span></p><p class="rp-k" id="rp-k" aria-hidden="true"></p>
      <div class="rp panel" id="rp"><div class="rp-l"><button type="button" class="bt" id="rp-j" aria-label="Pausa"></button><input type="range" id="rp-r" min="0" max="1" step="0.001" value="0" aria-label="Momento de la repetición"><output id="rp-c"></output><button type="button" class="bt" id="rp-v" aria-label="Velocidad"></button><button type="button" class="bt" id="rp-x">${icon('back')} Volver</button></div>
      <div class="chips rp-p" role="group" aria-label="Cámara">${PLANOS.map(([k, t]) => `<button type="button" class="chip" data-p="${k}">${t}</button>`).join('')}</div></div></section>`)); ui.root.append(n);
    const q = (i) => $('#rp-' + i, n); this.e = { j: q('j'), r: q('r'), c: q('c'), v: q('v'), k: q('k'), e: q('e') };
    q('j').addEventListener('click', () => { G.rep.toggle(); this.pinta(); }); q('x').addEventListener('click', () => G.closeReplay()); q('v').addEventListener('click', () => this.lenta());
    this.e.r.addEventListener('input', () => { const R = G.rep; R.play = false; R.seek(R.T0 + +this.e.r.value * (R.T1 - R.T0)); this.pinta(); });
    n.addEventListener('click', (e) => { const p = e.target.closest('[data-p]')?.dataset.p; if (p) { G.rep.setPlano(p); G.audio.tick(); this.pinta(); } }); orbit(n, () => { if (this.visto) this.t = 99; }); for (const k of ['pointermove', 'pointerdown', 'keydown']) addEventListener(k, () => { this.visto = !this.fuera; this.despierta(); }, { capture: true, passive: true });
  }
  /** La barra se esconde sola mientras se mira y vuelve al mover el ratón, tocar o pausar. */
  despierta() { this.t = 0; }
  lenta() { const R = this.G.rep; R.vel = VEL[(VEL.indexOf(R.vel) + 1) % 3]; this.G.audio.tick(); this.pinta(); }
  otra() { const R = this.G.rep, i = PLANOS.findIndex((p) => p[0] === R.plano); R.setPlano(PLANOS[(i + 1) % PLANOS.length][0]); this.pinta(); }
  entra() { const G = this.G; this.despierta(); this.fuera = false; txt(this.e.e, G.run ? G.ev.name : 'Tu última bajada'); this.e.k.className = 'rp-k'; this.pinta(); }
  pinta() { const R = this.G.rep, s = R.fin ? 'restart' : R.play ? 'pause' : 'play'; if (this.ic !== s) { this.ic = s; this.e.j.innerHTML = icon(s); this.e.j.setAttribute('aria-label', { restart: 'Verla otra vez', pause: 'Pausa', play: 'Seguir' }[s]); } txt(this.e.v, VT[VEL.indexOf(R.vel)]); for (const b of $$('[data-p]', this.n)) b.setAttribute('aria-pressed', b.dataset.p === R.plano); }
  /** Rótulo con el truco que se acaba de ver. */
  truco(o) { const k = this.e.k; k.innerHTML = `<b>${esc(o.name)}</b> ${num(o.pts)}`; pulse(k, 'on'); }
  update(dt) { const R = this.G.rep; if (!R.on) return; this.t += dt; this.fuera = R.play && this.t > 3.2 && !this.n.contains(document.activeElement?.closest?.('.rp')); cls(this.n, 'solo', this.fuera); if (document.activeElement !== this.e.r || R.play) this.e.r.value = R.k; txt(this.e.c, `${clock(R.now - R.T0, false)} / ${clock(R.T1 - R.T0, false)}`); if (R.fin !== this.f || R.play !== this.p) { this.f = R.fin; this.p = R.play; this.pinta(); } }
}
