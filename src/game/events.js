// Catálogo de eventos: qué, dónde, con qué deporte, a qué hora y qué hay que lograr para cada estrella.
/*
  tipo: race (carrera por tramos) · score (trucos) · bigair · prox (vuelo rasante) · land (diana) · climb (térmicas) · alud · smash (muñecos) · speed (radar)
  legs: tramos { sport, on: pista o ruta, from, to } o { sport, fly: [[x, z, altura sobre el suelo]…] }
  goals: tres condiciones, una estrella cada una. star = estrellas necesarias para abrirlo.
*/
const pos = (v) => ({ t: 'pos', v }), time = (v) => ({ t: 'time', v }), score = (v) => ({ t: 'score', v }), end = { t: 'end' }, clean = { t: 'clean' }, G = (...g) => g;

export const EVENTS = [
  // --- Primeras bajadas
  { id: 'loma', type: 'race', name: 'Primera bajada', dif: 'verde', star: 0, sport: 'ski', legs: [{ sport: 'ski', on: 'loma', from: 14, to: -14 }], bots: 5, skill: 0.34, hour: 10, goals: G(end, pos(3), time(63)), desc: 'Cinco vecinos, una pista ancha y ninguna prisa. Bueno, alguna.' },
  { id: 'ibice', type: 'race', name: 'Copa del Íbice', dif: 'azul', star: 0, sport: 'board', legs: [{ sport: 'board', on: 'ibice', from: 14, to: -14 }], bots: 7, skill: 0.5, hour: 10.6, goals: G(pos(5), pos(1), time(114)), desc: 'La clásica de tabla. Dos kilómetros de curvas largas mirando al valle.' },
  { id: 'park', type: 'score', name: 'Sesión en el snowpark', dif: 'azul', star: 0, sport: 'board', on: 'park', lat: 30, time: 85, hour: 11.5, goals: G(score(3000), score(8000), score(16000)), desc: 'Cuatro mesas y diez barandillas. Encadena sin caerte y el combo se dispara.' },
  { id: 'munecos', type: 'smash', name: 'Guerra de muñecos', dif: 'verde', star: 0, sport: 'sled', on: 'tobogan', from: 30, to: -60, hour: 12.5, goals: G({ t: 'hits', v: 20 }, { t: 'hits', v: 35 }, { t: 'hits', v: 50 }), desc: 'Alguien ha llenado la pista de muñecos. Tú vas en trineo. Haz cuentas.' },
  { id: 'directa', type: 'speed', name: 'Kilómetro lanzado', dif: 'roja', star: 0, sport: 'ski', on: 'directa', from: 10, trap: 800, hour: 9.6, goals: G({ t: 'kmh', v: 105 }, { t: 'kmh', v: 120 }, { t: 'kmh', v: 132 }), desc: 'Agáchate, no respires y cruza el radar lo más rápido que puedas.' },
  { id: 'diana', type: 'land', name: 'Diana en el ibón', dif: 'azul', star: 0, sport: 'wing', at: [770, 2300], from: 'g3', hour: 14, goals: G({ t: 'dist', v: 22 }, { t: 'dist', v: 9 }, { t: 'dist', v: 3 }), desc: 'Salta del globo, disfruta del traje, abre el parapente a tiempo y clávala en el centro del lago helado.' },
  { id: 'alud', type: 'alud', name: '¡Que viene el alud!', dif: 'roja', star: 0, sport: 'ski', on: 'alud', from: 60, len: 2150, push: 0.35, hour: 9.9, goals: G({ t: 'surv', v: 900 }, end, clean), desc: 'La ladera se ha roto justo encima de ti. No mires atrás. Vale, mira una vez.' },
  { id: 'aguja', type: 'prox', name: 'Rozando la Aguja', dif: 'roja', star: 0, sport: 'wing', from: 'aguja', time: 95, hour: 10.4, goals: G(score(1500), score(4000), score(8000)), desc: 'Traje aéreo desde la Aguja Negra. Cuanto más cerca de la roca, más puntos. Abre el parapente a tiempo para asegurarlos: si te estrellas, cero.' },

  // --- Con unas cuantas estrellas
  { id: 'urogallo', type: 'race', name: 'Slalom del Urogallo', dif: 'azul', star: 4, sport: 'ski', legs: [{ sport: 'ski', on: 'bosque', from: 14, to: -20 }], swing: 1.35, bots: 7, skill: 0.6, hour: 15.6, goals: G(pos(5), pos(1), time(110)), desc: 'Puertas alternas entre abetos con luz de tarde.' },
  { id: 'trineos', type: 'race', name: 'Trineos al Tobogán', dif: 'roja', star: 4, sport: 'sled', legs: [{ sport: 'sled', on: 'tobogan', from: 14, to: -20 }], bots: 9, skill: 0.6, hour: 13, silly: 0.8, goals: G(pos(6), pos(1), time(85)), desc: 'Diez trineos, un solo tobogán y nadie sabe frenar.' },
  { id: 'cohetes', type: 'race', name: 'Cohetes en la garganta', dif: 'roja', star: 4, sport: 'rocket', legs: [{ sport: 'rocket', gorge: [0.02, 0.97] }], bots: 7, skill: 0.62, hour: 11.2, goals: G(end, pos(3), pos(1)), desc: 'Tres kilómetros de cañón con un motor a la espalda. Atraviesa los aros.' },
  { id: 'pipe', type: 'score', name: 'Half-pipe de la Reina', dif: 'roja', star: 4, sport: 'board', on: 'park', lat: -36, s0: 40, time: 60, stop: 0.62, hour: 12.2, goals: G(score(3000), score(9000), score(18000)), desc: 'Pared, giro, pared. Sube, gira y vuelve a caer dentro del tubo.' },
  { id: 'gransalto', type: 'bigair', name: 'Gran Salto Cota 2000', dif: 'roja', star: 4, sport: 'ski', mesa: 3, tries: 3, hour: 17.3, goals: G(score(1200), score(2400), score(4000)), desc: 'Tres intentos sobre la mesa grande. Solo cuenta el mejor.' },
  { id: 'motos', type: 'race', name: 'Motos al Collado', dif: 'azul', star: 4, sport: 'moto', legs: [{ sport: 'moto', on: 'collado', from: 210, to: -60 }], bots: 7, skill: 0.62, hour: 10.8, goals: G(pos(5), pos(1), time(128)), desc: 'Gas a fondo por la travesía del Collado del Viento.' },
  { id: 'bruja', type: 'race', name: 'El Muro de la Bruja', dif: 'negra', star: 4, sport: 'wing', legs: [{ sport: 'wing', base: 'bruja' }], bots: 0, hour: 15.2, goals: G(end, { t: 'gates', v: 0 }, time(43)), desc: 'Trescientos treinta metros de pared vertical. Tres, dos, uno… corre y salta.' },
  { id: 'estampida', type: 'race', name: 'La Estampida', dif: 'roja', star: 6, mass: true, sport: 'ski', legs: [{ sport: 'ski', on: 'directa', from: 40, to: -30 }, { sport: 'bike', on: 'tobogan', from: 40, to: -20 }], bots: 31, skill: 0.66, hour: 10.2, silly: 0.45, goals: G(pos(16), pos(5), pos(1)), desc: 'Treinta y dos a la vez: esquís hasta la Cota 1900 y bici hasta el pueblo. Sin piedad.' },

  // --- Fuera de pista y especialistas
  { id: 'corredor', type: 'race', name: 'Pala del Alud', dif: 'negra', star: 10, sport: 'ski', legs: [{ sport: 'ski', on: 'corredor', from: 14, to: -20 }], bots: 3, skill: 0.8, hour: 11, goals: G(end, pos(1), time(51)), desc: 'Del pico a la Estación Alta por la pala más empinada del valle.' },
  { id: 'circo', type: 'race', name: 'Circo de los Íbices', dif: 'negra', star: 10, sport: 'board', legs: [{ sport: 'board', on: 'circo', from: 20, to: 3000 }], bots: 7, skill: 0.72, hour: 9.7, goals: G(pos(5), pos(1), clean), desc: 'Tres kilómetros de nieve virgen desde la Aguja Negra.' },
  { id: 'bicipark', type: 'score', name: 'Bici loca', dif: 'azul', star: 10, sport: 'bike', on: 'park', lat: 30, time: 85, hour: 16.6, goals: G(score(3000), score(9000), score(18000)), desc: 'El parque, pero con pedales. Suelta el manillar si te atreves.' },
  { id: 'lobo', type: 'score', name: 'Cortados del Lobo', dif: 'negra', star: 10, sport: 'ski', on: 'lobo', from: 20, to: -60, time: 150, hour: 10.2, goals: G(score(4000), score(10000), score(20000)), desc: 'Bajada libre con cortados de roca. Tú eliges por dónde volar.' },
  { id: 'termicas', type: 'climb', name: 'Cazatérmicas', dif: 'azul', star: 10, sport: 'para', from: [520, -640], th: 0, time: 150, hour: 13.4, goals: G({ t: 'alt', v: 60 }, { t: 'alt', v: 160 }, { t: 'alt', v: 280 }), desc: 'Busca el aire que sube sobre el glaciar y gánale metros a la montaña.' },
  { id: 'umbria', type: 'race', name: 'Descenso de la Umbría', dif: 'negra', star: 12, sport: 'ski', legs: [{ sport: 'ski', on: 'umbria', from: 14, to: -20 }], bots: 7, skill: 0.85, hour: 16.1, goals: G(pos(4), pos(1), time(59)), desc: 'La negra de verdad. Hielo a la sombra y ochocientos metros de desnivel.' },
  { id: 'hermanas', type: 'race', name: 'Relámpago en las Hermanas', dif: 'negra', star: 12, sport: 'speed', legs: [{ sport: 'speed', on: 'hermanas', from: 20, to: -40 }], bots: 0, hour: 11.4, goals: G(end, { t: 'gates', v: 0 }, time(52)), desc: 'Esquís en los pies, vela en la mano: mitad bajada, mitad vuelo.' },
  { id: 'roya', type: 'race', name: 'Travesía de Peña Roya', dif: 'negra', star: 14, sport: 'ski', legs: [{ sport: 'ski', on: 'roya', from: 20, to: 3300 }], bots: 7, skill: 0.82, hour: 14.8, goals: G(pos(4), pos(1), clean), desc: 'Del Quebrantahuesos al valle por la cara que nadie pisa.' },
  { id: 'enduro', type: 'race', name: 'Enduro del Lobo', dif: 'roja', star: 14, sport: 'bike', legs: [{ sport: 'bike', on: 'sendero', from: 20, to: -30 }], bots: 7, skill: 0.78, hour: 15.2, goals: G(pos(4), pos(1), clean), desc: 'Bici de rueda gorda por el sendero de la Umbría.' },

  // --- Finales
  { id: 'alud2', type: 'alud', name: 'Alud en trineo', dif: 'negra', star: 18, sport: 'sled', on: 'circo', from: 420, len: 2500, push: 0.42, gap: 100, hour: 16.9, goals: G({ t: 'surv', v: 1100 }, end, clean), desc: 'Igual que antes, pero en trineo. Fue idea de Paqui.' },
  { id: 'estampida2', type: 'race', name: 'Estampida total', dif: 'negra', star: 20, mass: true, sport: 'board', legs: [{ sport: 'board', on: 'corredor', from: 30, to: -10 }, { sport: 'sled', on: 'directa', from: 40, to: -120 }, { sport: 'rocket', fly: [[200, 240, 40], [160, 420, 60], [60, 640, 60], [-60, 860, 55], [-160, 1080, 50], [-150, 1300, 45], [-60, 1520, 40], [0, 1700, 32], [-20, 1850, 24]] }], bots: 31, skill: 0.78, hour: 9.8, silly: 0.6, goals: G(pos(12), pos(3), pos(1)), desc: 'Tabla, trineo y cohete: del pico al pueblo en tres minutos y con treinta y uno encima.' },
  { id: 'nocturna', type: 'race', name: 'Nocturna del Yeti', dif: 'roja', star: 26, sport: 'ski', legs: [{ sport: 'ski', on: 'directa', from: 14, to: -20 }], bots: 1, boss: 'yeti', skill: 1, hour: 20.6, goals: G(end, pos(1), time(67)), desc: 'Dicen que baja la Directa cuando se apagan los remontes. Gánale y te deja en paz.' },
  { id: 'final', type: 'race', name: 'Del Pico al Pueblo', dif: 'negra', star: 32, mass: true, sport: 'ski', legs: [{ sport: 'ski', on: 'corredor', from: 14, to: -10 }, { sport: 'board', on: 'ibice', from: 40, to: -40 }, { sport: 'bike', on: 'bosque', from: 40, to: -30 }], bots: 15, skill: 0.9, hour: 16.4, goals: G(pos(5), pos(1), time(260)), desc: 'La gran final del valle: todo el desnivel, todos los rivales, una sola bajada.' },
];
export const EV = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

const F = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), T = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function goalText(g, e) {
  switch (g.t) {
    case 'end': return e.type === 'alud' ? 'Escapa del alud' : 'Llega a la meta';
    case 'pos': return g.v === 1 ? 'Gana la carrera' : `Acaba entre los ${g.v} primeros`;
    case 'time': return `Baja de ${T(g.v)}`;
    case 'score': return `Consigue ${F(g.v)} puntos`;
    case 'clean': return 'Sin una sola caída';
    case 'hits': return `Revienta ${g.v} muñecos`;
    case 'kmh': return `Pasa a ${g.v} km/h`;
    case 'dist': return `Aterriza a menos de ${g.v} m`;
    case 'surv': return `Aguanta ${F(g.v)} m por delante`;
    case 'alt': return `Sube ${g.v} m`;
    case 'gates': return e.legs && ['wing', 'rocket'].includes(e.legs[0].sport) ? 'No falles ningún aro' : 'No falles ninguna puerta';
    default: return '';
  }
}
export function goalMet(g, r) {
  switch (g.t) {
    case 'end': return !!r.ended;
    case 'pos': return !!r.ended && r.pos <= g.v;
    case 'time': return !!r.ended && r.time <= g.v;
    case 'score': return r.score >= g.v;
    case 'clean': return !!r.ended && r.falls === 0;
    case 'hits': return r.hits >= g.v;
    case 'kmh': return r.kmh >= g.v;
    case 'dist': return r.dist <= g.v;
    case 'surv': return r.run >= g.v;
    case 'alt': return r.alt >= g.v;
    case 'gates': return !!r.ended && r.missed <= g.v;
    default: return false;
  }
}
export const RIVALS = ['Nacho Canto', 'Maite Nevero', 'Izan Cornisa', 'Lola Ventisca', 'Quique Sérac', 'Noa Carámbano', 'Bruno Edredón', 'Aitana Bota', 'Pol Telesquí', 'Carmen Rimaya', 'Iker Polvo', 'Vera Glaciar', 'Leo Raqueta', 'Irati Cencerro', 'Marcos Fijación', 'Sara Huella', 'Toni Remonte', 'Julia Copo', 'Dani Forfait', 'Ainhoa Nieve', 'Rubén Barranco', 'Marta Bufanda', 'Hugo Piolet', 'Elsa Granizo', 'Chema Gorro', 'Nuria Pendiente', 'Adri Cuesta', 'Olga Manopla', 'Kike Baliza', 'Rocío Escarcha', 'Unai Cresta', 'Pepa Chocolate'];
