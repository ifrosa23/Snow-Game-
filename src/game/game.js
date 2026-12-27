// El juego: carga el mundo, mueve a todos, decide qué se ve y une eventos, mundo libre, mapa e interfaz.
import { M, abre, pincel, listos, tamano, empieza, pon, marco } from '../motor/gl.js';
import { Vector3, Quaternion, Camara } from '../motor/mates.js';
import { relieve, pistas } from '../motor/relieve.js';
import { Suelo } from '../motor/suelo.js';
import { Cielo } from '../motor/cielo.js';
import { Mar } from '../motor/mar.js';
import { Light } from '../motor/luz.js';
import { Bosque } from '../motor/bosque.js';
import { Matas } from '../motor/matas.js';
import { Trails } from '../motor/surcos.js';
import { Particles, Snowfall, Estelas, P } from '../motor/polvo.js';
import { Lineas } from '../motor/lineas.js';
import { Lente } from '../motor/lente.js';
import * as taller from '../core/taller.js';
import { clamp, lerp, smooth, damp, wrapPi, Track, rng } from '../core/util.js';
import { VP } from '../core/pantalla.js';
import { HeightField } from '../world/height.js';
import { sowTrees } from '../world/siembra.js';
import { TreeIndex } from '../world/arboles.js';
import { pasos } from '../world/pasos.js';
import { Props } from '../world/props.js';
import { calienta as diana } from '../world/course.js';
import { carteles, pasarela } from '../world/senales.js';
import { Viento, racha } from '../world/viento.js';
import { Aves } from '../world/aves.js';
import { Maquinas, formas as maquinas } from '../world/maquinas.js';
import { Fauna } from '../world/fauna.js';
import { formas as bichos } from '../world/bichos.js';
import { Gente, formas as gente } from '../world/gente.js';
import { Parapentes, formas as aire } from '../world/aire.js';
import { Helicoptero, formas as heli } from '../world/helicoptero.js';
import { Riders } from '../rider/riders.js';
import { OUTFITS, NOMBRES, tocado } from '../rider/outfits.js';
import { World, THERMALS } from './world.js';
import { Dentro } from './dentro.js';
import { Marcas } from './marcas.js';
import { Silla } from './silla.js';
import { Rider, choque } from './physics.js';
import { SPORTS, WHEEL } from './sports.js';
import { Fx } from './fx.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { Tricks } from './tricks.js';
import { Save } from './save.js';
import { EVENTS, EV } from './events.js';
import { RUNS, BRUJA, buildLeg } from './run.js';
import { Quality } from './quality.js';
import { Ambient } from './ambient.js';
import { Bolas } from './bolas.js';
import { Coladas } from './coladas.js';
import { Tejados } from './tejados.js';
import { calienta as nube } from './nube.js';
import { Portada, PLANOS } from './portada.js';
import { Repeticion } from './repeticion.js';
import { Fantasma } from './fantasma.js';

const v = new Vector3(), v2 = new Vector3(), q4 = new Quaternion(), q = {};

export class Game {
  constructor(canvas, ui, audio) { this.canvas = canvas; this.ui = ui; this.audio = audio; this.save = new Save(); this.state = 'load'; this.t = 0; this.flow = 0.4; this.frost = 0; this.run = null; this.rew = 0; this.snaps = []; this.snapT = 0; this.flashK = 0; this.time = 1; this.disc = 0; this.wx = 60; this.bots = []; }

  /** Lo levanta todo. Devuelve si el navegador puede dibujarlo. */
  async load(step, base = 'assets/world/') {
    if (!abre(this.canvas, true)) return false; tamano(Math.round(VP.w), Math.round(VP.h)); this.camera = new Camara(60, VP.w / VP.h, 0.3, 30000); this.reloj = 0; this.extra = []; const raiz = base.replace(/world\/$/, ''), brocha = pincel(raiz); brocha.catch(() => {});
    await step(0.05, 'Abriendo pistas'); this.quality = new Quality(this); const hf = (this.hf = await HeightField.load(base)), pide = (coste, nombre, f) => new Promise((ok) => taller.urge(coste, ok, nombre, f, hf.suelto())), siembra = pide(58, 'siembra', (d) => sowTrees(HeightField.de(d))), piel = pide(90, 'suelo', (d) => ({ ...relieve(d.q, d.masks, d.esc), pista: pistas(HeightField.de(d)) })); // en otros núcleos, mientras aquí se hace lo demás
    await step(0.18, 'Encerando las tablas'); this.light = new Light(hf); this.sky = new Cielo(); this.mar = new Mar(); this.matas = new Matas(); this.riders = new Riders(52); this.trails = new Trails(hf); this.parts = new Particles(); this.snow = new Snowfall(); this.est = new Estelas(); this.lente = new Lente(); this.lines = new Lineas(hf); this.fx = new Fx(this.trails, this.parts, this.est);
    await step(0.28, 'Plantando 310.000 abetos'); const S = await siembra; this.trees = new TreeIndex(S); this.bosque = new Bosque(hf, S);
    await step(0.40, 'Encendiendo las chimeneas'); this.props = new Props(hf, this.trees); this.world = new World(hf, this.trees, this.props);
    await step(0.66, 'Pisando la nieve'); this.suelo = new Suelo(hf, await piel); this._oldTracks();
    this.viento = new Viento(); this.world.racha = racha; this.bolas = this.fx.bolas = new Bolas(this); this.coladas = this.fx.coladas = new Coladas(this); this.tejados = new Tejados(this);
    this.input = new Input(this.canvas); this.tricks = new Tricks(); this.tricks.show = (t, d) => this._trick(t, d); this.cam = new Camera(this.camera, this.world); this.rep = new Repeticion(this); this.fan = new Fantasma(this); this.dentro = new Dentro(this); this.silla = new Silla(this);
    const pr = new Rider(this.world, { sport: 'ski' }); pr.onEvent = (t, d) => this._ev(t, d); this.player = { r: pr, slot: this.riders.add(pr, this._outfit()), name: 'Tú', me: true }; this.player.slot.solid = true; this.persona();
    await step(0.76, 'Repartiendo forfaits'); this._spots(); this.amb = new Ambient(this); this.mete(this.amb); this.marcas = new Marcas(this); this.mete(this.marcas); { const d = this.save.d; d.places = d.places.filter((id) => this.spots[id]); d.bells = d.bells.filter((id) => this.amb.bells.some((b) => b.id === id)); } this.port = new Portada(this); this.quality.set(this.save.d.cfg.q); this.applyCfg(); this.cam.mode = this.save.d.cfg.cam;
    this.spawn(this.save.d.spot in this.spots ? this.save.d.spot : 'loma', true); this.light.setHour(PLANOS[0].h);
    addEventListener('resize', () => { this.quality.resize(); this._encuadre(); }); this.input.onLost = () => { this.pause(); this.ui.toast('Mando desconectado', 'warn'); };
    await step(0.88, 'Calentando motores'); nube(); diana(); await Promise.all([brocha, this.quality.pulso(), taller.cierra(), listos((k) => step(0.88 + 0.1 * k, 'Calentando motores'))]); this.title(); this.frame(performance.now(), 0.016); await step(1, '¡Listo!'); return true;
  }
  /** Lo que se dibuja por su cuenta. Puede llevar: copias(ojo, suelo, reloj), piezas repetidas; pinta(cam, suelo), cuerpos; sombras(cam, suelo); velo(), transparencias. */
  mete(x) { this.extra.push(x); }
  saca(x) { const i = this.extra.indexOf(x); if (i >= 0) this.extra.splice(i, 1); }
  _outfit() { return tocado(OUTFITS[this.save.d.outfit] || OUTFITS.valle, this.save.d.toca | 0); }
  /** Quién eres y qué llevas en la cabeza. */
  persona(cara = this.save.d.cara, toca = this.save.d.toca) { const d = this.save.d, s = this.player.slot; if (cara !== d.cara || toca !== d.toca) { d.cara = cara; d.toca = toca; this.save.soon(); } s.cara = cara % NOMBRES.length; this.riders.dress(s, this._outfit()); s.ge.risa = 1.6; }
  _oldTracks() {
    const w = this.hf.world, L = w.pistes.map((p) => ({ track: new Track(p.pts), w: p.w, n: 16, deep: 0.021 })); for (const k in w.routes) L.push({ track: new Track(w.routes[k]), w: 34, n: k === 'alud' ? 2 : 7, deep: 0.085 });
    const P = w.park; for (const o of [30, -36, 0]) { const l = Math.hypot(P.to[0] - P.from[0], P.to[1] - P.from[1]), dx = (P.to[0] - P.from[0]) / l, dz = (P.to[1] - P.from[1]) / l; L.push({ track: new Track([[P.from[0] - dz * o, P.from[1] + dx * o], [P.to[0] - dz * o, P.to[1] + dx * o]]), w: 14, n: 12, deep: 0.02 }); }
    this.trails.seed(L, rng(7)); pasos(this.hf, this.props.puertas, this.trails, rng(19), this.props.terrones);
  }
  applyCfg() { const c = this.save.d.cfg; this.cam.shakeK = c.shake; this.input.vib = c.vib; this.player.r.assist = c.assist; this.audio.volume(c.music, c.sfx); }
  /** Cámara de juego: 0 cercana, 1 lejana, 2 primera persona. Se recuerda de una vez para otra. */
  vista(m) { this.cam.mode = this.save.d.cfg.cam = m; this.cam.cut(); this.save.soon(); }
  setCfg(k, val) { this.save.d.cfg[k] = val; this.save.soon(); if (k === 'q') this.quality.set(val); this.applyCfg(); }

  // ---------------------------------------------------------------- Lugares
  _spots() {
    const { hf } = this, w = hf.world, S = (this.spots = {}), T = (id, s) => { const p = w.pistes.find((x) => x.id === id), t = new Track(p ? p.pts : w.routes[id]); t.at(s, q); return { x: q.x, z: q.z, yaw: Math.atan2(q.dx, q.dz) }; }, near = (id, x, z) => { const t = new Track(w.pistes.find((p) => p.id === id)?.pts || w.routes[id]); t.nearest(x, z, -1, 0, q); return T(id, q.s); };
    const fix = { cima: T('corredor', 8), aguja: T('circo', 10), queb: T('roya', 10), hermanas: T('hermanas', 10), alta: T('directa', 6), media: T('bosque', 4), loma: T('loma', 6), collado: T('collado', 206), circo: near('circo', -1350, -300), lobo: T('lobo', 10), bruja: { x: BRUJA.start[0], z: BRUJA.start[1], yaw: BRUJA.start[2] }, roya: near('roya', 1300, 540), urogallo: near('bosque', -330, 1250), umbria: T('umbria', 6), norte: near('alud', 150, -2350), pueblo: { x: -97.5, z: 2115.6, yaw: -2.1 }, lago: { x: 640, z: 2190, yaw: 1 }, garganta: near('hermanas', 2060, 500) };
    { const P = w.park, a = Math.atan2(P.to[0] - P.from[0], P.to[1] - P.from[1]); fix.park = { x: P.from[0] - Math.sin(a) * 15, z: P.from[1] - Math.cos(a) * 15, yaw: a }; }
    for (const p of w.places) { const f = fix[p.id]; let s = f; if (!s) { const e = 6, gx = hf.base(p.x + e, p.z) - hf.base(p.x - e, p.z), gz = hf.base(p.x, p.z + e) - hf.base(p.x, p.z - e); s = { x: p.x, z: p.z, yaw: Math.atan2(-gx, -gz) }; } S[p.id] = { ...s, id: p.id, name: p.name, px: p.x, pz: p.z, r: p.r, place: true }; }
    for (const b of this.props.balloons) S[b.id] = { id: b.id, name: b.name, x: b.x, z: b.z, px: b.x, pz: b.z, y: b.y + 1.2, yaw: Math.atan2(-b.x, -b.z), r: 90, balloon: true };
    // Punto de salida de cada evento, para el mapa y para arrancarlos en el sitio. `calle`: por dónde pasa la parrilla al salir.
    const calle = [];
    for (const e of EVENTS) {
      let p; if (e.legs) { const l = buildLeg(e.legs[0], hf, e, 0); if (e.legs[0].base) p = { x: BRUJA.start[0], z: BRUJA.start[1] }; else if (l.fly) p = { x: l.pts[0][0], z: l.pts[0][2] }; else { l.track.at(l.s0, q); p = { x: q.x, z: q.z }; } } else if (e.on === 'park') { const P = w.park, L = Math.hypot(P.to[0] - P.from[0], P.to[1] - P.from[1]), dx = (P.to[0] - P.from[0]) / L, dz = (P.to[1] - P.from[1]) / L, o = e.lat || 0, s = e.s0 ?? 6; p = { x: P.from[0] + dx * s - dz * o, z: P.from[1] + dz * s + dx * o }; } else if (e.on) p = T(e.on, e.from); else if (e.mesa !== undefined) { const f = w.features[e.mesa]; p = { x: f.x - Math.sin(f.a) * 96, z: f.z - Math.cos(f.a) * 96 }; } else if (Array.isArray(e.from)) p = { x: e.from[0], z: e.from[1] }; else p = { x: S[e.from].x, z: S[e.from].z };
      e.x = p.x; e.z = p.z; e.y = hf.at(p.x, p.z);
      const on = e.legs ? e.legs[0].on : e.on; if (on && on !== 'park') { const k = w.pistes.find((v) => v.id === on), t = new Track(k ? k.pts : w.routes[on]), s0 = e.legs ? e.legs[0].from : e.from; for (let s = Math.max(1, s0 - (e.mass ? 14 : 8)); s < s0 + 45; s += 4) { t.at(s, q); calle.push([q.x, q.z, e.mass ? 11 : e.bots ? 7.4 : 4]); } }
    }
    carteles(this.props, S, (x, z) => calle.every((c) => Math.hypot(c[0] - x, c[1] - z) > c[2])); for (const d of hf.decks) pasarela(this.props, d);
    const { props } = this; for (const f of [bichos, aire, gente, maquinas, heli]) f(props.cosas); props.cierra(this.suelo); this.aves = new Aves(hf, S); this.maq = new Maquinas(this); this.fauna = new Fauna(this); this.gente = new Gente(this); this.velas = new Parapentes(hf, props); this.heli = new Helicoptero(this); for (const x of [this.bolas, this.maq, this.fauna, this.gente, this.velas, this.heli]) this.mete(x);
  }
  known(id) { const s = this.spots[id]; return !!s && (s.balloon ? this.save.d.places.length >= 6 || this.save.d.places.includes(id) : ['media', 'alta', 'loma', 'pueblo', 'umbria', 'cima'].includes(id) || this.save.d.places.includes(id)); }
  unlocked(e) { return this.save.stars >= (e.star || 0); }
  forceSport(r, id) { r.sport = id; r.S = SPORTS[id]; if (r.S.kind !== 'fly') r.last = id; r.canopy = r.S.canopy ? 1 : 0; }

  /** Aparece en un sitio conocido. */
  spawn(id, quiet = false) {
    this.silla.corta(); if (!this.spots[id]) id = 'media'; const s = this.spots[id], r = this.player.r; r.rag = null; if (r.mode === 'crash') r.mode = 'ground'; this.tricks.reset(); this.clearRewind();
    if (s.balloon) { this.forceSport(r, 'wing'); r.place(s.x + Math.sin(s.yaw) * 4, s.z + Math.cos(s.yaw) * 4, s.yaw, 11, s.y); r.flyT = 0.4; } else { if (r.S.kind === 'fly' && !r.S.ski) this.forceSport(r, SPORTS[r.last]?.kind === 'snow' ? r.last : 'ski'); if (id === 'pueblo') this.forceSport(r, 'foot'); else if (r.sport === 'foot') this.forceSport(r, 'ski'); if (id === 'bruja') this.forceSport(r, 'wing'); r.place(s.x, s.z, s.yaw, 0); }
    this.still = !s.balloon && r.sport !== 'wing' && !this.run;
    this.at = id; if (!s.balloon) { this.save.d.spot = id; this.save.soon(); } this.cam.setOrbit(null); this.cam.cut(); this.settle(); this.amb?.sweep(s.x, s.z); if (!quiet) this.discover(id);
  }
  settle() { const s = this.player.slot; s.dy = s.hy = 0; s.loose = null; this.fx.st.delete(s); for (const b of this.bots) this.fx.st.delete(b.slot); this.trails.dirty = 2; this.eyeCut = true; this.safe = null; this.pushT = 0; }
  discover(id) { const s = this.spots[id]; if (!s || this.save.d.places.includes(id)) return; this.save.d.places.push(id); this.save.soon(); if (this.save.d.places.length > 1) { this.ui.discover(s.name, this.save.d.places.length, Object.keys(this.spots).length); this.audio.sting('sitio'); this.xp(150); } }
  xp(n) { const up = this.save.addXp(n); if (up) { this.ui.level(up, this._unlocks(up)); this.audio.sting('nivel'); } return up; }
  _unlocks(l) { return Object.values(OUTFITS).filter((o) => !o.stars && o.need === l).map((o) => o.name); }
  gotBell(b) { this.save.d.bells.push(b.id); this.save.soon(); this.audio.bell(1); this.fx.confetti(b.x, b.y, b.z, 40); this.ui.toast(`Cencerro ${this.save.d.bells.length} de ${this.amb.bells.length}`, 'gold'); this.flow = Math.min(1, this.flow + 0.4); this.xp(100); }

  // ---------------------------------------------------------------- Personajes
  spawnBot(name, outfit, sport = 'ski') {
    const r = new Rider(this.world, { ai: true, sport }), slot = this.riders.add(r, outfit); if (!slot) return null; const b = { r, slot, name, outfit, skill: 0.6 };
    r.onEvent = (t, d) => { if (t === 'land') this.fx.land(slot, d, false); else if (t === 'crash' && slot.dist < 70) { this.fx.burst(r.p.x, r.p.y + 0.4, r.p.z, r.v.x, r.v.z, 0.9); this.audio.thud(0.5 * (1 - slot.dist / 70)); } }; this.bots.push(b); return b;
  }
  removeBot(b) { const i = this.bots.indexOf(b); if (i >= 0) this.bots.splice(i, 1); this.riders.remove(b.slot); }
  crowd(...a) { this.amb.cheer(...a); }
  wear(id) { const o = OUTFITS[id]; if (!o) return; this.save.d.outfit = id; this.save.soon(); this.riders.dress(this.player.slot, this._outfit()); this.player.slot.ge.risa = 1.4; }
  canWear(o) { return o.stars ? this.save.stars >= o.stars : this.save.level >= o.need; }

  // ---------------------------------------------------------------- Estados
  setState(s) { const p = this.state; if (p === 'map' && s !== p && this.camera.view?.enabled) this.camera.clearViewOffset(); if (s !== 'free' && s !== 'event') { if (this.rewOn) this._rewEnd(); this.binoc = false; } this.state = s; this.input.spend(); this.input.nav = null; this.ui.state(s, p); this.audio.scene(s, this); }
  title() { this.silla.corta(); this.setState('title'); this.port.start(); }
  /** La primera vez se llega como se llega a esquiar: sentado en la silla, a punto de bajarse arriba. */
  estrena() { const u = this.save.d.tut, s = this.spots.loma, l = !u.estreno && this.props.lifts.find((x) => !x.cab && Math.hypot(x.to[0] - s.px, x.to[1] - s.pz) < 60); if (!l) return; u.estreno = 1; this.save.soon(); this.forceSport(this.player.r, 'ski'); this.silla.toma(l, true, true); }
  play() { this.port.end(); this.setState('free'); this.light.rate = 1 / 78; this.amb.fill(this.quality.q.amb); this.spawn(this.save.d.spot); this.cam.dist = 26; this.save.d.plays++; this.save.soon(); }
  pause() { if (this.state === 'free' || this.state === 'event') { this.back = this.state; this.setState('pause'); } }
  resume() { this.setState(this.run ? 'event' : 'free'); this.last = 0; }

  openMap(sel = null) {
    if (this.state !== 'free' && this.state !== 'pause' && this.state !== 'results') return; if (this.run) this.quit(true); const p = this.player.r.p; this.map = { x: clamp(p.x, -3000, 3000), z: clamp(p.z, -3000, 3000), d: 240, D: 2300, yaw: this.cam.yaw, Y: Math.PI, el: 0.35, E: 0.82, t: 0 }; if (Math.abs(wrapPi(this.map.yaw - Math.PI)) > 2.6) this.map.yaw = wrapPi(this.map.yaw); this.setState('map'); this.ui.select(sel); this.audio.whoosh(0.7);
  }
  closeMap() { this.setState('free'); this.cam.cut(); this.eyeCut = true; this.audio.whoosh(0.5); }
  travel(id) { this.setState('free'); this.flash(); this.spawn(id); this.zoomIn(); }
  zoomIn(k = 90) { this.cam.update(0.0001, this.player.r, this.player.slot, this.input); this.cam.dist = k; this.cam.up = k * 0.35; this.audio.whoosh(1); }
  flash() { this.ui.flash(); }

  startEvent(id) {
    const e = EV[id]; if (!e || !this.unlocked(e)) return; this.silla.corta(); if (this.run) this.quit(true); this.amb.clear(); this.amb.clearCrowd(); this.gente.fuera(); this.flash(); this.player.r.assist = this.save.d.cfg.assist; const R = (this.run = new RUNS[e.type](this, e)); this.ev = e; this.setState('event'); R.setup(); this.ui.event(e); if (e.from && this.spots[e.from]) this.discover(e.from); this.audio.music('carrera');
  }
  restart() { if (this.run) { this.flash(); this.setState('event'); this.run.restart(); } else { this.flash(); this.spawn(this.at || 'media'); } }
  /** Sale del evento y sigue libre donde esté. */
  quit(quiet = false) {
    const R = this.run; if (!R) return; this.run = null; R.dispose(); this.amb.clearCrowd(); const r = this.player.r; r.dragK = r.pushK = 1; this.player.done = 0; this.tricks.reset(); this.frost = 0; this.rep.clear(); this.light.rate = 1 / 78; if (r.mode === 'foot') this.forceSport(r, SPORTS[r.last]?.kind === 'snow' ? r.last : 'ski'), r.place(r.p.x, r.p.z, r.yaw, 2); // nadie se queda descalzo al salir de una prueba de vuelo
    this.cam.cut(); if (!quiet) { this.setState('free'); this.flash(); } this.amb.fill(this.quality.q.amb); this.audio.music('libre');
  }
  onRunEnd(R) {
    const ok = R.res.ended && (R.res.stars[0] || R.res.stars[1] || R.res.stars[2]); this.audio.sting(ok ? 'meta' : 'fallo'); if (ok) { this.audio.cheer(1); this.input.buzz(0.8, 300); } const y = this.player.r.yaw; this.cam.setOrbit({ az: y + 2.7, el: 0.16, dist: this.player.r.mode === 'fly' ? 11 : 6.2, spin: 0.22, up: 1, fov: 46, k: 2.2, t: 0 });
  }
  showResults(R) {
    const e = R.ev, S = this.save, before = S.stars, n = S.setStars(e.id, R.res.stars), low = e.type === 'race'; let rec = false;
    if (R.res.ended) rec = e.type === 'race' ? S.record(e.id, R.res.time, true) : e.type === 'land' ? S.record(e.id, R.res.dist, true) : S.record(e.id, { speed: R.res.kmh, smash: R.res.hits, alud: R.res.run, climb: R.res.alt }[e.type] ?? R.res.score, false); if (rec) this.fan.guarda(R); void low;
    const xp = Math.round((R.res.ended ? 60 : 15) + n * 200 + Math.min(300, this.tricks.total / 60)); const open = EVENTS.filter((x) => x.star > before && x.star <= S.stars), wearNew = Object.values(OUTFITS).filter((o) => o.stars && o.stars > before && o.stars <= S.stars); S.d.done++; S.flush();
    this.setState('results'); this._encuadre(); this.ui.results(R, { n, rec, xp, open, wear: wearNew }); this.xp(xp); if (n) this.audio.sting('estrella');
  }
  nextEvent(id) { const i = EVENTS.findIndex((e) => e.id === id), L = [...EVENTS.slice(i + 1), ...EVENTS.slice(0, i)]; return L.find((e) => this.unlocked(e) && (this.save.d.stars[e.id] || []).filter(Boolean).length < 3 && !this.save.d.stars[e.id]) || L.find((e) => this.unlocked(e) && (this.save.d.stars[e.id] || []).filter(Boolean).length < 3) || L[0]; }

  openWardrobe() { if (this.silla.on && this.silla.l.cab) this.silla.deja(); /* dentro de la cabina no hay sitio para probarse nada */ this.back = this.run ? 'event' : 'free'; this.setState('wardrobe'); this.fx.sinVaho = true; const yw = this.player.r.yaw, so = this.light.sun; this.cam.setOrbit({ who: this.player.slot, az: yw + clamp(wrapPi(Math.atan2(so.x, so.z) - yw), -0.7, 0.7), el: 0.08, dist: 3.55, up: 0.95, fov: 36, spin: 0, k: 5, t: 0, z: 0, q: 0, ret: 0 }); this._encuadre(); this.player.slot.fp = false; }
  /** Acerca la cámara a la cara un momento: al cambiar de persona o de gorro en el vestuario. */
  /** Sigue aquí una partida traída de otro aparato (de `Save.descifra`). */
  trae(d) { this.save.pon(d); this.fan.id = null; this.amb.reset(); this.persona(d.cara, d.toca); this.wear(OUTFITS[d.outfit] ? d.outfit : 'valle'); }
  retrato() { const O = this.cam.orbit; if (O && this.state === 'wardrobe') O.ret = 3.2; }
  /** Deja al deportista en el hueco libre junto al panel; se recalcula si se gira el móvil con la pantalla abierta. */
  _encuadre() { const O = this.cam.orbit, S = this.state, tall = VP.h > VP.w, R = S === 'results'; if (!O || (!R && S !== 'wardrobe')) return; O.d0 ??= O.dist; O.dist = O.d0 * (tall ? (R ? 1.5 : 1.6) : 1); O.side = tall ? 0 : R ? -0.21 : 0.17; O.sideY = tall ? (R ? 0.31 : 0.23) : 0; O.lejos = O.dist; }
  closeWardrobe() { this.fx.sinVaho = false; this.cam.setOrbit(null); this.player.r.ojo = null; this.resume(); }
  photo() { this.back = this.state; this.setState('photo'); const r = this.player.r; this.cam.setOrbit({ az: this.cam.yaw + Math.PI + this.cam.az, el: 0.2, dist: 5.5, up: 1, fov: 48, k: 7, t: 0, sideY: VP.h < 480 ? 0.08 : 0.05 }); this.player.slot.fp = false; } // la imagen sube un poco para que la barra no tape las tablas

  endPhoto() { this.cam.setOrbit(null); this.resume(); }
  /** Vuelve a ver la última bajada; se abre desde la pausa o desde los resultados. */
  openReplay() { if (!this.rep.ready || (this.state !== 'pause' && this.state !== 'results')) return; if (this.silla.on) this.silla.deja(); this.antes = this.state; this.setState('replay'); this.flash(); this.rep.open(); this.ui.rep.entra(); this.audio.whoosh(0.6); }
  closeReplay() { if (this.state !== 'replay') return; this.rep.close(); this.flash(); this.setState(this.antes); this._encuadre(); }

  setSport(id) {
    if (this.run) { this.ui.toast('En los eventos el deporte lo pone la prueba'); return; } const r = this.player.r; if (r.sport === id || r.mode === 'grind' || this.silla.on) return;
    if (r.setSport(id)) { this.cam.kick = 0.6; this.still = this.still && r.S.kind === 'snow'; }
  }
  onLeg(id) { this.clearRewind(); this.flash(); this.ui.sportBig(id); this.audio.whoosh(1); this.flow = Math.min(1, this.flow + 0.35); this.cam.kick = 1; }
  onGate(ok, g, pen) { this.fan.puerta(this.run); if (ok) { this.audio.gate(g.ring); this.flow = Math.min(1, this.flow + 0.045); this.ui.gate(true); } else { this.audio.miss(); this.ui.gate(false, pen); } }
  /** Alguien se lleva una puerta por delante. */
  onPalo(s, v, q) { const c = this.camera, e = c.matrixWorld.elements, dx = q.x - c.position.x, dz = q.z - c.position.z, d = Math.hypot(dx, dz), me = s === this.player.slot, k = clamp(0.35 + v / 24); this.audio.palo(me ? k : k / (1 + (d / 11) ** 2), me ? 0 : ((dx * e[0] + dz * e[2]) / (d + 0.5)) * 0.7); if (me) { this.cam.bump(0.1); this.input.buzz(0.3, 40); } if (d < 45) this.fx.burst(q.x, q.y, q.z, s.r.v.x * 0.25, s.r.v.z * 0.25, 0.16, 0.6, 0.5); }
  onSmash(o, n) { this.rep.note('muñeco', o); this.audio.pop(n); this.cam.bump(0.35); this.input.buzz(0.5, 80); this.ui.smash(n); this.flow = Math.min(1, this.flow + 0.05); void o; }

  // ---------------------------------------------------------------- Avisos de las físicas
  _ev(t, d) {
    const r = this.player.r, s = this.player.slot, A = this.audio; if (this.rewOn) return; this.tricks.event(t, d, r); this.run?.event(t, d);
    if (t === 'land') { this.rep.note('cae', { q: d.q, imp: d.imp, big: d.big }); this.fx.land(s, d, true); const k = clamp(d.imp / 16); A.land(d.q, k, r.sf); this.cam.bump(k * k * 0.9); this.input.buzz(k, 110); if (d.big && !d.rail) { this.ui.land(d.q); if (d.q >= 2) s.ge.risa = 1.2 + d.q * 0.5; else s.ge.susto = 0.7; if (d.q === 3) this.flow = Math.min(1, this.flow + 0.06); } } else if (t === 'crash') {
      this.rep.note('golpe', { v: d.v }); this.fx.burst(r.p.x, r.p.y + 0.4, r.p.z, r.v.x, r.v.z, clamp(d.v / 14, 0.5, 2), r.sf.pow, 0.9); A.crash(clamp(d.v / 25)); this.cam.bump(1); this.input.buzz(1, 260); this.save.d.falls++; this.ui.crash(d.why === 'casa' && this.maq.toca(r.p) ? 'máquina' : d.why); this.flow = Math.max(0, this.flow - 0.2);
    } else if (t === 'grind') A.grind(d.on, d.k); else if (t === 'leave') { if (d.T > 0.35) { A.leave(d.pop); this.rep.note('sale', d.pop); } } else if (t === 'pop') { A.leave(1); this.rep.note('sale', 1); } else if (t === 'bump') { s.ge.susto = 0.8; A.thud(clamp(d.v / 7)); this.cam.bump(clamp(d.v / 9)); if (d.kind === 'árbol') this.fx.burst(r.p.x, r.p.y + 1.6, r.p.z, 0, 0, 0.5); else if (d.kind === 'valla' || d.kind === 'arco') this.fx.burst(r.p.x, r.p.y + 0.3, r.p.z, r.v.x * 0.6, r.v.z * 0.6, clamp(0.2 + d.v / 16), r.sf.pow); } else if (t === 'impact') { this.cam.bump(clamp((d.v - 4) / 12)); A.thud(clamp((d.v - 4) / 12)); } else if (t === 'scrape') { A.scrape(d.k); this.cam.bump(0.12); } else if (t === 'sport') { A.sport(d.to); this.ui.sport(d.to, d.auto); this.fx.burst(r.p.x, r.p.y + 0.6, r.p.z, r.v.x, r.v.z, 0.35); this.tricks.prox = 0; } else if (t === 'grab') A.grab();
  }
  _trick(t, d) { if (t === 'trick') { this.rep.note('truco', { name: d.name, pts: d.pts }); this.flow = Math.min(1, this.flow + d.pts / 3600); this.audio.trick(d.n); } else if (t === 'bank') { if (!this.run) this.xp(Math.min(120, d.pts / 90)); this.audio.bank(d.pts); } this.ui.trick(t, d); }

  // ---------------------------------------------------------------- Rebobinado
  clearRewind() { this.snaps.length = 0; this.rewOn = false; this.snapT = 0; this.rep.cut(); }
  _rewind(dt) {
    const r = this.player.r, S = this.snaps; if (S.length < 2) { return; } if (!this.rewOn) { this.rewOn = true; this.rk = S.length - 1; this.tricks.lose(); this.audio.rew(true); r.rag = null; }
    this.rk = Math.max(0, this.rk - dt * 20 * 1.9); const i = Math.floor(this.rk), a = S[i], b = S[Math.min(S.length - 1, i + 1)], k = this.rk - i; r.onEvent = null; r.restore(a); r.onEvent = (t, d) => this._ev(t, d); r.p.lerp(v.fromArray(b.p), k); r.v.lerp(v.fromArray(b.v), k); r.speed = r.v.length(); r.q.slerp(q4.fromArray(b.q), k); r.yaw += wrapPi(b.yaw - a.yaw) * k; r.lean = lerp(a.lean, b.lean, k);
  }
  _rewEnd() { const r = this.player.r; this.rewOn = false; this.snaps.length = Math.max(1, Math.floor(this.rk) + 1); const a = this.snaps[this.snaps.length - 1]; r.restore(a); this.rep.back(a.rt); this.trails.undo(a.tr); r.invul = 0.8; this.audio.rew(false); if (this.run) { this.player.hint = -1; this.run.hint = -1; } }

  // ---------------------------------------------------------------- Bucle
  _drive(dt) {
    const I = this.input, r = this.player.r, G = r.in, c = this.cam, R = this.run; if (R && (R.state === 'end')) { G.steer = 0; G.fwd = r.mode === 'fly' ? 0 : -1; G.jump = false; G.grab = 0; G.boost = false; G.mx = G.mz = 0; return; }
    G.steer = I.steer; G.fwd = r.mode === 'fly' && this.save.d.cfg.invert ? -I.fwd : I.fwd; G.jump = I.down('jump'); G.grab = r.mode === 'air' ? I.grab : 0; G.boost = I.down('boost') || (I.device === 'pad' && I.rt > 0.6 && r.mode === 'fly');
    const y = c.yaw + c.az, fx = Math.sin(y), fz = Math.cos(y); G.mx = I.vx * -fz + I.vy * fx; G.mz = I.vx * fx + I.vy * fz;
    // Impulso: energía ganada con trucos y puertas que se gasta en acelerar.
    const want = I.down('boost') && !R?.hold && !this.still && r.mode === 'ground' && r.S.kind !== 'fly' && this.flow > 0.01; this.flow = Math.min(1, this.flow + dt * 0.018);
    if (want) { this.flow = Math.max(0, this.flow - dt * 0.27); const s = Math.max(1, r.speed), a = 13 * clamp(1 - r.speed / 47, 0, 1); r.v.addScaledVector(v.copy(r.v).multiplyScalar(1 / s), a * dt); if (r.speed < 3) { r.v.x += Math.sin(r.yaw) * 8 * dt; r.v.z += Math.cos(r.yaw) * 8 * dt; } r.boosting = true; } else if (r.mode !== 'fly') r.boosting = false;
    if (want !== this.boostOn) { this.boostOn = want; this.audio.boost(want); }
  }
  _sim(dt) {
    const { player: P0, input: I, run: R } = this, r = P0.r, sil = this.silla.on; this.silla.update(dt); if (this.still && (this.run || r.mode !== 'ground' || Math.abs(I.steer) > 0.25 || I.fwd > 0.2 || I.down('jump') || I.down('boost'))) this.still = false; // de pie en la salida hasta que se toca algo
    const hold = (R && R.hold) || this.still || sil, rew = I.down('rewind') && this.snaps.length > 2 && !hold && !(R && R.state === 'end');
    if (rew) this._rewind(dt); else {
      if (this.rewOn) this._rewEnd(); if (!sil) this._drive(dt);
      if (!hold) { const n = Math.max(1, Math.ceil(dt * 120 - 0.01)); for (let i = 0; i < n; i++) r.step(dt / n); this.snapT += dt; if (this.snapT > 0.05) { this.snapT = 0; if (r.mode !== 'crash') { const o = r.snap(); o.rt = this.rep.t; o.tr = this.trails.t; this.snaps.push(o); if (this.snaps.length > 280) this.snaps.shift(); } } }
    }
    this.world.windX = this.light.windX; this.world.windZ = this.light.windZ;
    // Resto de gente
    for (const b of this.bots) {
      if (b.static) { b.r.speed = 0; continue; } if (hold && !b.amb) continue;
      if (b.amb) this.amb.drive(b, dt); else R?.botInput?.(b, dt);
      const n = b.amb && b.d > 420 ? 1 : Math.max(1, Math.ceil(dt * 60 - 0.01)); for (let i = 0; i < n; i++) b.r.step(dt / n);
    }
    if (!hold && !rew) { this._contact(dt); this.tricks.update(dt, r, I); this.rep.rec(dt); }
    // Efectos en la nieve
    for (const s of this.riders.slots) if (s.r !== r) { if (!s.r.static) this.fx.rider(s, dt, false); } if (!rew && !sil) this.fx.rider(P0.slot, dt, true);
    if (r.boosting && r.mode === 'ground') for (let i = 0; i < 2; i++) this.parts.emit(P.POLVO, r.p.x - r.v.x * 0.02 * i, r.p.y + 0.2, r.p.z - r.v.z * 0.02 * i, r.v.x * 0.4 + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, r.v.z * 0.4 + (Math.random() - 0.5) * 3, 0.25, 0.8, 0.7);
    if (r.sport === 'para' || this.thermalsOn) this._wisps(dt);
    this.save.d.time += dt; if (!sil) this.save.d.km += (r.speed * dt) / 1000; if (r.mode === 'ground') this.save.d.top = Math.max(this.save.d.top, r.speed * 3.6);
  }
  _wisps(dt) { const p = this.player.r.p; for (const t of THERMALS) { if (Math.hypot(t.x - p.x, t.z - p.z) > 900 || Math.random() > dt * 26) continue; const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * t.r * 0.8, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; this.parts.emit(P.VAHO, x, this.hf.base(x, z) + 10 + Math.random() * 420, z, -Math.sin(a) * 4, 11, Math.cos(a) * 4, 2.2, 4.5, 1.6); } }
  _contact(dt) {
    const r = this.player.r; if (r.mode === 'crash') return; let draft = false; const vh = r.S.engine || r.S.wheels ? 1.15 : 0.85;
    for (const b of this.bots) {
      const o = b.r, dx = r.p.x - o.p.x, dz = r.p.z - o.p.z, d2 = dx * dx + dz * dz; if (d2 > 160 || o.mode === 'crash' || Math.abs(r.p.y - o.p.y) > 2.2) continue; const d = Math.sqrt(d2) || 0.01;
      // Rebufo: pegarse a la estela de alguien carga el impulso.
      if (!b.static && d > 1.5 && d < 11 && r.speed > 9) { const f = -(dx * r.v.x + dz * r.v.z) / (d * r.speed); if (f > 0.94) draft = true; }
      if (b.static) { if (d < vh && r.speed > 5) { o.v.set(r.v.x * 0.6, 2, r.v.z * 0.6); o.crash('choque'); b.static = false; b.amb = true; b.line = { t: this.amb.lines[0].t }; b.drv = { s: 1e9 }; b.far = 0; } continue; }
      const c = d < 3 ? choque(r, o, dt, 0.75) : 0; if (c < 1.4 || (b.bt || 0) > this.t) continue; b.bt = this.t + 0.7;
      const k = clamp(c / 9), x = (r.p.x + o.p.x) / 2, z = (r.p.z + o.p.z) / 2; this.audio.thud(k); this.cam.bump(k * 0.65); this.input.buzz(0.3 + 0.5 * k, 60 + 60 * k); this.fx.burst(x, r.p.y + 0.5, z, r.v.x * 0.6, r.v.z * 0.6, 0.25 + 0.6 * k, r.sf.pow);
      if (c > 5.5 && r.invul <= 0 && Math.random() < smooth(4.5, 9.5, c)) { o.crash('choque'); this.tricks.push('¡Strike!', 180, 'strike'); }
    }
    // Cerca de quien juega, los rivales también se empujan entre ellos.
    for (let i = 1; i < this.bots.length; i++) { const a = this.bots[i], p = a.r; if (a.static || p.mode !== 'ground' || (p.p.x - r.p.x) ** 2 + (p.p.z - r.p.z) ** 2 > 3600) continue; for (let j = 0; j < i; j++) { const e = this.bots[j], q = e.r, x = p.p.x - q.p.x, z = p.p.z - q.p.z; if (x * x + z * z > 1.6 || q.mode !== 'ground' || e.static) continue; const c = choque(p, q, dt); if (c > 2.4) this.fx.burst((p.p.x + q.p.x) / 2, p.p.y + 0.4, (p.p.z + q.p.z) / 2, p.v.x * 0.6, p.v.z * 0.6, clamp(c / 12, 0.2, 0.6), p.sf.pow); } }
    this.draft = draft; if (draft) this.flow = Math.min(1, this.flow + dt * 0.13);
  }

  /** Acción contextual de la tecla Usar. */
  _context() {
    const r = this.player.r, p = r.p, R = this.run; this.ctx = null; if (r.mode === 'crash') return; if (this.silla.on) { this.ctx = { k: 'llega', text: 'Llegar ya' }; return; }
    if (R?.state === 'go' && this.state === 'event' && ['prox', 'land'].includes(R.ev.type) && r.mode === 'fly' && r.sport === 'wing') this.ctx = { k: 'para', text: 'Abrir el parapente' }; // en los vuelos de evento también hace falta el botón: con el dedo no hay otra manera
    if (this.state !== 'free') return;
    if (r.mode !== 'fly') {
      let best = 30, ev = null; for (const e of EVENTS) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < best && Math.abs(p.y - e.y) < 40) { best = d; ev = e; } }
      if (ev && !this.unlocked(ev)) { if (this.lockEv !== ev) { this.lockEv = ev; this.lockT = this.t; } if (best > 14 || this.t - this.lockT > 4) ev = null; } else this.lockEv = null;
      const ok = ev && this.unlocked(ev); // lo que aún está cerrado solo se dice al pararse
      if (ev && r.speed < (ok ? 16 : 4)) { this.ctx = { k: ok ? 'ev' : 'lock', ev, text: ok ? `Empezar «${ev.name}»` : `«${ev.name}» se abre con ${ev.star} estrellas` }; return; }
      if (r.speed < 9) for (const l of this.props.lifts) for (const [a, b] of [[l.from, l.to], [l.to, l.from]]) if (Math.hypot(a[0] - p.x, a[1] - p.z) < 26) { this.ctx = { k: 'lift', l, sube: a === l.from, text: `${this.hf.base(b[0], b[1]) > this.hf.base(a[0], a[1]) ? 'Subir' : 'Bajar'} en ${l.name}` }; return; }
    }
    if (r.mode === 'air' && r.S.kind === 'snow' && r.pred.T > 1.7 && r.airT > 0.25) this.ctx = { k: 'wing', text: 'Abrir el traje aéreo' }; else if (r.mode === 'fly' && (r.sport === 'wing' || r.sport === 'rocket')) this.ctx = { k: 'para', text: 'Abrir el parapente', soft: r.agl > 160 }; else if (r.mode === 'fly' && r.sport === 'para') this.ctx = { k: 'cut', text: 'Soltar la vela', soft: true }; else if (r.sport === 'foot') this.ctx = { k: 'gear', text: { ski: 'Ponerse los esquís', board: 'Ponerse la tabla', sled: 'Subirse al trineo', bike: 'Subirse a la bici', moto: 'Subirse a la moto' }[SPORTS[r.last]?.kind === 'snow' ? r.last : 'ski'] || 'Ponerse los esquís', soft: true };
  }
  _use() {
    const c = this.ctx, r = this.player.r; if (this.run) { if (c?.k === 'para') r.setSport('para'); return; }
    if (!c) return; if (c.k === 'ev') this.startEvent(c.ev.id); else if (c.k === 'wing') r.setSport('wing'); else if (c.k === 'para') r.setSport('para'); else if (c.k === 'cut') r.setSport('wing'); else if (c.k === 'gear') r.setSport(SPORTS[r.last]?.kind === 'snow' ? r.last : 'ski'); else if (c.k === 'lift') this.silla.toma(c.l, c.sube); else if (c.k === 'llega') this.silla.deja();
  }

  _keys() {
    const I = this.input, S = this.state; if (S !== 'load' && this.ui.scr?.sub) { if (I.hit('pause')) this.ui.goBack(); return; } if (S === 'title' || S === 'load') return;
    if (S === 'map') { if (I.hit('map') || I.hit('pause')) this.closeMap(); return; } if (S === 'photo') { if (I.hit('photo') || I.hit('pause') || I.hit('use') || (I.device === 'pad' && I.hit('g2'))) this.endPhoto(); return; }
    if (S === 'wardrobe') { if (I.hit('pause')) this.closeWardrobe(); return; } if (S === 'pause') { if (I.hit('pause')) this.resume(); return; } if (S === 'results') { if (I.hit('restart')) this.restart(); else if (I.hit('pause')) this.quit(); return; }
    if (S === 'replay') { const R = this.rep; if (I.hit('pause') || I.hit('photo') || I.hit('g2')) this.closeReplay(); else if (I.hit('jump') || I.hit('use')) { R.toggle(); this.ui.rep.pinta(); } else if (I.hit('left') || I.hit('rewind')) R.seek(R.now - 3); else if (I.hit('right') || I.hit('shout')) R.seek(Math.min(R.T1 - 0.1, R.now + 3)); else if (I.hit('camera') || I.hit('g4')) this.ui.rep.otra(); else if (I.hit('wheel')) this.ui.rep.otra(-1); else if (I.hit('boost') || I.hit('g3')) this.ui.rep.lenta(); return; }
    if (I.hit('pause')) { this.pause(); return; } if (I.hit('map')) { if (this.run) this.pause(); else this.openMap(); return; } if (I.hit('photo')) { this.photo(); return; }
    if (this.silla.on) { if (I.hit('camera')) this.silla.cambia(); if (I.hit('use')) this._use(); else if (I.hit('jump')) this.silla.salta(); this.ui.wheel(false); this.binoc = I.down('binoc'); return; }
    if (this.binoc && I.hit('use')) { const m = this.marcas.toca(this.camera, 0, 0); if (m) { this.ui.toast(`${this.marcas.nombre(this.marcas.pon(m.x, m.z))} puesta a ${m.d < 1000 ? Math.round(m.d) + ' m' : (m.d / 1000).toFixed(1).replace('.', ',') + ' km'}`); this.audio.tick?.(); } return; }
    if (I.hit('camera')) { this.vista([2, 0, 1][this.cam.mode]); this.ui.toast(['Cámara cercana', 'Cámara lejana', 'Primera persona'][this.cam.mode]); } if (I.hit('restart')) this.restart(); if (I.hit('use')) this._use(); if (I.hit('music')) this.ui.toast(this.audio.toggleMusic() ? 'Música encendida' : 'Música apagada');
    if (I.hit('shout')) { this.player.slot.av.wave = 1.5; this.player.slot.ge.risa = 2; this.gente.hola = 4; this.audio.shout(); for (const b of this.bots) if (b.slot.dist < 45) { b.slot.av.wave = 1.6; b.slot.ge.risa = 2.4; } }
    this.ui.wheel(I.down('wheel') && !this.run); for (let i = 0; i < 10; i++) if (I.hit('s' + i)) this.setSport(WHEEL[i]);
    this.binoc = I.down('binoc') && this.state === 'free' && this.player.r.mode !== 'crash';
  }

  frame(now, fixed = 0) {
    const t0 = performance.now(), ms = this.last ? now - this.last : 16; this.last = now; let dt = fixed || clamp(ms / 1000, 0.001, 0.075); if (!fixed) this.quality.tick(ms); this.dtR = dt; this.t += dt; const S = this.state, I = this.input; I.poll(dt, this.player.r.mode === 'air'); this._keys();
    const live = this.state === 'free' || this.state === 'event' || this.state === 'results'; this.time = damp(this.time, this.ui.wheelOpen ? 0.12 : this.binoc ? 0.25 : 1, 14, dt); const st = dt * this.time;
    if (live) { this.run?.update(st); this._sim(st); this._world(st); this._context(); } else if (this.state === 'title') this._sim0(dt); else if (this.state === 'map') this._mapCam(dt); else if (this.state === 'replay') { this.rep.update(dt); if (this.rep.dt > 0) this._vida(this.rep.dt); }
    this._camera(dt, st, live); this.dentro.update(live ? st : 0, live); this._render(dt, live ? st : this.state === 'replay' ? this.rep.dt : this.state === 'title' || this.state === 'map' ? dt : 0); this.ui.update(dt); this.audio.update(dt, this); I.end(); if (!fixed) this.quality.mide(t0); void S;
  }
  _sim0(dt) { for (const b of this.bots) if (b.amb) { this.amb.drive(b, dt); b.r.step(dt / 2); b.r.step(dt / 2); this.fx.rider(b.slot, dt, false); } this.port.update(dt); }
  /** Animales, gente y helicóptero: también se mueven durante la repetición. */
  _vida(dt) { this.fauna.update(dt); this.gente.update(dt); this.heli.update(dt); }
  _world(dt) {
    const r = this.player.r, p = r.p; this.amb.update(dt, this.t); this.maq.update(dt); this._vida(dt); this.marcas.update(dt); this.disc -= dt;
    if (this.disc < 0) { this.disc = 0.3; if (!this.run) for (const id in this.spots) { const s = this.spots[id]; if (!this.save.d.places.includes(id) && Math.hypot(s.px - p.x, s.pz - p.z) < s.r && (!s.balloon || Math.abs(p.y - s.y) < 90)) this.discover(id); } if (Math.max(Math.abs(p.x), Math.abs(p.z)) < 3880 && r.mode !== 'crash') this.safe = [p.x, p.z, r.yaw]; }
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 4030) { const s = this.safe || [300, 330, 0]; this.flash(); this.ui.toast(this.run ? 'Aquí acaba el forfait: de vuelta al recorrido' : 'Aquí acaba el forfait: de vuelta al valle'); if (this.run?.back && this.run.state === 'go') this.run.back(); else if (r.mode === 'fly') { r.place(s[0], s[1], s[2] + Math.PI, r.speed, Math.max(p.y + 20, this.hf.base(s[0], s[1]) + 120)); r.flyT = 2; } else r.place(s[0], s[1], s[2] + Math.PI, 3); this.clearRewind(); this.settle(); this.cam.cut(); if (this.run) this.player.hint = this.run.hint = -1; }
    // El tiempo cambia despacio en el modo libre.
    if (!this.run) { this.wx -= dt; if (this.wx < 0) { this.wx = 150 + Math.random() * 170; const k = Math.random(); this.light.setWeather(k < 0.5 ? 'despejado' : k < 0.7 ? 'nubes' : k < 0.85 ? 'mar' : k < 0.96 ? 'nevada' : 'ventisca'); } }
    // Noche corta: de madrugada el reloj corre más.
    if (!this.run) this.light.rate = this.light.hour > 21.5 || this.light.hour < 6.6 ? 1 / 14 : 1 / 78;
  }

  // ---------------------------------------------------------------- Cámaras
  _mapCam(dt) {
    const M = this.map, I = this.input, k = 1 - Math.exp(-5 * dt); M.t += dt; const sp = M.D * 0.62 * dt, s = Math.sin(M.yaw), c = Math.cos(M.yaw), vx = I.vx || 0, vy = I.vy || 0;
    M.x = clamp(M.x + (s * vy - c * vx) * sp, -3900, 3900); M.z = clamp(M.z + (c * vy + s * vx) * sp, -3900, 3900); M.D = clamp(M.D * (1 + I.zoom * 0.13), 260, 5200); if (I.down('boost')) M.D = clamp(M.D * (1 - dt), 260, 5200);
    if (this.input.gp) { M.Y += I.camX; M.E = clamp(M.E + I.camY, 0.28, 1.45); }
    M.d += (M.D - M.d) * k; M.yaw += wrapPi(M.Y - M.yaw) * k; M.el += (M.E - M.el) * k;
    const y = this.hf.base(M.x, M.z); M.y = M.y === undefined ? y : damp(M.y, y, 4, dt); const ce = Math.cos(M.el), C = this.camera; C.position.set(M.x - Math.sin(M.yaw) * ce * M.d, M.y + Math.sin(M.el) * M.d, M.z - Math.cos(M.yaw) * ce * M.d); const g = this.hf.base(C.position.x, C.position.z) + 60; if (C.position.y < g) C.position.y = g; C.fov = 46; C.up.set(0, 1, 0); C.lookAt(M.x, M.y + M.d * 0.03, M.z); C.setViewOffset(VP.w, VP.h, (this.ui.map.fx || 0) * VP.w, (this.ui.map.fy || 0) * VP.h); C.updateProjectionMatrix(); C.updateMatrixWorld(true);
  }
  /** Arrastre del mapa en píxeles. */
  mapDrag(dx, dy) { const M = this.map, k = (M.d * 0.85) / VP.h, s = Math.sin(M.yaw), c = Math.cos(M.yaw); M.x = clamp(M.x + c * dx * k + s * dy * k * 1.25, -3900, 3900); M.z = clamp(M.z - s * dx * k + c * dy * k * 1.25, -3900, 3900); }
  mapTurn(dx, dy) { this.map.Y -= dx * 0.006; this.map.E = clamp(this.map.E + dy * 0.004, 0.28, 1.45); }

  _camera(dt, st, live) {
    const r = this.player.r, s = this.player.slot; if (this.state === 'title' || this.state === 'map') { s.fp = false; return; }
    if (this.state === 'replay') { this.rep.camera(dt, this.input); return; }
    if (this.state === 'wardrobe' || this.state === 'photo') { const O = this.cam.orbit; if (O) { O.az += this.input.camX * 1.2; O.el = clamp(O.el + this.input.camY, -0.35, 1.2); if (this.state === 'photo') { O.dist = clamp(O.dist * (1 + this.input.zoom * 0.1) - this.input.vy * dt * 6, 1.4, 60); }
      else { O.z = clamp(O.z - this.input.zoom * 0.14, 0, 1); if (this.input.zoom) O.ret = 0; O.ret -= dt; O.q = damp(O.q, O.ret > 0 ? 1 : O.z, 3.5, dt); const al = this.player.slot.o.alto || 0; O.al = damp(O.al ?? al, al, 4, dt); O.dist = lerp(O.lejos * (1 + 0.36 * O.al), 1.75 + 0.9 * O.al, O.q); O.up = lerp(0.95, 1.47, O.q) + 0.4 * O.al; r.ojo = this.camera.position; /* pinza o rueda: de cuerpo entero a la cara; los disfraces altos piden más sitio */ } } this.cam.update(dt, r, s, this.input); return; }
    if (this.binoc && !this.run) { // prismáticos
      if (!this.bi) { this.bi = { yaw: this.cam.yaw + this.cam.az, el: 0, fov: 24 }; } const b = this.bi, I = this.input; b.yaw += I.camX * 0.35 + (I.vx ? -I.vx * dt * 0.35 : 0); b.el = clamp(b.el - I.camY * 0.35 + I.vy * dt * 0.25, -0.8, 0.8); b.fov = clamp(b.fov * (1 + I.zoom * 0.12), 7, 34); const c = this.camera; if (c.view?.enabled) c.clearViewOffset(); c.position.copy(s.av.p[3]).y += 0.35; c.fov = b.fov; c.up.set(0, 1, 0); c.lookAt(v.set(Math.sin(b.yaw) * Math.cos(b.el), Math.sin(b.el), Math.cos(b.yaw) * Math.cos(b.el)).add(c.position)); c.updateProjectionMatrix(); c.updateMatrixWorld(true); s.fp = true; this._spy(dt); return;
    }
    if (this.bi) { this.bi = null; this.cam.cut(); }
    if (this.silla.on) { this.silla.camara(this.state === 'pause' ? 1e-4 : dt); return; }
    if (live || this.state === 'pause') this.cam.update(this.state === 'pause' ? 0.0001 : dt, r, s, this.input, { portrait: VP.h > VP.w * 1.15, noFirst: this.run && this.run.state === 'end', mirador: (this.mirador = live && this.state === 'free' && !this.run && (r.mode === 'ground' || r.mode === 'foot') && r.speed < 0.7 && this.input.quieto > 7 && this.save.d.cfg.calma !== false), sol: this.light.elev > -2 && this.light.w.cloud < 0.7 ? this.light.sun : null }); void st;
  }
  _spy(dt) {
    let best = null, bd = 0.09; for (const id in this.spots) { const s = this.spots[id]; if (this.save.d.places.includes(id)) continue; v.set(s.px, s.y ?? this.hf.base(s.px, s.pz) + 20, s.pz); const d = v.distanceTo(this.camera.position); if (d > 5200 || d < 60) continue; v.project(this.camera); if (v.z > 1) continue; const e = Math.hypot(v.x * this.camera.aspect, v.y); if (e < bd * 3) { bd = e / 3; best = [id, s, d]; } } this.spy = best; if (best && this.spyId === best[0]) { this.spyT += dt; if (this.spyT > 0.75) { this.discover(best[0]); this.spyT = 0; } } else { this.spyId = best?.[0]; this.spyT = 0; }
  }

  // ---------------------------------------------------------------- Dibujo
  /** Cuánto deslumbra el sol: hay que tenerlo en el cuadro (o casi) y sin montaña delante. */
  _destello(dt, mapa) {
    const L = this.light, c = this.camera, D = this.lente.des, s = L.sun, cie = clamp(1 - (L.w.cloud - 0.45) / 0.35) * clamp((L.elev + 1.5) / 3) * (1 - L.under * L.w.sea); this.lente.vin = mapa ? 0 : 0.17; if (mapa || cie < 0.02) { D[2] = damp(D[2], 0, 9, dt); return; }
    v.copy(c.position).addScaledVector(s, 9000).project(c); const x = v.x, y = v.y, on = v.z < 1 && Math.abs(x) < 1.35 && Math.abs(y) < 1.6; if (on) { D[0] = x; D[1] = y; if ((this.nDes = (this.nDes || 0) + 1) % 5 === 1 || this.eyeCut) { let k = 0; for (const [i, j] of [[0, 0], [0.012, 0.01], [-0.012, 0.014]]) { const dx = s.x + i, dy = s.y + j, dz = s.z - i; let ok = 1; for (let t = 6; t < 7000; ) { const h = c.position.y + dy * t - this.hf.base(c.position.x + dx * t, c.position.z + dz * t); if (h < 0) { ok = 0; break; } if (c.position.y + dy * t > 3300) break; t += Math.max(6, h * 0.5); } k += ok / 3; } this.tapa = k; } }
    const bor = on ? smooth(1.35, 0.95, Math.abs(x)) * smooth(1.6, 1.0, Math.abs(y)) : 0; D[2] = damp(D[2], (this.tapa ?? 0) * bor * cie * (0.62 + 0.38 * smooth(25, 5, L.elev)), 9, dt);
  }

  _render(dt, st) {
    if (this.blind === true) return; // solo en pruebas: simula sin dibujar (2 = todo salvo la imagen)
    const { camera: c, light: L, suelo, props, riders, bosque, trails, extra, state: S } = this, o = c.position, r = this.player.r, av = this.player.slot.av, t = (this.reloj += st), mapa = S === 'map', fuera = mapa || S === 'title';
    L.under = L.w.sea > 0.02 ? smooth(1610, 1520, o.y) : 0; L.update(st); this.viento.update(st, L, o.x, o.z); this.eyeCut = false; { const n = this.player.slot.fp ? 0.1 : 0.3; if (c.near !== n) { c.near = n; c.updateProjectionMatrix(); } } c.updateMatrixWorld(); c.getWorldDirection(v);
    c.vp.toArray(marco, 0); pon('uCam', o.x, o.y, o.z, (2 * Math.tan((c.fov * Math.PI) / 360)) / M.h); suelo.prepara(c); pon('uCal', bosque.r[0], bosque.r[1], bosque.r[3], suelo.K); pon('uVer', o.x, o.y, o.z, suelo.a); { const e = c.matrixWorld.elements; pon('uDer', e[0], e[1], e[2], 0); pon('uArr', e[4], e[5], e[6], 0); }
    if (L.night > 0.05 && !fuera) { const h = av.p[3], d = v2; if (r.speed > 2) d.copy(r.v).normalize(); else d.set(Math.sin(r.yaw), 0, Math.cos(r.yaw)); d.y -= 0.12; d.normalize(); pon('uFoc', h.x, h.y + 0.15, h.z, L.night); pon('uFod', d.x, d.y, d.z, 0); } else pon('uFoc', 0, 0, 0, 0); // el frontal
    this.coladas.update(st); this.tejados.update(st); this.bolas.update(st); this.velas.update(L); riders.update(S === 'pause' || S === 'photo' ? 1e-5 : Math.max(1e-5, S === 'wardrobe' ? dt : st), this.t, c, suelo);
    if (st > 1e-4 && !this.rewOn) this.fx.air(riders.slots, S === 'event' || (this.rep.on && !!this.run)); this.est.update(st); this.parts.update(st); this.snow.update(st, L, c); if (!mapa) { const p = S === 'title' ? o : r.p; trails.update(this.rep.on ? 0 : st, p.x, p.z); }
    this.rwK = damp(this.rwK || 0, this.rewOn ? 1 : 0, 10, dt); this.esc = damp(this.esc || 0, Math.max(this.frost, L.w.snow > 0.9 ? 0.25 : 0), 3, dt);
    const K = props.cosas; K.empieza(); props.update(t, c, suelo); for (const x of extra) x.copias?.(o, suelo, t); K.manda(); props.bultos.update(L.sun); if (this.blind) return;
    // De delante a atrás: primero los cuerpos, luego el suelo y el cielo; encima, huellas, sombras, luces y polvo.
    empieza(); riders.pinta(); props.pinta(c, suelo); for (const x of extra) x.pinta?.(c, suelo); this.aves.pinta(c); bosque.pinta(suelo, c); this.matas.pinta(c, suelo); suelo.pinta(); this.sky.pinta(c);
    trails.pinta(); bosque.sombras(suelo, c); props.sombras(c, suelo); for (const x of extra) x.sombras?.(c, suelo); riders.sombras(); props.focos.pinta(L.luces); props.hilos.pinta(); props.focos.halos(L.luces);
    if (!mapa) this.mar.pinta(L, c); riders.fantasmas(); this.est.pinta(); this.parts.pinta(mapa || !this.player ? 0 : c.position.distanceTo(this.player.r.p)); for (const x of extra) x.velo?.(); this.snow.pinta(); if (mapa) this.lines.pinta(this.pw / VP.w); this._destello(dt, mapa); this.lente.pinta(c.aspect, fuera ? 0 : this.esc, this.rwK);
    if (this.revela) { const f = this.revela; this.revela = null; f(this.canvas); } // la foto se saca del lienzo antes de que se borre
  }
}
