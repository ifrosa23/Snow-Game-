// Arranque: carga con avance real, interfaz, sonido y bucle.
import './core/pantalla.js';
import { Game } from './game/game.js';
import { UI } from './ui/ui.js';
import { Sound } from './audio/sound.js';

const $ = (id) => document.getElementById(id), carga = $('carga'), test = location.hash.includes('prueba');
const paint = () => new Promise((r) => { let ok = false; const f = () => { if (!ok) { ok = true; setTimeout(r, 0); } }; requestAnimationFrame(f); setTimeout(f, 60); });
async function step(k, t) { $('carga-txt').textContent = t; $('carga-n').textContent = Math.round(k * 100) + ' %'; $('cabina').style.setProperty('--k', k); await paint(); }
function fail(t, again = true) { carga.hidden = false; carga.classList.remove('fin'); $('carga-txt').textContent = t; $('carga-txt').classList.add('aviso-e'); $('carga-n').textContent = ''; $('carga-b').hidden = !again; if (again) $('carga-b').focus(); }
$('carga-b').addEventListener('click', () => location.reload());

async function start(data = {}) {
  const c = document.createElement('canvas'); let gl = null; try { gl = c.getContext('webgl2'); } catch { /* sin WebGL */ }
  if (!gl) { fail('Tu navegador no puede dibujar en 3D (falta WebGL 2). Prueba con uno actualizado.', false); return; }
  try { await Promise.all([document.fonts.load('italic 800 40px "Barlow Condensed"'), document.fonts.load('italic 900 40px "Barlow Condensed"'), document.fonts.load('700 20px "Barlow Condensed"'), document.fonts.load('600 16px Barlow')]); } catch { /* seguimos con la letra del sistema */ }
  let visto = -1e9, fuera = false; // cuándo se volvió a la página y si la tarjeta gráfica se perdió mientras no se miraba: entonces se carga sola
  const ui = new UI($('ui')), audio = new Sound(), G = new Game($('lienzo'), ui, audio); window.ALUD = G; G.test = test; ui.attach(G);
  await G.load(step); G.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); G.lost = true; G.save.flush(); audio.suspend(true); if (document.hidden) fuera = true; else if (performance.now() - visto < 4000) location.reload(); else fail('El navegador ha soltado la tarjeta gráfica. Tu progreso está guardado.'); });
  carga.classList.add('fin'); setTimeout(() => (carga.hidden = true), 900);
  // Al republicarse la página, la partida sigue donde estaba.
  if (data.spot && G.spots[data.spot]) { G.play(); G.spawn(data.spot); }
  window.claude?.hot?.snapshot?.(() => ({ spot: G.state === 'title' ? null : G.at }));
  const loop = (t) => { if (G.lost) return; requestAnimationFrame(loop); if (document.hidden) { G.last = 0; return; } if (G.quality.toca(t)) G.frame(t); };
  if (test) G.ready = true; else requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { G.save.flush(); if (G.state === 'free' || G.state === 'event') G.pause(); audio.suspend(true); } else { visto = performance.now(); if (fuera) location.reload(); else if (!G.lost) audio.suspend(false); } });
  // El botón «atrás» de la app de Android vale lo que Escape. En la portada, sin nada abierto, no hay de dónde volver: se sale.
  G.atras = () => { if (G.lost || G.state === 'load' || (G.state === 'title' && !ui.scr?.sub)) return false; G.input.edge.add('pause'); return true; };
}
const go = (d) => start(d).catch((e) => { console.error(e); fail('No se ha podido abrir la montaña.'); });
if (window.claude?.hot?.ready) window.claude.hot.ready(go); else go(window.claude?.hot?.data ?? {});
