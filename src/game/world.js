// Consultas del mundo que necesitan las físicas: suelo, tipo de nieve, aire, obstáculos y raíles.
import { clamp, smooth } from '../core/util.js';

/** Térmicas: columnas de aire ascendente para el parapente. */
export const THERMALS = [
  { x: 640, z: -420, r: 95, s: 6.5 }, { x: -760, z: 120, r: 100, s: 6 }, { x: -1980, z: 980, r: 110, s: 6.5 }, { x: 1340, z: 640, r: 105, s: 6.5 },
  { x: -300, z: 1180, r: 95, s: 5.5 }, { x: 980, z: 1750, r: 110, s: 5.5 }, { x: -1420, z: -420, r: 120, s: 7 }, { x: -640, z: 2560, r: 100, s: 6 },
];

export class World {
  constructor(hf, trees, props) {
    this.hf = hf; this.trees = trees; this.props = props;
    this.rails = props ? props.rails : [];
    this.windX = 0; this.windZ = 0; this.py = 1e9;
    this.lim = 4060;
    this.vallas = []; // lo blando que montan los eventos, por grupos { x, z, r, L }: tramos de valla de lona y patas de arcos hinchables
  }
  /** Suelo bajo un punto. `py` es la altura de quien pregunta: por debajo de una pasarela, la pasarela no es suelo. */
  h(x, z) { const y = this.hf.ride(x, z), d = this.hf.deck(x, z); return d > y && d < this.py + 1.2 ? d : y; }

  /** Normal con diferencia hacia atrás en el sentido de la marcha: así los labios lanzan con su ángulo real. */
  normal(x, z, y, dx, dz, e, moving, out) {
    const hf = this.hf, dk = hf.deck(x, z);
    if (dk > -1e8 && Math.abs(dk - y) < 1.2) { const d = hf.onDeck, l = 1 / Math.hypot(1, d.s); out.x = d.sa * d.s * l; out.y = l; out.z = d.ca * d.s * l; return out; }
    let s1;
    if (moving) s1 = (y - hf.ride(x - dx * 2 * e, z - dz * 2 * e)) / (2 * e);
    else s1 = (hf.ride(x + dx * e, z + dz * e) - hf.ride(x - dx * e, z - dz * e)) / (2 * e);
    const s2 = (hf.ride(x - dz * e, z + dx * e) - hf.ride(x + dz * e, z - dx * e)) / (2 * e);
    const gx = dx * s1 - dz * s2, gz = dz * s1 + dx * s2, l = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
    out.x = -gx * l; out.y = l; out.z = -gz * l;
    return out;
  }
  surf(x, z, out) {
    const hf = this.hf, r = hf.mask(x, z, 0), g = hf.mask(x, z, 1);
    out.groom = g; out.rock = smooth(0.45, 0.85, r); out.ice = hf.onLake(x, z) && hf.isIce(x, z) ? 1 : 0;
    if (hf.features.length && hf.featureAt(x, z)) { out.groom = 1; out.rock = 0; }
    out.deck = hf.deck(x, z) > -1e8 && this.py > hf.deck(x, z) - 1.2 ? 1 : 0; if (out.deck) { out.groom = 1; out.rock = 1; out.ice = 0; }
    out.pow = (1 - out.groom) * (1 - out.rock) * (1 - out.ice);
    return out;
  }
  /** Velocidad del aire: viento, ladera y térmicas. */
  air(x, y, z, out) {
    const h = this.hf.base(x, z), agl = y - h;
    out.x = this.windX * 0.35; out.z = this.windZ * 0.35; out.y = 0;
    // Ascendencia de ladera: volar pegado a una pendiente fuerte sostiene.
    if (agl < 90) {
      const e = 14, gx = (this.hf.base(x + e, z) - this.hf.base(x - e, z)) / (2 * e), gz = (this.hf.base(x, z + e) - this.hf.base(x, z - e)) / (2 * e), s = Math.hypot(gx, gz);
      out.y += 2.7 * smooth(0.4, 0.9, s) * (1 - smooth(25, 90, agl)) * smooth(0, 4, agl);
    }
    for (const t of THERMALS) {
      const d = Math.hypot(x - t.x, z - t.z);
      if (d < t.r * 1.25) out.y += t.s * (1 - smooth(t.r * 0.45, t.r * 1.25, d)) * (1 - smooth(560, 760, agl)) * smooth(0, 15, agl);
    }
    return out;
  }
  /** Raíl más cercano a un punto dentro de un tubo de captura; null si no hay. */
  rail(p, rx, up, dn) {
    for (const r of this.rails) {
      const ax = p.x - r.a.x, az = p.z - r.a.z, bx = r.b.x - r.a.x, bz = r.b.z - r.a.z, L2 = bx * bx + bz * bz;
      if (ax * ax + az * az > (r.len + 3) * (r.len + 3)) continue;
      const t = (ax * bx + az * bz) / L2;
      if (t < -0.02 || t > 0.97) continue;
      const cx = ax - bx * t, cz = az - bz * t, y = r.a.y + (r.b.y - r.a.y) * t;
      if (cx * cx + cz * cz < rx * rx && p.y - y < up && p.y - y > -dn) return { r, t: clamp(t), y };
    }
    return null;
  }
  /**
   * Vallas de lona y patas de arco: quien las toca se hunde en ellas un palmo y lo devuelven por donde venía. El lado sale de dónde estaba en la comprobación anterior, T segundos antes,
   * así nadie se cuela por deprisa que vaya; mientras sigue apoyado no cambia. Una valla se salva volando por encima. `m` es la memoria de quien pregunta: deja en ella { nx, nz, d, o, kind }.
   */
  blando(p, v, rad, T, m) {
    let hay = false; const antes = m.o; m.d = 0;
    for (const g of this.vallas) {
      const gx = p.x - g.x, gz = p.z - g.z; if (gx * gx + gz * gz > g.r * g.r) continue;
      for (const t of g.L) {
        const dx = p.x - t.x, dz = p.z - t.z;
        if (t.R) { // pata: empuja desde su eje hacia donde estaba
          const R = t.R + rad; if (dx * dx + dz * dz > R * R || p.y > t.y + t.h || p.y < t.y - 2) continue;
          const qx = dx - v.x * T, qz = dz - v.z * T, k = Math.hypot(qx, qz) || 1, d = R - (dx * qx + dz * qz) / k; if (d <= m.d) continue;
          m.d = d; m.nx = qx / k; m.nz = qz / k; m.o = t; m.kind = 'arco'; hay = true; continue;
        }
        const u = dx * t.ux + dz * t.uz; if (u < -0.25 || u > t.l + 0.25) continue;
        const e = dx * t.nx + dz * t.nz; if (e > 2 || e < -2 || p.y > t.y + t.k * u + 1.05 || (t.hueco && p.y < t.y + t.k * u + 1.05 - t.hueco)) continue; // hueco: a esa altura ya se pasa por debajo
        const s = t === antes ? m.s : e - (v.x * t.nx + v.z * t.nz) * T < 0 ? -1 : 1, d = rad - e * s; if (d <= m.d) continue;
        m.d = d; m.s = s; m.nx = t.nx * s; m.nz = t.nz * s; m.o = t; m.kind = t.kind || 'valla'; hay = true;
      }
    }
    if (!hay) m.o = null; return hay;
  }
  /** Obstáculo sólido: tronco, roca, casa. Devuelve { nx, nz, d, kind } o null. */
  hit(x, y, z, rad, out) {
    const t = this.trees && this.trees.hit(x, y, z, rad);
    if (t) {
      const dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz) || 1e-3;
      out.nx = dx / l; out.nz = dz / l; out.d = t.r + rad - l; out.kind = t.kind ? 'roca' : Math.abs(t.r - 0.13 - t.h * 0.018) > 1e-9 ? 'poste' : 'árbol'; out.o = t; // los troncos tienen el grueso que les da su altura (TreeIndex)
      return out;
    }
    if (this.props && this.props.hitBox(x, y, z, rad, out)) { out.kind = 'casa'; out.o = null; return out; }
    return null;
  }
}
