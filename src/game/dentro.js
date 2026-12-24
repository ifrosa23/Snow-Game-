// Lo que hace sentirse dentro: la nieve que llega al cristal, la respiración, lo que pasa zumbando al lado y el traqueteo de las tablas.
import { clamp, damp, smooth } from '../core/util.js';

export class Dentro {
  constructor(G) { this.G = G; this.esf = 0.15; this.f = 0; this.fuera = false; this.gaf = 0; this.cabe = 0; G.cam.golpe = (k) => this.golpe(k); }

  /** Aterrizaje, caída o choque: una parte de la nieve que levanta acaba en el cristal. */
  golpe(k) { const G = this.G, r = G.player.r; if (k < 0.14 || !(r.S.kind === 'snow' || r.mode === 'crash') || !this.vale()) return; G.post.lente.salpica(Math.round(1 + k * (r.mode === 'crash' ? 11 : 6)), 0.8 + 0.5 * k, 0, r.mode === 'crash' ? 0.8 : 0.25); }
  vale() { const S = this.G.state; return S === 'free' || S === 'event' || S === 'results' || S === 'pause'; }

  update(dt, live) {
    const G = this.G, r = G.player.r, s = G.player.slot, L = G.post.lente, A = G.audio, f = r.sf || {}, w = G.light.w; L.on = G.save.d.cfg.lente === false ? 0 : 1; if (!this.vale() || !G.cam.ready) { L.limpia(); if (!this.vale()) L.k.value.set(0, 0, 0, 0); } if (dt <= 0 || !this.vale()) return;
    const sp = live ? r.speed : 0, g = r.mode === 'ground', nieve = r.S.kind === 'snow', fp = !!s.fp && r.mode !== 'silla' && !G.binoc, lean = r.lean || 0, al = Math.abs(lean), pow = f.pow || 0;
    // Nieve que llega: la del propio canto, la polvo que se rompe contra el pecho y la que echa quien va delante.
    const canto = g && nieve ? smooth(0.35, 0.95, al) * smooth(7, 22, sp) : 0, hondo = g && nieve ? pow * smooth(6, 20, sp) : 0; let pol = fp ? canto * 0.35 + hondo * 1.5 : canto * (0.5 + 0.9 * pow) + hondo * 0.35;
    const X = sp > 1 ? r.v.x / sp : 0, Z = sp > 1 ? r.v.z / sp : 1, h = s.av.p[3];
    for (const b of G.bots) {
      const q = b.r, x = q.p.x - r.p.x, z = q.p.z - r.p.z, a = x * X + z * Z, l = z * X - x * Z; if (b._a !== undefined && sp > 7 && a * b._a < 0 && Math.abs(l) < 4 && Math.abs(q.p.y - r.p.y) < 3) { const v = Math.abs(a - b._a) / dt; if (v > 3 && v < 80) A.pasa(clamp((1 - Math.abs(l) / 4) * v / 22), Math.sign(l) * 0.8); } b._a = a;
      const d = Math.hypot(x, z); if (d < 10.5 && d > 1 && a > d * 0.75 && q.mode === 'ground' && q.speed > 7 && q.S.kind === 'snow') pol += smooth(0.3, 0.9, Math.abs(q.lean || 0) + (q.sf?.pow || 0) * 0.5) * (1 - d / 10.5) * 1.6;
    }
    pol += G.frost * 7;
    // Troncos, postes y balizas que quedan atrás rozando
    if (sp > 8 && r.mode !== 'crash') { const T = G.trees, cx = Math.floor(h.x / 16), cz = Math.floor(h.z / 16); let k = 0, pan = 0; for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) { const c = T.g.get(i * 65536 + j); if (c) for (const t of c) { const x = t.x - h.x, z = t.z - h.z, a = x * X + z * Z; if (a > 0 || a < -sp * dt * 1.05 || t.kind === 1 || h.y > t.y + t.h) continue; const l = z * X - x * Z, q = 1 - Math.abs(l) / 4.8; if (q > k) { k = q; pan = Math.sign(l) * 0.85; } } } if (k > 0.05) A.pasa(k * smooth(8, 27, sp), pan); }
    const ba = Math.abs(r.bache || 0); if (g && nieve && ba > 1.3 && sp > 8) A.traca(clamp((ba - 1.3) / 8) * (0.45 + 0.55 * (f.ice || 0) + 0.3 * (1 - pow))); this.vib = Math.max(0, (this.vib || 0) - dt); if (g && ba > 6 && !this.vib) { this.vib = 0.14; G.input.buzz(clamp((ba - 4) / 22, 0.12, 0.6), 70); } // los baches fuertes se notan en la mano
    // Respiración: el esfuerzo sube deprisa y tarda en irse
    const q = clamp(0.12 + al * 0.45 * smooth(8, 25, sp) + (r.sport === 'foot' ? 0.5 * smooth(1, 4, sp) : 0) + (r.mode === 'air' ? 0.25 : 0) + (r.S.wheels && !r.S.engine ? 0.5 * Math.max(0, r.in?.fwd || 0) : 0) + G.frost * 0.6 + (r.mode === 'crash' ? 0.6 : 0)); this.esf = damp(this.esf, q, q > this.esf ? 0.35 : 0.10, dt);
    this.f += dt * (0.23 + 0.36 * this.esf); if (this.f >= 1) { this.f -= 1; this.fuera = false; A.respira(false, this.esf, fp, sp); } if (!this.fuera && this.f > 0.42) { this.fuera = true; A.respira(true, this.esf, fp, sp); }
    this.gaf = damp(this.gaf, fp ? 1 : 0, 9, dt);
    L.update(dt, { sp, nieva: Math.min(1.2, w.snow + w.white * 0.5), primera: fp ? Math.max(this.gaf, 0.02) : this.gaf < 0.02 ? 0 : this.gaf, frio: G.light.night > 0.5 || h.y > 2300, pol, lado: canto > 0.2 ? Math.sign(lean) * 0.8 : 0, exh: this.fuera ? Math.sin(Math.PI * clamp((this.f - 0.42) / 0.5)) : 0 });
  }
}
