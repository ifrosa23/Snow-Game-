// Banco de vuelo: despegues, planeo, virajes y aterrizajes; y saltos de prueba en el snowpark.
import { loadWorld } from './lib/world-node.mjs';
import { Rider } from '../src/game/physics.js';

const W = await loadWorld(), dt = 1 / 120, S = W.hf.world.sites;
function fly(name, sport, x, z, yaw, ctl, o = {}) {
  const r = new Rider(W, { sport }); let t = 0, d = 0, vm = 0, minP = 99, log = [], turned = 0, y0;
  r.onEvent = (e, q) => { if (e === 'crash' || e === 'land' || e === 'sport') log.push(`${t.toFixed(1)}s ${e} ${q.why || q.to || 'q' + q.q + ' imp ' + q.imp.toFixed(1)}`); };
  r.place(x, z, yaw, o.v || 0, o.up ? W.h(x, z) + o.up : null);
  const p0 = r.p.clone(); y0 = r.yaw; let yp = r.yaw;
  while (t < (o.T || 90) && !(log.length && t > 3 && !o.keep)) {
    ctl(r, t); r.step(dt); t += dt; vm = Math.max(vm, r.speed); if (r.mode === 'fly') minP = Math.min(minP, r.prox);
    let a = r.yaw - yp; if (a > 3) a -= 6.283; if (a < -3) a += 6.283; turned += a; yp = r.yaw;
    if (o.every && Math.floor(t / o.every) !== Math.floor((t - dt) / o.every)) console.log('   ', t.toFixed(0), r.mode, 'v', (r.speed * 3.6).toFixed(0), 'km/h  y', r.p.y.toFixed(0), 'agl', (r.p.y - W.h(r.p.x, r.p.z)).toFixed(0), 'cl', r.cl.toFixed(2), 'vy', r.v.y.toFixed(1));
  }
  d = Math.hypot(r.p.x - p0.x, r.p.z - p0.z);
  console.log(name.padEnd(34), t.toFixed(1) + 's', 'dist', d.toFixed(0), 'caída', (p0.y - r.p.y).toFixed(0), 'planeo', (d / Math.max(1, p0.y - r.p.y)).toFixed(2), 'vmáx', (vm * 3.6).toFixed(0), 'cerca', minP.toFixed(1), 'giro/s', ((turned / t) * 57.3).toFixed(0) + '°', log.slice(0, 4).join(' | '));
  return r;
}
const run = (r) => { r.in.mx = Math.sin(r.yaw); r.in.mz = Math.cos(r.yaw); };
const jumpAt = (r, t, k = 1.2) => { run(r); r.in.jump = t > k && r.mode === 'foot'; };
fly('traje: cima sur, sin tocar', 'wing', S.cima.x, S.cima.z, 0.1, (r, t) => jumpAt(r, t), { every: 5 });
fly('traje: Muro de la Bruja', 'wing', -2790 + 60, 640, -Math.PI / 2, (r, t) => jumpAt(r, t, 2));
fly('traje: 400 m, neutro', 'wing', -1180, -120, 0, () => {}, { up: 400, v: 5, every: 4 });
fly('traje: 400 m, picado', 'wing', -1180, -120, 0, (r) => { r.in.fwd = 1; }, { up: 400, v: 40 });
fly('traje: 400 m, tirando', 'wing', -1180, -120, 0, (r) => { r.in.fwd = -1; }, { up: 400, v: 50 });
fly('traje: viraje a tope', 'wing', -1180, -120, 0, (r) => { r.in.steer = 1; }, { up: 500, v: 42 });
fly('cohete: neutro', 'rocket', -1180, -120, 0, () => {}, { up: 300, v: 40, T: 30 });
fly('cohete: turbo', 'rocket', -1180, -120, 0, (r) => { r.in.boost = true; }, { up: 300, v: 40, T: 20 });
fly('cohete: subir', 'rocket', -1180, -120, 0, (r) => { r.in.boost = true; r.in.fwd = -0.6; }, { up: 200, v: 40, T: 12 });
fly('cohete: viraje', 'rocket', -1180, -120, 0, (r) => { r.in.steer = 1; }, { up: 300, v: 50, T: 20 });
fly('parapente: cima, neutro', 'para', S.cima.x, S.cima.z, 0.1, (r, t) => jumpAt(r, t, 2), { T: 200, every: 20 });
fly('parapente: 400 m neutro', 'para', -100, 900, 0, () => {}, { up: 400, v: 10, T: 300 });
fly('parapente: acelerador', 'para', -100, 900, 0, (r) => { r.in.fwd = 1; }, { up: 400, v: 10, T: 300 });
fly('parapente: frenos', 'para', -100, 900, 0, (r) => { r.in.fwd = -1; }, { up: 400, v: 10, T: 300 });
fly('parapente: viraje', 'para', -100, 900, 0, (r) => { r.in.steer = 1; }, { up: 400, v: 10, T: 60 });
fly('parapente: en térmica', 'para', 640, -420, 0, (r) => { r.in.steer = 0.8; }, { up: 60, v: 11, T: 60, every: 10 });
fly('traje -> parapente', 'wing', -1180, -120, 0, (r, t) => { if (t > 4 && r.sport === 'wing') r.setSport('para'); }, { up: 500, v: 45, T: 60, keep: 1, every: 3 });
fly('speed riding: 40 m', 'speed', -60, -1300, 0.3, () => {}, { up: 40, v: 15, T: 60 });
fly('speed riding: suelo y despegue', 'speed', -60, -1330, 0.3, (r, t) => { r.in.fwd = t % 6 > 3 ? -1 : 0.6; }, { v: 5, T: 40, keep: 1, every: 2 });
fly('esquí -> traje en marcha', 'ski', -60, -1330, 0.3, (r, t) => { r.in.fwd = 1; if (t > 6 && r.sport === 'ski') r.setSport('wing'); }, { v: 5, T: 40, keep: 1, every: 2 });
console.log('--- mesas del snowpark');
for (const f of W.hf.features.filter((q) => q.t === 'mesa')) for (const [v, pop] of [[11, 0], [14, 0], [14, 1], [18, 0], [18, 1], [23, 1]]) {
  const r = new Rider(W, {}); let L = null, L0 = null, t = 0;
  const back = 22; r.place(f.x - f.sa * back, f.z - f.ca * back, f.a, v);
  r.onEvent = (e, q) => { if (e === 'leave' && !L0 && q.T > 0.4) L0 = { p: r.p.clone(), T: q.T, v: r.speed }; if ((e === 'land' || e === 'crash') && q.air > 0.4 && !L) L = { e, ...q, p: r.p.clone() }; };
  while (t < 8 && !L) { const u = (r.p.x - f.x) * f.sa + (r.p.z - f.z) * f.ca; r.in.jump = pop && u > f.Lr - 9 && u < f.Lr - 0.45 && r.mode === 'ground'; r.step(dt); t += dt; }
  if (L && L0) { const u = (L.p.x - f.x) * f.sa + (L.p.z - f.z) * f.ca; console.log(`hr ${f.hr} T ${f.T} v ${v} pop ${pop}: sale a ${L0.v.toFixed(1)} vuela ${L.air.toFixed(2)}s, ${(u - f.Lr).toFixed(1)} m (mesa ${f.T}, recepción hasta ${(f.T + f.Ll).toFixed(0)}), imp ${L.imp.toFixed(1)} q${L.q}`); } else console.log(`hr ${f.hr} v ${v} pop ${pop}: sin salto`);
}
console.log('--- half-pipe');
{
  const f = W.hf.features.find((q) => q.t === 'pipe'), r = new Rider(W, {}); let t = 0;
  r.place(f.x + f.sa * 16, f.z + f.ca * 16, f.a + 0.7, 13);
  r.onEvent = (e, q) => { const u = (r.p.x - f.x) * f.sa + (r.p.z - f.z) * f.ca, v = (r.p.x - f.x) * f.ca - (r.p.z - f.z) * f.sa; console.log(t.toFixed(2), e, 'u', u.toFixed(0), 'v', v.toFixed(1), 'T', (q.T || q.air || 0).toFixed(2), q.imp ? 'imp ' + q.imp.toFixed(1) + ' q' + q.q : '', 'vel', r.speed.toFixed(1), 'vy', r.v.y.toFixed(1), q.why || ''); };
  let side = 1;
  while (t < 16) {
    const v = (r.p.x - f.x) * f.ca - (r.p.z - f.z) * f.sa, want = f.a + side * 0.85; if (r.mode === 'ground' && Math.abs(v) > 6.5) side = -Math.sign(v) && Math.sign(v) ? Math.sign(v) : side;
    if (r.mode === 'ground' && Math.abs(v) < 4 && r.v.length() > 1) { const lat = r.v.x * f.ca - r.v.z * f.sa; side = Math.sign(lat) || side; }
    let e = want - r.yaw; while (e > Math.PI) e -= 6.283; while (e < -Math.PI) e += 6.283;
    r.in.steer = r.mode === 'ground' ? Math.max(-1, Math.min(1, -e * 2)) : 0; r.in.fwd = 0.6; r.in.jump = r.mode === 'ground' && Math.abs(v) > 6 && Math.abs(v) < 8.6 && r.v.y > 0; r.step(dt); t += dt;
  }
}
