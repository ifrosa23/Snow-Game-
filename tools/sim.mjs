// Banco de físicas: baja todas las pistas y rutas con el piloto automático y resume lo ocurrido.
// Uso: node tools/sim.mjs [deporte] [habilidad]
import { loadWorld } from './lib/world-node.mjs';
import { Rider } from '../src/game/physics.js';
import { Driver } from '../src/game/driver.js';
import { Track, fmtTime } from '../src/core/util.js';

const W = await loadWorld(), sport = process.argv[2] || 'ski', skill = +(process.argv[3] || 0.8);
const lines = [...W.hf.world.pistes.map((p) => [p.name, p.pts]), ...Object.entries(W.hf.world.routes)];
console.log(sport.padEnd(22), 'tiempo   media  máx km/h  aire máx  saltos  caídas (motivos)   fuera');
for (const [name, pts] of lines) {
  const t = new Track(pts), r = new Rider(W, { ai: true, sport }), d = new Driver(t, { skill, seed: 3 });
  const a = t.at(1), why = {}, dt = 1 / 120;
  let time = 0, vm = 0, air = 0, jumps = 0, falls = 0, off = 0, lost = 0;
  r.onEvent = (e, q) => { if (e === 'crash') { falls++; why[q.why] = (why[q.why] || 0) + 1; } if (e === 'land' && q.big) { jumps++; air = Math.max(air, q.air); } };
  r.place(a.x, a.z, Math.atan2(a.dx, a.dz), 4);
  while (time < 600 && d.s < t.length - 12) { d.drive(r, dt); r.step(dt); time += dt; vm = Math.max(vm, r.speed); if (Math.abs(d.q.d) > 25) off += dt; if (!isFinite(r.p.x)) { lost = 1; break; } }
  console.log(name.padEnd(22), lost ? 'NaN' : fmtTime(time), ((t.length / time) * 3.6).toFixed(0).padStart(6), (vm * 3.6).toFixed(0).padStart(8), air.toFixed(2).padStart(9), String(jumps).padStart(7), String(falls).padStart(6), JSON.stringify(why), off.toFixed(1) + 's');
}
