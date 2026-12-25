// Reparto de personajes en pantalla: jugador, rivales y paseantes comparten piel, prendas y material.
import { THREE, U } from '../gfx/shared.js';
import { mengua, funde, geometria } from '../gfx/geo.js';
import { vista } from '../gfx/vista.js';
import { cuerpo, apoyo, pega } from '../gfx/contacto.js';
import { clamp, smooth, lerp, damp, PI, TAU } from '../core/util.js';
import { hecho } from '../core/taller.js';
import { FINO, LEJOS } from './finura.js';
import { bodyGeometry, costumeGeometry, pelajeGeometry, wingGeometry } from './body.js';
import { Skins, Rigids } from './skin.js';
import { ROPA, viste } from './ropa.js';
import { registerGear, BIKE, JETS, RIENDA } from './gear.js';
import { guantes } from './manos.js';
import { Avatar, MANO } from './pose.js';
import { OUTFITS } from './outfits.js';
import { CARAS, Gesto } from './cara.js';
import { PELO, Vaiven } from './pelo.js';
import { suelta } from './suelta.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const M = new THREE.Matrix4(), dir = V(), P1 = V(), P2 = V(), S1 = V(), p = V(), a = V(), b = V(), c = V(), one = V(1, 1, 1), sc = V(), q = Q(), q2 = Q(), r0 = Q(), Zv = V(0, 0, 1), Xv = V(1, 0, 0), Yv = V(0, 1, 0), DN = V(0, -1, 0);
const AXIS = V(0, 0.27, -0.1).normalize(), HEAD = V(...BIKE.head), FA = V(...BIKE.front).sub(HEAD), RA = V(...BIKE.rear), BB = V(0, 0.34, 0.02);
const SOLE = V(0, -0.085, 0.02), TABLA = { ski: 0.045, speed: 0.045, board: 0.128 };

const EMPTY = [];
/** Lo que falta de la cámara c al cuerpo: a la línea que va de la cabeza a la cadera y a las de las piernas. */
const hasta = (c, a, b) => { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, t = clamp(((c.x - a.x) * x + (c.y - a.y) * y + (c.z - a.z) * z) / (x * x + y * y + z * z || 1)); return Math.hypot(a.x + x * t - c.x, a.y + y * t - c.y, a.z + z * t - c.z); };
const roce = (c, p) => Math.min(hasta(c, p[3], p[0]), hasta(c, p[0], p[12]), hasta(c, p[0], p[15]));
/** Cómo se apoya en la nieve el deportista s, cuerpo i: lo que le tapa de cielo al suelo. */
function pisa(i, s) {
  const { r, av } = s, sp = r.sport, T = s.trail, E = av.esc, W = r.W; W.py = r.p.y;
  const alto = (v) => v.y - W.h(v.x, v.z), hueso = (k, u, v, w) => { a.copy(av.p[u]).add(av.p[v]).multiplyScalar(0.5); b.copy(av.p[u]).sub(av.p[v]).multiplyScalar(0.62); apoyo(i, k, a.x, a.z, b.x, b.z, w * E, alto(a) - w * E); };
  if (r.mode === 'crash') { hueso(0, 0, 3, 0.17); hueso(1, 10, 12, 0.075); hueso(2, 13, 15, 0.075); return; }
  const f = a.set(0, 0, 1).applyQuaternion(av.R);
  if (sp === 'sled') { apoyo(i, 0, (T[0].x + T[1].x) / 2, (T[0].z + T[1].z) / 2, f.x * 0.55, f.z * 0.55, 0.23, alto(T[0]) + 0.20); for (const k of [0, 1]) apoyo(i, k + 1, T[k].x, T[k].z, f.x * 0.5, f.z * 0.5, 0.03, alto(T[k]) + 0.01); return; }
  if (sp === 'bike') { for (const k of [0, 1]) apoyo(i, k, T[k].x, T[k].z, f.x * 0.10, f.z * 0.10, 0.035, alto(T[k]) + 0.01, 0.72, 0.055); apoyo(i, 2, (T[0].x + T[1].x) / 2, (T[0].z + T[1].z) / 2, f.x * 0.3, f.z * 0.3, 0.16, alto(T[1]) + 0.32); return; }
  if (sp === 'moto') { for (const k of [0, 1]) apoyo(i, k, T[k].x + f.x * 0.07, T[k].z + f.z * 0.07, f.x * 0.40, f.z * 0.40, 0.075, alto(T[k]) + 0.01, 0.72, 0.03); const o = av.O; apoyo(i, 2, o.x - f.x * 0.3, o.z - f.z * 0.3, f.x * 0.85, f.z * 0.85, 0.25, alto(o) + 0.06); return; }
  const pie = [12, 15];
  if (sp === 'board') { b.copy(av.p[12]).sub(av.p[15]).normalize(); const h = alto(T[0]) - 0.045; apoyo(i, 0, T[0].x, T[0].z, b.x * 0.62, b.z * 0.62, 0.128, h); for (const k of [0, 1]) { const v = av.p[pie[k]]; apoyo(i, k + 1, v.x, v.z, 0.05, 0, 0.05, h, 0, 0.12); } return; }
  const ski = sp === 'ski' || sp === 'speed', l = ski ? 0.74 : 0.135 * E, c = ski ? 0 : 0.035 * E;
  for (const k of [0, 1]) { b.set(0, 0, 1).applyQuaternion(av.q[pie[k]]); const y = alto(T[k]) - (ski ? 0.055 : 0); apoyo(i, k, T[k].x + b.x * c, T[k].z + b.z * c, b.x * l, b.z * l, ski ? 0.046 : 0.047 * E, y, 0.72, (ski ? 0.085 : 0.065) * E); }
  b.copy(av.p[0]); apoyo(i, 2, b.x, b.z, 0.25 * E, 0, 0.25 * E, Math.max(0.3, alto(b) - 0.25), 1.3); // el bulto del cuerpo
}
/** Ropa sin cabeza, cuello ni mochila, para la cámara en primera persona: quedan mangas, hombros y pecho, cerrados por arriba como si no hubiera hueco para el cuello. */
function headless(g) {
  const z = g.attributes.aZ, P = g.attributes.position.clone(), K = g.attributes.aK, W = g.attributes.aW, N = P.count, qu = new Uint8Array(N), X0 = P.array.slice();
  for (let i = 0; i < N; i++) { // lo que hay entre los hombros se recoge en tres puntos, uno a cada lado y otro sobre el pecho
    const x = P.getX(i), n = Math.round(z.getX(i)); let br = 0, ca = 0; for (let k = 0; k < 4; k++) { const b = K.getComponent(i, k); if (b >= 4 && b <= 9) br += W.getComponent(i, k); else if (b === 3) ca += W.getComponent(i, k); }
    if (P.getY(i) > 1.2 && Math.abs(x) < 0.155 && br < 0.6) { const c = P.getY(i) < 1.236 && Math.abs(x) < 0.11; qu[i] = c ? 3 : x < 0 ? 1 : 2; P.setXYZ(i, c ? 0 : x < 0 ? -0.14 : 0.14, c ? 1.235 : 1.31, c ? 0.01 : -0.01); } else if (!(n < 4 || n === 14 || (n === 11 && ca < 0.5))) qu[i] = 4;
  }
  const out = [], I = g.index.array; for (let i = 0; i < I.length; i += 3) {
    const a = qu[I[i]], b = qu[I[i + 1]], c = qu[I[i + 2]]; if (a === 4 || b === 4 || c === 4 || (a && b && c) || (a && (a === b || a === c)) || (b && b === c)) continue; out.push(I[i], I[i + 1], I[i + 2]);
  }
  const o = new THREE.BufferGeometry(), c = z.clone(); for (let i = 0; i < N; i++) if (Math.round(c.getX(i)) === 0) { const k = 0.9 * smooth(1.16, 1.32, X0[i * 3 + 1]); c.setY(i, lerp(c.getY(i), 1, k)); c.setZ(i, lerp(c.getZ(i), 1, k)); } // sin capucha ni mochila ya no hay nada que haga sombra en los hombros
  for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setAttribute('position', P); o.setAttribute('aZ', c); o.setIndex(out);
  return o;
}

/** Varios trozos de una misma malla, seguidos. */
const junta = (...L) => { const o = new THREE.BufferGeometry(), I = []; for (const k in L[0].attributes) o.setAttribute(k, L[0].attributes[k]); for (const g of L) if (g) I.push(...g.index.array); o.setIndex(I); return o; };
const PELUCHE = ['', 'jirafa', 'pinguino', 'platano', 'dino', 'muneco'], TAPA = { platano: 32, pinguino: 32, muneco: 32, yeti: 96 }; // disfraces que ocupan el sitio de la ropa
/** Lo que ha esculpido el taller, montado. */
const malla = (nombre, f, ...a) => geometria(hecho(nombre, f, ...a));
/** Esquís, tablas, bastones, bici, moto, velas… No dependen de nada: se hacen mientras llega el mapa. */
export const equipo = (max) => { const rig = new Rigids(max + 8); registerGear(rig); return rig; };
export class Riders {
  /** rig: el equipo, si ya está hecho (`equipo`). */
  constructor(max = 52, { hq = true, rig = equipo(max) } = {}) {
    this.max = max; this.group = new THREE.Group(); this.hq = hq;
    this.skins = new Skins(max); this.rig = rig;
    // Las manos van sueltas solo con el cuerpo de cerca; en los demás niveles son parte de él.
    const S = this.skins, c1 = malla('cuerpo', bodyGeometry, LEJOS.cuerpo, ROPA.ok), g0 = viste(malla('cuerpo', bodyGeometry, FINO.cuerpo[+hq], ROPA.ok), 0), m1 = malla('manos', guantes, LEJOS.manos), b2 = funde(viste(mengua(c1, 0.055), 2), mengua(m1, 0.028)), b3 = funde(viste(mengua(c1, 0.17), 3), mengua(m1, 0.055));
    S.add('b0', g0).add('b1', funde(viste(c1, 1), mengua(m1, 0.018))).add('b2', b2).add('b3', b3).add('fp', headless(g0)).add('w', geometria(wingGeometry()), { membrane: true }).add('mano0', malla('manos', guantes, FINO.manos[+hq])).add('mano1', m1);
    const c = CARAS.geo; if (CARAS.ok) for (let n = 0; n < 4; n++) { const L = [c['cara' + n], c['sien' + n]], o = { cara: true }; S.add('cara' + n, L[0], o).add('ojos' + n, c['ojos' + n], o).add('gorra' + n, junta(...L), o).add('cabeza' + n, junta(...L, c['craneo' + n]), o); } // con casco, con gorro y sin nada
    PELO.geo.forEach((L, p) => L && L.forEach((g, n) => this.skins.add(`pelo${p}_${n}`, g, { pelo: true }).add(`bajo${p}_${n}`, PELO.bajo[p][n], { pelo: true })));
    const bo = this._costume('botas'); [b2, b3].forEach((b, i) => { const L = [b]; if (CARAS.ok) { L.push(junta(c['cara' + (i + 2)])); L[1].deleteAttribute('aU'); } S.add('so' + (i + 2), funde(...L)).add('sb' + (i + 2), funde(...L, bo[i + 2])); }); // lo que da sombra de una persona, con botas blandas o de esquí, en una sola malla
    this.group.add(this.skins.group, this.rig.group);
    this.slots = []; this.free = Array.from({ length: max }, (_, i) => max - 1 - i);
    this.near = 15; this.fino = [21, 53, 140, 21, 8]; this.tope = [1e9, 1e9]; this.cerca = []; this.tick = 0;
  }
  add(rider, outfit = OUTFITS.valle) {
    if (!this.free.length) return null;
    const s = { id: this.free.pop(), r: rider, av: new Avatar(), o: null, fp: false, hide: false, dist: 0, seen: true, acc: 0, gearK: 1, trail: [V(), V()], ge: new Gesto(), va: new Vaiven() };
    rider.joints = s.av.joints;
    this.slots.push(s); this.dress(s, outfit);
    return s;
  }
  dress(s, outfit) {
    s.o = outfit; this._pal(s);
    for (const c of outfit.add || EMPTY) this._costume(c);
    if (outfit.costume) this._costume(outfit.costume);
  }
  _pal(s) { const o = s.o; this.skins.setPalette(s.id, o.cols, o.pattern, o.quilt, (o.pack === false || s.num || s.sinMochila ? 1 : 0) | (o.helmet === false ? 2 : 0) | (s.hard ? 4 : 0) | (o.gafas === false ? 8 : 0) | (o.braga ? 16 : 0) | (TAPA[o.costume] || 0), s.num || 0, Math.max(0, PELUCHE.indexOf(o.costume || ''))); s.cara = o.cara ?? s.cara ?? 0; s.gorro = o.helmet === false && !!o.add?.includes('gorro'); }
  /** Dorsal de carrera (0 = sin dorsal). */
  number(s, n = 0) { if (s && s.num !== n) { s.num = n; this._pal(s); } }
  _costume(id) {
    if (this.skins.has(id + '0')) return;
    const piel = TAPA[id] & 64, g0 = malla('traje', costumeGeometry, id, FINO.traje[+this.hq], piel), g = id === 'botas' ? mengua(g0, 0.022) : geometria(costumeGeometry(id, 0.05)), L = [g0, g, mengua(g, 0.055), mengua(g, 0.17)]; L.forEach((q, n) => this.skins.add(id + n, q)); if (piel) { const f = geometria(pelajeGeometry(id, this.hq ? 0.034 : 0.045)); this.skins.add(id + 'fp', headless(g0)).add(id + 'pelo', f, { pelaje: true }).add(id + 'pelol', mengua(f, 0.07), { pelaje: true }).add(id + 'pelofp', headless(f), { pelaje: true }); } return L; // el que lo tapa todo también hace de mangas en primera persona
  }
  remove(s) { const i = this.slots.indexOf(s); if (i >= 0) { this.slots.splice(i, 1); this.free.push(s.id); s.r.joints = null; } }

  /** ph: alto de la imagen en píxeles; decide a partir de qué distancia se nota menos detalle. */
  update(dt, t, cam, ph) {
    const S = this.skins, R = this.rig, sol = U.uSunDir.value, largo = Math.min(40, 2 / Math.max(0.05, sol.y)), zoom = Math.tan((cam.fov * PI) / 360) / 0.577, esc = clamp(ph / 900, 0.5, 2), mm = (1154 * zoom) / ph, F = this.fino, T = this.tope, C = this.cerca, corte = (this.ojo ||= V()).distanceToSquared(cam.position) > 16; this.ojo.copy(cam.position); S.peludo.value = this.near / zoom; S.begin(); R.begin(); this.tick++; C.length = 0; this.dm = damp(this.dm || 1 / 60, clamp(dt, 0.004, 0.05), 2, dt);
    cam.getWorldDirection(dir);
    for (const s of this.slots) {
      if (s.hide) continue;
      const r = s.r, av = s.av;
      a.copy(r.p).sub(cam.position); const d = (s.dist = a.length()), front = a.dot(dir);
      s.seen = s.fp || (d < 1500 && front > -12); // en primera persona la cámara va en su cabeza: siempre se anima
      if (!s.seen) { s.acc += dt; continue; }
      // Qué se dibuja: él, si asoma por el cuadro, y su sombra, si puede alcanzarlo.
      const vela = r.S.canopy, ra = vela ? 10 : 2.4, y = r.p.y + (vela ? 4 : 1), x = r.p.x, z = r.p.z, so = s.fp || vista.ve(x, y, z, ra + largo); s.ve = s.fp || vista.ve(x, y, z, ra); s.s1 = so && vista.sombrea(0, x, y, z, ra); s.s2 = so && vista.sombrea(1, x, y, z, ra);
      if (!so && d > 170) { s.acc += dt; continue; }
      // De lejos basta con cambiar de postura treinta, veinte o doce veces por segundo; fuera de cuadro, lo justo para que siga dejando huella.
      const D0 = d * zoom / esc, T0 = !so || D0 > 260 ? 1 / 12 : D0 > 130 ? 1 / 20 : D0 > 48 ? 1 / 30 : 0, every = T0 ? clamp(Math.round(T0 / this.dm), 1, 8) : 1; s.acc += dt; const toca = every === 1 || (this.tick + s.id) % every === 0 || !s.drawn; if (!so && !toca) continue;
      // La física pisa un suelo suavizado; aquí se asienta sobre el que se ve, hundido según lo blanda que esté la nieve.
      const gr = r.mode === 'ground' || r.mode === 'foot', y0 = r.p.y; r.W.py = y0;
      if (d < 60) { const g = gr ? clamp(this._rest(r, d < 32) - y0, -0.16, 0.24) + 0.004 - r.sf.pow * 0.02 * clamp(r.speed / 5) - Math.min(0.075, r.hondo * 0.085) * smooth(0.5, 2.5, r.speed) : 0; s.dy = dt > 1e-4 ? damp(s.dy || 0, g, gr ? 26 : 12, dt) : g; r.p.y += s.dy + (s.hy || 0) + (gr && TABLA[r.sport] ? TABLA[r.sport] * Math.abs(Math.sin(r.lean * 0.98)) : 0); } // de canto, la tabla sube lo que le sobresale el canto de abajo
      // Las piernas amortiguan: un bulto de la nieve levanta los pies, no la cadera.
      const c0 = r.comp; if (d < 32 && gr) { s.dl = dt > 1e-4 ? damp(s.dl ?? s.dy, s.dy, 3.5, dt) : s.dl ?? s.dy; r.comp += clamp((s.dy - s.dl) * 3.5, -0.3, 0.5); }
      if (toca) { av.fp = !!s.fp; av.update(r, Math.min(0.1, s.acc), t); s.acc = 0; av.write(S.bones, S.offset(s.id)); s.drawn = true; (s.at ||= V()).copy(r.p); } else if (b.copy(r.p).sub(s.at).lengthSq() > 1e-8) { av.lleva(b, S.bones, S.offset(s.id)); s.at.copy(r.p); } // entre postura y postura el cuerpo sigue avanzando, no va a saltos
      s.fade = s.ghost !== undefined ? 2 + s.ghost * 0.99 : s.solid ? 0 : 1 + 0.48 * this._quita(s, d > 6 ? 9 : roce(cam.position, av.p), corte ? 0 : dt); if (s.fade > 1.5) s.s1 = s.s2 = false; else if (s.fade > 1.479) s.ve = false; s.mez = s.fade > 1; // 0 siempre opaco, de 1 a 1.48 se va deshaciendo al rozar la cámara, 2–3 silueta de luz, que no da sombra
      S.data(s.id, Math.max(0, r.p.y - r.W.h(r.p.x, r.p.z)), Math.max(av.snow, s.dust || 0), clamp((r.v.length() - 7) / 30) * (s.fp ? 0.6 : 1), s.fade);
      s.quieto = r.speed < 0.5 && r.mode !== 'crash' ? (s.quieto || 0) + dt : 0; s.ge.arriba = r.mode === 'silla' || (r.mode === 'foot' ? s.ge.sem > 0.15 : s.quieto > 2.2); // parado, las gafas van arriba
      if (d < 40 && !s.fp) s.ge.mueve(r, dt, r.speed < 0.6); s.ge.escribe(S.bones, S.gesto(s.id), s.cara); if (d < 60 && PELO.largo[s.cara] > 0.03) s.va.mueve(av.p[3], r.v, dt, t, s.id); s.va.escribe(S.bones, S.gesto(s.id) + 16, (s.gorro ? 2 : s.o.helmet === false ? 0 : 1) + (Math.round(clamp(av.ci[0]) * 63) << 2) + (Math.round(clamp(av.ci[1]) * 63) << 8));
      // Nivel de detalle por los milímetros que abarca un píxel a esa distancia, con un margen para que no baile en la frontera: uno para el cuerpo y otro para el equipo.
      const D = d * zoom, e = d * mm, hard = r.sport === 'ski' || r.sport === 'speed'; if (s.ve && e < F[1]) C.push(e);
      let l = 0, lo = 0; while (l < 3 && e > Math.min(F[l], T[l] ?? 1e9) * (s.lp > l ? 0.93 : 1)) l++; s.lp = l; while (lo < 3 && e > (lo === 0 ? Math.min(F[3], T[1]) : lo === 1 ? 53 : 140) * (s.lo > lo ? 0.93 : 1)) lo++; s.lo = lo;
      if (hard !== !!s.hard) { s.hard = hard; this._pal(s); }
      const ala = (r.sport === 'wing' || r.sport === 'rocket') && r.mode !== 'crash';
      for (let q = 0; q < 3; q++) {
        if (!(q === 0 ? s.ve : q === 1 ? s.s1 : s.s2)) continue; const n = q === 0 ? l : q === 1 && l < 2 ? 2 : 3, w = q || (s.mez ? 3 : 0); // a las sombras les basta con menos detalle
        if (q) S.push((hard ? 'sb' : 'so') + n, s.id, w); else { S.push(s.fp ? 'fp' : 'b' + n, s.id, w); if (s.fp || !n) S.push(e < 3 ? 'mano0' : 'mano1', s.id, w); if (hard) S.push('botas' + n, s.id, w); } if (ala) S.push('w', s.id, w);
        const pe = q === 0 && TAPA[s.o.costume] & 64; if (q === 0 && s.fp) { if (pe) { S.push(s.o.costume + 'fp', s.id, w); S.capas(s.o.costume + 'pelofp', s.id, this.near > 12 ? 26 : 14); } continue; } if (pe && !w && D < this.near) S.capas(s.o.costume + (e < 5 ? 'pelo' : 'pelol'), s.id, Math.round((this.near > 12 ? 14 : 9) * (1 - 0.55 * clamp((D - 4) / 9)))); if (CARAS.ok) { const casco = s.o.helmet !== false, lib = !casco && !s.gorro; if (!q || !casco) S.push((casco ? 'cara' : lib ? 'cabeza' : 'gorra') + n, s.id, w); if (PELO.geo[s.cara] && !s.o.calva && (lib || (q ? !l : l < 3))) { const G = lib ? PELO.geo : PELO.bajo; if (G[s.cara][n].index.count) S.push((lib ? 'pelo' : 'bajo') + s.cara + '_' + n, s.id, w); } if (q === 0 && n < 3 && (s.ge.gaf > 0.3 || s.o.gafas === false)) S.push('ojos' + n, s.id, w); }
        if (s.o.costume) S.push(s.o.costume + n, s.id, w); if (s.o.add) for (const k of s.o.add) S.push(k + n, s.id, w);
      }
      this._gear(s, t, dt); if (av.esc !== 1) for (const e of s.trail) e.sub(av.O).multiplyScalar(av.esc).add(av.O); r.p.y = y0; r.comp = c0; // esc: talla infantil
      if (so && d < 80 && s.ghost === undefined) cuerpo(d, r.p.x, r.p.y, r.p.z, pisa, s);
    }
    C.sort((a, b) => a - b); for (const i of [0, 1]) { const k = F[4] * (i + 1); T[i] = C.length > k ? C[k - 1] + 0.02 : 1e9; } // en un pelotón solo los primeros llevan todo el detalle
    pega(); S.end(); R.end();
  }
  /** Quien se pega a la cámara (c: a qué distancia pasa) se quita de en medio de una vez, en un par de décimas: a medias parecería de cristal. Al cambiar de plano (dt = 0), al momento. De 0, entero, a 1, nada; su sombra se queda. */
  _quita(s, c, dt) { s.fuera = c < (s.fuera ? 1.75 : 1.35); const k = dt > 1e-4 ? Math.max(dt, 0.008) * 7 : 1; return (s.ido = clamp((s.ido || 0) + (s.fuera ? k : -k))); }
  /** Altura a la que descansan las tablas: el punto más alto bajo ellas, para que ningún bulto se las trague. */
  _rest(r, fine) {
    const H = r.W.hf, x = r.p.x, z = r.p.z; if (r.sf.deck) return r.p.y; const h = H.at(x, z); if (!fine || r.mode !== 'ground' || r.S.wheels) return h;
    const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw), n = r.n, k = -(n.x * fx + n.z * fz) / Math.max(0.3, n.y); let m = h; for (const o of [-0.6, -0.3, 0.3, 0.6]) m = Math.max(m, H.at(x + fx * o, z + fz * o) - k * o); return h + (m - h) * 0.8;
  }
  /** Mide lo que sobresale la tabla de la nieve que se ve y va corrigiendo hasta que solo se clava el canto; en nieve blanda se hunde al deslizar, y parado descansa a la vista en su propia huella. p, q: dónde está; h: de su origen a la base; w: media anchura. */
  _asienta(s, k, dt, h, w, solo = 0) {
    const r = s.r; if (r.mode !== 'ground' || r.sf.deck || s.dist > 32) { if (s.hy) s.hy = damp(s.hy, 0, 8, dt); return; }
    const H = r.W.hf; let m = 1e9, u = 0; for (const z of [-0.45, 0, 0.45]) { a.set(0, 0, z).applyQuaternion(q).add(p); const y = a.y - H.at(a.x, a.z); if (y < m) m = y; u += y / 3; }
    const y = lerp(m, u, 0.35), f = Math.abs(Math.sin(r.lean * 0.98)), e = h * Math.sqrt(1 - f * f) + w * f - lerp(lerp(0.003, 0.016, f), lerp(0.001, 0.034 - 0.016 * clamp(r.speed / 14), smooth(0.2, 3, r.speed)), r.sf.pow) - y; s.he = k && !solo ? (s.he + e) / 2 : e;
    if (k && dt > 1e-4) s.hy = clamp((s.hy || 0) + s.he * (1 - Math.exp(-9 * dt)), -0.07, 0.09);
  }
  _put(key, pos, rot, s, scale = one) {
    if (!s.ve && !s.s1 && !s.s2) return; const e = s.av.esc; if (e !== 1) { pos = P1.copy(pos).sub(s.av.O).multiplyScalar(e).add(s.av.O); scale = S1.copy(scale).multiplyScalar(e); } const R = this.rig, n = R.niv.get(key); M.compose(pos, rot, scale);
    if (s.ve) R.push(n ? n[Math.min(2, s.lo)] : key, M, s.o.g1, s.o.g2, s.agl, s.fade, s.mez); if (s.s1) R.sombra(n ? n[s.lo ? 2 : 1] : key, M, 1); if (s.s2 && key !== 'pole') R.sombra(n ? n[2] : key, M, 2); // en la sombra amplia un bastón no llega a un texel
  }

  /** Un bastón: pasa por dentro del puño con la holgura que da la muñeca. Clavado (cl) la punta descansa en la nieve, con la palma en el pomo (pm) cuelga de ella y suelto (dr) pende de la dragonera. */
  _baston(s, i, B, m, crash) {
    const { r, av } = s, h = av.q[i]; p.copy(m.g).applyQuaternion(h).add(av.p[i]); a.copy(m.e).applyQuaternion(h).negate();
    if (!crash) {
      av.baston(i, B, c); const k = c.dot(a), l = (1 - B.pm) * (1 - B.dr); if (k < 0.92) { a.lerp(b.copy(c).addScaledVector(a, -k).normalize(), 0.39).normalize(); a.lerp(c, 1 - l); } else a.copy(c);
      if (B.pm > 0.01) p.lerp(b.copy(m.p).applyQuaternion(h).add(av.p[i]).addScaledVector(a, 0.085), B.pm); if (B.dr > 0.01) { p.lerp(b.copy(av.p[i]).addScaledVector(DN, 0.13), B.dr); a.lerp(DN, B.dr); }
      a.normalize(); const g = r.W.h(p.x + a.x * 1.1, p.z + a.z * 1.1), y = clamp((g - 0.03 - p.y) / 1.13, -1, 0.4), n = a.y < y - 0.02 ? y - 0.02 : lerp(a.y, y, B.cl), w = Math.hypot(a.x, a.z); if (n !== a.y && w > 1e-4) { a.x *= Math.sqrt(1 - n * n) / w; a.z *= Math.sqrt(1 - n * n) / w; a.y = n; } // la punta ni se entierra ni, clavada, se queda en el aire
    }
    a.normalize(); { const k = i === 6 ? 0 : 1, t = ((s.pica ||= [new THREE.Vector4(), new THREE.Vector4()])[k]), x = p.x + a.x * 1.12, z = p.z + a.z * 1.12; t.set(x, p.y + a.y * 1.12, z, s.dist < 40 ? p.y + a.y * 1.12 - r.W.h(x, z) : 9); } // dónde está la punta y a qué altura de la nieve
    q.setFromUnitVectors(DN, a); if (s.sue || crash) suelta(s, 'b' + i, 'pole', p, q, this.dt, crash); this._put('pole', p, q, s);
  }
  _gear(s, t, dt) {
    this.dt = dt; if (s.sueDe !== s.r.sport) { s.sueDe = s.r.sport; s.sue = null; } // con otro equipo, lo que quedó tirado del anterior ya no cuenta
    const { r, av } = s, sp = r.sport, crash = r.mode === 'crash', o = av.O, R = av.R; s.agl = Math.max(0, o.y - r.W.h(o.x, o.z));
    const foot = (i, out) => out.copy(SOLE).applyQuaternion(av.q[i]).add(av.p[i]);
    if (sp === 'ski' || sp === 'speed') {
      for (const [k, i] of [[0, 12], [1, 15]]) {
        q.copy(av.q[i]);
        if (r.sw && !crash) q.multiply(q2.setFromAxisAngle(Yv, 0)); // el cuerpo ya va girado
        foot(i, p); s.trail[k].copy(p); if (s.sue || crash) suelta(s, k, 'ski', p, q, dt, crash); this._put('ski', p, q, s); if (!s.sue) this._asienta(s, k, dt, 0.055, 0.045);
      }
      if (sp === 'ski' && s.lo < 3) { this._baston(s, 6, av.P.L, MANO.L, crash); this._baston(s, 9, av.P.R, MANO.R, crash); }
    } else if (sp === 'board') {
      foot(12, a); foot(15, b); p.copy(a).add(b).multiplyScalar(0.5);
      {
        a.sub(b).normalize(); if (crash) c.copy(av.p[11]).sub(av.p[12]).add(av.p[14]).sub(av.p[15]); else c.copy(Yv).applyQuaternion(av.q[12]); b.crossVectors(c, a).normalize(); c.crossVectors(a, b); q.setFromRotationMatrix(M.makeBasis(b, c, a));
      }
      s.trail[0].copy(p); s.trail[1].copy(p); this._put('board', p, q, s); this._asienta(s, 1, dt, 0.045, 0.128, 1);
    } else if (sp === 'sled' || sp === 'bike' || sp === 'moto') {
      // El vehículo cuelga del marco raíz; tras una caída sigue su propio camino pegado al suelo.
      if (crash) { p.copy(r.p); r0.copy(r.q); } else { p.copy(o); r0.copy(R); } if (s.sue || crash) suelta(s, 'v', sp, p, r0, dt, crash);
      const base = b.copy(p);
      if (sp === 'sled') {
        this._put('sled', base, r0, s); for (const k of [0, 1]) s.trail[k].set(k ? -0.21 : 0.21, 0, 0).applyQuaternion(r0).add(base);
        if (s.dist < 70) for (const [i, m] of [[6, MANO.L], [9, MANO.R]]) { // riendas: del travesaño a la mano, donde entran por el lado del meñique; sueltas, descansan sobre el asiento
          p.set(RIENDA[0] * m.s, RIENDA[1], RIENDA[2]).applyQuaternion(r0).add(base); a.set(0.1 * m.s, 0.31, 0.02).applyQuaternion(r0).add(base);
          if (!crash) a.lerp(c.copy(m.g).addScaledVector(m.e, -0.045).applyQuaternion(av.q[i]).add(av.p[i]), av.rie);
          a.sub(p); const l = a.length(); this._put('rienda', p, q.setFromUnitVectors(DN, a.multiplyScalar(1 / l)), s, sc.set(1, l, 1));
        }
      }
      else if (sp === 'bike') {
        this._put('bike', base, r0, s);
        q.copy(r0).multiply(q2.setFromAxisAngle(AXIS, av.steer)); p.copy(HEAD).applyQuaternion(r0).add(base); this._put('fork', p, q, s);
        p.addScaledVector(a.copy(FA).applyQuaternion(q), 1); q.multiply(q2.setFromAxisAngle(Xv, av.wheel % TAU)); this._put('wheel', p, q, s); s.trail[0].copy(p); s.trail[0].y -= 0.36;
        p.copy(RA).applyQuaternion(r0).add(base); q.copy(r0).multiply(q2); this._put('wheel', p, q, s); s.trail[1].copy(p); s.trail[1].y -= 0.36;
        p.copy(BB).applyQuaternion(r0).add(base); q.copy(r0).multiply(q2.setFromAxisAngle(Xv, av.crank)); this._put('crank', p, q, s);
      } else {
        this._put('moto', base, r0, s); const cb = r.mode === 'ground' ? (r.cab || 0) * 0.85 : 0; // el morro sube y baja; los esquís se quedan en la nieve
        for (const k of [1, -1]) { q.copy(r0).multiply(q2.setFromAxisAngle(Xv, cb)); p.set(k * 0.42, 0.3, 0.62).applyQuaternion(q).add(base); q.multiply(q2.setFromAxisAngle(Yv, av.steer * 0.8)); this._put('motoSki', p, q, s); s.trail[k > 0 ? 0 : 1].copy(p); s.trail[k > 0 ? 0 : 1].y -= 0.3; }
        p.set(0, 0.98, 0.26).applyQuaternion(r0).add(base); q.copy(r0).multiply(q2.setFromAxisAngle(Yv, av.steer)); this._put('motoBar', p, q, s);
      }
    } else for (const [k, i] of [[0, 12], [1, 15]]) foot(i, s.trail[k]);

    if (sp === 'rocket' && !crash) {
      this._put('jet', p.set(0, 0.1, 0).applyQuaternion(av.q[2]).add(av.p[2]), av.q[2], s);
      if (r.mode === 'fly') { const k = r.boosting ? 1.5 : 0.6; for (const j of JETS) { a.set(j[0], j[1] + 0.1, j[2]).applyQuaternion(av.q[2]).add(av.p[2]); q.copy(av.q[2]).multiply(q2.setFromAxisAngle(Xv, Math.PI)); this._put('flame', a, q, s, sc.set(k > 1 ? 1.25 : 0.9, k * (0.85 + 0.3 * Math.sin(t * 61 + j[0] * 20)), k > 1 ? 1.25 : 0.9)); } }
    }
    const S = r.S;
    if (S.canopy && !crash) {
      const k = s.can = lerp(s.can ?? 0, r.canopy * (1 - (r.perdida || 0) * (0.3 + 0.12 * Math.sin(t * 27))), 1 - Math.exp(-9 * dt)), up = smooth(0.15, 0.85, k);
      p.copy(av.p[0]).addScaledVector(a.set(0, 0.1, 0.08).applyQuaternion(R), 1); q.copy(av.p[0].y > -1e9 ? r.q : r.q);
      if (sp === 'para') this._put('harness', p, av.q[0], s); const fp = s.fp && av.ojo.on; if (fp) p.copy(av.ojo.e).add(a.set(0, -0.50, 0.50).applyQuaternion(r.q)); // con las gafas puestas, las bandas quedan delante: es donde se verían levantando un poco la cabeza
      if (k > 0.05) {
        // Vela: se infla desde atrás y se adelanta o retrasa con el frenado.
        q.multiply(q2.setFromAxisAngle(Xv, -(1 - up) * 1.25 + clamp(r.accel * 0.02, -0.18, 0.2)));
        this._put(sp === 'para' ? 'para' : 'speed', p, q, s, sc.set(lerp(0.35, 1, up) * (fp ? 1.4 : 1), lerp(0.75, 1, up) * (fp ? 1.6 : 1), lerp(0.5, 1, up)));
        if (s.dist < 60) { // mandos: el asa dentro del puño y el cabo del freno hasta la polea de la banda
          c.set(0.27 * (fp ? 1.4 : 1), 0.46 * (fp ? 1.6 : 1), -0.1); for (const [i, m] of [[6, MANO.L], [9, MANO.R]]) {
            b.copy(m.g).applyQuaternion(av.q[i]).add(av.p[i]); a.copy(m.e).applyQuaternion(av.q[i]); q2.setFromUnitVectors(DN, a); this._put('rienda', P2.copy(b).addScaledVector(a, -0.065), q2, s, sc.set(1.4, 0.13, 1.4));
            a.set(c.x * m.s, c.y, c.z).applyQuaternion(q).add(p).sub(b); const l = a.length(); this._put('rienda', b, q2.setFromUnitVectors(DN, a.multiplyScalar(1 / Math.max(l, 1e-3))), s, sc.set(0.45, l, 0.45));
          }
        }
      }
    } else s.can = 0;
  }
}
