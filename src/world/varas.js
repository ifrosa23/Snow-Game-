// Lo que se roza bajando y antes se atravesaba: jalones de pista, portillos y banderolas que se doblan y vuelven, y lo que hay alrededor de las estaciones.
// Los palos están fundidos en la obra quieta: al tocar uno se buscan sus vértices y se mueven solo ellos mientras se balancea.
import { Track, clamp } from '../core/util.js';

const CASILLA = 16, R0 = 0.34, ALTO = 0.95; // medio cuerpo; a qué altura del cuerpo le da el palo

export class Varas {
  constructor(hf, P) {
    this.g = new Map(); this.act = []; const at = [...new Set(P.cortos.map(([m]) => m.geometry.attributes.position))]; // jalones y discos: lo único que se deja de dibujar de lejos
    for (const p of hf.world.pistes) { const t = new Track(p.pts); for (let s = 40; s < t.length - 30; s += 58) { const q = t.at(s), w = p.w / 2 + 1.5; for (const e of [-w, w]) { const x = q.x + q.dz * e, z = q.z - q.dx * e; this._pon({ x, y: hf.at(x, z), z, ra: 0.7, fal: 0, at }); } } } // los mismos sitios que Props._markers
    this.P = P;
  }
  _pon(v) { const k = Math.floor(v.x / CASILLA) * 65536 + Math.floor(v.z / CASILLA); let c = this.g.get(k); if (!c) this.g.set(k, (c = [])); c.push(Object.assign(v, { fx: 0, fz: 0, wx: 0, wz: 0, rx: 0, rz: 0, s: null, dx: 0, dz: 0, on: false, V: null })); }
  /** Cuánto acompaña al palo lo que está a (x, y, z) de su pie: él, entero; la cuerda que lleva atada, menos cuanto más lejos, hasta `fal` metros; y lo que haya plantado al lado, nada. */
  _parte(v, x, y, z) { const r = Math.hypot(x, z), R = v.fal || v.ra; return r > R || y < 0.03 || (v.fal && r > 0.1 && Math.abs(x * v.ez - z * v.ex) > 0.2) ? 0 : v.fal ? 1 - r / R : 1; }
  /** Vértices de un palo, con su sitio de siempre y lo que les toca moverse. */
  _busca(v) {
    const R = v.fal || v.ra, R2 = R * R; v.V = []; for (const a of v.at) { const p = a.array; let i0 = 1e9, i1 = -1; for (let i = 0; i < p.length; i += 3) { const dx = p[i] - v.x, dz = p[i + 2] - v.z; if (dx * dx + dz * dz < R2 && Math.abs(p[i + 1] - v.y) < 6 && this._parte(v, dx, p[i + 1] - v.y, dz) > 0) { if (i < i0) i0 = i; i1 = i; } } if (i1 < 0) continue; const o = p.slice(i0, i1 + 3), k = new Float32Array(o.length / 3); for (let i = 0; i < k.length; i++) k[i] = this._parte(v, o[i * 3] - v.x, o[i * 3 + 1] - v.y, o[i * 3 + 2] - v.z); v.V.push({ a, i0, o, k }); }
  }
  /** Pasa a los vértices lo que está vencido: gira por el pie, con la punta algo retrasada. */
  _dobla(v) {
    const m = Math.hypot(v.fx, v.fz), ux = m > 1e-5 ? v.fx / m : 1, uz = m > 1e-5 ? v.fz / m : 0;
    for (const { a, i0, o, k: K } of v.V) {
      const p = a.array; for (let i = 0; i < o.length; i += 3) {
        const k = K[i / 3]; if (!k) continue; const x = o[i] - v.x, y = o[i + 1] - v.y, z = o[i + 2] - v.z; let X = 0, Y = 0; { const an = m * k * (0.84 + 0.1 * y), c = Math.cos(an), s = Math.sin(an), q = x * ux + z * uz; X = q * c + y * s - q; Y = y * c - q * s - y; }
        p[i0 + i] = o[i] + ux * X; p[i0 + i + 1] = o[i + 1] + Y; p[i0 + i + 2] = o[i + 2] + uz * X;
      }
      a.addUpdateRange(i0, o.length); a.needsUpdate = true;
    }
  }
  /** slots: quien se mueve; toca(slot, velocidad, palo): alguien se acaba de llevar uno por delante. */
  update(dt, slots, toca) {
    if (this.P) { const V = this.P.varas; this.P = null; if (V) for (const v of V.L) this._pon({ ...v, at: V.at }); } // portillos y banderolas: carteles.js los pone más tarde
    if (dt < 1e-4) return; const u = Math.min(dt, 0.04), { act } = this;
    for (const s of slots) {
      const { p, v, static: fijo } = s.r, sp = Math.hypot(v.x, v.z); if (s.hide || fijo || sp < 0.8 || s.dist > 120 || s.ghost !== undefined) continue;
      const g = dt + 0.22 / sp, x1 = p.x + v.x * g, z1 = p.z + v.z * g, ux = v.x / sp, uz = v.z / sp, l = sp * dt + 0.1;
      for (let i = Math.floor((x1 - 1) / CASILLA); i <= Math.floor((x1 + 1) / CASILLA); i++) for (let j = Math.floor((z1 - 1) / CASILLA); j <= Math.floor((z1 + 1) / CASILLA); j++) {
        const L = this.g.get(i * 65536 + j); if (L) for (const q of L) {
          if (q.s) continue; const dx = x1 - q.x, dz = z1 - q.z, a = dx * ux + dz * uz; if (a < -R0 || a > l + R0 || Math.abs(dz * ux - dx * uz) > R0 + 0.03 || p.y - q.y > 1.7 || p.y - q.y < -2) continue;
          if (!q.V) this._busca(q); q.s = s; q.dx = ux; q.dz = uz; const k = clamp(sp / 20) * 0.05; q.rx = clamp(q.rx + ux * k, -0.12, 0.12); q.rz = clamp(q.rz + uz * k, -0.12, 0.12); if (!q.on) { q.on = true; act.push(q); } toca?.(s, sp, q); // no queda ya del todo derecho
        }
      }
    }
    for (let i = act.length - 1; i >= 0; i--) {
      const q = act[i]; q.wx -= ((q.fx - q.rx) * 130 + q.wx * 5.6) * u; q.wz -= ((q.fz - q.rz) * 130 + q.wz * 5.6) * u; q.fx += q.wx * u; q.fz += q.wz * u; const m = Math.hypot(q.fx, q.fz); if (m > 1.5) { q.fx *= 1.5 / m; q.fz *= 1.5 / m; q.wx *= -0.2; q.wz *= -0.2; }
      if (q.s) {
        const { p, v } = q.s.r, g = dt + 0.22 / Math.max(1, Math.hypot(v.x, v.z)), dx = p.x + v.x * g - q.x, dz = p.z + v.z * g - q.z, l = dx * q.dx + dz * q.dz + R0, h = p.y - q.y + ALTO, a = Math.min(1.5, Math.atan2(Math.max(0, l), h)), y = q.fx * q.dx + q.fz * q.dz;
        if (y < a) { q.fx += q.dx * (a - y); q.fz += q.dz * (a - y); const w = Math.min(9, (a - y) / u); q.wx = q.dx * w; q.wz = q.dz * w; } if (l * l + h * h > 3.6 || l < -0.2 || Math.abs(dx * q.dz - dz * q.dx) > 0.8 || q.s.hide) q.s = null;
      } else if (Math.abs(q.fx - q.rx) + Math.abs(q.fz - q.rz) + (Math.abs(q.wx) + Math.abs(q.wz)) * 0.08 < 0.006) { q.on = false; q.fx = q.rx; q.fz = q.rz; q.wx = q.wz = 0; act.splice(i, 1); }
      this._dobla(q);
    }
  }
}

/** Alrededor de cada estación: la barra con los esquís apoyados es dura y las filas de espera, de red, ceden como las vallas de las carreras. Los sitios son los de Props._lifts. */
export function estaciones(P, W) {
  const una = (x, z, a, big, y) => {
    const w = big ? 10.5 : 7.4, d = big ? 19 : 15.5, S = Math.sin(a), C = Math.cos(a), px = w * 0.5 + 1.7, pz = -d * 0.05; P._block(x + px * C + pz * S, z - px * S + pz * C, a, 0.9, 4.8, y - 1, y + 1.1);
    const L = []; let m = 0; for (let i = 0; i < 4; i++) { const u = (i - 1.5) * 1.9, v = d * 0.5 + 0.35; L.push({ x: x + u * C + v * S, z: z - u * S + v * C, ux: S, uz: C, l: 5.2, nx: C, nz: -S, y, k: 0, sd: 1 }); m = Math.max(m, Math.hypot(u, v + 5.2)); }
    W.vallas.push({ x, z, r: m + 1.5, L, c: null });
  };
  // Raíles y cajones: quien los cruza de través en vez de subirse tropieza con la barra; las puntas quedan libres para entrar.
  for (const { a, b } of P.rails) { const h = Math.hypot(b.x - a.x, b.z - a.z), l = h - 1.6; if (l < 1) continue; const ux = (b.x - a.x) / h, uz = (b.z - a.z) / h, k = (b.y - a.y) / h, x = a.x + ux * 0.8, z = a.z + uz * 0.8; W.vallas.push({ x: x + (ux * l) / 2, z: z + (uz * l) / 2, r: l / 2 + 2, c: null, L: [{ x, z, ux, uz, l, nx: uz, nz: -ux, y: a.y + k * 0.8 - 1.2, k, sd: 1, kind: 'barra', duro: 7.5, hueco: 1.45 }] }); }
  if (P.cercas) W.vallas.push(...P.cercas);
  for (const l of P.lifts) { una(l.x0, l.z0, l.a + Math.PI, l.cab, l.ya); una(l.x0 + Math.sin(l.a) * l.L, l.z0 + Math.cos(l.a) * l.L, l.a, false, l.yb); }
}
