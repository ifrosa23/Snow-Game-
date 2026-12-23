// Árboles que acusan lo que les pasa: al rozarlos, al chocar, al pasarles cerca deprisa o con una racha fuerte se sacuden, sueltan la nieve y se quedan verdes un buen rato. De vez en cuando uno descarga una rama él solo.
// Aquí solo se lleva la cuenta de los pocos tocados, uno por hueco: el vaivén y el verde los pone forest.js en la tarjeta, y la nieve que cae son partículas que se lanzan y se olvidan.
import { vista } from '../gfx/vista.js';
import { P } from '../gfx/particles.js';
import { M } from '../gfx/trails.js';
import { HUECOS, ABETO_PLAZA } from '../world/forest.js';
import { soplo } from '../world/viento.js';
import { clamp, lerp, smooth } from '../core/util.js';
import { Varas, estaciones } from '../world/varas.js';
import { Snowmen } from '../world/course.js';

const R = Math.random, S = () => R() - 0.5, TAU = 6.2832;
const ANCHO = [0.215, 0.265, 0.175, 0.20], CAIDA = [0.66, 0.55, 0.80, 0.30], ALERCE = 3, MATA = 4; // de cada tipo de árbol de forest.js: media falda y lo que cuelgan sus ramas
const LLENO = -0.2, PELADO = 1.95; // hasta dónde ha llegado la descarga: a ninguna rama, a todas

/** Media copa a una altura; las dos en partes de la altura del árbol. */
const copa = (tipo, h) => ANCHO[tipo] * Math.pow(1 - 0.93 * Math.pow(clamp((h - 0.09) / 0.86), 1.087), 0.86);
/** Metros que baja en T segundos la nieve en bloque que se suelta a v0 m/s (la misma cuenta que P.CORTINA). */
const baja = (v0, T) => { const e = (1 - Math.exp(-1.3 * T)) / 1.3; return v0 * e + 6.15 * (T - e); };

export class Sacudidas {
  constructor(G) { this.G = G; this.S = Array.from({ length: HUECOS }, (_, i) => ({ i, on: false })); this.de = new Map(); this.sola = 4; this.rac = 0; this.rep = false; this.lejos = 90; this.hoyos = []; this.varas = new Varas(G.hf, G.props); estaciones(G.props, G.world); this.toca = (s, v, q) => G.onPalo(s, v, q); if (G.props.munecos) { this.men = new Snowmen(G.world, G.props.munecos, G.fx); G.scene.add(this.men.group); } }

  /** dt: segundos de juego que pasan; en pausa, cero. Va antes de repartir los árboles del fotograma. */
  update(dt) {
    const { G } = this, c = G.camera.position; if (G.rep.on !== this.rep) { this.rep = G.rep.on; this.limpia(); } // la repetición empieza con los árboles cargados, para verlos descargar otra vez
    if (dt > 1e-4 && G.state !== 'map') { this.lejos = G.forest.near + 25; if (!G.rewOn) { this._roces(dt); this.varas.update(dt, G.riders.slots, this.toca); } this._solas(dt, c); }
    if (this.men) this._munecos(dt > 1e-4 && G.state !== 'map' && !G.rewOn ? dt : 0, c); for (const s of this.S) if (s.on) this._mueve(s, dt, c);
    for (let i = this.hoyos.length - 1; i >= 0; i--) { const q = this.hoyos[i]; if ((q[0] -= dt) < 0) { const a = R() * TAU; G.trails.stamp(q[1], q[2], Math.cos(a), Math.sin(a), q[3] * 0.6, q[3], q[3] * 0.32, q[3] * 0.13, 0, M.GOLPE); this.hoyos.splice(i, 1); } } // el terrón ha llegado al suelo
  }
  /** Los muñecos de nieve del pueblo: a la carrera se rompen, despacio cortan el paso, y alguien los vuelve a hacer cuando no miras. */
  _munecos(dt, c) {
    const { G, men: M } = this; M.group.visible = Math.hypot(c.x + 130, c.z - 2115) < 420; if (!M.group.visible && !M.left0) return; if (dt) for (const s of G.riders.slots) {
      const r = s.r; if (s.hide || r.static || s.dist > 90 || s.ghost !== undefined) continue; const v = Math.hypot(r.v.x, r.v.z);
      if (v > 4) { for (const o of M.touch(r, 0.42)) { M.left0 = true; void o; if (s === G.player.slot) { r.v.multiplyScalar(0.94); G.audio.pop(1); G.cam.bump(0.35); G.input.buzz(0.5, 80); } else if (s.dist < 60) G.audio.pop(1); } }
      else for (const o of M.list) if (o.on) { const dx = r.p.x - o.x, dz = r.p.z - o.z, d = Math.hypot(dx, dz) || 1, m = 0.82 * o.s + 0.02 - d; if (m > -0.0 && m < 0.8) { r.p.x += (dx / d) * m; r.p.z += (dz / d) * m; } }
    }
    M.update(dt); if (M.left0) { let q = false; for (const o of M.list) if (!o.on) { if ((o.x - c.x) ** 2 + (o.z - c.z) ** 2 > 32400) { o.on = true; M._set(o); M.m.instanceMatrix.needsUpdate = true; } else q = true; } M.left0 = q; }
  }
  limpia() { this.men?.reset(); for (const s of this.S) if (s.on) this._suelta(s); this.hoyos.length = 0; }

  // ---------------------------------------------------------------- Quién toca qué
  _roces(dt) {
    const { G } = this, T = G.trees.g;
    for (const q of G.riders.slots) {
      const r = q.r; if (q.hide || r.static || q.dist > this.lejos) continue;
      const v = (q.vg = Math.max(r.speed, (q.vg || 0) - 45 * dt)); if (v < 0.8) continue; // guarda un instante la velocidad que traía: contra un tronco se para en seco
      const x = r.p.x + r.v.x * 0.05, z = r.p.z + r.v.z * 0.05, y = r.p.y + 0.8, j0 = Math.floor((z - 7) / 16), j1 = Math.floor((z + 7) / 16);
      for (let i = Math.floor((x - 7) / 16); i <= Math.floor((x + 7) / 16); i++) for (let j = j0; j <= j1; j++) {
        const L = T.get(i * 65536 + j); if (L) for (const t of L) {
          const dx = x - t.x, dz = z - t.z, d2 = dx * dx + dz * dz; if (d2 > 49 || t.kind || Math.abs(t.r - 0.13 - t.h * 0.018) > 1e-9) continue; // en el índice también hay postes y piedras
          const h = (y - t.y) / t.h; if (h < 0 || h > 1) continue; const d = Math.sqrt(d2) + 1e-3, rc = copa(0, h) * t.h + 0.25;
          if (d < rc) { const tr = d < t.r + 0.8, f = tr ? clamp(0.3 + v / 15) : clamp(v / 18) * (0.25 + 0.75 * (1 - d / rc)); const s = this.golpea(t, dx / d, dz / d, h, f, tr ? lerp(0.7, PELADO, f) : lerp(-0.05, 1.0, f), r.v.x / v, r.v.z / v); if (s && s.w < 1.7) this._abre(q, dx / d, dz / d, d, v, f, dt); }
          else if (d < rc + 1.8 && v > 13) { const f = 0.34 * smooth(12, 34, v) * (1 - (d - rc) / 1.8); if (f > 0.04) this.golpea(t, dx / d, dz / d, h, f, lerp(-0.2, 0.55, f * 2.2 * R()), -dx / d, -dz / d); } // el aire que arrastra
        }
      }
      if (q.dist < 40) G.matas.junto(x, z, (k, m) => { const jo = m[0] === 'joven', dx = x - m[1], dz = z - m[3], d = Math.hypot(dx, dz) + 1e-3; if (d < (jo ? m[4] * 0.24 + 0.3 : m[4] * 0.9 + 0.15) && y - 0.8 - m[2] < m[4] * (jo ? 1 : 0.8)) this.golpea(null, dx / d, dz / d, 0.3, clamp(0.25 + v / 12), PELADO, r.v.x / v, r.v.z / v, k, m); });
    }
  }
  /** Lo que salta alrededor de quien se mete entre las ramas: nieve en bloque, terrones y polvo que se lleva por delante. */
  _abre(q, ux, uz, d, v, f, dt) {
    const { parts: pt } = this.G, r = q.r; q.ra = Math.min(40, (q.ra || 0) + dt * (70 + 26 * v) * (0.25 + f) * pt.k * (q.dist < 30 ? 1 : 0.4));
    while (q.ra > 1) {
      q.ra--; const e = Math.min(d, 0.2 + R() * 1.1), y = r.p.y + 0.3 + R() * 2.0, k = 0.25 + R() * 0.4, u = R(), x = r.p.x - ux * e + r.v.x * R() * 0.05, z = r.p.z - uz * e + r.v.z * R() * 0.05, w = 0.8 + v * 0.10, vx = r.v.x * k + S() * w, vz = r.v.z * k + S() * w;
      if (u < 0.55) pt.emit(P.CORTINA, x, y, z, vx, S() * 1.6 + 0.3, vz, 0.06 + R() * 0.09, 0.45 + R() * 0.5, 0.9); else if (u < 0.78) pt.emit(P.TERRON, x, y, z, vx * 1.2, S() * 2 + 0.6, vz * 1.2, 0.012 + 0.05 * R() * R(), 0.5 + R() * 0.5); else pt.emit(P.VELO, x, y, z, vx * 0.6, -0.3, vz * 0.6, 0.22 + R() * 0.25, 1.4 + R() * 1.6, 0.8);
    }
  }
  /** Las que descargan solas, y las que vacía una racha: por el lado de donde viene. */
  _solas(dt, c) {
    const { G } = this, V = G.viento, L = G.light;
    if ((this.sola -= dt) < 0) { this.sola = 6 + R() * 9; const t = this._cualquiera(c, 7, 48), a = R() * TAU; if (t) this.golpea(t, Math.cos(a), Math.sin(a), 0.3 + 0.6 * R(), 0.12, 0.05 + 0.3 * R(), 0, 0); }
    if ((this.rac -= dt) < 0) { this.rac = 0.28; if (V.v > 2) { const t = this._cualquiera(c, 6, 70), w = t ? soplo(t.x, t.z) * V.v : 0; if (w > 6.5 && R() < smooth(6, 20, w) * 0.5) this.golpea(t, -L.windX / V.v, -L.windZ / V.v, 0.45 + 0.5 * R(), 0.16, 0.05 + 0.5 * R() * smooth(5, 16, w), 0, 0); } }
  }
  /** Un árbol cualquiera de los que se ven con detalle, entre a y b metros. */
  _cualquiera(c, a, b) {
    if (this.S.reduce((n, s) => n + !s.on, 0) < 8) return null; // los huecos que quedan son para quien los toque
    const C = this.G.forest.cerca; for (let k = 0; k < 7; k++) { const l = C[(R() * C.length) | 0]; if (!l.n) continue; const i = ((R() * l.n) | 0) * 4, x = l.p[i], y = l.p[i + 1], z = l.p[i + 2], h = l.p[i + 3], d = Math.hypot(x - c.x, z - c.z); if (d > a && d < b && !this.de.has(x) && vista.ve(x, y + h * 0.5, z, h * 0.5)) return { x, y, z, h }; }
    return null;
  }

  // ---------------------------------------------------------------- Golpe
  /** Golpea un árbol por el lado (hx, hz) y a la altura h (0..1). f: fuerza; alc: hasta dónde se descarga; (ex, ez): hacia dónde se va la punta. Con k y m, una mata: su celda y sus datos. */
  golpea(t, hx, hz, h, f, alc, ex, ez, k, m) {
    const id = m ? 1e6 + k : Math.fround(t.x); let s = this.de.get(id); if (!s && !(s = this._hueco(id, t, k, m))) return null;
    const q = s.amp * Math.exp(-2.1 * s.ts), otro = s.ts > 0.9; if (f > q * 1.25 || otro) { const e = Math.max(0, f - q * 0.5) * lerp(2.4, 1.1, smooth(2, 14, s.H)); s.amp = Math.max(f, q); s.ts = 0; s.vx += ex * e; s.vz += ez * e; if (f > 0.2) this._suena(s, 'ramas', f); }
    if (s.w <= LLENO) { s.hx = hx; s.hz = hz; s.hy = clamp(h); } // a medio descargar, el resto sigue cayendo desde donde empezó
    if (alc > s.obj) { if (alc - s.w > 0.12) { s.tc = 0; this._suena(s, 'descarga', clamp((alc - s.w) * 0.55) * (s.mata ? 0.4 : 1)); } s.obj = Math.min(PELADO, alc); s.edad = 0; }
    return s;
  }
  _suena(s, v, k) { const c = this.G.camera, e = c.matrixWorld.elements, dx = s.x - c.position.x, dz = s.z - c.position.z, d = Math.hypot(dx, dz); if (d < 60) this.G.audio[v]?.(k / (1 + (d / 13) ** 2), ((dx * e[0] + dz * e[2]) / (d + 0.5)) * 0.7); }
  _hueco(id, t, k, m) {
    const { G } = this, c = G.camera.position, lej = (q) => Math.hypot(q.x - c.x, q.z - c.z); let s = this.S.find((q) => !q.on);
    if (!s) { for (const q of this.S) if (!s || lej(q) > lej(s)) s = q; if (lej(s) < 12) return null; this._suelta(s); } // sin huecos, recupera la nieve el más lejano
    let tipo = 0; if (m) { if (!G.matas.marca(k, s.i + 1)) return null; tipo = m[0] === 'joven' ? 0 : MATA; } else { if (Math.hypot(t.x - ABETO_PLAZA[0], t.z - ABETO_PLAZA[1]) < 2) return null; tipo = G.forest.marca(t.x, t.z, s.i + 1); if (tipo < 0) return null; } // el de las luces no se toca
    this.de.set(id, s); return Object.assign(s, { on: true, id, k, mata: m || null, tipo, x: m ? m[1] : t.x, y: m ? m[2] : t.y, z: m ? m[3] : t.z, H: m ? m[4] : t.h, w: LLENO, obj: LLENO, tc: 0, ts: 9, amp: 0, hx: 1, hz: 0, hy: 0.1, dx: 0, dz: 0, vx: 0, vz: 0, edad: 0 });
  }
  _suelta(s) { s.on = false; this.de.delete(s.id); if (s.mata) this.G.matas.marca(s.k, 0); else this.G.forest.marca(s.x, s.z, 0); }

  // ---------------------------------------------------------------- Vaivén, descarga y vuelta a cargarse
  _mueve(s, dt, c) {
    const { G } = this, F = G.forest, d = Math.hypot(s.x - c.x, s.z - c.z); if (d > this.lejos) return this._suelta(s);
    if (dt > 1e-4) {
      s.ts += dt; s.edad += dt; const o = 15 / Math.sqrt(s.H + 1), u = Math.min(dt, 0.04); s.vx -= (o * o * s.dx + 0.26 * o * s.vx) * u; s.vz -= (o * o * s.dz + 0.26 * o * s.vz) * u; s.dx += s.vx * u; s.dz += s.vz * u; // la punta, con su muelle
      if (s.w < s.obj) { const a = s.w; s.w = Math.min(s.obj, a + dt * (0.75 + 4.5 * Math.exp(-5 * s.tc))); s.tc += dt; this._cae(s, a, s.w, d); }
      else if (s.w <= LLENO) { if (s.ts > 4) return this._suelta(s); }
      else if (s.edad > 45) s.obj = s.w = Math.max(LLENO, s.w - (dt / 140) * (1 + 4 * G.light.w.snow)); // nevando se carga antes
    }
    F.uSA.value[s.i].set(s.dx, s.dz, s.amp, s.ts); F.uSB.value[s.i].set(s.hx, s.hz, s.hy, s.w);
  }
  /** Suelta la nieve de las ramas a las que acaba de llegar la descarga: se tantean puntos de la copa con la misma cuenta que usa el árbol para ponerlas verdes. */
  _cae(s, a, b, d) {
    const n = Math.ceil((s.mata ? 9 + s.H * 5 : 16 + s.H * 2.6) * this.G.parts.k * (d > 34 ? 0.55 : 1) * (s.tipo === ALERCE ? 0.45 : 1)); // sin agujas aguanta menos nieve
    for (let i = 0; i < n; i++) {
      const h = 0.09 + 0.85 * (1 - Math.sqrt(R())), an = R() * TAU, ux = Math.cos(an), uz = Math.sin(an), dy = h - s.hy, q = (dy > 0 ? dy * 1.5 : dy * -0.7) + (0.5 - 0.5 * (ux * s.hx + uz * s.hz)) * 0.5 * (1 - 0.6 * h) + R() * 0.3; if (q >= a && q < b) this._rama(s, h, ux, uz);
    }
  }
  /** Una rama que se vacía: el bloque resbala y se estira, unos terrones saltan, las ramas de abajo lo reciben y lo vuelven a soltar más deshecho, y queda colgando el velo que se lleva el aire. */
  _rama(s, h, ux, uz) {
    const { hf, parts: pt } = this.G, bush = s.tipo === MATA, rc = bush ? s.H * (1 - 0.5 * h) : copa(s.tipo, h) * s.H, r = rc * (0.30 + 0.62 * Math.sqrt(R())), x = s.x + ux * r + s.dx * h * h, z = s.z + uz * r + s.dz * h * h, g = hf.at(x, z), y = Math.max(g + 0.12, s.y + h * s.H * (bush ? 0.7 : 1) - (bush ? 0 : CAIDA[s.tipo] * (1.25 - 0.7 * h) * r * 0.7));
    const k = clamp(rc * 0.42, 0.16, 1.1) * (0.6 + 0.8 * R()), al = y - g, v0 = 0.4 + R() * 1.1, ts = Math.sqrt(al * 0.24) + 0.05, T = Math.min(ts, 0.30 + R() * 0.32), e = R() * 0.12, ox = ux * 0.5 + S() * 0.6, oz = uz * 0.5 + S() * 0.6;
    for (let i = 0; i < 3; i++) pt.emit(P.CORTINA, x + S() * 0.35 * k * i, y, z + S() * 0.35 * k * i, ox + S() * 0.5 * i, -v0 + i * 0.2, oz + S() * 0.5 * i, (0.055 + 0.115 * k) * (1 - 0.16 * i), T + 0.05 + R() * 0.15, 0.95 - 0.12 * i, e + i * 0.055); // el bloque y la cola que deja
    for (let i = R() < 0.5 ? 2 : 1; i > 0; i--) pt.emit(P.TERRON, x + S() * 0.6 * k, y, z + S() * 0.6 * k, ox * 1.4 + S(), -R() * 0.8, oz * 1.4 + S(), (0.018 + 0.07 * R() * R()) * (0.7 + 0.6 * k), Math.min(ts, 0.7 + R() * 0.8), 1, e);
    if (R() < 0.42) pt.emit(P.VELO, x, y - 0.2, z, ox * 0.6, -0.9 - R() * 0.9, oz * 0.6, (0.32 + 0.30 * R()) * (0.7 + 0.6 * k), 2.4 + R() * 2.8, 0.85, e + 0.06 + R() * 0.2);
    if (R() < (bush ? 0.3 : 0.45) && this.hoyos.length < 60) this.hoyos.push([ts + 0.1, x + ox * ts, z + oz * ts, 0.05 + 0.10 * R() * (0.6 + k)]); // el hoyo que abre al caer
    if (al > 1.5) { const y2 = y - baja(v0, T), T2 = Math.min(Math.sqrt(Math.max(0.1, y2 - g) * 0.24) + 0.05, 0.4 + R() * 0.35), x2 = x + ox * T * 0.8, z2 = z + oz * T * 0.8; pt.emit(P.CORTINA, x2, y2, z2, ox * 1.5 + S() * 1.6, -0.2, oz * 1.5 + S() * 1.6, 0.06 + 0.10 * k, T2, 0.8, e + T); pt.emit(P.TERRON, x2, y2, z2, S() * 2.2, 0.3 + R() * 0.5, S() * 2.2, (0.014 + 0.04 * R()) * (0.7 + 0.5 * k), T2 + 0.15, 1, e + T); if (R() < 0.16) pt.emit(P.VELO, x2, y2, z2, S() * 0.8, -0.6, S() * 0.8, 0.30 + 0.25 * k, 2 + R() * 2.4, 0.7, e + T); }
    else if (R() < 0.5) pt.emit(P.POLVO, x, g + 0.06, z, S() * 1.2, 0.35, S() * 1.2, 0.09 + 0.06 * k, 0.6 + R() * 0.5, 0.5, e + ts);
  }
}
