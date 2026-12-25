// Pantallas: portada, pausa, resultados, vestuario, ajustes, controles y foto.
import { EVENTS, goalText } from '../game/events.js';
import { OUTFITS, NOMBRES } from '../rider/outfits.js';
import { Save } from '../game/save.js';
import { LABEL } from '../game/input.js';
import { key } from './hud.js';
import { TIERS, tarjeta, apodo } from '../game/quality.js';
import { el, $, $$, txt, html, sty, cls, show, esc, num, dec, clock, dist } from './dom.js';
import { icon, disc, stars } from './icons.js';
import { bestText, legsText } from './mapa.js';
import { cabe, caja, completa, copia, dedoX, dedoY, llena, pega, tactil } from '../core/pantalla.js';

const FOTOS = !!globalThis.AludApp?.fotos(); // en la app de Android, las fotos van a la galería
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
/** Cartel de dirección: un botón con forma de flecha de pista. */
/** Lista con flechas en vez del menú del navegador: se maneja igual con dedo, ratón, teclado y mando, y no sale de lado con el móvil girado. */
const paso = (at, op) => `<span class="paso"><button type="button" class="pa-b" tabindex="-1" aria-label="Anterior">${icon('back')}</button><select ${at}>${op}</select><button type="button" class="pa-b sig" tabindex="-1" aria-label="Siguiente">${icon('next')}</button></span>`;
const sign = (id, text, dif, ic, cl = '') => `<li><button type="button" class="senal ${cl}" data-a="${id}">${dif ? disc(dif, ic) : icon(ic)}<span>${text}</span></button></li>`;

export class Pantallas {
  constructor(ui) {
    this.ui = ui; const G = (this.G = ui.G); this.p = {};
    const add = (id, label, h, c = '') => { const n = el(`<section class="pant ${c}" id="${id}" aria-label="${label}" hidden>${h}</section>`); ui.root.append(n); this.p[id] = n; return n; };

    // ----- Portada
    const T = add('portada', 'Portada', `<div class="po-t"><h1 class="logo" aria-label="Alud">ALUD</h1><p class="po-l">Una montaña entera, nueve deportes y ninguna gana de frenar.</p></div>
      <ul class="poste">${sign('jugar', 'Subir a la montaña', 'roja', 'ski', 'pri')}${sign('controles', 'Cómo se juega', 'azul', 'keys')}${sign('ajustes', 'Ajustes', 'verde', 'gear')}</ul><div class="po-f" id="po-f"></div>`);
    T.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'jugar') ui.start(); else if (a) this.open(a); });

    // ----- Pausa
    const P = add('pausa', 'Pausa', `<div class="caja panel pausa"><h1>Pausa</h1><ul class="poste" id="pa-l"></ul></div><div class="pa-f" id="pa-f"></div>`);
    P.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; G.audio.tick();
      if (a === 'seguir') { ui.llena(); G.resume(); } else if (a === 'repetir') G.restart(); else if (a === 'mapa') G.openMap(); else if (a === 'salir') G.quit(); else if (a === 'vestuario') G.openWardrobe(); else if (a === 'foto') { G.state = G.run ? 'event' : 'free'; G.photo(); } else if (a === 'repe') G.openReplay(); else if (a === 'portada') { G.quit(true); G.amb.clear(); G.title(); } else this.open(a);
    });

    // ----- Resultados
    const R = add('resultados', 'Resultados', `<div class="caja panel res"><header id="re-c"></header><p class="re-t" id="re-t"></p><p class="re-s" id="re-s"></p><ul class="metas gr" id="re-m"></ul><div class="re-x"><p><span id="re-n"></span><b id="re-xp"></b></p><i class="h-xp"><i id="re-b"></i></i></div><div id="re-u"></div><div class="re-a" id="re-a"></div></div>`);
    R.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; G.audio.tick(); if (a === 'repetir') G.restart(); else if (a === 'siguiente') G.startEvent(b.dataset.e); else if (a === 'seguir') G.quit(); else if (a === 'repe') G.openReplay(); else if (a === 'mapa') G.openMap(b.dataset.e || null); });

    // ----- Vestuario
    const V = add('vestuario', 'Vestuario', `<div class="ve panel"><header><h1>Vestuario</h1><p id="ve-r"></p></header><div class="ve-q"><div class="aj"><span>Quién eres</span>${paso('data-v="cara" aria-label="Quién eres"', NOMBRES.map((n, i) => `<option value="${i}">${n}</option>`).join(''))}</div><div class="aj"><span>Cabeza</span>${paso('data-v="toca" aria-label="En la cabeza"', ['Casco', 'Gorro', 'Nada'].map((n, i) => `<option value="${i}">${n}</option>`).join(''))}</div></div><ul class="ve-l" id="ve-l"></ul><button type="button" class="bt" data-a="volver">${icon('back')} Volver</button></div>`);
    V.addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (b) { G.wear(b.dataset.o); G.audio.tick(); this.wardrobe(b.dataset.o); return; } if (e.target.closest('[data-a]')) G.closeWardrobe(); });
    V.addEventListener('change', (e) => { const k = e.target.dataset.v, d = G.save.d; if (k) { G.persona(k === 'cara' ? +e.target.value : d.cara, k === 'toca' ? +e.target.value : d.toca); G.retrato(); } });
    this._orbit(V);

    // ----- Ajustes
    const range = (k, t, max = 1) => `<label class="aj"><span>${t}</span><input type="range" min="0" max="${max}" step="0.05" data-c="${k}"></label>`, tog = (k, t, d = '') => `<label class="aj"><span>${t}${d ? `<small>${d}</small>` : ''}</span><input type="checkbox" class="sw" data-c="${k}"></label>`;
    const A = add('ajustes', 'Ajustes', `<div class="caja panel aju"><h1>Ajustes</h1><div class="aj-g">
      <fieldset><legend>Imagen</legend><div class="aj"><span>Calidad</span>${paso('data-c="q" aria-label="Calidad"', `<option value="auto">Automática</option>${Object.entries(TIERS).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join('')}`)}</div><small class="aj-m" id="aj-q"></small>${cabe() ? tog('full', 'Pantalla completa') : ''}<div class="aj"><span>Cámara</span>${paso('data-c="cam" aria-label="Cámara"', '<option value="0">Cercana</option><option value="2">Primera persona</option><option value="1">Lejana</option>')}</div>${range('shake', 'Temblor de cámara', 1.5)}${tog('lente', 'Nieve en la cámara')}${tog('hud', 'Mostrar indicadores')}${tog('calma', 'Apartarlos al bajar')}</fieldset>
      <fieldset><legend>Sonido</legend>${range('music', 'Música')}${range('sfx', 'Efectos')}</fieldset>
      <fieldset><legend>Manejo</legend>${tog('assist', 'Ayuda en los saltos', 'Frena el giro para caer recto')}${tog('ghost', 'Fantasma', 'Tu mejor bajada corre contigo en las pruebas')}${tog('invert', 'Invertir el morro al volar')}${tog('vib', 'Vibración')}</fieldset>
      <fieldset><legend>Partida</legend><div class="aj" id="aj-l"><span>Seguir en otro aparato<small></small></span><span class="aj-2"><button type="button" class="bt" id="aj-co">Copiar</button><button type="button" class="bt" id="aj-pe">Pegar</button></span></div><input type="text" class="aj-in" id="aj-in" placeholder="Pega aquí el código" aria-label="Código de la partida" autocomplete="off" hidden><div class="aj" id="aj-b"><span>Borrar el progreso<small>Estrellas, nivel, récords y sitios</small></span><button type="button" class="bt mal" id="aj-w">Borrar</button></div></fieldset></div>
      <button type="button" class="bt" data-a="volver">${icon('back')} Volver</button></div>`);
    A.addEventListener('input', (e) => { const k = e.target.dataset.c; if (!k) return; if (k === 'full') completa(e.target.checked); if (k === 'cam') { G.vista(+e.target.value); return; } if (k === 'q') { clearTimeout(this.qT); this.qT = setTimeout(() => { G.setCfg(k, e.target.value); this._q(); }, 450); return; } G.setCfg(k, e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value); this._q(); });
    A.addEventListener('click', (e) => { if (e.target.closest('[data-a]')) this.close(); const w = e.target.closest('#aj-w'); if (w) { if (w.dataset.ok) { G.save.wipe(); G.fan.id = null; G.amb.reset(); G.wear('valle'); this.title(); $('#pa-f', this.p.pausa).innerHTML = this.card(); w.textContent = 'Borrado'; w.disabled = true; delete w.dataset.ok; } else { w.dataset.ok = 1; w.textContent = 'Sí, borrar todo'; } } });

    // Llevarse la partida: aquí se copia una línea de texto y en el otro aparato se pega.
    const dice = (t) => txt($('#aj-l small', A), t), pon = (t) => { const d = Save.descifra(t), b = $('#aj-pe', A); if (!d) { dice(t ? 'Eso no es una partida de Alud' : 'No hay nada copiado'); return; } if (d.xp < G.save.d.xp && !b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Sí, cambiarla'; dice(`Aquí llevas más: nivel ${G.save.level}, y allí ${Save.levelOf(d.xp).n}`); return; } G.trae(d); this.title(); $('#pa-f', this.p.pausa).innerHTML = this.card(); this.settings(); dice(`Hecho: nivel ${G.save.level} y ${G.save.stars} estrellas`); };
    $('#aj-co', A).addEventListener('click', async () => dice((await copia(G.save.codigo())) ? 'Copiada. Pégala en el otro aparato' : 'Este navegador no deja copiar'));
    $('#aj-pe', A).addEventListener('click', async () => { const t = await pega(), n = $('#aj-in', A); if (t === null) { n.hidden = false; n.focus(); dice('Mantén el dedo en la casilla y elige pegar'); } else pon(t); });
    $('#aj-in', A).addEventListener('input', (e) => { if (e.target.value.length > 40) { pon(e.target.value); if (!$('#aj-pe', A).dataset.ok) { e.target.value = ''; e.target.hidden = true; } } });

    // ----- Controles
    const C = add('controles', 'Cómo se juega', `<div class="caja panel ctl"><h1>Cómo se juega</h1><div class="chips" role="group" aria-label="Mando que usas">${[['kb', 'Teclado'], ['pad', 'Mando'], ['touch', 'Táctil']].map(([k, t]) => `<button type="button" class="chip" data-d="${k}">${t}</button>`).join('')}</div><div class="ct-g"><dl id="ct-l"></dl><ol class="ct-c">
      <li><b>Coge velocidad.</b> Hacia delante te agachas. Inclinarte de más o derrapar frena.</li><li><b>Carga el salto.</b> Mantén saltar mientras te acercas al borde y suelta justo al final.</li><li><b>Gira y agarra.</b> En el aire, lados para rotar y arriba o abajo para voltear. Agarra a la vez para puntuar más.</li><li><b>Suelta antes de caer.</b> Aterriza mirando hacia donde vas. Si encadenas trucos, el combo multiplica.</li><li><b>Gasta el impulso.</b> Se llena con trucos, puertas y pegándote a la estela de otros.</li><li><b>Rebobina.</b> ¿Tortazo? Mantén rebobinar y vuelve al momento justo. El crono no perdona.</li></ol></div><button type="button" class="bt" data-a="volver">${icon('back')} Volver</button></div>`);
    C.addEventListener('click', (e) => { if (e.target.closest('[data-a]')) this.close(); const d = e.target.closest('[data-d]'); if (d) this.keys(d.dataset.d); });

    ui.root.addEventListener('click', (e) => { const p = e.target.closest('.paso'); if (!p) return; const n = $('select', p), k = n.options.length; n.selectedIndex = (n.selectedIndex + (e.target.closest('.pa-b:not(.sig)') ? k - 1 : 1)) % k; G.audio.tick(); for (const t of ['input', 'change']) n.dispatchEvent(new Event(t, { bubbles: true })); });

    // ----- Foto
    const F = add('foto', 'Modo foto', `<div class="fo panel" id="fo-p"><label><span>Hora</span><input type="range" id="fo-h" min="6.4" max="22" step="0.05"></label><div class="fo-c"><span>Tiempo</span>${paso('id="fo-w" aria-label="Tiempo"', '<option value="despejado">Despejado</option><option value="mar">Mar de nubes</option><option value="nubes">Nubes</option><option value="nevada">Nevada</option><option value="ventisca">Ventisca</option>')}</div><label><span>Zoom</span><input type="range" id="fo-f" min="16" max="95" step="1"></label><label><span>Desenfoque</span><input type="range" id="fo-d" min="0" max="1" step="0.05"></label>${FOTOS ? `<button type="button" class="bt" id="fo-g">${icon('camera')} Guardar</button>` : ''}<button type="button" class="bt" id="fo-o">${icon('eye')} Ocultar</button><button type="button" class="bt" id="fo-x">${icon('back')} Volver</button></div><p class="fo-a" id="fo-a"></p>`);
    $('#fo-h', F).addEventListener('input', (e) => { G.light.setHour(+e.target.value); G.eyeCut = true; }); $('#fo-w', F).addEventListener('change', (e) => { G.light.setWeather(e.target.value, true); G.eyeCut = true; }); $('#fo-f', F).addEventListener('input', (e) => { if (G.cam.orbit) G.cam.orbit.fov = +e.target.value; }); $('#fo-d', F).addEventListener('input', (e) => { G.fotoK = +e.target.value; });
    $('#fo-g', F)?.addEventListener('click', () => { G.revela = (c) => { const ok = globalThis.AludApp.foto(c.toDataURL('image/jpeg', 0.94).split(',')[1]); G.flash(); ui.toast(ok ? 'Foto guardada en la galería' : 'No se ha podido guardar la foto', ok ? '' : 'warn'); }; }); // se coge del lienzo nada más pintarlo: sin botones ni letras
    const hide = (on) => { $('#fo-p', F).hidden = on; $('#fo-a', F).hidden = on; }; $('#fo-o', F).addEventListener('click', () => { hide(true); }); $('#fo-x', F).addEventListener('click', () => G.endPhoto()); this._orbit(F, () => { if ($('#fo-p', F).hidden) hide(false); });
    this.sub = null;
  }
  /** Arrastre sobre una pantalla transparente: gira la cámara de presentación. */
  _orbit(n, tap) {
    const P = new Map(); let d0 = 0, mv = 0; n.addEventListener('pointerdown', (e) => { if (e.target !== n) return; P.set(e.pointerId, [dedoX(e), dedoY(e)]); mv = 0; try { n.setPointerCapture(e.pointerId); } catch { /* sin captura */ } if (P.size === 2) { const [a, b] = [...P.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    n.addEventListener('pointermove', (e) => { const o = P.get(e.pointerId); if (!o) return; const dx = dedoX(e) - o[0], dy = dedoY(e) - o[1]; o[0] = dedoX(e); o[1] = dedoY(e); mv += Math.abs(dx) + Math.abs(dy); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); this.G.input.zoom += (d0 - d) * 0.03; d0 = d; } else { this.G.input.camX -= dx * 0.006; this.G.input.camY += dy * 0.005; } });
    const up = (e) => { if (P.delete(e.pointerId) && mv < 8) tap?.(); }; n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up); n.addEventListener('wheel', (e) => { if (e.target !== n) return; e.preventDefault(); this.G.input.zoom += Math.sign(e.deltaY); }, { passive: false });
  }
  /** Forfait: la ficha del jugador. */
  card() {
    const s = this.G.save, d = s.d, L = Save.levelOf(d.xp), o = OUTFITS[d.outfit] || OUTFITS.valle, h = Math.floor(d.time / 3600), m = Math.floor((d.time % 3600) / 60);
    return `<article class="forfait" aria-label="Tu forfait"><header><b>Forfait de temporada</b><span>Valdenieve</span></header><div class="ff-c"><div class="ff-f" style="--a:${hex(o.cols[0])};--b:${hex(o.cols[1])};--c:${hex(o.cols[4])};--d:${hex(o.cols[6])}"><i></i></div><dl><div><dt>Nivel</dt><dd>${L.n}</dd></div><div><dt>Estrellas</dt><dd>${s.stars}<small>/${EVENTS.length * 3}</small></dd></div><div><dt>Bajado</dt><dd>${dec(d.km, d.km < 100 ? 1 : 0)}<small> km</small></dd></div><div><dt>Punta</dt><dd>${Math.round(d.top)}<small> km/h</small></dd></div><div><dt>Caídas</dt><dd>${num(d.falls)}</dd></div><div><dt>Tiempo</dt><dd>${h ? h + ' h ' : ''}${m} min</dd></div></dl></div><i class="h-xp"><i style="--k:${L.k.toFixed(3)}"></i></i><footer aria-hidden="true"></footer></article>`;
  }
  /** Abre una pantalla secundaria encima de la actual. */
  open(id) { this.sub = id; this.from = document.activeElement; this.ui.show(id); if (id === 'ajustes') this.settings(); if (id === 'controles') this.keys(this.G.input.device); }
  close() { const f = this.from; this.sub = null; this.G.save.flush(); this.ui.refresh(); f?.isConnected && f.focus({ preventScroll: true }); }

  title() { html($('#po-f', this.p.portada), this.G.save.d.plays ? this.card() : ''); $('[data-a=jugar] span:last-child', this.p.portada).textContent = this.G.save.d.plays ? 'Volver a la montaña' : 'Subir a la montaña'; }
  pause() {
    const R = this.G.run; $('#pa-l', this.p.pausa).innerHTML = sign('seguir', 'Seguir', '', 'play', 'pri') + (R ? sign('repetir', 'Empezar de nuevo', '', 'restart') + sign('salir', 'Dejar la prueba', '', 'exit') : sign('mapa', 'Vista de Montaña', '', 'map') + sign('vestuario', 'Vestuario', '', 'jacket')) + (this.G.rep.ready ? sign('repe', 'Ver la repetición', '', 'rewind') : '') + sign('foto', 'Modo foto', '', 'camera') + sign('controles', 'Cómo se juega', '', 'keys') + sign('ajustes', 'Ajustes', '', 'gear') + (R ? '' : sign('portada', 'Salir a la portada', '', 'exit')); $('#pa-f', this.p.pausa).innerHTML = this.card();
  }
  settings() { const c = this.G.save.d.cfg; for (const i of $$('[data-c]', this.p.ajustes)) { const k = i.dataset.c; if (i.type === 'checkbox') i.checked = k === 'full' && !tactil() ? llena() : !!c[k]; else i.value = c[k]; } const w = $('#aj-w', this.p.ajustes); w.textContent = 'Borrar'; w.disabled = false; delete w.dataset.ok; const p = $('#aj-pe', this.p.ajustes); p.textContent = 'Pegar'; delete p.dataset.ok; $('#aj-in', this.p.ajustes).hidden = true; txt($('#aj-l small', this.p.ajustes), 'Cópiala aquí y pégala allí'); txt($('#aj-b small', this.p.ajustes), this.G.save.ok ? 'Estrellas, nivel, récords y sitios' : 'Este navegador no deja guardar: al cerrar se pierde'); this._q(); }
  /** Con qué calidad se está dibujando y, si ya se ha jugado un poco, cómo va: sirve para contar qué le pasa a un móvil concreto. */
  _q() {
    const q = this.G.quality, d = q.dato, L = q.auto ? [`Ahora: ${TIERS[q.id].name.toLowerCase()}, al ${Math.round(q.scale * 100)} %`] : [], M = []; if (d) { L.push(`${Math.round(d.fps)} imágenes por segundo`); M.push(`Procesador ${Math.round(d.js)} ms`); if (d.gpu) M.push(`gráfica ${Math.round(d.gpu)} ms`); const gr = (this.gr ??= apodo(tarjeta(this.G.renderer))); if (gr) M.push(gr); if (this.G.abre) M.push(`abierto en ${this.G.abre.toFixed(1).replace('.', ',')} s`); }
    txt($('#aj-q', this.p.ajustes), [L, M].filter((l) => l.length).map((l) => l.map((x) => x.replaceAll(' ', '\u00a0')).join(' · ')).join('\n')); // cada dato, entero en su renglón
  }
  keys(d) {
    for (const b of $$('[data-d]', this.p.controles)) b.setAttribute('aria-pressed', b.dataset.d === d); const L = LABEL[d], rows = [['Girar', 'steer'], ['Coger velocidad', 'fwd'], ['Frenar', 'brake'], ['Saltar', 'jump'], ['Agarres en el aire', 'g'], ['Impulso', 'boost'], ['Mirar alrededor', 'cam'], ['Cambiar de deporte', 'wheel'], ['Usar o empezar', 'use'], ['Rebobinar', 'rewind'], ['Empezar de nuevo', 'restart'], ['Vista de Montaña', 'map'], ['Cambiar de cámara', 'camera'], ['Mirar atrás', 'back'], ['Prismáticos', 'binoc'], ['Saludar', 'shout'], ['Modo foto', 'photo'], ['Pausa', 'pause']];
    $('#ct-l', this.p.controles).innerHTML = rows.filter(([, k]) => L[k] !== '—').map(([t, k]) => `<div><dt>${t}</dt><dd>${d === 'kb' && L[k].includes(' ') ? L[k].split(' ').map((x) => `<kbd>${x}</kbd>`).join('') : key(k, d)}</dd></div>`).join('');
  }
  wardrobe(sel) {
    const G = this.G, s = G.save, cur = s.d.outfit; for (const n of $$('[data-v]', this.p.vestuario)) n.value = s.d[n.dataset.v]; txt($('#ve-r', this.p.vestuario), `Nivel ${s.level} · ${s.stars} estrellas`); const L = $('#ve-l', this.p.vestuario), y = L.scrollTop;
    L.innerHTML = Object.values(OUTFITS).map((o) => { const ok = G.canWear(o), c = o.cols; return `<li><button type="button" class="prenda ${ok ? '' : 'cerrado'}" ${ok ? `data-o="${o.id}"` : 'disabled'} aria-pressed="${o.id === cur}"><span class="pr" style="--a:${hex(c[0])};--b:${hex(c[1])};--c:${hex(c[4])};--d:${hex(c[10])}">${o.costume ? '<i></i>' : ''}</span><span class="pr-n">${esc(o.name)}<small>${ok ? (o.costume ? 'Disfraz' : 'Equipación') : o.stars ? `${o.stars} estrellas` : `Nivel ${o.need}`}</small></span>${ok ? '' : icon('lock')}</button></li>`; }).join(''); L.scrollTop = y; const n = sel && $(`[data-o=${sel}]`, L); n?.focus({ preventScroll: true });
  }
  photoIn() { const G = this.G, F = this.p.foto; $('#fo-h', F).value = G.light.hour; $('#fo-w', F).value = G.light.weather; $('#fo-f', F).value = G.cam.orbit?.fov || 48; $('#fo-d', F).value = G.fotoK ??= 0.6; $('#fo-p', F).hidden = $('#fo-a', F).hidden = false; txt($('#fo-a', F), FOTOS ? 'Arrastra para girar y separa los dedos para acercarte.' : G.input.device === 'touch' ? 'Arrastra para girar. Toca «Ocultar» y haz la captura con tu móvil.' : 'Arrastra para girar y usa la rueda para acercarte. Haz la captura con tu dispositivo.'); }

  // ----- Resultados
  /** Ropa ganada al subir de nivel: va dentro del panel, que un cartel encima taparía los objetivos. */
  gained(un) { if (!un.length) return; const u = $('#re-u', this.p.resultados); u.append(el(`<p class="abre">${icon('jacket')} Ropa nueva: ${un.map(esc).join(', ')}</p>`)); u._h = null; }
  results(R, x) {
    const G = this.G, e = R.ev, r = R.res, n = this.p.resultados, S = G.save, got = r.stars.filter(Boolean).length, all = S.d.stars[e.id] || []; html($('#re-c', n), `${disc(e.dif, e.sport)}<h2>${esc(e.name)}</h2>`);
    const t = !r.ended ? { alud: 'Te ha pillado', prox: 'Contra la roca', land: 'Fuera de la diana' }[e.type] || 'Otra vez será' : e.type === 'race' ? (R.all.length < 2 ? clock(r.time) : r.pos === 1 ? '¡Primero!' : `${r.pos}.º de ${R.all.length}`) : { score: `${num(r.score)} puntos`, prox: `${num(r.score)} puntos`, bigair: `${num(r.score)} puntos`, alud: '¡Te has librado!', smash: `${r.hits} muñecos`, speed: `${dec(r.kmh)} km/h`, land: `A ${dec(r.dist)} m`, climb: `+${Math.round(r.alt)} m` }[e.type];
    html($('#re-t', n), t.replace(/ (puntos|muñecos|km\/h)$/, ' <small>$1</small>')); const b = []; if (r.ended && e.type === 'race' && R.all.length > 1) b.push(`Tiempo ${clock(r.time)}`); if (R.pen) b.push(`${r.missed} ${r.missed === 1 ? 'puerta fallada' : 'puertas falladas'}`); if (r.best > 0 && r.bestName && e.type !== 'bigair') b.push(`Mejor truco: ${esc(r.bestName)} (${num(r.best)})`); else if (e.type === 'bigair' && r.bestName) b.push(esc(r.bestName)); if (e.type === 'alud') b.push(`${dist(r.run)} por delante en ${clock(r.time)}`); if (x.rec) b.push('<b class="rec">Nueva mejor marca</b>'); else if (S.d.best[e.id] !== undefined) b.push(`Tu mejor marca: ${bestText(e, S.d.best[e.id])}`); if (r.fail) b.unshift(esc(r.fail)); html($('#re-s', n), b.join('<i> · </i>'));
    html($('#re-m', n), ''); $('#re-m', n)._h = null; $('#re-m', n).innerHTML = e.goals.map((g, i) => `<li class="${all[i] ? 'on' : ''} ${r.stars[i] ? 'ya' : ''}" style="--i:${i}">${icon('star')}<span>${goalText(g, e)}</span></li>`).join('');
    const L0 = Save.levelOf(S.d.xp), L1 = Save.levelOf(S.d.xp + x.xp); txt($('#re-n', n), L1.n > L0.n ? `¡Subes al nivel ${L1.n}!` : `Nivel ${L1.n}`); txt($('#re-xp', n), `+${num(x.xp)} de experiencia`); const bar = $('#re-b', n); bar.style.transition = 'none'; bar.style.setProperty('--k', L1.n > L0.n ? 0 : L0.k); void bar.offsetWidth; bar.style.transition = ''; bar.style.setProperty('--k', L1.k.toFixed(3));
    html($('#re-u', n), [...(x.open.length ? [`<p class="abre">${icon('flag')} ${x.open.length === 1 ? `Se abre «${esc(x.open[0].name)}»` : `Se abren ${x.open.length} pruebas nuevas`}</p>`] : []), ...x.wear.map((o) => `<p class="abre">${icon('jacket')} Disfraz nuevo: ${esc(o.name)}</p>`)].join(''));
    const nx = G.nextEvent(e.id), win = got > 0; $('#re-a', n).innerHTML = `<button type="button" class="senal ${win ? '' : 'pri'}" data-a="repetir">${icon('restart')}<span>Repetir</span></button>${nx ? `<button type="button" class="senal ${win ? 'pri' : ''}" data-a="siguiente" data-e="${nx.id}">${icon('next')}<span>Siguiente<i>: ${esc(nx.name)}</i></span></button>` : ''}${G.rep.ready ? `<button type="button" class="bt" data-a="repe">${icon('rewind')} Ver la repetición</button>` : ''}<button type="button" class="bt" data-a="seguir">Seguir por libre</button><button type="button" class="bt" data-a="mapa">${icon('map')} Vista de Montaña</button>`;
    void legsText; void stars; void sty; void cls; void show; setTimeout(() => $('.pri', $('#re-a', n))?.focus({ preventScroll: true }), 60);
  }
}
