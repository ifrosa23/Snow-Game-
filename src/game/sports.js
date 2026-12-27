// Ficha de cada deporte: agarre, rozamiento, salto y aerodinámica. Unidades en metros, segundos y radianes.
export const G = 9.81;

/*
  turn    giro máximo a baja velocidad (rad/s)      aC     aceleración lateral que aguanta el canto (m/s²)
  k       rapidez con que el canto corrige el derrape  slide  rozamiento lateral derrapando
  mu      rozamiento [pisada, polvo, hielo, roca]    drag/tuck  freno del aire de pie / agachado
  push    empuje remando o a motor, hasta pushV      pop    impulso de salto [sin carga, a tope]
  giro    fuerza de lado que se pide a tope de palanca canto   rapidez con que el cuerpo entra en la curva; vuelco  tope de esa aceleración (rad/s²)
  amort   lo que frena el rebote de la suspensión    balan  cuánto cabecea al acelerar, frenar y pasar baches
  vs      velocidad (m/s) por debajo de la que las alas ya no sujetan
*/
export const SPORTS = {
  ski: {
    name: 'Esquí', kind: 'snow', two: true, turn: 2.3, aC: 20.5, giro: 15.5, k: 16, slide: 7.5, resp: 13, mu: [0.034, 0.062, 0.012, 0.42], drag: 0.0054, tuck: 0.0029,
    push: 4, pushV: 8.5, climb: 0.3, brake: 8.5, pop: [2.4, 5.3], absorb: 15, spin: 7.9, flip: 5.6, grabs: ['Mute', 'Safety', 'Japan', 'Tail'], canto: 12.5, vuelco: 20, pierna: 0.36, sitio: 0.6, deriva: 1,
  },
  board: {
    name: 'Snowboard', kind: 'snow', two: true, turn: 2.1, aC: 17, giro: 13.8, k: 13, slide: 6.6, resp: 11, mu: [0.036, 0.046, 0.014, 0.42], drag: 0.0058, tuck: 0.0034,
    push: 3.2, pushV: 7, climb: 0.2, brake: 8, pop: [2.7, 5.9], absorb: 16, spin: 8.2, flip: 5.4, grabs: ['Indy', 'Melon', 'Método', 'Stalefish'], canto: 9.5, vuelco: 13, pierna: 0.36, sitio: 0.5, deriva: 1.1,
  },
  sled: {
    name: 'Trineo', kind: 'snow', two: false, turn: 1.7, aC: 12.5, giro: 10.5, k: 7, slide: 5.2, resp: 7, mu: [0.022, 0.058, 0.01, 0.36], drag: 0.0040, tuck: 0.0027,
    push: 4.6, pushV: 6.5, climb: 0.25, brake: 5.5, pop: [1.8, 4.2], absorb: 9, amort: 11, balan: 0.003, spin: 6.2, flip: 4.8, grabs: ['Superman', 'Sin manos', 'De pie', 'Estrella'], canto: 8, vuelco: 13, pierna: 0.08, sitio: 0.4, deriva: 1.3,
  },
  bike: {
    name: 'Bici de nieve', kind: 'snow', two: false, wheels: true, turn: 2.2, aC: 14, giro: 11.8, k: 12, slide: 5.6, resp: 11, mu: [0.028, 0.072, 0.02, 0.07], drag: 0.0056, tuck: 0.0042,
    push: 5.2, pushV: 11.5, climb: 0.5, brake: 7.5, pop: [2.6, 5.4], absorb: 17, amort: 10, balan: 0.0045, spin: 6.4, flip: 5.2, grabs: ['Sin manos', 'Superman', 'Sin pies', 'Todo suelto'], canto: 10.5, vuelco: 15, pierna: 0.24, sitio: 0, deriva: 1.25,
  },
  moto: {
    name: 'Moto de nieve', kind: 'snow', two: false, engine: true, turn: 1.8, aC: 14.5, giro: 12.5, k: 9, slide: 6.2, resp: 8, mu: [0.075, 0.09, 0.05, 0.3], drag: 0.0046, tuck: 0.0046,
    push: 11.5, pushV: 39, climb: 1.2, brake: 9, pop: [1.4, 3.2], absorb: 15, amort: 9, balan: 0.0085, spin: 3.2, flip: 4.2, grabs: ['Sin manos', 'Superman', 'Sin pies', 'Todo suelto'], canto: 8.5, vuelco: 11, pierna: 0.26, sitio: 0, deriva: 1.4,
  },
  foot: { name: 'A pie', kind: 'foot', walk: 1.9, run: 5, jump: 3.8, spin: 6, flip: 6, drag: 0.004, tuck: 0.004, pop: [4.4, 4.4], absorb: 12, grabs: ['Estrella', 'Estrella', 'Estrella', 'Estrella'] },
  wing: {
    name: 'Traje aéreo', kind: 'fly', kL: 0.00524, kD0: 0.00098, kDi: 0.00086, clMin: 0.2, clMax: 1.95, roll: 1.12, rollR: 3.4, vs: 19, turnK: 1.7, gmax: 34, clR: 4.2, trim: -0.33, damp: 1.5, drag: 0.004, spin: 0, flip: 0,
  },
  rocket: {
    name: 'Traje cohete', kind: 'fly', kL: 0.0050, kD0: 0.0014, kDi: 0.0008, clMin: 0.2, clMax: 2.0, roll: 1.18, rollR: 4.0, vs: 15, turnK: 1.5, gmax: 36, clR: 5, trim: -0.09, pull: 24, thrust: 7, boost: 25, drag: 0.004, spin: 0, flip: 0,
  },
  para: {
    name: 'Parapente', kind: 'fly', canopy: 1, kL: 0.0574, kD0: 0.0040, kDi: 0.0021, clMin: 0.5, clMax: 1.5, roll: 0.78, rollR: 2.1, vs: 5.5, turnK: 0.4, gmax: 22, clR: 2.2, trim: -0.11, damp: 2.4, drag: 0.004, spin: 0, flip: 0,
  },
  speed: {
    name: 'Speed riding', kind: 'fly', canopy: 0.55, ski: true, kL: 0.029, kD0: 0.0040, kDi: 0.0036, clMin: 0.16, clMax: 1.6, roll: 0.95, rollR: 3.0, vs: 7.5, turnK: 0.55, gmax: 26, clR: 3.4, trim: -0.27, damp: 1.6,
    two: false, turn: 2, aC: 15, giro: 12, k: 12, slide: 6, resp: 10, mu: [0.034, 0.06, 0.012, 0.42], drag: 0.0075, tuck: 0.0055, push: 5.5, pushV: 9, climb: 0.3, brake: 0, pop: [3.5, 6.5], absorb: 10, spin: 0, flip: 0, canto: 10.5, vuelco: 15, pierna: 0.3, sitio: 0.5, deriva: 1,
  },
};
for (const id in SPORTS) SPORTS[id].id = id;
export const WHEEL = ['ski', 'board', 'sled', 'bike', 'moto', 'wing', 'rocket', 'para', 'speed', 'foot'];
