// Dónde está cada tronco (y farola, poste, roca…), por cuadros de 16 m: para chocar y para saber si se va entre árboles.
import { NC } from './siembra.js';

export class TreeIndex {
  constructor({ cells }) { this.cells = cells; this.otros = new Map(); this.vistos = new Map(); this.g = { get: (k) => this.cuadro(k) }; this.gordo = 0.13 + 21 * 0.018; } // gordo: el radio mayor que hay
  add(x, y, z, r, h, kind = 0) {
    const k = Math.floor(x / 16) * 65536 + Math.floor(z / 16);
    let c = this.otros.get(k);
    if (!c) this.otros.set(k, (c = []));
    c.push({ x, y, z, r, h, kind }); this.vistos.delete(k); if (r > this.gordo) this.gordo = r;
  }
  /** Llama f(P, primero, último) con los troncos sembrados en el cuadro (i, j). */
  _troncos(i, j, f) { const a = i + 256, b = j + 256; if (a < 0 || b < 0 || a > 511 || b > 511) return; const c = this.cells[(b >> 4) * NC + (a >> 4)]; if (!c) return; const q = (b & 15) * 16 + (a & 15), n = c.de[q], m = c.de[q + 1]; if (m > n) f(c.P, n * 4, m * 4); }
  /** Lista del cuadro k = i · 65536 + j, o null. */
  cuadro(k) {
    let c = this.vistos.get(k); if (c !== undefined) return c; if (this.vistos.size > 2000) this.vistos.clear();
    const i = Math.round(k / 65536), L = []; this._troncos(i, k - i * 65536, (P, n, m) => { for (let o = n; o < m; o += 4) L.push({ x: P[o], y: P[o + 1], z: P[o + 2], r: 0.13 + P[o + 3] * 0.018, h: P[o + 3], kind: 0 }); });
    const o = this.otros.get(k); if (o) L.push(...o); this.vistos.set(k, (c = L.length ? L : null)); return c;
  }
  /** Lo mismo, pero solo con las rocas grandes: para que la cámara no se meta dentro. */
  roca(x, y, z, rad) {
    const q = this.gordo + rad, i1 = Math.floor((x + q) / 16), j1 = Math.floor((z + q) / 16); for (let i = Math.floor((x - q) / 16); i <= i1; i++) for (let j = Math.floor((z - q) / 16); j <= j1; j++) { const c = this.otros.get(i * 65536 + j); if (c) for (const t of c) { if (t.kind !== 1 || t.r < 0.6) continue; const dx = x - t.x, dz = z - t.z, R = t.r + rad; if (dx * dx + dz * dz < R * R && y < t.y + t.h + 0.2) return true; } } return false;
  }
  hit(x, y, z, rad) {
    const q = this.gordo + rad, i0 = Math.floor((x - q) / 16), i1 = Math.floor((x + q) / 16), j0 = Math.floor((z - q) / 16), j1 = Math.floor((z + q) / 16);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const c = this.cuadro(i * 65536 + j);
      if (!c) continue;
      for (const t of c) { const dx = x - t.x, dz = z - t.z, R = t.r + rad; if (dx * dx + dz * dz < R * R && y < t.y + t.h && y > t.y - 1.5) return t; }
    }
    return null;
  }
}
