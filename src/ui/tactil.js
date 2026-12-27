// Controles táctiles: palanca flotante a la izquierda, botones a la derecha y barra de acciones arriba.
import { clamp } from '../core/util.js';
import { SPORTS } from '../game/sports.js';
import { el, $, $$, html, cls, show, sty, txt } from './dom.js';
import { icon } from './icons.js';
import { dedoX, dedoY } from '../core/pantalla.js';

/** Aro alrededor de un botón: la parte encendida (--k) dice cuánto hay cargado. */
const ARO = '<svg class="aro" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle class="v" cx="50" cy="50" r="45" pathLength="100"/></svg>';

export class Tactil {
  constructor(ui) {
    this.ui = ui; const G = (this.G = ui.G), I = (this.I = G.input);
    this.root = el(`<div id="tactil" hidden>
      <div class="t-izq" id="t-izq"><div class="t-pal" id="t-pal"><i></i><svg viewBox="0 0 140 140" aria-hidden="true"><circle class="b" cx="70" cy="70" r="66"/><path class="f" d="M66 14.500 70 10.500 74 14.500M66 125.500 70 129.500 74 125.500M14.500 66 10.500 70 14.500 74M125.500 66 129.500 70 125.500 74"/><path class="d" d="M34.100 14.600A66 66 0 0 1 105.900 14.600"/></svg></div></div><div class="t-der" id="t-der"></div>
      <div class="t-bot"><button type="button" class="tb salto" data-p="jump">${ARO}${icon('salto')}<span>Salto</span></button><button type="button" class="tb gas" data-p="boost">${ARO}${icon('bolt')}<span id="t-gas">Impulso</span></button>
      <div class="t-gr" id="t-gr">${[1, 2, 3, 4].map((i) => `<button type="button" class="tb g g${i}" data-p="g${i}"><span></span></button>`).join('')}</div></div>
      <div class="t-sup"><button type="button" class="tb s" data-a="pause" aria-label="Pausa">${icon('pause')}</button><button type="button" class="tb s" data-a="map" aria-label="Vista de Montaña" id="t-map">${icon('map')}</button><button type="button" class="tb s" data-a="wheel" aria-label="Cambiar de deporte" id="t-dep">${icon('ski')}</button><button type="button" class="tb s" data-a="camera" aria-label="Cambiar de cámara">${icon('camera')}</button><button type="button" class="tb s" data-p="rewind" aria-label="Rebobinar: mantén pulsado">${icon('rewind')}</button></div>
    </div>`);
    ui.root.append(this.root); const q = (i) => $('#' + i, this.root); this.pal = q('t-pal'); this.gr = q('t-gr'); this.dep = q('t-dep'); this.gasT = q('t-gas'); this.gas = $('.gas', this.root); this.salto = $('.salto', this.root); this.map = q('t-map');
    // Palanca: nace donde se apoya el dedo.
    const L = q('t-izq'); let id = null, x0 = 0, y0 = 0; const R = 58, k = this.pal.firstElementChild, arc = $('.d', this.pal);
    const move = (e) => { let dx = dedoX(e) - x0, dy = dedoY(e) - y0; const d = Math.hypot(dx, dy); if (d > R * 1.25) { const m = (d - R * 1.25) / d; x0 += dx * m; y0 += dy * m; this.pal.style.left = x0 + 'px'; this.pal.style.top = y0 + 'px'; dx = dedoX(e) - x0; dy = dedoY(e) - y0; } const c = (v) => { const a = Math.abs(v / R); return a < 0.12 ? 0 : Math.sign(v) * Math.min(1, (a - 0.12) / 0.8); }; I.stick(c(dx), c(-dy)); const h = Math.hypot(dx, dy), m = Math.min(1, h / R), z = h > 0.5 ? (44 * m) / h : 0; k.style.transform = `translate(${(dx * z).toFixed(1)}px,${(dy * z).toFixed(1)}px)`; arc.style.transform = `rotate(${Math.atan2(dx, -dy).toFixed(3)}rad)`; arc.style.opacity = m < 0.12 ? 0 : m.toFixed(2); };
    const salta = () => { if (this.intro) { I._dev('touch'); I.edge.add('jump'); } return this.intro; }; // en la presentación, un toque en cualquier sitio da la salida
    L.addEventListener('pointerdown', (e) => { if (salta() || (id !== null && !e.isPrimary)) return; id = e.pointerId; try { L.setPointerCapture(id); } catch { /* sin captura */ } x0 = dedoX(e); y0 = dedoY(e); this.pal.style.left = x0 + 'px'; this.pal.style.top = y0 + 'px'; this.pal.classList.add('on'); move(e); }); L.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const drop = () => { id = null; I.stick(0, 0); k.style.transform = ''; arc.style.opacity = 0; this.pal.classList.remove('on'); this.pal.style.left = this.pal.style.top = ''; }, end = (e) => { if (e.pointerId === id) drop(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) L.addEventListener(t, end);
    // Mitad derecha: mover la cámara.
    const D = q('t-der'); let cid = null, cx = 0, cy = 0; D.addEventListener('pointerdown', (e) => { if (salta() || (cid !== null && !e.isPrimary)) return; cid = e.pointerId; cx = dedoX(e); cy = dedoY(e); try { D.setPointerCapture(cid); } catch { /* sin captura */ } }); D.addEventListener('pointermove', (e) => { if (e.pointerId !== cid) return; I.drag(dedoX(e) - cx, dedoY(e) - cy); cx = dedoX(e); cy = dedoY(e); }); const ce = (e) => { if (e.pointerId === cid) cid = null; }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) D.addEventListener(t, ce);
    // Al esconderse los mandos (pausa, meta) se suelta todo: si el navegador no avisa del dedo levantado, la palanca no se queda muerta.
    this.drop = () => { drop(); cid = null; for (const b of $$('.ap', this.root)) b.classList.remove('ap'); I.touch.clear(); };
    for (const b of $$('[data-p]', this.root)) { const a = b.dataset.p, on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* sin captura */ } b.classList.add('ap'); I._dev('touch'); I.buzz(0.25, 100); I.press(a); }, off = () => { b.classList.remove('ap'); I.release(a); }; b.addEventListener('pointerdown', on); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
    for (const b of $$('[data-a]', this.root)) b.addEventListener('click', () => { const a = b.dataset.a; I._dev('touch'); if (a === 'wheel') ui.wheel(true, true); else { I.edge.add(a); G.pend = a; } });
  }
  update() {
    const G = this.G, S = G.state, r = G.player.r, on = G.input.device === 'touch' && (S === 'free' || S === 'event') && !(G.run && (G.run.state === 'end')); show(this.root, on); if (!on) { if (this.was) { this.was = false; this.drop(); } return; } this.was = true;
    this.intro = G.run?.state === 'intro'; cls(this.root, 'intro', this.intro);
    const air = r.mode === 'air' && r.S.grabs, fly = r.mode === 'fly'; cls(this.gr, 'on', air); cls(this.root, 'aire', air); if (air && this.g !== r.sport) { this.g = r.sport; $$('span', this.gr).forEach((s, i) => txt(s, r.S.grabs[i])); }
    if (this.dS !== r.sport) { this.dS = r.sport; html(this.dep, icon(r.sport)); } show(this.dep, !G.run && r.mode !== 'silla'); show(this.map, !G.run); cls(this.gas, 'off', r.sport === 'foot' || r.mode === 'silla' || (fly && r.sport !== 'rocket')); cls(this.salto, 'off', r.mode === 'silla' && !!G.silla.l.cab); txt(this.gasT, fly ? 'Gas' : G.draft ? 'Rebufo' : 'Impulso'); cls(this.gas, 'reb', !fly && !!G.draft); sty(this.gas, '--k', clamp(r.sport === 'rocket' ? r.fuel : r.sport === 'foot' ? 0 : G.flow).toFixed(2)); { const c = r.mode === 'ground' && r.charge > 0.02 ? clamp(r.charge) : 0; sty(this.salto, '--k', c.toFixed(2)); cls(this.salto, 'top', c > 0.98); } void SPORTS;
  }
}
