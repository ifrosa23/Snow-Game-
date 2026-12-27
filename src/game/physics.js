// Físicas del jugador y de los rivales: nieve, aire, raíl, vuelo y a pie. Independiente del render (también corre en Node).
import { Vector3, Quaternion, Matrix4 } from '../motor/mates.js';
import { clamp, lerp, smooth, damp, wrapPi, approach, PI, TAU } from '../core/util.js';
import { SPORTS, G } from './sports.js';
import { Ragdoll } from './ragdoll.js';

const Y = new Vector3(0, 1, 0), f = new Vector3(), r = new Vector3(), n2 = new Vector3(), t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3(), A = new Vector3();
const M = new Matrix4(), qa = new Quaternion(), qb = new Quaternion(), H = { nx: 0, nz: 0, d: 0 };
export const AIR_K = 0.0011;
const ROD = new Int32Array(32768); // metros de nieve honda ya pisados por alguien
// Amortiguaciones de este paso, 1 − e^(−k·dt) con k entero: en un fotograma todos llevan el mismo dt y así no se recalculan por persona.
const K = new Float64Array(24); let KD = 0;
const tasas = (dt) => { KD = dt; for (let k = 0; k < 24; k++) K[k] = 1 - Math.exp(-k * dt); };

/** Cuaternión con +z = adelante y +y = arriba. */
export function frame(fwd, up, out) {
  t1.copy(up).normalize();
  t2.copy(fwd).addScaledVector(t1, -fwd.dot(t1));
  if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1).addScaledVector(t1, -t1.z);
  t2.normalize(); t3.crossVectors(t1, t2);
  M.makeBasis(t3, t1, t2);
  return out.setFromRotationMatrix(M);
}

const MASA = { moto: 260, bike: 98, sled: 92 }, RADIO = { moto: 0.6, bike: 0.48, sled: 0.52 };
/**
 * Choque entre dos deportistas: se separan y se reparten el empujón según lo que pesa cada uno; el cuerpo se va hacia donde lo empujan y cuesta un momento enderezarse.
 * Devuelve a cuánto se acercaban (m/s), 0 si no se tocan. `blando` rebaja lo que le toca a `a`.
 */
export function choque(a, b, dt, blando = 1) {
  const dy = a.p.y - b.p.y; if (dy > 1.6 || dy < -1.6) return 0;
  let dx = a.p.x - b.p.x, dz = a.p.z - b.p.z; const R = (RADIO[a.sport] || 0.4) + (RADIO[b.sport] || 0.4), ux = a.v.x - b.v.x, uz = a.v.z - b.v.z, u2 = ux * ux + uz * uz + 1e-6, d0 = Math.hypot(dx, dz);
  // Se busca el primer roce dentro del fotograma: a mucha velocidad no se atraviesan.
  const tc = (dx * ux + dz * uz) / u2, m2 = (dx - ux * tc) ** 2 + (dz - uz * tc) ** 2; if (m2 >= R * R) return 0; const s = Math.sqrt((R * R - m2) / u2); if (tc + s < 0 || tc - s > dt) return 0;
  const t = clamp(tc + s, 0, dt); dx -= ux * t; dz -= uz * t; const d = Math.hypot(dx, dz); let nx = 1, nz = 0; if (d > 1e-3) { nx = dx / d; nz = dz / d; }
  const ma = MASA[a.sport] || 80, mb = MASA[b.sport] || 80, ka = (mb / (ma + mb)) * blando, kb = ma / (ma + mb), rel = ux * nx + uz * nz, hueco = Math.max(0, R - d0) * 0.5;
  a.p.x += nx * hueco * (1 - kb); a.p.z += nz * hueco * (1 - kb); b.p.x -= nx * hueco * kb; b.p.z -= nz * hueco * kb;
  if (rel >= 0) return 0.01;
  const j = -1.2 * rel, sp = Math.hypot(a.v.x, a.v.z) || 1, rx = -a.v.z / sp, rz = a.v.x / sp, lado = nx * rx + nz * rz, de = Math.abs(lado) < 0.5 && sp > 3 ? (lado < 0 ? -1 : 1) * (0.5 - Math.abs(lado)) * Math.min(4, -rel) * 0.7 : 0; // de frente se resbala hacia un lado, no se queda clavado detrás
  for (const [q, k, g] of [[a, ka, 1], [b, kb, -1]]) {
    const x = (nx * j + rx * de) * k * g, z = (nz * j + rz * de) * k * g, w = Math.hypot(q.v.x, q.v.z) || 1, emp = (-q.v.z * x + q.v.x * z) / w;
    if (q.mode === 'ground' && w > 3) q.yaw = wrapPi(q.yaw - Math.atan2(emp, w) * 0.7); // el empujón también le gira las tablas
    q.v.x += x; q.v.z += z; q.p.x += x * t; q.p.z += z * t; q.leanV += clamp(emp * 1.5, -4.5, 4.5); q.stab = Math.max(12, q.stab - Math.hypot(x, z) * 5);
  }
  return -rel;
}

export class Rider {
  constructor(world, { ai = false, sport = 'ski' } = {}) {
    this.W = world; this.ai = ai;
    this.p = new Vector3(); this.v = new Vector3(); this.n = new Vector3(0, 1, 0);
    this.q = new Quaternion(); // orientación del cuerpo (sin inclinación de giro)
    this.yaw = 0; this.w = 0; this.yawOff = 0; this.sw = false;
    this.pitch = 0; this.roll = 0; this.cl = 1;
    this.F0 = new Quaternion(); this.F1 = new Quaternion(); this.B = new Quaternion();
    this.in = { steer: 0, fwd: 0, jump: false, boost: false, grab: 0, mx: 0, mz: 0, flare: false };
    this.sf = { groom: 0, rock: 0, ice: 0, pow: 1 };
    this.pred = { T: 0, n: new Vector3(0, 1, 0), v: new Vector3(), p: new Vector3(), h: 0 };
    this.sport = sport; this.S = SPORTS[sport];
    this.mode = 'ground';
    this.t = 0; this.airT = 0; this.stab = 100; this.charge = 0; this.fuel = 1;
    this.spin = 0; this.flip = 0; this.spinV = 0; this.flipV = 0; this.grab = 0; this.grabT = 0;
    this.lean = 0; this.leanV = 0; this.skid = 0; this.skidV = 0; this.comp = 0; this.compV = 0; this.tuck = 0; this.beta = 0; this.accel = 0; this.dist = 0;
    this.dragK = 1; this.pushK = 1; this.assist = true; this.speed = 0; this.prox = 99; this.phase = 0; this.step3 = 0;
    this.last = 'ski'; this.flyT = 0; this.hop = 0; this.canopy = 0; this.invul = 0;
    this.freno = 0;               // lo que tira hacia atrás la frenada, en veces el peso
    this.para = false;            // frenada en seco: se queda con las tablas cruzadas hasta que se le mande otra cosa
    this.remo = 0;                // remadas dadas con los bastones o los patines; la parte decimal es por dónde va la de ahora
    this.load = 1;                // peso sobre la nieve, en veces el propio: sube en los valles y baja en los lomos
    this.der = 0;                 // 0..1: cuánto se ha pasado del agarre y resbala de lado
    this.abs = false;             // absorbiendo un bache: las piernas siguen al suelo y el cuerpo va recto
    this.nx = 1e9; this.nz = 1e9;  // dónde se midió `n` por última vez
    this.hondo = 0; this.rod = 0; this.celda = 0; // lo hundido que va y si pisa una huella ya abierta
    this.pat = 0;                 // 0..1: rueda u oruga patinando
    this.aLat = 0; this.apoyo = 0; // empuje de lado que da la nieve y el que pide la curva
    this.ine = 1;                 // lo recogido que va en el aire (1 = estirado); recogerse acelera el giro
    this._batida(); this.T0 = 0;
    this.pen = 0; this.penV = 0; this.cab = 0; this.cabV = 0; // vaivén de quien cuelga de una vela, de lado y de delante atrás; cab es también el cabeceo de motos, bicis y trineos
    this.rolV = 0;                // lo deprisa que se está ladeando en vuelo
    this.perdida = 0; this.suelo = 0; // 0..1: alas sin velocidad que las sujete y cojín de aire junto a la ladera
    this.raso = 60; this.golpes = 0; // metros hasta la ladera a escuadra y lo movido que está el aire (m/s)
    this.bache = 0; this.golpe = 0; // sacudidas que mete el terreno (o el aire), en m/s² y con signo, para la cámara, el sonido y la vibración; golpe: solo las del relieve
    this.onEvent = null;
    this.rag = null;
  }
  emit(type, d = {}) { if (this.onEvent) this.onEvent(type, d, this); }
  /** Fuera de la nieve y del aire (a pie, por un raíl, rodando), lo que leen la cámara y el sonido se va a su sitio. */
  _calma(peso, hondo) { this.load += (peso - this.load) * K[8]; this.hondo += (hondo - this.hondo) * K[8]; this.beta -= this.beta * K[10]; this.bache -= this.bache * K[12]; this.golpe = 0; this.der -= this.der * K[8]; }
  /** Lo que se acumula al deslizar, volar o caer, a cero. */
  _suelta() { this.leanV = this.skidV = this.freno = this.der = this.hondo = this.rod = this.celda = this.pat = this.aLat = this.apoyo = this.pen = this.penV = this.cab = this.cabV = this.rolV = this.perdida = this.suelo = this.bache = this.golpe = 0; this.load = this.ine = 1; this.abs = this.para = false; this.nx = this.nz = 1e9; }

  place(x, z, yaw, speed = 0, y = null) {
    this.W.py = y ?? 1e9; const h = this.W.h(x, z);
    this.p.set(x, y ?? h, z); this.yaw = yaw; if (this.roce) this.roce.o = null;
    this.v.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    this.w = this.spin = this.flip = this.spinV = this.flipV = this.lean = this.skid = this.comp = this.compV = this.charge = this.yawOff = this.roll = this.pitch = 0;
    this.sw = false; this.grab = 0; this.airT = 0; this.flyT = 0; this.hop = 0; this.stab = 100; this.rag = null; this.cl = 1; this.fuel = 1; this.invul = 1.5; this.accel = 0; this._suelta();
    this.W.normal(x, z, h, Math.sin(yaw), Math.cos(yaw), 0.6, false, this.n);
    const S = this.S;
    if (y !== null && y > h + 1.5) {
      if (S.kind === 'fly') { this.mode = 'fly'; this.canopy = S.canopy ? 1 : 0; this.q.setFromAxisAngle(Y, yaw); } else { this.mode = 'air'; this._f0(); this.popped = true; this.lockS = this.lockF = 0; this._batida(); this.T0 = 1; this.predict(); }
    } else {
      this.mode = S.kind === 'snow' || S.ski ? 'ground' : 'foot';
      if (this.mode === 'ground') { f.set(Math.sin(yaw), 0, Math.cos(yaw)); f.addScaledVector(this.n, -f.dot(this.n)).normalize(); this.v.copy(f).multiplyScalar(speed); }
      this.canopy = S.canopy ? 1 : 0;
      this._groundQ(0);
    }
    this.speed = speed;
    return this;
  }

  setSport(id) {
    if (id === this.sport || this.mode === 'crash') return false;
    const B = SPORTS[id], from = this.sport, was = this.mode;
    if (this.S.kind !== 'fly') this.last = this.sport;
    this.sport = id; this.S = B; this.grab = 0; this.charge = 0; this.skid = 0;
    if (was === 'grind') this.mode = 'air';
    const airborne = this.mode === 'air' || this.mode === 'fly';
    if (B.kind === 'fly') {
      if (airborne) this._startFly();
      else if (B.ski) { this.mode = 'ground'; this.canopy = 0; }
      else {
        this.mode = 'foot'; this.canopy = 0;
        // Con velocidad de sobra el cambio es un salto directo al vuelo.
        if (this.speed > 11) { this.v.addScaledVector(this.n, 5.5); this.v.y += 1.5; this.p.y += 0.3; this._startFly(); }
      }
    } else if (airborne) {
      this.mode = 'air'; this.F0.copy(this.q); this.spin = this.flip = this.spinV = this.flipV = 0; this.airT = Math.min(this.airT, 0.4); this.popped = true; this._batida();
      this.lockS = Math.sign(this.in.steer); this.lockF = Math.sign(this.in.fwd); this.sw = false; this.yaw = Math.atan2(this.v.x, this.v.z); this.predict(); this.T0 = this.airT + this.pred.T; this.airT0 = this.airT;
    } else {
      this.mode = B.kind === 'foot' ? 'foot' : 'ground'; if (!B.two) this.sw = false;
    }
    this.emit('sport', { from, to: id });
    return true;
  }
  _startFly() {
    this.mode = 'fly'; this.flyT = 0; this.cl = 1; this.lockF = Math.sign(Math.round(this.in.fwd)); this.roll = this.rolV = this.perdida = this.suelo = this.golpes = 0; this.raso = 60; this.fuel = 1; this.canopy = 0; this.sw = false;
    if (this.v.lengthSq() > 1) this.yaw = Math.atan2(this.v.x, this.v.z);
  }

  // ---------- Bucle
  step(dt) {
    if (!(dt > 0)) return; this.t += dt; this.step3++; this.W.py = this.p.y; if (dt !== KD) tasas(dt);
    if (this.invul > 0) this.invul -= dt;
    this.stab = Math.min(100, this.stab + dt * (this.stab < 100 ? 11 : 0));
    // Piernas: un muelle amortiguado con el peso del cuerpo encima. Lo empujan la nieve y las recepciones; es lo que se ve doblar.
    this.compV += (-this.comp * 95 - this.compV * (this.S.amort || 14)) * dt; this.comp += this.compV * dt;
    if (this.comp > 1.7) { this.comp = 1.7; this.compV = Math.min(0, this.compV); } else if (this.comp < -0.6) { this.comp = -0.6; this.compV = Math.max(0, this.compV); } // hasta donde da el recorrido
    const sp0 = this.v.length();
    switch (this.mode) {
      case 'ground': this._ground(dt); break;
      case 'air': this._air(dt); break;
      case 'grind': this._calma(1, 0); this._grind(dt); break;
      case 'fly': this._fly(dt); break;
      case 'foot': this._calma(1, 0.45 * this.sf.pow); this._foot(dt); break;
      case 'crash': this._calma(0, 0); this._crash(dt); break;
    }
    this.speed = this.v.length();
    this.accel += ((this.speed - sp0) / dt - this.accel) * K[6];
    this.dist += this.speed * dt;
    this.phase += dt * this.speed;
  }

  // ---------- Sobre la nieve
  _ground(dt) {
    const { S, W, p, v, n } = this, I = this.in, sf = W.surf(p.x, p.z, this.sf);
    const hs = Math.sqrt(v.x * v.x + v.z * v.z), sp = v.length(), mv = hs > 1.2;
    let dx = mv ? v.x / hs : Math.sin(this.yaw), dz = mv ? v.z / hs : Math.cos(this.yaw);
    const e = 0.35 + Math.min(0.5, sp * 0.012);
    if (p.x !== this.nx || p.z !== this.nz) W.normal(p.x, p.z, p.y, dx, dz, e, mv, n); // si nadie lo ha movido, vale la del final del paso anterior
    let sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    f.set(sy, -(n.x * sy + n.z * cy) / n.y, cy).normalize(); r.crossVectors(f, n);
    let vf = v.dot(f), vr = v.dot(r);
    if (vf < -1.4 && S.two) { this.yaw = wrapPi(this.yaw + PI); this.sw = !this.sw; this.lean = -this.lean; this.leanV = -this.leanV; f.negate(); r.negate(); vf = -vf; vr = -vr; }

    const fwd = this.charge > 0 && I.fwd < 0 ? 0 : I.fwd, brk = Math.max(0, -fwd), tk = Math.max(0, fwd);
    const air = this.hop > 0 ? 0.35 : 1; // botes cortos: casi sin contacto, pero sin perder el control
    const vela = S.canopy ? 0.75 : 1, nieve = (1 - 0.7 * sf.ice) * (1 - 0.1 * sf.pow) * vela * air;

    // Nieve honda: despacio se hunde y frena; con velocidad planea. Por una huella ya abierta se va mejor.
    if (sf.pow > 0.1) this._rodera(); else this.rod = 0;
    const hu = sf.pow * (1 - 0.75 * smooth(2.5, 13, sp)) * (1 - 0.6 * this.rod); this.hondo += (hu - this.hondo) * K[hu < this.hondo ? 4 : 7]; // hundirse es rápido; salir a flote cuesta más
    const F = this._curva(dt, sp, vf, vr, brk, tk, nieve);

    // Rozamiento, aire, freno y empuje
    const N = clamp(this.load, 0, 2.2), mu = S.mu[0] * sf.groom + S.mu[1] * (0.55 * sf.pow + 0.8 * this.hondo) + S.mu[2] * sf.ice + S.mu[3] * sf.rock * (1 - sf.ice);
    const Kd = lerp(S.drag, S.tuck, this.tuck) * this.dragK;
    const fr = brk * S.brake * (0.4 + 0.6 * N) * (1 - 0.6 * sf.ice) * smooth(-0.5, 3, sp); this.freno += (fr / G - this.freno) * K[9];
    let dec = mu * G * N * vela * air + Kd * sp * sp + fr;
    if (!S.two && vf < 0) dec += 7; // no se deja ir hacia atrás
    if (S.canopy) dec += 0.0016 * sp * sp;
    if (!brk) dec -= 0.35 * Math.min(dec, Math.abs(F * vr) / Math.max(sp, 1)); // derrapar en la curva frena, pero no castiga tanto como de verdad
    if (sp > 0.01) v.multiplyScalar(Math.max(0, 1 - (dec * dt) / sp));
    let pat = 0;
    if (tk > 0 && sp < S.pushV) {
      const up = Math.max(0, f.y), k = clamp(1 - up / S.climb, 0, 1); let a = S.push * this.pushK * tk * (1 - Math.max(0, vf) / S.pushV) * (0.35 + 0.65 * k);
      if (!S.engine && !S.wheels) { this.remo += dt * (0.92 + 0.035 * sp); const u = this.remo % 1; a *= u < 0.5 ? 0.5 + 1.57 * Math.sin(u * TAU) : 0.5; } // a golpes: empuja, recoge y vuelve a empujar
      if (S.engine) { const tr = 10.5 * nieve * clamp(this.load, 0.15, 1.5); pat = clamp(a / Math.max(tr, 0.1) - 0.72) * 1.4 + this.der * 0.7 * tk; a = Math.min(a, tr); } // la oruga no pasa de lo que agarra
      v.addScaledVector(f, a * dt);
      if (up > 0 && k > 0) v.addScaledVector(f, G * up * 0.85 * k * tk * dt * (S.engine ? 1.1 : 0.8));
    }
    this.pat += (Math.min(1, pat) - this.pat) * K[8];
    if (I.boost && S.engine === true) v.addScaledVector(f, 5 * dt);

    v.y -= G * dt;
    let vn = v.dot(n), pisa = 0; // pisa: lo que ha empujado la nieve en este paso
    if (vn < 0 && !(this.hop > 0)) { v.addScaledVector(n, -vn); pisa = -vn; }
    if ((brk > 0.3 || this.para) && v.lengthSq() < 0.5) v.set(0, 0, 0);
    if (!tk && v.lengthSq() < 0.09 && n.y > 0.985) v.set(0, 0, 0);

    // Salto: mantener carga, soltar salta. Soltarlo cuando la nieve empuja da algo más de altura.
    if (I.jump) { if (this.charge === 0) this.fwd0 = I.fwd; this.charge = Math.min(1, this.charge + dt / 0.55); }
    else if (this.charge > 0) { this._leave((S.pop ? lerp(S.pop[0], S.pop[1], this.charge) : 4) * (1 + 0.1 * clamp(this.load - 1, -0.6, 1))); return; }

    const sp1 = v.length();
    p.addScaledVector(v, dt);
    const h = W.h(p.x, p.z), hs2 = Math.sqrt(v.x * v.x + v.z * v.z);
    if (hs2 > 1.2) { dx = v.x / hs2; dz = v.z / hs2; }
    W.normal(p.x, p.z, h, dx, dz, e, hs2 > 1.2, n2);
    vn = v.dot(n2);
    const gap = p.y - h, cae = G * n2.y * dt;
    if (this.hop > 0 && gap > 0) {
      this.hop += dt; pisa = 0;
      if (this.hop > 0.42) { this._leave(0); return; }
    } else if (gap <= 0 || this._sigue(vn, gap, dt)) {
      p.y = h; this.hop = 0; pisa -= vn; if (vn < cae) this.abs = false;
      if (vn < -5.5) { this._impact(-vn, n2); if (this.mode !== 'ground') return; }
      v.addScaledVector(n2, -vn);
      const l = v.length();
      if (vn > -4 && l > 0.01) v.multiplyScalar(sp1 / l);
    } else if (this.pred.T < 0.3) this.hop = dt;
    else { this._leave(0); return; }
    // Repiqueteo: en pista un cosquilleo, en hielo tiembla, en roca golpea y en polvo flota; derrapando, más. Va con los metros recorridos, no con el reloj.
    const d = this.dist, tq = (0.55 * sf.groom + 1.5 * sf.ice + 3.5 * sf.rock + sf.pow * (0.12 + 0.8 * this.rod) + 1.1 * this.der) * smooth(3, 30, sp) * Math.min(this.load, 1.6) * (Math.sin(d * 3.1) + Math.sin(d * 4.7 + 2 * Math.sin(d * 0.37)));
    const pe = clamp(pisa / (G * dt), 0, 3.4); this.golpe += ((pe - this.load) * G - this.golpe) * K[20]; this.bache = this.golpe + tq; this.load += (pe - this.load) * K[15];
    this.compV += (pisa - cae) * 2.2;
    n.copy(n2); this.nx = p.x; this.nz = p.z;

    if (sf.rock > 0.35 && sp > 7) {
      this.stab -= sf.rock * sp * 2.1 * dt * (this.ai ? 0.3 : 1);
      if (this.step3 % 7 === 0) this.emit('scrape', { k: sf.rock });
      if (this.stab <= 0) { this.crash('roca'); return; }
    }
    this._collide();
    if (this.mode !== 'ground') return;
    if (sp > 3 && this.rails(0.55, 0.35, 0.12)) return;

    // Frenar en seco cruza las tablas; despacio basta con la cuña. Una vez parado se queda así, con los cantos clavados, hasta que se empuja, se gira o se salta.
    if (brk > 0.3 && sp > 3.6) { if (!this.para && this.sport === 'board' && Math.abs(I.steer) < 0.3) this.skidS = Math.abs(this.lean) > 0.2 ? -Math.sign(this.lean) : this.sw ? -1 : 1; this.para = true; } else if (tk > 0.1 || I.jump || (brk < 0.1 && (sp > 1.2 || Math.abs(I.steer) > 0.3))) this.para = false;
    if (Math.abs(I.steer) > (this.para ? 0.5 : 0.15) && Math.abs(this.skid) < (this.para ? 0.6 : 2)) this.skidS = -Math.sign(I.steer); // ya cruzado no se cambia de lado
    const sk = this.para ? Math.max(brk, 1 - smooth(0.7, 2, sp)) * (this.skidS || 1) : 0, dk = (this.apoyo > 0 ? -0.34 : 0.34) * this.der, sd = Math.abs(sk) > Math.abs(dk) ? sk : dk, ws = S.two ? 8.2 : 7;
    this.skidV += ((sd - this.skid) * ws * ws - this.skidV * 1.9 * ws) * dt; this.skid += this.skidV * dt;
    this.yawOff -= this.yawOff * K[9];
    this._groundQ(dt);
    if (this.sport === 'speed') { this.canopy = approach(this.canopy, sp > 4 ? 1 : 0.35, dt * 1.4); if (I.fwd < -0.4 && sp > 10.5) this._leave(2.6); }
  }
  /** Curva y agarre: gira las tablas, frena el resbalón de lado y devuelve la fuerza que ha hecho la nieve. */
  _curva(dt, sp, vf, vr, brk, tk, nieve) {
    const S = this.S, st = this.in.steer, ac = Math.abs(st), peso = clamp(0.3 + 0.7 * this.load, 0.35, 1.6), va = sp > 1 ? sp : 1, gR = -G * r.y; // gR: lo que tira la ladera hacia la derecha
    const su = 1 - smooth(0.1, 0.45, ac), cabe = S.aC * nieve * peso * (0.66 + 0.34 * smooth(5, 14, sp)); // su: mando suelto, las tablas se enderezan con la marcha; cabe: lo que da de sí la nieve, más si se va cargado
    // Lo que se pide con el mando: a media palanca una curva larga; a fondo, la más cerrada que se aguanta de pie. Frenando se cierra más, a costa de derrapar.
    const quiere = (this.ai ? st : st * (0.62 + 0.38 * ac * ac)) * Math.min(S.turn * va * smooth(0, 1.5, sp), S.giro) * (1 + 0.5 * brk) * (tk ? 1 - 0.14 * tk * smooth(9, 18, sp) : 1) * (S.engine || S.wheels ? smooth(0, 3.5, sp) : 1);
    // El cuerpo es un péndulo al revés: antes de que la nieve pueda empujarlo hay que echar su peso hacia dentro, y eso lleva lo que lleva. La curva sale en parte de lo que ya va tumbado y en parte de girar los pies, que es inmediato y a poca velocidad basta.
    const gl = G * (0.6 + 0.4 * clamp(this.load, 0.7, 1.7)), de = smooth(0, 6.5, sp), tope = cabe * (1 - 0.4 * brk), lat = (clamp(quiere - gR, -tope, tope) / gl) * de, wc = S.canto * (1 - 0.14 * this.sf.pow);
    this.leanV += clamp((Math.atan(lat / Math.sqrt(1 + lat * lat * 0.277)) - this.lean) * wc * wc - this.leanV * 2 * wc, -S.vuelco, S.vuelco) * dt; this.lean = clamp(this.lean + this.leanV * dt, -1.02, 1.02);
    const t = Math.tan(this.lean), lleva = (t / Math.sqrt(1 - 0.277 * t * t)) * gl / Math.max(de, 0.4) + gR, pide = lerp(quiere, lleva, (0.7 - 0.2 * su) * smooth(2, 12, sp));
    // La nieve da lo que da. De ahí para arriba, derrapa.
    const hace = pide - gR, q = Math.abs(hace) / Math.max(cabe, 0.1), sg = hace < 0 ? -1 : 1;
    let d = smooth(1.02, 1.5, q); if (brk) d = Math.max(d, brk * smooth(0.12, 0.6, ac)); if (tk && S.engine) d = Math.max(d, tk * smooth(0.45, 1, ac) * (1 - 0.6 * smooth(12, 24, sp)));
    d *= smooth(2.5, 7, sp); this.der += (d - this.der) * (d > this.der ? K[7] : lerp(K[4], K[14], su));
    const beta = Math.atan2(vr, vf > 0.5 ? vf : 0.5); this.beta = Math.abs(beta); this.apoyo = q > 1 ? sg * cabe : hace;
    let w = -((q > 1 ? sg * cabe * (1 + 0.1 * this.der) : hace) + gR) / va; // lo que gira la trayectoria…
    const eb = -sg * this.der * (0.28 + 0.17 * brk) * S.deriva * (S.two ? Math.max(0, 1 - Math.abs(this.skid)) : 1) - beta, ae = Math.abs(eb) - 0.05; if (ae > 0) w += (eb < 0 ? -6 : 6) * (1 + 1.7 * su) * ae * smooth(1, 5, sp); // …y lo que se cruzan los esquís respecto a ella
    if (sp < 2.6 && S.sitio) w -= st * S.turn * S.sitio * (1 - smooth(0.3, 2.6, sp));
    this.w += (w - this.w) * K[S.resp];
    let y = this.yaw + this.w * dt; if (y > PI) y -= TAU; else if (y < -PI) y += TAU; this.yaw = y;
    this.tuck += (tk * (1 - 0.5 * Math.abs(st)) - this.tuck) * K[5];

    // Agarre lateral: sujeta la ladera y corrige el resbalón hasta donde llega el canto
    const lim = lerp(cabe * 1.12, S.slide * nieve * peso, smooth(0.4, 1, this.beta)), F = clamp(vr * S.k * (0.35 + 0.65 * nieve) + gR, -lim, lim);
    this.aLat = -F; this.v.addScaledVector(r, -F * dt); return F;
  }
  /** El suelo cae bajo los pies más deprisa que el cuerpo: si las piernas dan para seguirlo se absorbe el bache; si no, se despega. */
  _sigue(vn, gap, dt) {
    if (gap < 0.35 && (this.abs || vn < this.S.absorb * (1 + 0.5 * this.charge) * dt + 0.02 || (this.abs = this._absorbe()))) return true;
    this.predict(); return false;
  }
  /** El cuerpo no sube lo que suben los pies: parte se la come la flexión. Con lo que de verdad lleva, ¿se aleja del suelo más de lo que se estira la pierna? */
  _absorbe() {
    const { p, v, n, W } = this, da = this.S.pierna * (1 + 0.35 * this.charge) + Math.max(0, this.comp) * 0.4, u = this.compV * -0.45, vx = v.x + n.x * u, vy = v.y + n.y * u, vz = v.z + n.z * u;
    for (let t = 0.05; t < 0.7; t += t < 0.2 ? 0.05 : 0.08) { const g = p.y + vy * t - 4.905 * t * t - W.h(p.x + vx * t, p.z + vz * t); if (g > da) return false; if (g < 0 && t > 0.08) return true; }
    return false;
  }
  /** Huellas abiertas: al entrar en cada metro de nieve se mira si alguien pasó antes por él, y se deja la propia. */
  _rodera() {
    const x = Math.floor(this.p.x * 1.1), z = Math.floor(this.p.z * 1.1), k = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) | 1; if (k === this.celda) return;
    const i = (k >>> 7) & 32767; this.rod = lerp(this.rod, ROD[i] === k ? 1 : 0, 0.45); ROD[i] = this.celda = k;
  }
  _groundQ(dt) {
    const a = this.yaw + (this.sw ? PI : 0) + this.yawOff;
    f.set(Math.sin(a), 0, Math.cos(a));
    frame(f, this.n, qa); const B = this.S.balan;
    if (B && dt) {
      // Chasis con amortiguadores: el morro sube al dar gas, baja al frenar y cabecea con los baches. t2 es el frente que ha dejado frame().
      this.cabV += ((clamp((this.accel + G * t2.y) * B, -0.035, 0.1) - this.cab) * 90 - this.cabV * 7.5 + clamp(this.golpe, -12, 12) * B * 9) * dt; this.cab = clamp(this.cab + this.cabV * dt, -0.05, 0.13);
      qa.multiply(qb.setFromAxisAngle(t3.set(1, 0, 0), -this.cab));
    }
    if (dt) this.q.slerp(qa, K[22]); else this.q.copy(qa);
  }

  _impact(vn, nn, soft = 1) {
    const k = vn * soft;
    this.compV += Math.min(9, vn) * 0.6;
    if (k > 8) this.stab -= (k - 8) * 7;
    if (this.stab <= 0 || k > 17.5) this.crash('impacto');
    else this.emit('impact', { v: vn, n: nn });
  }

  _collide() {
    if (this.step3 & 1 || this._blando()) return;
    const { p, v, W } = this, h = W.hit(p.x, p.y + 0.35, p.z, 0.34, H);
    if (!h) return;
    const vn = v.x * h.nx + v.z * h.nz;
    p.x += h.nx * h.d; p.z += h.nz * h.d;
    if (vn >= 0) return;
    if (-vn > (h.kind === 'casa' ? 9 : 6.5) && this.invul <= 0) { this.crash(h.kind); return; }
    if (this.mode === 'foot') { v.x -= vn * h.nx; v.z -= vn * h.nz; if (-vn > 2.5) this.emit('bump', { kind: h.kind, v: -vn }); return; } // andando se roza la pared y se sigue de lado, sin rebotar ni girarse
    v.x -= 1.5 * vn * h.nx; v.z -= 1.5 * vn * h.nz; v.multiplyScalar(0.8);
    { const y = Math.atan2(v.x, v.z); this.yawOff = clamp(wrapPi(this.yawOff + this.yaw - y), -2.4, 2.4); this.yaw = y; } this.stab -= -vn * 5; // el rebote lo gira, pero no de golpe
    this.emit('bump', { kind: h.kind, v: -vn });
  }

  /** Vallas de lona y patas de arco de los eventos: ceden un palmo, se quedan con casi todo el golpe y no dejan pasar. Solo tiran a quien les entra de frente y muy deprisa; entonces devuelve true. */
  _blando() {
    const { p, v, W } = this, m = (this.roce ||= { t: 0, o: null, d: 0, s: 1, nx: 0, nz: 0, v: 0, kind: '' }), T = Math.min(0.05, this.t - m.t), ya = m.o; m.t = this.t;
    if (!W.vallas.length || T <= 0 || !W.blando(p, v, 0.34, T, m)) { m.o = null; return false; }
    const vn = v.x * m.nx + v.z * m.nz, x = m.d - 0.3;
    if (!ya) {
      m.v = Math.max(0, -vn); if (m.v > (m.o.duro || 13) && this.invul <= 0) { this.crash(m.kind); return true; }
      if (m.v > 1) { this.stab -= m.v * 2.5; this.emit('bump', { kind: m.kind, v: m.v }); }
    }
    if (x > 0) { p.x += m.nx * x; p.z += m.nz * x; }
    let a = Math.min((Math.min(m.d, 0.3) * 480 - vn * 15) * T, Math.max(1.2, m.v * 0.35) - vn); if (x > 0) a = Math.max(a, -vn); if (a <= 0) return false;
    const tx = v.x - vn * m.nx, tz = v.z - vn * m.nz, vt = Math.hypot(tx, tz), k = vt > 0.1 ? 1 - Math.min(0.2, (0.22 * a) / vt) : 1; // lo que empuja, también roza
    v.x = tx * k + (vn + a) * m.nx; v.z = tz * k + (vn + a) * m.nz;
    const g = wrapPi(Math.atan2(v.x, v.z) - this.yaw); if (this.mode !== 'air' && Math.hypot(v.x, v.z) > 3 && Math.abs(g) < 1.6) this.yaw += g * Math.min(1, 10 * T); // los esquís acaban mirando a donde se va
    return false;
  }

  // ---------- Aire
  _f0() {
    if (this.v.lengthSq() > 4) f.copy(this.v); else f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    frame(f, this.n, this.F0);
  }
  _leave(pop) {
    const { S, W, p, v, n } = this, I = this.in;
    this._f0();
    const q = W.hf.features.length ? W.hf.featureAt(p.x, p.z) : null;
    if (pop > 0) { v.addScaledVector(n, pop * 0.6); v.y += pop * 0.42; }
    // En el half-pipe el salto vuelve dentro del tubo.
    if (q && q.f.t === 'pipe' && n.y < 0.75) {
      const F = q.f, wall = Math.sign(q.v), lat = v.x * F.ca - v.z * F.sa, T = Math.max(0.5, (2 * v.y) / G), want = (-wall * Math.max(0.5, 0.9 + Math.abs(q.v) - F.W / 2)) / T, d = want - lat;
      v.x += F.ca * d; v.z -= F.sa * d;
    }
    this.popped = pop > 0; this.charge = 0; this.hop = 0;
    this.lockS = pop > 0 ? 0 : Math.sign(Math.round(I.steer)); this.lockF = pop > 0 && Math.abs(I.fwd - (this.fwd0 ?? 0)) > 0.5 ? 0 : Math.sign(Math.round(I.fwd));
    this.mode = 'air'; this.airT = this.airT0 = 0; this.spin = 0; this.flip = 0; this.grab = 0; this.grabT = 0; this.grabs = [];
    this.spinV = this.flipV = 0; this._batida();
    this.swT = this.sw; this.y0 = p.y; this.yMax = p.y; this.vT = v.length(); this.feat = q ? q.f : null;
    this.predict(); this.T0 = this.pred.T; if (pop > 0) this._impulso();
    this.emit('leave', { pop, T: this.pred.T, feat: this.feat });
  }

  /** Dónde y cuándo se toca nieve si nadie hace nada más. */
  predict() {
    const { p, v, W, pred } = this;
    let x = p.x, y = p.y + 0.02, z = p.z, vx = v.x, vy = v.y, vz = v.z, t = 0, g0 = 0.02;
    const dt = 0.055;
    for (let i = 0; i < 220; i++) {
      const s = Math.sqrt(vx * vx + vy * vy + vz * vz), k = 1 - AIR_K * s * dt;
      vy -= G * dt; vx *= k; vy *= k; vz *= k;
      const nx = x + vx * dt, ny = y + vy * dt, nz = z + vz * dt, g = ny - W.h(nx, nz);
      if (g < 0 && (i > 1 || g < -0.1)) {
        const u = clamp(g0 / (g0 - g)); t += dt * u;
        pred.p.set(lerp(x, nx, u), lerp(y, ny, u), lerp(z, nz, u)); break;
      }
      x = nx; y = ny; z = nz; g0 = Math.max(0.001, g); t += dt;
      if (i === 219) pred.p.set(x, y, z);
    }
    pred.T = t; pred.v.set(vx, vy, vz);
    const hs = Math.hypot(vx, vz) || 1;
    W.normal(pred.p.x, pred.p.z, W.h(pred.p.x, pred.p.z), vx / hs, vz / hs, 0.8, false, pred.n);
    if (hs > 0.5) f.set(vx, vy, vz).addScaledVector(pred.n, -(vx * pred.n.x + vy * pred.n.y + vz * pred.n.z)); else f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    frame(f, pred.n, this.F1);
    pred.h = p.y - pred.p.y;
    return pred;
  }

  _air(dt) {
    const { S, W, p, v } = this, I = this.in;
    this.airT += dt; this.load = damp(this.load, 0, 12, dt); this.bache -= this.bache * K[12]; this.golpe = 0; this.beta -= this.beta * K[5]; this.hondo -= this.hondo * K[5]; this.der = damp(this.der, 0, 5, dt); this.pat = damp(this.pat, this.S.engine ? Math.max(0, this.in.fwd) * 0.4 : 0, 6, dt);
    if (this.step3 % (this.ai ? 9 : 6) === 0) this.predict(); else this.pred.T = Math.max(0, this.pred.T - dt);
    const T = this.pred.T, sp = v.length();
    v.y -= G * dt; v.multiplyScalar(1 - AIR_K * sp * dt);
    p.addScaledVector(v, dt);
    if (p.y > this.yMax) this.yMax = p.y;

    // Salto con margen: soltar justo después del labio también cuenta.
    if (I.jump && S.pop && S.kind !== 'foot' && !this.popped && this.airT < 0.05) this.late = this.charge = 0.001;
    if (this.late) { if (!I.jump && this.airT < 0.22) { this.popped = true; v.y += lerp(S.pop[0], S.pop[1], 0.7); this.predict(); this.T0 = this.airT + this.pred.T; this.late = 0; this._impulso(); this.emit('pop', {}); } else if (this.airT >= 0.22) this.late = 0; }

    // Rotación
    const st = Math.abs(I.steer) < 0.35 ? 0 : I.steer, fw = Math.abs(I.fwd) < 0.35 ? 0 : I.fwd;
    if (this.lockS && Math.sign(st) !== this.lockS) this.lockS = 0;
    if (this.lockF && Math.sign(fw) !== this.lockF) this.lockF = 0;
    const on = this.popped || T + this.airT > 0.95; this.ine = damp(this.ine, this.grab ? 0.74 : T < 0.25 ? 1.06 : 0.92, 8, dt);
    this._gira(on && !this.lockS ? -Math.sign(st) : 0, on && !this.lockF ? Math.sign(fw) : 0, T, dt);
    this.spin += this.spinV * dt; this.flip += this.flipV * dt;
    this.lean = damp(this.lean, 0, 4, dt); this.leanV = this.skidV = this.freno = 0; this.para = false; this.skid = damp(this.skid, 0, 6, dt); this.tuck = damp(this.tuck, 0, 3, dt); this.yawOff = damp(this.yawOff, 0, 9, dt);
    // Agarres
    if (I.grab && this.airT > 0.12 && T > 0.12) { if (this.grab !== I.grab) { this.grab = I.grab; this.grabT = 0; this.emit('grab', { id: I.grab }); } this.grabT += dt; }
    else if (this.grab) { this.grabs?.push([this.grab, this.grabT]); this.grab = 0; }
    this._airQ();

    if (S.kind === 'fly') { if (this.airT > 0.3) { this._startFly(); return; } }
    if (this.rails(0.8, 0.45, 0.35)) return;
    const h = W.h(p.x, p.z);
    if (p.y <= h) this._land(h);
    else if (!(this.step3 & 1) && !this._blando()) {
      const c = W.hit(p.x, p.y + 0.35, p.z, 0.32, H);
      if (c) {
        const vn = v.x * c.nx + v.z * c.nz;
        p.x += c.nx * c.d; p.z += c.nz * c.d;
        if (vn < 0) { if (-vn > 6.5 && this.invul <= 0) this.crash(c.kind); else { v.x -= 1.4 * vn * c.nx; v.z -= 1.4 * vn * c.nz; this.stab += vn * 4; this.emit('bump', { kind: c.kind, v: -vn }); } }
      }
    }
  }
  /** Al despegar: nada pedido todavía. qS, qF: el giro que se va a hacer, en radianes; tor: lo que se retuerce el cuerpo sin llegar a girar; morro: lo mismo, arriba y abajo. */
  _batida() { this.qS = this.qF = this.tor = this.morro = this.ejeT = this.ejeK = this.ejeS = this.ladeo = 0; this.pide = 0; }
  /** El giro nace en la batida: los hombros, cargados al revés, lo sueltan al estirarse las piernas. */
  _impulso() {
    const I = this.in, a = Math.abs(I.steer) < 0.35 || this.lockS ? 0 : -Math.sign(I.steer), b = Math.abs(I.fwd) < 0.35 || this.lockF ? 0 : Math.sign(I.fwd); this._gira(a, b, this.pred.T, 0);
    if (this.qS) this.spinV = Math.sign(this.qS) * Math.min(this.S.spin * 0.6, Math.abs(this.qS) / Math.max(0.3, this.pred.T) * 0.75); if (this.qF) this.flipV = Math.sign(this.qF) * this.S.flip * 0.42;
  }
  /** Cuánto se puede girar: el truco entero que cabe en lo que queda de vuelo, a un ritmo que dé tiempo a abrirse antes de caer. a, b: hacia dónde se pide girar y dar la vuelta (−1, 0, 1). */
  _gira(a, b, T, dt) {
    const S = this.S, m = S.two ? PI : TAU, abre = Math.min(0.3, 0.16 + 0.1 * this.T0), Ta = T - abre, dos = (a || this.qS) && (b || this.qF) ? 0.88 : 1, tarde = this.airT > 0.45 ? 0.72 : 1; this.pide = a || b ? 1 : 0;
    if (!this.assist && dt) { this.spinV = damp(this.spinV, a * S.spin * dos, a ? 5 : 2.6, dt); this.flipV = damp(this.flipV, b * S.flip * dos, b ? 5 : 2.6, dt); this.qS = a || this.spinV > 1 || this.spinV < -1 ? Math.sign(this.spinV) * m * Math.ceil(Math.abs(this.spin) / m + 0.01) : 0; this.qF = Math.abs(this.flipV) > 1 ? Math.sign(this.flipV) * TAU * Math.ceil(Math.abs(this.flip) / TAU + 0.01) : 0; return; }
    // De lado: medias vueltas con tabla o esquís; vueltas enteras con lo demás.
    { const s = Math.sign(this.qS) || 0, x = this.spin * (s || a || 1), R = S.spin * dos;
      if (a && Ta > 0.05 && (!s || s === a)) { const n = Math.floor((x + R * 0.86 * Ta * (s ? 1 : tarde)) / m + 0.04); if (n * m > Math.abs(this.qS) && (n * m - x) / Math.max(0.05, Ta) < R) this.qS = a * n * m; else if (!s && !n && (m - x) / Ta < R * (this.airT < 0.3 ? 0.98 : 0.8)) this.qS = a * m; }
      else if (s && !a && this.libreS) { const n = Math.max(1, Math.ceil((x - 0.3) / m)); if (n * m < Math.abs(this.qS)) this.qS = s * n * m; } // al soltar, se acaba la media vuelta en que se va y se para ahí
      this.libreS = !!a; const q = Math.abs(this.qS), f = q - x; let w = 0;
      if (s) w = f < 0.02 ? f * 6 : Math.min(R * 1.12, Math.max(Math.min(f / Math.max(0.09, a ? Ta : Math.min(Ta, f / Math.max(Math.abs(this.spinV), R * 0.55))), R), Math.min(f * 4.5, R * 0.3))); this.spinV = damp(this.spinV, s * w, f < 0.7 ? 18 : this.airT < 0.3 ? 14 : 8, dt); }
    // Mortales: siempre enteros. Agrupado se va más deprisa que estirado, así que el centro de la vuelta pasa volando.
    { const s = Math.sign(this.qF) || 0, x = this.flip * (s || b || 1), R = S.flip * 1.22 * dos;
      if (b && Ta > 0.05 && (!s || s === b)) { const n = Math.min(3, Math.floor((x + R * 0.76 * Ta * (s ? 1 : tarde)) / TAU + 0.05)); if (n * TAU > Math.abs(this.qF) && (n * TAU - x) / Ta < R * 0.95) this.qF = b * n * TAU; else if (!s && !n && (TAU - x) / Ta < R * (this.airT < 0.3 ? 0.97 : 0.8)) this.qF = b * TAU; }
      else if (s && !b && this.libreF) { const n = Math.max(1, Math.ceil((x - 0.5) / TAU)); if (n * TAU < Math.abs(this.qF)) this.qF = s * n * TAU; }
      this.libreF = !!b; const f = Math.abs(this.qF) - x; let w = 0; if (s) { const t = Math.max(0.09, b ? Ta : Math.min(Ta, f / Math.max(Math.abs(this.flipV), R * 0.6))); w = f < 0.02 ? f * 6 : Math.min(R * 1.3, Math.max(Math.min(f / t, R) * (1.02 - 0.26 * Math.cos(x)), Math.min(f * 4, R * 0.3))); } this.flipV = damp(this.flipV, s * w, f < 0.7 ? 18 : this.airT < 0.3 ? 12 : 9, dt); }
    if (!dt) return;
    // Sin sitio para una vuelta, el cuerpo se retuerce y vuelve: nadie gira en un bote.
    const v = smooth(0.18, 0.42, T); this.tor = damp(this.tor, a && !this.qS && !this.qF ? a * 0.62 * v : 0, a ? 6 : 7.5, dt); this.morro = damp(this.morro, b && !this.qF && !this.qS ? b * 0.34 * v : 0, 6, dt);
    // El eje de la vuelta: con los dos giros a la vez se inclina (cork) y una vuelta del cuerpo sale gratis; con el giro solo, se ladea un poco cuando es largo. Solo cambia cuando no se nota.
    const cero = Math.abs(wrapPi(this.flip)) < 0.12; if (cero && this.qF) { const s = Math.sign(this.qS) * Math.sign(this.qF), k = s && Math.abs(this.qS) > 0.6 * Math.abs(this.qF) ? s : 0; if (k !== this.ejeS) { this.ejeS = k; this.ejeK = 0.72 * k; } }
    const vuelta = Math.abs(this.qS) / TAU; this.ladeo = damp(this.ladeo, this.qF || !this.qS ? 0 : Math.sign(this.qS) * 0.34 * smooth(0.45, 2, vuelta) * smooth(0.24, 0.62, T) * smooth(0.05, 0.4, this.airT), 6, dt);
  }
  _airQ() {
    const tot = Math.max(0.05, this.airT + this.pred.T), u = clamp((this.airT - (this.airT0 || 0)) / Math.max(0.05, tot - (this.airT0 || 0))), k = u * u * (3 - 2 * u), e = this.ejeK || 0;
    this.B.slerpQuaternions(this.F0, this.F1, k); this.q.copy(this.B); if (this.ladeo) this.q.multiply(qa.setFromAxisAngle(t1.set(-0.55, 0, 0.84), this.ladeo));
    // La voltereta va alrededor de un eje quieto en el aire y el tirabuzón alrededor del propio cuerpo.
    if (this.flip) this.q.multiply(qb.setFromAxisAngle(t1.set(Math.cos(e), Math.sin(e), 0), this.flip));
    this.q.multiply(qa.setFromAxisAngle(Y, this.spin - (this.ejeS || 0) * this.flip + (this.sw ? PI : 0) + this.yawOff + this.tor)); if (this.morro) this.q.multiply(qb.setFromAxisAngle(t1.set(this.sw ? -1 : 1, 0, 0), this.morro));
  }

  _land(h) {
    const { S, W, p, v, n } = this, sf = W.surf(p.x, p.z, this.sf);
    if (this.grab) { this.grabs?.push([this.grab, this.grabT]); }
    p.y = h;
    const hs = Math.hypot(v.x, v.z), dx = hs > 0.5 ? v.x / hs : Math.sin(this.yaw), dz = hs > 0.5 ? v.z / hs : Math.cos(this.yaw);
    W.normal(p.x, p.z, h, dx, dz, 0.7, false, n);
    const vn = v.dot(n), imp = Math.max(0, -vn) * (1 - 0.28 * sf.pow), sp = v.length();
    t1.set(0, 1, 0).applyQuaternion(this.q);
    const tilt = Math.acos(clamp(t1.dot(n), -1, 1));
    const rel = wrapPi(this.spin + (this.sw ? PI : 0) + this.yawOff), back = Math.abs(rel) > PI / 2, ye = S.two ? Math.min(Math.abs(rel), PI - Math.abs(rel)) : Math.abs(rel);
    const big = this.airT > 0.35 || Math.abs(this.spin) > 0.6 || Math.abs(this.flip) > 0.5, a = this.assist ? 1 : 0.7, foot = S.kind === 'foot';
    const ok = S.kind === 'fly' ? 3 : (
      tilt > 1.2 * a || (ye > 1.12 * a && sp > 6 && !foot) || imp > 21 ? 0
        : tilt > 0.8 * a || (ye > 0.72 * a && !foot) || imp > 16 ? 1
          : tilt > 0.45 * a || (ye > 0.36 * a && !foot) || imp > 11.5 || (this.grab && S.kind !== 'foot') || (this.pide && this.popped && !foot && Math.abs(this.spin) + Math.abs(this.flip) > 1) ? 2 : 3); // clavarlo pide soltar y abrirse antes de tocar
    const d = { q: ok, imp, air: this.airT, spin: this.spin, flip: this.flip, grabs: this.grabs || [], sw0: this.swT, big, vT: this.vT, drop: this.yMax - p.y, feat: this.feat, tilt, ye };
    this.grab = 0; this.late = 0;
    if (big && (ok === 0 || this.stab - Math.max(0, imp - 11) * 6 <= 0) && this.invul <= 0.5) { this.crash(imp > 16 ? 'impacto' : 'caída', d); return; }
    v.addScaledVector(n, -vn);
    if (big) {
      this.stab -= Math.max(0, imp - 11) * 6 + (ok === 1 ? 26 : 0);
      if (ok === 1) v.multiplyScalar(0.78); else if (ok === 2) v.multiplyScalar(0.96); else if (S.kind === 'snow') v.multiplyScalar(1.025);
      if (S.kind === 'snow') v.multiplyScalar(1 - 0.12 * smooth(7, 18, imp)); // cuanto más a plomo contra la nieve, más se pierde; siguiendo la ladera casi nada
    }
    this.compV += Math.min(13, imp) * 2.3 + 1; this.load = Math.min(3, 1 + imp * 0.16); this.bache = this.golpe = Math.min(30, imp * 2); if (S.kind === 'snow') this.hondo = Math.max(this.hondo, sf.pow * smooth(2.5, 9, imp)); this.abs = false; this.ine = 1;
    const nyaw = v.lengthSq() > 1 ? Math.atan2(v.x, v.z) : this.yaw;
    const body = Math.atan2(2 * (this.q.x * this.q.z + this.q.w * this.q.y), 1 - 2 * (this.q.x * this.q.x + this.q.y * this.q.y));
    this.yaw = nyaw; this.sw = S.two ? back : false;
    // Caer cruzado: los esquís muerden donde apuntan, tiran de uno hacia ahí y levantan nieve hasta enderezarse.
    const tor = clamp(wrapPi(body - nyaw - (this.sw ? PI : 0)), -1, 1), muerde = S.kind === 'snow' ? 0.4 : 0;
    this.yaw = wrapPi(nyaw + tor * muerde); this.yawOff = tor * (1 - muerde); this.leanV = ok < 3 ? clamp(tor * 6, -2.5, 2.5) : 0; if (muerde) this.skid = clamp(tor * 0.9, -0.8, 0.8);
    if (foot) { this.yaw = body; this.yawOff = this.leanV = 0; } // a pie se cae mirando adonde se miraba
    d.sw1 = this.sw;
    this.w = 0; this.spin = this.flip = 0; this.spinV = this.flipV = 0;
    this.mode = foot || (S.kind === 'fly' && !S.ski) ? 'foot' : 'ground';
    this.emit('land', d);
    this.airT = 0;
  }

  // ---------- Raíles
  rails(rx, up, dn) {
    const S = this.S;
    if (!this.W.rails.length || S.kind !== 'snow' || S.engine || (this.railLock || 0) > this.t || this.v.y > 2.2) return false;
    const h = this.W.rail(this.p, rx, up, dn);
    if (!h) return false;
    const { r: R, t } = h, bx = R.b.x - R.a.x, by = R.b.y - R.a.y, bz = R.b.z - R.a.z, d = (this.v.x * bx + this.v.y * by + this.v.z * bz) / R.len;
    if (Math.abs(d) < 2.5 || Math.abs(d) < 0.55 * this.v.length()) return false;
    const air = this.mode === 'air';
    if (air) {
      // Al enganchar cuenta lo girado; hay que llegar de pie.
      const o = Math.round(this.flip / TAU) * TAU;
      if (Math.abs(this.flip - o) > 1.1) return false;
      this.emit('land', { q: 3, imp: 1, air: this.airT, spin: this.spin, flip: this.flip, grabs: this.grabs || [], sw0: this.swT, big: this.airT > 0.35, rail: true, drop: 0 });
    }
    this.gr = { R, s: t * R.len, v: d, len: 0, rel: wrapPi(this.spin + (this.sw ? PI : 0)), t: 0 };
    const a = this.gr.rel, q = Math.round(a / (PI / 2)) * (PI / 2);
    this.gr.rel0 = a; this.gr.relT = q; this.mode = 'grind'; this.flip = 0; this.charge = 0; this.airT = 0;
    this.emit('grind', { on: true, k: R.k });
    return true;
  }
  _grind(dt) {
    const g = this.gr, R = g.R, I = this.in, ux = (R.b.x - R.a.x) / R.len, uy = (R.b.y - R.a.y) / R.len, uz = (R.b.z - R.a.z) / R.len, dir = Math.sign(g.v);
    g.v -= G * uy * dt + dir * 0.35 * dt; g.s += g.v * dt; g.len += Math.abs(g.v) * dt; g.t += dt;
    // Girar en el raíl cambia la postura de 90 en 90 grados.
    if (Math.abs(I.steer) > 0.6 && !g.turn) { g.turn = 1; g.relT += -Math.sign(I.steer) * PI / 2; g.turns = (g.turns || 0) + 1; }
    if (Math.abs(I.steer) < 0.3) g.turn = 0;
    g.rel = damp(g.rel, g.relT, 11, dt);
    this.p.set(R.a.x + ux * g.s, R.a.y + uy * g.s + 0.03, R.a.z + uz * g.s); this.v.set(ux * g.v, uy * g.v, uz * g.v);
    this.yaw = Math.atan2(this.v.x, this.v.z); this.n.set(0, 1, 0);
    frame(this.v, Y, this.B); this.q.slerp(qa.copy(this.B).multiply(qb.setFromAxisAngle(Y, g.rel)), 1 - Math.exp(-16 * dt));
    this.lean = Math.sin(g.t * 5) * 0.06; this.tuck = 0.3;
    if (I.jump) this.charge = Math.min(1, this.charge + dt / 0.4);
    const out = g.s <= 0.02 || g.s >= R.len - 0.02 || Math.abs(g.v) < 0.6, jump = !I.jump && this.charge > 0;
    if (out || jump) {
      this.railLock = this.t + 0.35;
      this.emit('grind', { on: false, len: g.len, k: R.k, turns: g.turns || 0, board: Math.abs(Math.sin(g.rel)) > 0.6 });
      const c = this.charge; this.sw = false;
      this.p.y += 0.06; this._leave(jump ? lerp(this.S.pop[0], this.S.pop[1], c) * 0.85 : 0.9);
      this.popped = true; this.lockS = jump ? 0 : Math.sign(Math.round(I.steer)); this.spinV *= jump ? 1 : 0;
      this.spin = wrapPi(g.rel); this.swT = false;
    }
  }

  // ---------- Vuelo
  _fly(dt) {
    const { S, W, p, v } = this, I = this.in;
    this.flyT += dt; this.airT += dt;
    if (S.canopy) this.canopy = approach(this.canopy, 1, dt / 0.9); else this.canopy = 0;
    const open = S.canopy ? smooth(0.1, 1, this.canopy) : smooth(0, 0.5, this.flyT);
    W.air(p.x, p.y, p.z, A);
    if (!S.canopy) A.multiplyScalar(0.6);
    // Aire movido: junto al monte y con viento llega a golpes; en calma y lejos de todo apenas se nota.
    const tb = this.golpes * smooth(0.5, 3, this.flyT), T = this.t, gy = tb * Math.sin(T * 2.3 + p.x * 0.05) * Math.sin(T * 1.27 + p.z * 0.043), gr = tb * Math.sin(T * 1.7 + p.z * 0.06 + 1) * Math.sin(T * 0.93 - p.x * 0.037); A.y += gy;
    // Velocidad respecto al aire
    f.copy(v).sub(A); const va = Math.max(0.5, f.length()); f.multiplyScalar(1 / va);
    t1.copy(Y).addScaledVector(f, -f.y);
    if (t1.lengthSq() < 0.01) t1.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); t1.normalize();
    r.crossVectors(f, t1);
    // Ladear lleva su tiempo: cuerpo y tela pesan, y con poco aire las alas mandan menos.
    const wr = S.rollR * 1.85 * (0.62 + 0.38 * smooth(S.vs, S.vs * 1.8, va)); this.rolV += ((I.steer * S.roll - this.roll) * wr * wr - this.rolV * 1.75 * wr + gr * 1.4 + this.perdida * 5 * Math.sin(T * 7.1)) * dt; this.roll += this.rolV * dt;
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    // Si se venía agachado, hay que soltar antes de que "adelante" signifique picar.
    if (this.lockF && Math.sign(Math.round(I.fwd)) !== this.lockF) this.lockF = 0;
    const fw = this.lockF ? 0 : I.fwd, want = fw > 0 ? lerp(1, S.clMin, fw) : lerp(1, S.clMax, -fw);
    this.cl = damp(this.cl, want, S.clR, dt);
    // Picar o tirar solo si hay velocidad para ello.
    const stall = S.canopy ? smooth(3, 8, va) : smooth(8, 22, va);
    // Tirar sin velocidad: las alas avisan temblando, dejan de sujetar y el morro cae solo; al soltar, vuelven.
    const pd = smooth(1.08, 1.6, this.cl) * (1 - smooth(S.vs, S.vs * 1.45, va)); this.perdida += (pd - this.perdida) * K[pd > this.perdida ? 4 : 3];
    // Cojín de aire: rozando la ladera se planea algo mejor y cuesta más tocarla.
    this.suelo += ((this.flyT > 1.5 ? 1 - smooth(1, S.canopy ? 5 : 7, this.raso) : 0) - this.suelo) * K[5]; const ge = this.suelo, ka = (1 + 0.15 * ge) * (1 - 0.45 * this.perdida);
    let kLift, side = 0;
    if (S.pull) {
      // Mando asistido del cohete: sin tocar nada mantiene el rumbo y tiende a un planeo suave.
      kLift = Math.sqrt(1 - f.y * f.y) * G - fw * S.pull * smooth(12, 38, va) * (fw < 0 ? 1 - smooth(0.55, 0.85, f.y) : 1 - smooth(0.7, 0.93, -f.y)) + (Math.abs(fw) < 0.15 ? clamp((S.trim - f.y) * va * 0.3, -7, 7) : 0);
      side = Math.min(S.gmax, G * Math.tan(this.roll) * S.turnK) * open; kLift *= open * lerp(0.2, 1, smooth(9, 21, va)) * (1 - 0.25 * this.perdida); // sin aire en las alas no hay quien lo sujete
    } else {
      // Amortigua el cabeceo: si cae más de la cuenta, algo más de sustentación, y al revés.
      let ph = 1 + S.damp * clamp(S.trim - f.y, -0.45, 0.6) * (1 - Math.abs(fw));
      if (S.canopy && fw > 0) ph *= 1 - 0.36 * fw * smooth(0.25, 0.6, Math.abs(sr)); // barrena: girar y soltar mandos a la vez para bajar deprisa
      kLift = Math.min(S.kL * this.cl * ph * (1 + S.turnK * Math.abs(sr) * Math.min(1, this.cl)) * va * va * open, S.gmax) * lerp(0.5, 1, stall) * ka;
    }
    const Dg = Math.min((S.kD0 + S.kDi * this.cl * this.cl * (1 + 0.35 * Math.abs(sr)) * (1 - 0.25 * ge) * (1 + 0.5 * this.perdida)) * va * va * lerp(0.35, 1, open) * this.dragK, S.canopy ? 26 : 40);
    this.bache = this.golpe = this.golpes * smooth(6, 45, va) * 3.5 * Math.sin(T * 41) * Math.sin(T * 26.3 + 1) + this.perdida * 4 * Math.sin(T * 61); this.load += (clamp((S.pull ? Math.sqrt(kLift * kLift + side * side) : kLift) / G, 0, 3.4) - this.load) * K[8]; this.hondo = this.beta = this.der = 0;
    t2.copy(t1).multiplyScalar(cr).addScaledVector(r, sr);
    if (S.pull) v.addScaledVector(t1, kLift * dt).addScaledVector(r, side * dt); else v.addScaledVector(t2, kLift * dt);
    v.addScaledVector(f, -Dg * dt); v.y -= G * dt;
    if (S.thrust) {
      const bo = I.boost && this.fuel > 0.02;
      this.fuel = clamp(this.fuel + (bo ? -0.17 : 0.11) * dt); this.boosting = bo;
      v.addScaledVector(f, ((bo ? S.boost : S.thrust) * this.pushK * smooth(0, 0.6, this.flyT)) * dt);
    } else this.boosting = false;
    // Arranque: un traje recién abierto planea un poco mejor.
    if (!S.canopy && this.flyT < 2.4) v.addScaledVector(f, 7 * (1 - this.flyT / 2.4) * dt), v.y += 3.4 * (1 - this.flyT / 2.4) * dt;
    const sp = v.length();
    p.addScaledVector(v, dt);
    const yaw0 = this.yaw;
    if (Math.hypot(v.x, v.z) > 1.5) this.yaw = Math.atan2(v.x, v.z);
    this.w = damp(this.w, wrapPi(this.yaw - yaw0) / dt, 8, dt);
    this.lean = this.roll;
    // Orientación del cuerpo
    if (S.canopy) {
      // Quien cuelga de la vela es un péndulo: al entrar y salir de los giros, o al frenar, se pasa y vuelve.
      const wl = S.ski ? 4.6 : 3.3; this.penV += ((this.roll * 0.8 - this.pen) * wl * wl - this.penV * 0.8 * wl) * dt; this.pen += this.penV * dt;
      this.cabV += ((clamp(-this.accel * 0.05, -0.35, 0.35) - this.cab) * wl * wl - this.cabV * 0.7 * wl) * dt; this.cab += this.cabV * dt;
      f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); t2.copy(Y).addScaledVector(t3.crossVectors(f, Y), Math.tan(clamp(this.pen, -1.1, 1.1))).normalize(); f.y = clamp(this.cab, -0.5, 0.5); frame(f, t2, qa);
    }
    else { t2.copy(t1).multiplyScalar(cr).addScaledVector(r, sr); frame(f, t2, qa).multiply(qb.setFromAxisAngle(t3.set(1, 0, 0), -(0.03 + 0.09 * (this.cl - 1) + 0.28 * this.perdida))); } // el pecho mira algo por encima de hacia donde se va
    this.q.slerp(qa, 1 - Math.exp(-(S.canopy ? 11 : 9) * dt));
    this._proximity();

    const h = W.h(p.x, p.z);
    if (p.y <= h) { this._touch(h, sp); return; }
    if (!(this.step3 & 1)) {
      const c = W.hit(p.x, p.y + 0.4, p.z, S.canopy ? 0.5 : 0.8, H);
      if (c && this.invul <= 0) {
        const vn = v.x * c.nx + v.z * c.nz;
        if (vn < -5) { this.crash(c.kind); return; }
        p.x += c.nx * c.d; p.z += c.nz * c.d; if (vn < 0) { v.x -= 1.5 * vn * c.nx; v.z -= 1.5 * vn * c.nz; }
      }
    }
  }
  /** Distancia aproximada a la montaña en varias direcciones, para puntuar el vuelo rasante. */
  _proximity() {
    if (this.step3 & 3) return;
    const { p, W, v } = this, hs = Math.hypot(v.x, v.z) || 1, rx = -v.z / hs, rz = v.x / hs;
    let m = 60;
    const g0 = p.y - W.h(p.x, p.z), e = 3, gx = (W.hf.base(p.x + e, p.z) - W.hf.base(p.x - e, p.z)) / (2 * e), gz = (W.hf.base(p.x, p.z + e) - W.hf.base(p.x, p.z - e)) / (2 * e);
    this.raso = g0 / Math.sqrt(1 + gx * gx + gz * gz); m = Math.min(m, this.raso); this.agl = g0;
    this.golpes = (0.18 + 0.12 * (Math.abs(W.windX || 0) + Math.abs(W.windZ || 0)) * (0.3 + (W.racha ? W.racha(p.x, p.z) : 0))) * (1 - 0.75 * smooth(20, 160, g0));
    for (const sd of [-1, 1]) for (const d of [3, 6, 11, 18]) { const g = p.y - W.hf.base(p.x + rx * d * sd, p.z + rz * d * sd); if (g < 0) { m = Math.min(m, d - 0.5); break; } }
    this.prox = m;
  }
  _touch(h, sp) {
    const { S, W, p, v, n } = this, hs = Math.hypot(v.x, v.z) || 1;
    p.y = h; W.normal(p.x, p.z, h, v.x / hs, v.z / hs, 0.8, false, n);
    const vn = -v.dot(n);
    if (S.canopy) {
      if (vn > (S.ski ? 11 : 9) || (!S.ski && sp > 21)) { this.crash('impacto'); return; }
      v.addScaledVector(n, vn); this.compV += vn * 0.7; this.yaw = Math.atan2(v.x, v.z); this.roll = 0;
      const d = { q: vn < 3.2 ? 3 : vn < 6 ? 2 : 1, imp: vn, air: this.flyT, spin: 0, flip: 0, grabs: [], big: false, fly: true };
      if (S.ski) this.mode = 'ground';
      else { this.mode = 'foot'; v.multiplyScalar(0.7); }
      this.airT = 0; this.emit('land', d);
      if (!S.ski) this.setSport('foot');
      return;
    }
    // Roce al despegar: se vuelve al deporte anterior sin castigo.
    if (this.flyT < 2.2 && vn < 7) {
      v.addScaledVector(n, vn); this.airT = 0;
      const back = SPORTS[this.last].kind === 'snow' && sp > 5 ? this.last : 'foot', from = this.sport;
      this.sport = back; this.S = SPORTS[back]; this.mode = back === 'foot' ? 'foot' : 'ground'; this.yaw = Math.atan2(v.x, v.z); this.sw = false;
      this.emit('sport', { from, to: back, auto: true }); return;
    }
    this.crash('impacto');
  }

  // ---------- A pie
  _foot(dt) {
    const { W, p, v, n, S } = this, I = this.in, F = SPORTS.foot, sf = W.surf(p.x, p.z, this.sf);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    W.normal(p.x, p.z, p.y, sy, cy, 0.5, false, n);
    let mx = I.mx, mz = I.mz; const m = Math.min(1, Math.hypot(mx, mz));
    if (S.canopy) this.canopy = approach(this.canopy, v.length() > 2.5 ? 1 : 0.25, dt);
    if (m > 0.08) {
      // Parado se da la vuelta en seguida; corriendo hay que abrirse, y para volver sobre sus pasos primero frena.
      const a = Math.atan2(mx, mz), e = wrapPi(a - this.yaw), g = lerp(7.5, 3.4, smooth(1, 4.5, Math.hypot(v.x, v.z)));
      this.w += clamp(clamp(e * 7, -g, g) - this.w, -60 * dt, 60 * dt); this.yaw = wrapPi(this.yaw + this.w * dt);
      const up = -(n.x * Math.sin(a) + n.z * Math.cos(a)) / n.y; // pendiente hacia donde se camina
      let sp = lerp(F.walk, F.run, smooth(0.35, 0.95, m)) * (I.boost ? 1.25 : 1) * clamp(1 - Math.max(0, up) * 0.75, 0.25, 1) * (1 - 0.22 * sf.pow) * (1 + clamp(-up * 0.4, 0, 0.5)) * (1 - 0.8 * smooth(0.7, 2.2, Math.abs(e)));
      if (S.kind === 'fly') sp *= 1.25;
      const tx = Math.sin(this.yaw) * sp - v.x, tz = Math.cos(this.yaw) * sp - v.z, k = Math.min(1 - Math.exp(-7 * dt), (11 * dt) / Math.max(1e-3, Math.hypot(tx, tz))); v.x += tx * k; v.z += tz * k; // nadie coge la carrera de golpe
    } else { const k = 1 - Math.min(1 - Math.exp(-9 * dt), (14 * dt) / Math.max(1e-3, Math.hypot(v.x, v.z))); v.x *= k; v.z *= k; this.w -= clamp(this.w, -60 * dt, 60 * dt); this.yaw = wrapPi(this.yaw + this.w * dt); }
    // Ladera demasiado empinada: resbala.
    if (n.y < 0.62) { const s = (0.62 - n.y) * 60; v.x += n.x * s * dt; v.z += n.z * s * dt; }
    if (I.jump && !this.jumpHeld && n.y > 0.4) {
      this.jumpHeld = true;
      const fly = S.kind === 'fly', hs = Math.hypot(v.x, v.z), k = fly ? Math.max(1, 13 / Math.max(3, hs)) : 1;
      v.x *= k; v.z *= k; if (fly && hs < 1) { v.x = sy * 11; v.z = cy * 11; }
      v.y = fly ? 6.2 : F.jump + Math.max(0, v.y * 0.3); this.p.y += 0.05; this._footAir(); this.emit('leave', { pop: 1, T: this.pred.T, foot: true }); return;
    }
    if (!I.jump) this.jumpHeld = false;
    p.x += v.x * dt; p.z += v.z * dt;
    const h = W.h(p.x, p.z), dy = h - p.y;
    if (dy < -0.45 - Math.hypot(v.x, v.z) * dt * 1.7) { v.y = Math.min(0, v.y); this._footAir(); this.emit('leave', { pop: 0, T: this.pred.T, foot: true }); return; }
    v.y = clamp(dy / dt, -8, 8) * 0.5; p.y = h;
    this._collide();
    this.lean = damp(this.lean, clamp(-this.w * Math.hypot(v.x, v.z) * 0.02, -0.28, 0.28), 6, dt); this.tuck = 0; this.skid = 0; this.yawOff = 0; this.sw = false;
    f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); frame(f, t3.copy(n).lerp(Y, 0.86), qa); this.q.slerp(qa, 1 - Math.exp(-14 * dt));
  }
  _footAir() {
    this.n.set(0, 1, 0); this._f0(); this.mode = 'air'; this.airT = this.airT0 = 0; this.spin = this.flip = this.spinV = this.flipV = 0; this._batida(); this.grabs = []; this.grab = 0; this.sw = false; this.swT = false;
    this.popped = false; this.lockS = Math.sign(Math.round(this.in.steer)); this.lockF = Math.sign(Math.round(this.in.fwd)); this.y0 = this.yMax = this.p.y; this.vT = this.v.length(); this.feat = null;
    f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); frame(f, Y, this.F0); this.predict(); this.T0 = this.pred.T;
  }

  // ---------- Caídas
  crash(why, d = {}) {
    if (this.mode === 'crash') return;
    const sp = this.v.length();
    this.mode = 'crash'; this.crashT = 0; this.why = why; this.stab = 0; this.boosting = false; this.grab = 0; this.charge = 0;
    this.rag = new Ragdoll(this); this.canopy = 0;
    this.emit('crash', { why, v: sp, ...d });
  }
  _crash(dt) {
    this.crashT += dt;
    this.rag.step(dt);
    this.p.copy(this.rag.center); this.p.y = Math.max(this.W.h(this.p.x, this.p.z), this.p.y - 0.25);
    this.v.copy(this.rag.vel);
    const still = this.v.length() < 1.8; // ya no resbala
    if ((this.ai && this.crashT > 2.4) || (still && this.crashT > 1.15) || this.crashT > 3.6 || (this.in.jump && this.crashT > 0.55 && !this.jumpHeld)) this.recover();
    if (!this.in.jump) this.jumpHeld = false;
  }
  recover() {
    const y = Math.atan2(this.v.x, this.v.z), vs = this.v.length(), a = vs > 1 ? y : this.yaw;
    if (this.S.kind === 'fly' && !this.S.ski) { this.sport = SPORTS[this.last].kind === 'snow' ? this.last : 'foot'; this.S = SPORTS[this.sport]; }
    // Mira cuesta abajo para arrancar.
    const { p, W } = this, e = 3, gx = W.h(p.x + e, p.z) - W.h(p.x - e, p.z), gz = W.h(p.x, p.z + e) - W.h(p.x, p.z - e);
    this.place(p.x, p.z, Math.hypot(gx, gz) > 0.4 ? Math.atan2(-gx, -gz) : a, this.S.kind === 'snow' ? Math.min(9, Math.max(2, vs * 0.75)) : 0); // quien aún resbala se levanta en marcha
    this.stab = 60;
    this.emit('recover');
  }

  // ---------- Rebobinado y guardado
  snap() {
    const { p, v, q } = this;
    return { p: [p.x, p.y, p.z], v: [v.x, v.y, v.z], q: [q.x, q.y, q.z, q.w], yaw: this.yaw, sw: this.sw, sport: this.sport, mode: this.mode === 'crash' || this.mode === 'grind' ? 'air' : this.mode, spin: this.spin, flip: this.flip, spinV: this.spinV, flipV: this.flipV, airT: this.airT, qS: this.qS, qF: this.qF, ejeS: this.ejeS, ejeK: this.ejeK, ladeo: this.ladeo, tor: this.tor, morro: this.morro, lean: this.lean, roll: this.roll, cl: this.cl, flyT: this.flyT, canopy: this.canopy, fuel: this.fuel, F0: this.F0.toArray(), T0: this.T0, last: this.last };
  }
  restore(o) {
    this.p.fromArray(o.p); this.v.fromArray(o.v); this.q.fromArray(o.q); this.F0.fromArray(o.F0);
    this.sport = o.sport; this.S = SPORTS[o.sport];
    for (const k of ['yaw', 'sw', 'mode', 'spin', 'flip', 'spinV', 'flipV', 'airT', 'lean', 'roll', 'cl', 'flyT', 'canopy', 'fuel', 'T0', 'last', 'qS', 'qF', 'ejeS', 'ejeK', 'ladeo', 'tor', 'morro']) this[k] = o[k] ?? 0;
    this.stab = 100; this.rag = null; this.charge = 0; this.grab = 0; this.grabs = []; this.popped = true; this.lockS = this.lockF = 0; this.swT = this.sw; this._suelta(); this.pen = this.roll * 0.8; this.yMax = this.p.y; this.invul = 0.6; this.speed = this.v.length(); this.feat = null; this.late = 0;
    if (this.mode === 'air') this.predict();
  }
}
