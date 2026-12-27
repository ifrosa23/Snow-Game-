// Entrada unificada: teclado, ratón, mando y pantalla táctil acaban en las mismas acciones.
import { clamp, damp } from '../core/util.js';
import { dedoX, dedoY } from '../core/pantalla.js';

const KEYS = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  Space: 'jump', ShiftLeft: 'boost', ShiftRight: 'boost', KeyJ: 'g1', KeyK: 'g2', KeyL: 'g3', KeyI: 'g4', KeyR: 'rewind', KeyT: 'restart', Backspace: 'restart',
  KeyM: 'map', KeyQ: 'wheel', Tab: 'wheel', KeyV: 'camera', KeyC: 'back', KeyE: 'use', Enter: 'use', NumpadEnter: 'use', KeyB: 'binoc', KeyH: 'shout', Escape: 'pause', KeyP: 'pause', KeyF: 'photo', KeyN: 'music',
  Digit1: 's0', Digit2: 's1', Digit3: 's2', Digit4: 's3', Digit5: 's4', Digit6: 's5', Digit7: 's6', Digit8: 's7', Digit9: 's8', Digit0: 's9',
};
const PAD = { 0: 'jump', 1: 'g2', 2: 'g1', 3: 'g3', 4: 'wheel', 5: 'g4', 8: 'map', 9: 'pause', 10: 'back', 11: 'camera', 12: 'use', 13: 'restart', 14: 'rewind', 15: 'shout' };
const dz = (v) => { const a = Math.abs(v); return a < 0.16 ? 0 : Math.sign(v) * Math.min(1, (a - 0.16) / 0.8); };

export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.pad = new Set(); this.touch = new Set(); this.edge = new Set(); this.up = new Set(); this.eaten = new Set(); this.tabs = false;
    this.steer = 0; this.fwd = 0; this.sx = 0; this.sy = 0; this.camX = 0; this.camY = 0; this.zoom = 0; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb'; this.onDevice = null;
    this.tx = 0; this.ty = 0; this.padX = 0; this.padY = 0; this.rt = 0; this.lt = 0; this.enabled = true; this.vib = true; this.ptr = null; this.nav = null; this.navT = 0;
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = KEYS[e.code]; if (!a) return;
      const el = document.activeElement, typing = el && (el.tagName === 'INPUT' && el.type !== 'range' || el.tagName === 'TEXTAREA');
      if (typing) return;
      this._dev('kb');
      // En los menús, Intro y espacio pulsan el botón enfocado y Tab recorre los botones.
      if (this.nav && (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space')) { if (e.code !== 'Tab') this.nav.key?.(e); return; }
      // En el mapa y la foto, Tab recorre los mandos y el que está enfocado se queda con sus teclas.
      const mine = this.tabs && el && el.matches('button, input, select, [href]'), arrow = e.code.startsWith('Arrow');
      if (this.tabs && (e.code === 'Tab' || (mine && (e.code.endsWith('Enter') || e.code === 'Space' || (arrow && el.tagName !== 'BUTTON'))))) return;
      if (e.code === 'Tab' || e.code === 'Space' || arrow || e.code === 'Backspace') e.preventDefault();
      if (e.repeat) return;
      if (this.nav && this.nav.move && ['left', 'right', 'up', 'down'].includes(a)) { this.nav.move(a); return; }
      this.keys.add(a); this.edge.add(a);
    });
    addEventListener('keyup', (e) => { const a = KEYS[e.code]; if (a && this.keys.delete(a)) this.up.add(a); });
    const clear = () => { this.keys.clear(); this.touch.clear(); this.tx = this.ty = 0; this.ptr = null; };
    addEventListener('blur', clear); document.addEventListener('visibilitychange', () => document.hidden && clear());
    // Ratón: arrastrar gira la cámara, la rueda acerca.
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; this.ptr = [e.pointerId, dedoX(e), dedoY(e)]; try { canvas.setPointerCapture(e.pointerId); } catch { /* sin captura */ } });
    canvas.addEventListener('pointermove', (e) => { if (!this.ptr || this.ptr[0] !== e.pointerId) return; this.camX -= (dedoX(e) - this.ptr[1]) * 0.0048; this.camY += (dedoY(e) - this.ptr[2]) * 0.0038; this.ptr[1] = dedoX(e); this.ptr[2] = dedoY(e); });
    const end = (e) => { if (this.ptr && this.ptr[0] === e.pointerId) this.ptr = null; };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom += Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 60); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  _dev(d) { if (this.device !== d) { this.device = d; this.onDevice?.(d); } }

  // ----- Pantalla táctil (la interfaz llama aquí)
  press(a) { this._dev('touch'); if (!this.touch.has(a)) { this.touch.add(a); this.edge.add(a); } }
  release(a) { if (this.touch.delete(a)) this.up.add(a); }
  stick(x, y) { if (x || y) this._dev('touch'); this.tx = clamp(x, -1, 1); this.ty = clamp(y, -1, 1); }
  drag(dx, dy) { this.camX -= dx * 0.006; this.camY += dy * 0.005; }

  /** Un mismo toque no vale dos veces: lo que ha servido para cambiar de pantalla no cuenta en la siguiente hasta soltarlo. */
  spend() { for (const a of ['jump', 'use', 'g2', 'pause', 'map', 'photo']) { this.edge.delete(a); this.keys.delete(a); this.touch.delete(a); if (this.pad.delete(a)) this.eaten.add(a); } }

  down(a) { return this.keys.has(a) || this.pad.has(a) || this.touch.has(a); }
  hit(a) { return this.edge.has(a); }
  released(a) { return this.up.has(a); }

  poll(dt, air = false) {
    // Mando
    let P = null; try { P = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected && g.mapping === 'standard') || null; } catch { /* la página no deja usar mandos */ }
    if (this.gp && !P) { this.padX = this.padY = this.rt = this.lt = 0; if (this.device === 'pad') { this._dev(matchMedia('(pointer: coarse)').matches ? 'touch' : 'kb'); this.onLost?.(); } } // mando desconectado: se vuelve al otro control y el juego espera
    this.gp = P;
    if (P) {
      const now = new Set();
      P.buttons.forEach((b, i) => { if (b.pressed && PAD[i]) now.add(PAD[i]); });
      for (const a of this.eaten) if (now.has(a)) now.delete(a); else this.eaten.delete(a);
      // En los menús la cruceta solo mueve el foco: abajo no puede valer además por «empezar de nuevo».
      for (const a of now) if (!this.pad.has(a)) { if (!this.nav || a === 'jump' || a === 'g2' || a === 'pause') this.edge.add(a); this._dev('pad'); }
      for (const a of this.pad) if (!now.has(a)) this.up.add(a);
      this.pad = now; this.padX = dz(P.axes[0]); this.padY = dz(P.axes[1]); this.rt = P.buttons[7]?.value || 0; this.lt = P.buttons[6]?.value || 0;
      const cx = dz(P.axes[2] || 0), cy = dz(P.axes[3] || 0); if (this.padX || this.padY || this.rt > 0.2 || cx || cy) this._dev('pad');
      this.camX -= cx * Math.abs(cx) * 3.1 * dt; this.camY += cy * Math.abs(cy) * 2.2 * dt;
      if (this.nav) {
        // Navegación por los menús con cruceta o palanca.
        this.navT -= dt; const d = P.buttons[14]?.pressed || this.padX < -0.6 ? 'left' : P.buttons[15]?.pressed || this.padX > 0.6 ? 'right' : P.buttons[12]?.pressed || this.padY < -0.6 ? 'up' : P.buttons[13]?.pressed || this.padY > 0.6 ? 'down' : null;
        if (!d) this.navT = 0; else if (this.navT <= 0) { this.navT = 0.22; this.nav.move?.(d); }
        if (this.edge.has('jump')) this.nav.ok?.(); if (this.edge.has('g2')) this.nav.back?.();
      }
    } else if (this.pad.size || this.eaten.size) { this.pad.clear(); this.eaten.clear(); }
    // Ejes: el teclado entra con rampa para poder dosificar el canto.
    const kx = (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0), ky = (this.keys.has('up') ? 1 : 0) - (this.keys.has('down') ? 1 : 0);
    const ramp = air ? 60 : kx && Math.sign(kx) === Math.sign(this.sx || kx) ? 7.5 : 14;
    this.sx = kx ? damp(this.sx, kx, ramp, dt) : damp(this.sx, 0, 16, dt); if (Math.abs(this.sx) < 0.02) this.sx = 0;
    this.steer = clamp(this.sx + (P ? this.padX : 0) + this.tx, -1, 1);
    this.fwd = clamp(ky + (P ? -this.padY + this.rt - this.lt : 0) + this.ty, -1, 1);
    // Vector sin suavizar para moverse a pie respecto a la cámara
    this.vx = clamp(kx + (P ? this.padX : 0) + this.tx, -1, 1); this.vy = clamp(ky + (P ? -this.padY : 0) + this.ty, -1, 1);
    this.quieto = this.keys.size || this.pad.size || this.touch.size || this.vx || this.vy || this.steer ? 0 : (this.quieto || 0) + dt; // segundos sin mandar nada (girar la cámara no cuenta)
    this.grab = this.down('g1') ? 1 : this.down('g2') ? 2 : this.down('g3') ? 3 : this.down('g4') ? 4 : 0;
  }
  /** Fin del fotograma: olvida las pulsaciones puntuales. */
  end() { this.edge.clear(); this.up.clear(); this.camX = 0; this.camY = 0; this.zoom = 0; }
  buzz(k, ms = 120) {
    if (!this.vib) return;
    try {
      if (this.device === 'pad' && this.gp?.vibrationActuator) this.gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(k), weakMagnitude: clamp(k * 0.7) }).catch(() => {});
      else if (this.device === 'touch' && navigator.vibrate) navigator.vibrate(Math.min(60, ms * k * 0.4));
    } catch { /* sin vibración */ }
  }
}
/** Texto de la tecla o botón según el dispositivo en uso. */
export const LABEL = {
  kb: { jump: 'Espacio', boost: 'Mayús', g: 'J K L I', rewind: 'R', restart: 'T', map: 'M', wheel: 'Q', camera: 'V', back: 'C', use: 'E', binoc: 'B', shout: 'H', pause: 'Esc', photo: 'F', steer: 'A D', fwd: 'W', brake: 'S', move: 'W A S D', cam: 'Ratón' },
  pad: { jump: 'A', boost: 'RT', g: 'X B Y RB', rewind: '◄', restart: '▼', map: 'Select', wheel: 'LB', camera: 'R3', back: 'L3', use: '▲', binoc: '—', shout: '►', pause: 'Start', photo: '—', steer: 'Palanca', fwd: 'RT', brake: 'LT', move: 'Palanca', cam: 'Palanca der.' },
  touch: { jump: 'Salto', boost: 'Impulso', g: 'Botones de agarre', rewind: '⟲', restart: 'En la pausa', map: 'Mapa', wheel: 'Deporte', camera: 'Cámara', back: '—', use: 'Botón de abajo', binoc: '—', shout: '—', pause: 'II', photo: 'En la pausa', steer: 'Palanca', fwd: 'Palanca arriba', brake: 'Palanca abajo', move: 'Palanca', cam: 'Arrastrar' },
};
