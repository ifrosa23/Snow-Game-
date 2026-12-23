// Bolas de nieve: en las laderas empinadas los cantos, las caídas y a veces el sol sueltan terrones que echan a rodar, engordan, botan y dejan su rastro hasta que la pendiente afloja.
import { THREE } from '../gfx/shared.js';
import { P } from '../gfx/particles.js';
import { M } from '../gfx/trails.js';
import { inst } from '../world/course.js';
import { clod, clodMat } from '../gfx/terron.js';
import { clamp, lerp } from '../core/util.js';

const N = 56, G0 = 9.81, R = Math.random, S = () => R() - 0.5;
const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), eje = new THREE.Vector3(), dq = new THREE.Quaternion(), n = { x: 0, y: 1, z: 0 };

export class Bolas {
  constructor(G) {
    this.G = G; this.B = Array.from({ length: N }, () => ({ on: false, q: new THREE.Quaternion(), rb: {} })); this.sola = 2; this.rep = false;
    this.mesh = inst(clod(3), clodMat(), N); this.som = this.mesh.children[0]; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.visible = false;
  }
  limpia() { for (const b of this.B) b.on = false; }

  /** Echa a rodar una bola de radio r. Si no hay hueco se aprovecha la que lleve más tiempo parada; si todas ruedan, no sale. */
  suelta(x, y, z, vx, vy, vz, r) {
    let b = null, t = 1.5; for (const q of this.B) { if (!q.on) { b = q; break; } if (q.quieta > t) { t = q.quieta; b = q; } } if (!b) return;
    this.G.trails.lift(b.rb); b.q.set(S(), S(), S(), S()).normalize(); Object.assign(b, { on: true, x, y, z, vx, vy, vz, r, quieta: 0, t: 0, aire: true, polvo: 0, ta: 0 });
  }

  /** dt: segundos de juego; en pausa, cero. */
  update(dt) {
    const { G } = this, c = G.camera.position; if (G.rep.on !== this.rep) { this.rep = G.rep.on; this.limpia(); }
    const vivo = dt > 1e-4 && G.state !== 'map' && !G.rewOn; if (vivo) this._sola(dt, c); let k = 0;
    for (const b of this.B) {
      if (!b.on) continue; if (vivo) this._rueda(b, Math.min(dt, 0.04));
      const e = b.quieta > 40 ? 1 - (b.quieta - 40) / 4 : 1, dx = b.x - c.x, dz = b.z - c.z; if (e <= 0 || dx * dx + dz * dz > 28900) b.on = false; if (!b.on) { G.trails.lift(b.rb); continue; } // las paradas se acaban fundiendo con el suelo
      this.mesh.setMatrixAt(k++, m4.compose(v3.set(b.x, b.y - (1 - e) * b.r, b.z), b.q, s3.set(b.r, b.r * 0.92, b.r).multiplyScalar(e)));
    }
    this.mesh.count = this.som.count = k; this.mesh.visible = k > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** De vez en cuando una ladera empinada suelta alguna ella sola, cerca de donde se mira. */
  _sola(dt, c) {
    if ((this.sola -= dt) > 0) return; const { G } = this, hf = G.hf, e = G.camera.matrixWorld.elements, a0 = Math.atan2(-e[8], -e[10]);
    for (let k = 0; k < 8; k++) {
      const a = a0 + S() * 1.5, d = 12 + 50 * R(), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; hf.normal(x, z, 3, n); const tg = Math.hypot(n.x, n.z) / n.y; if (tg < 0.6 || tg > 1.6 || hf.mask(x, z, 0) > 0.15 || hf.mask(x, z, 1) > 0.3) continue;
      const h = Math.hypot(n.x, n.z); for (let i = 1 + ((R() * 3) | 0); i > 0; i--) { const X = x + S() * 3, Z = z + S() * 3; this.suelta(X, hf.at(X, Z) + 0.15, Z, (n.x / h) * (0.6 + R()), 0, (n.z / h) * (0.6 + R()), 0.03 + 0.05 * R()); }
      this.sola = 5 + R() * 11; return;
    }
    this.sola = 0.6;
  }

  _rueda(b, dt) {
    if (b.quieta) { b.quieta += dt; return; }
    const { hf, trails: T, trees } = this.G; b.t += dt; const v = Math.hypot(b.vx, b.vz);
    if (v > 0.05) { eje.set(b.vz / v, 0, -b.vx / v); b.q.premultiply(dq.setFromAxisAngle(eje, (v * dt) / (b.r * 0.92))); }
    if (b.aire) {
      b.vy -= G0 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const h = hf.at(b.x, b.z) + b.r * 0.75; if (b.y > h) return;
      hf.normal(b.x, b.z, 1, n); const vn = b.vx * n.x + b.vy * n.y + b.vz * n.z; b.y = h; if (vn < -5.5 && b.t > 0.6 && R() < 0.5) return this._rompe(b);
      const w = b.r * 1.7, q = -vn * (1 + 0.28 * R()), soft = 1 - 0.75 * hf.mask(b.x, b.z, 1); if (v > 0.1) T.stamp(b.x, b.z, b.vx / v, b.vz / v, w * (1 + v * 0.05), w, b.r * 0.55 * soft, b.r * 0.16 * soft, 1, M.GOLPE);
      b.vx += n.x * q; b.vy += n.y * q; b.vz += n.z * q; b.aire = b.vx * n.x + b.vy * n.y + b.vz * n.z > 0.45; return;
    }
    // Rodando: la ladera la acelera y la nieve la frena, más cuanto más menuda es
    hf.normal(b.x, b.z, 1.2, n); const pista = hf.mask(b.x, b.z, 1), a = G0 * 0.71 * n.y * dt, mu = 0.29 + 0.012 / (b.r + 0.01); b.vx += n.x * a + S() * v * 0.9 * dt; b.vz += n.z * a + S() * v * 0.9 * dt;
    let s = Math.hypot(b.vx, b.vz); const f = Math.max(0, 1 - (a * mu + 0.022 * s * s * dt) / Math.max(s, 1e-4)); b.vx *= f; b.vz *= f; s *= f;
    if (s < 0.2 && b.t > 0.5) { b.quieta = 0.01; T.lift(b.rb); return; }
    b.x += b.vx * dt; b.z += b.vz * dt; const h = hf.at(b.x, b.z) + b.r * 0.75, vy = -(n.x * b.vx + n.z * b.vz) / n.y, soft = 1 - 0.75 * pista;
    if (b.y + vy * dt - h > 0.05 || (s > 2.4 && R() < dt * s * 0.4)) { b.aire = true; b.vy = vy + 0.4 + R() * s * 0.17; b.y = Math.max(h, b.y + vy * dt); T.lift(b.rb); return; } // bota o se le acaba el suelo
    b.y = h; b.r = Math.min(0.23, b.r + s * dt * 0.0055 * (1 - pista)); T.line(b.rb, b.x, b.z, b.r * 1.5, b.r * 0.42 * soft, b.r * 0.14 * soft, 0.18, 1, M.GOLPE);
    if (hf.mask(b.x, b.z, 0) > 0.55) return this._rompe(b);
    if ((b.ta -= dt) < 0) { b.ta = 0.08; if (trees.hit(b.x, b.y, b.z, b.r)) return this._rompe(b); }
    if (s > 3.5) { const pt = this.G.parts; b.polvo += dt * s * 1.1 * pt.k * (1 - pista); while (b.polvo > 1) { b.polvo--; pt.emit(P.POLVO, b.x + S() * 0.3, b.y, b.z + S() * 0.3, b.vx * 0.55 + S(), vy * 0.4 + 0.5, b.vz * 0.55 + S(), 0.08 + b.r * 0.8, 0.6 + R() * 0.7, 0.4); } }
  }
  /** Se deshace contra algo o en un bote demasiado fuerte. */
  _rompe(b) {
    const pt = this.G.parts, q = clamp(b.r / 0.2); b.on = false;
    for (let i = 0; i < 5 + 5 * q; i++) pt.emit(P.TERRON, b.x, b.y, b.z, b.vx * 0.6 + S() * 3, 0.8 + R() * 2, b.vz * 0.6 + S() * 3, b.r * lerp(0.15, 0.45, R()), 0.5 + R() * 0.5);
    for (let i = 0; i < 3; i++) pt.emit(P.POLVO, b.x, b.y, b.z, b.vx * 0.4 + S() * 1.5, 0.7, b.vz * 0.4 + S() * 1.5, 0.1 + b.r, 0.7 + R() * 0.5, 0.6);
  }
}
