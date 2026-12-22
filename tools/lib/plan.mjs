// Plano de la estación: pistas, rutas de eventos, remontes, snowpark y puntos con nombre.
export const LAKE = { x: 770, z: 2300, rx: 250, rz: 135, a: 0.12, y: 1046 };

export const PARK = { from: [505, -455], to: [318, 150], width: 116, grade: 0.25 };

// dif: verde | azul | roja | negra
export const PISTES = [
  { id: 'directa', name: 'La Directa', dif: 'roja', w: 46, pts: [[120, -985], [40, -330], [235, 300]], grade: 0.4, sigma: 60 },
  { id: 'ibice', name: 'Paseo del Íbice', dif: 'azul', w: 36, pts: [[135, -990], [820, -560], [640, 60], [345, 320]], grade: 0.26, sigma: 55 },
  { id: 'bosque', name: 'Bosque del Urogallo', dif: 'azul', w: 34, pts: [[250, 400], [-330, 1010], [-160, 1950]], grade: 0.27, sigma: 60 },
  { id: 'tobogan', name: 'El Tobogán', dif: 'roja', w: 42, pts: [[320, 410], [170, 1200], [-30, 1960]], grade: 0.42, sigma: 60 },
  { id: 'loma', name: 'Loma Blanca', dif: 'verde', w: 34, pts: [[-545, 395], [-150, 560], [235, 380]], grade: 0.2, sigma: 50 },
  { id: 'umbria', name: 'La Umbría', dif: 'negra', w: 36, pts: ['umbria', [-520, 3050], [-190, 2330]], grade: 0.42, sigma: 60 },
];

// Rutas fuera de pista para carreras (sin pisar).
export const ROUTES = [
  { id: 'corredor', name: 'Pala del Alud', w: 44, pts: ['cima', [-70, -1330], [120, -1000]], grade: 0.62, max: 1.0, sigma: 42 },
  { id: 'circo', pts: ['aguja', [-1560, -900], [-1380, -330], [-1390, 330], [-1610, 900], [-1530, 1500], [-1250, 2230]], grade: 0.36, sigma: 60 },
  { id: 'collado', pts: [[-420, -640], [-900, -250], [-1330, 250], [-1000, 1230], [-420, 2080]], grade: 0.34, sigma: 55 },
  { id: 'roya', pts: ['queb', [1100, -900], [700, -350], [820, 420], [640, 1230], [250, 2040]], grade: 0.36, sigma: 60 },
  { id: 'lobo', pts: [[-2610, 700], [-2180, 1010], [-1760, 1500], [-1250, 2150]], grade: 0.36, sigma: 50 },
  { id: 'sendero', pts: ['umbria', [-1290, 3080], [-900, 2720], [-480, 2440], [-200, 2270]], grade: 0.3, sigma: 42 },
  { id: 'alud', pts: [[-1330, -1960], [-1290, -1300], [-1200, -700], [-1420, -150], [-1370, 420], [-1640, 980], [-1500, 1600]], grade: 0.4, sigma: 60 },
  { id: 'hermanas', pts: ['hermanas', [2420, -1180], [2120, -700]], grade: 0.45, sigma: 50 },
];

// Las estaciones quedan fuera de las pistas; el generador allana una explanada bajo cada una.
export const LIFTS = [
  { id: 'tk1', name: 'Telesilla del Bosque', from: [59, 1997], to: [148, 332], kind: 'silla' },
  { id: 'tk2', name: 'Telesilla de la Reina', from: [265, 358], to: [270, -921], kind: 'silla' },
  { id: 'tk3', name: 'Telesilla Loma Blanca', from: [196, 326], to: [-538, 357], kind: 'silla' },
  { id: 'cab', name: 'Teleférico del Alud', from: [130, -1029], to: [-1, -1758], kind: 'cabina' },
  { id: 'cab2', name: 'Teleférico de Umbría', from: [-266, 2275], to: [-939, 3602], kind: 'cabina' },
];

export const PLACES = [
  { id: 'cima', name: 'Pico del Alud', site: 'cima', r: 230 },
  { id: 'aguja', name: 'Aguja Negra', site: 'aguja', r: 260 },
  { id: 'queb', name: 'Pico Quebrantahuesos', site: 'queb', r: 260 },
  { id: 'hermanas', name: 'Las Hermanas', site: 'hermanas', r: 300 },
  { id: 'alta', name: 'Estación Alta', x: 120, z: -1010, r: 170 },
  { id: 'reina', name: 'Glaciar de la Reina', x: 480, z: -760, r: 420 },
  { id: 'park', name: 'Snowpark Cota 2000', x: 380, z: -90, r: 260 },
  { id: 'media', name: 'Estación Cota 1900', x: 300, z: 330, r: 190 },
  { id: 'loma', name: 'Loma Blanca', x: -560, z: 380, r: 240 },
  { id: 'collado', name: 'Collado del Viento', x: -400, z: -640, r: 260 },
  { id: 'circo', name: 'Circo de los Íbices', x: -1350, z: -300, r: 650 },
  { id: 'lobo', name: 'Peña del Lobo', x: -2640, z: 690, r: 220 },
  { id: 'bruja', name: 'Muro de la Bruja', x: -3000, z: 640, r: 320 },
  { id: 'garganta', name: 'Garganta del Eco', x: 2060, z: 500, r: 330 },
  { id: 'roya', name: 'Peña Roya', x: 1300, z: 540, r: 280 },
  { id: 'urogallo', name: 'Bosque del Urogallo', x: -330, z: 1250, r: 520 },
  { id: 'pueblo', name: 'Valdenieve', x: -150, z: 2120, r: 330 },
  { id: 'lago', name: 'Ibón Helado', x: 770, z: 2300, r: 300 },
  { id: 'umbria', name: 'Pico Umbría', site: 'umbria', r: 300 },
  { id: 'norte', name: 'Cara Norte', x: 150, z: -2350, r: 520 },
];
