// Helicóptero de rescate: de tanto en tanto llega por el valle, se queda un momento a ras de nieve levantando polvareda y se marcha.
import { Matrix4, Vector3 } from '../motor/mates.js';
import { Forma, brilla } from '../motor/forma.js';
import { P } from '../motor/polvo.js';
import { clamp, lerp, smooth, damp, wrapPi, TAU } from '../core/util.js';

const ROJ = 0xd8362f, BLA = 0xf7efe6, AMA = 0xf4b13c, NEG = 0x24222e, GRA = 0x4a4656, R = Math.random, q = {}, m4 = new Matrix4(), t4 = new Matrix4(), g4 = new Matrix4(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), v = new Vector3();
/** Fuselaje por secciones [z, medio ancho, abajo, arriba], cola, patines y rotores. Morro hacia +z y patines en y = 0. */
export function formas(K) {
  const f = new Forma(), S = [[2.96, 0.10, 1.02, 1.20], [2.62, 0.55, 0.70, 1.76], [1.90, 0.80, 0.54, 2.32], [1.22, 0.90, 0.48, 2.57], [-0.60, 0.92, 0.48, 2.67], [-1.60, 0.80, 0.64, 2.58], [-2.60, 0.42, 1.18, 2.38], [-4.40, 0.19, 1.70, 2.16], [-6.40, 0.12, 1.88, 2.12]], J = 10, at = (i, j) => { const [z, w, a, b] = S[i], g = ((j + 0.5) / J) * TAU, p = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.75); return [p(Math.cos(g)) * w, (a + b) / 2 + (p(Math.sin(g)) * (b - a)) / 2, z]; };
  for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j < J; j++) { const a = at(i, j), y = (a[1] + at(i, j + 1)[1]) / 2, h = (y - S[i][2]) / (S[i][3] - S[i][2]), luna = (i < 3 && h > 0.42) || (i === 3 && h > 0.5 && h < 0.92); f.cara([a, at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)].reverse(), luna ? NEG : i === 6 ? AMA : h < 0.32 ? BLA : ROJ); }
  f.caja(1.3, 0.62, 2.7, 0, 2.86, -0.6, BLA, { ax: 0.8, az: 0.8 }).barra([0, 3.0, -0.15], [0, 3.5, -0.15], 0.09, GRA, 6).caja(0.15, 1.75, 0.8, 0, 2.6, -6.6, ROJ, { rx: -0.35, ax: 0.8, az: 0.7 }).caja(2.3, 0.08, 0.52, 0, 2.02, -5.25, BLA); for (const s of [1, -1]) { f.caja(0.07, 0.62, 0.62, s * 1.16, 2.06, -5.32, ROJ).tubo([[s * 1.1, 0.42, 2.3], [s * 1.1, 0.06, 1.8], [s * 1.1, 0.06, -1.75]], 0.055, GRA, 5); for (const z of [1.0, -0.9]) f.barra([s * 1.1, 0.06, z], [s * 0.5, 0.62, z], 0.05, GRA, 5); }
  const r = new Forma().torno([[0.24, -0.08], [0.2, 0.08]], 8, GRA), c = new Forma(); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; r.pon(0, 0, 0, a).caja(0.3, 0.04, 4.6, 0, 0, 2.6, NEG).caja(0.3, 0.045, 0.45, 0, 0, 5.0, AMA).quita(); c.pon(0, 0, 0, 0, a).caja(0.03, 0.82, 0.14, 0, 0.46, 0, k & 1 ? BLA : NEG).quita(); }
  K.mete('heli', f).mete('rotorH', r).mete('colaH', c, null, { sombra: false }).mete('luzH', new Forma().bola(0.12, 0, 0, 0, { k: 11, c: 0xffffff }, 5, 3), null, { sombra: false }); void brilla;
}
export class Helicoptero {
  constructor(G) { this.G = G; this.p = new Vector3(); this.v = new Vector3(); this.a = new Vector3(); this.meta = new Vector3(); this.est = ''; this.t = 65; this.yaw = this.cab = this.ala = 0; this.d = 1e9; }
  /** Claro llano y sin árboles donde quedarse a ras de suelo, a un lado de por donde se va. */
  _claro(p, a) { const { hf, trees } = this.G; for (let i = 0; i < 24; i++) { const g = a + (R() - 0.5) * 2.4, d = 55 + R() * 75, x = p.x + Math.sin(g) * d, z = p.z + Math.cos(g) * d, h = hf.base(x, z); let mx = 0; for (let k = 0; k < 8; k++) mx = Math.max(mx, Math.abs(hf.base(x + Math.cos(k * 0.785) * 8, z + Math.sin(k * 0.785) * 8) - h)); if (mx > 3.4) continue; if (trees.hit(x, h + 1, z, 12) || trees.hit(x, h + 4, z, 12) || this.G.world.hit(x, h + 6, z, 7, q) || this.G.props.lifts.some((l) => { const u = (x - l.x0) * Math.sin(l.a) + (z - l.z0) * Math.cos(l.a), w = Math.abs((x - l.x0) * Math.cos(l.a) - (z - l.z0) * Math.sin(l.a)); return u > -30 && u < l.L + 30 && w < 24; })) continue; return [x, z, h]; } return null; }
  /** Llama al helicóptero: entra desde lejos, por encima de las cumbres. */
  ven() {
    const { G } = this, r = G.player.r, p = r.p, a = Math.hypot(r.v.x, r.v.z) > 3 ? Math.atan2(r.v.x, r.v.z) : r.yaw, c = this._claro(p, a), e = a + (R() < 0.5 ? 1 : -1) * (0.7 + R() * 0.9); this.bajo = !!c; const [x, z, h] = c || [p.x + Math.sin(a) * 60 + Math.cos(a) * 90, p.z + Math.cos(a) * 60 - Math.sin(a) * 90, 0];
    this.meta.set(x, c ? h + 4.5 + R() * 3 : Math.max(G.hf.base(x, z) + 60, p.y + 45), z); this.p.set(x + Math.sin(e) * 1500, 0, z + Math.cos(e) * 1500); this.p.y = this._alto(this.p.x, this.p.z, 170); this.yaw = e + Math.PI; this.v.set(-Math.sin(e) * 45, 0, -Math.cos(e) * 45); this.a.set(0, 0, 0); this.est = 'viene'; this.sal = e + Math.PI + (R() - 0.5) * 1.4; this.tq = 0; 
  }
  _alto(x, z, m) { const h = this.G.hf, n = Math.hypot(this.v.x, this.v.z) || 1, dx = this.v.x / n, dz = this.v.z / n; let y = -1e9; for (const d of [0, 60, 130, 220]) y = Math.max(y, h.base(clamp(x + dx * d, -4090, 4090), clamp(z + dz * d, -4090, 4090)) - d * 0.12); return y + m; }
  update(dt) {
    const { G } = this, p = this.p; if (!this.est) { this.d = 1e9; if (G.state === 'free' && !G.run && (G.light.w.wind || 0) < 0.7) { this.t -= dt; if (this.t < 0) this.ven(); } return; } if (!(dt > 0)) return; this.tq += dt; if (G.run && this.est !== 'va') { this.est = 'va'; this.tq = 0; }
    // Velocidad deseada según lo que toque; el morro y el alabeo salen de lo que acelera.
    const dx = this.meta.x - p.x, dz = this.meta.z - p.z, l = Math.hypot(dx, dz); let vx = 0, vy = 0, vz = 0; const suelo = this._alto(p.x, p.z, 0);
    if (this.est === 'viene') { const s = Math.min(48, 1.5 + l * 0.34), y = lerp(this.meta.y, Math.max(suelo + 110, this.meta.y + 60), smooth(35, 420, l)); vx = (dx / (l || 1)) * s; vz = (dz / (l || 1)) * s; vy = clamp((y - p.y) * 0.55, -9, 9); if (l < 3 && Math.abs(p.y - this.meta.y) < 2) { this.est = 'quieto'; this.tq = 0; } if (!this.bajo && l < 40) { this.est = 'va'; this.tq = 0; } }
    else if (this.est === 'quieto') { vx = clamp(dx * 0.5, -1.5, 1.5) + Math.sin(this.tq * 0.7) * 0.25; vz = clamp(dz * 0.5, -1.5, 1.5) + Math.cos(this.tq * 0.55) * 0.25; vy = clamp((this.meta.y + Math.sin(this.tq * 0.8) * 0.35 - p.y) * 0.8, -2, 2); if (this.tq > 13) { this.est = 'va'; this.tq = 0; } }
    else { const s = smooth(0, 9, this.tq) * 50, y = Math.max(suelo + 130, this.meta.y + 90); vx = Math.sin(this.sal) * s; vz = Math.cos(this.sal) * s; vy = clamp((y - p.y) * 0.4, -5, 8); if (this.d > 1700 || this.tq > 75) { this.est = ''; this.t = 150 + R() * 120; this.d = 1e9; return; } }
    const k = 1 - Math.exp(-0.9 * dt), ax = (vx - this.v.x) * 0.9, az = (vz - this.v.z) * 0.9; this.v.x += (vx - this.v.x) * k; this.v.z += (vz - this.v.z) * k; this.v.y = damp(this.v.y, vy, 1.3, dt); p.addScaledVector(this.v, dt); const min = G.hf.base(p.x, p.z) + 3.2; if (p.y < min) p.y = min;
    const vh = Math.hypot(this.v.x, this.v.z), g = vh > 5 && this.est !== 'quieto' ? Math.atan2(this.v.x, this.v.z) : this.est === 'quieto' && this.tq > 9 ? this.sal : this.yaw; this.yaw = wrapPi(this.yaw + clamp(wrapPi(g - this.yaw), -0.7 * dt, 0.7 * dt)); const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.cab = damp(this.cab, clamp(-(ax * s + az * c) * 0.055 - vh * 0.0022, -0.36, 0.30), 1.8, dt); this.ala = damp(this.ala, clamp((ax * c - az * s) * 0.05, -0.45, 0.45), 1.8, dt);
    this.d = p.distanceTo(G.player.r.p); this.alt = p.y - G.hf.base(p.x, p.z); if (this.alt < 24 && this.d < 260) this._nieve(dt);
  }
  /** Polvareda del rotor: sale en anillo a ras de suelo y se enrosca. */
  _nieve(dt) {
    const { G } = this, k = 1 - smooth(5, 24, this.alt); this.po = (this.po || 0) + dt * 150 * k * G.parts.k; while (this.po > 1) { this.po--; const a = R() * TAU, r = 3 + R() * 6, x = this.p.x + Math.cos(a) * r, z = this.p.z + Math.sin(a) * r, w = (6 + R() * 7) * (0.4 + 0.6 * k); G.parts.emit(R() < 0.85 ? P.POLVO : P.GRANO, x, G.hf.at(x, z) + 0.2, z, Math.cos(a) * w - Math.sin(a) * 2, 0.8 + R() * 2.6, Math.sin(a) * w + Math.cos(a) * 2, R() < 0.85 ? 0.45 + R() * 0.55 : 0.05, 1.2 + R() * 1.3, 0.55); }
  }
  copias(cam, suelo, t) {
    if (!this.est) return; const s = Math.sin(this.yaw), c = Math.cos(this.yaw), K = this.G.props.cosas, p = this.p; Z.set(s * Math.cos(this.cab), Math.sin(this.cab), c * Math.cos(this.cab)); X.set(c, 0, -s); Y.crossVectors(Z, X); v.copy(X).multiplyScalar(Math.cos(this.ala)).addScaledVector(Y, -Math.sin(this.ala)); Y.multiplyScalar(Math.cos(this.ala)).addScaledVector(X, Math.sin(this.ala)); m4.makeBasis(v, Y, Z).setPosition(p.x, p.y, p.z); if (!suelo.ve(p.x - 8, p.y - 2, p.z - 8, p.x + 8, p.y + 5, p.z + 8)) return;
    K.copia('heli', m4); K.copia('rotorH', t4.makeRotationY((t * 31) % TAU).setPosition(0, 3.52, -0.15).premultiply(m4)); const a = (t * 47) % TAU, ca = Math.cos(a), sa = Math.sin(a); t4.identity(); t4.elements[5] = ca; t4.elements[6] = sa; t4.elements[9] = -sa; t4.elements[10] = ca; t4.setPosition(0.3, 2.62, -6.78); K.copia('colaH', t4.premultiply(m4));
    const k = Math.max(1, p.distanceTo(cam) * 0.006), luz = (x, y, z, col) => K.copia('luzH', g4.makeTranslation(x, y, z).scale(v.setScalar(k)).premultiply(m4), col, col); if (this.G.light.luces > 0.05) { luz(1.18, 2.08, -4.98, 0xff2030ff); luz(-1.18, 2.08, -4.98, 0xff40ff30); } if ((t * 1.2) % 1 < 0.14) luz(0, 3.28, -1.3, 0xff2030ff);
  }
}
