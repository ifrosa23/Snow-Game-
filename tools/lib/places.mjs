// Lugares del mapa que se tallan en el terreno.
export const GORGE = {
  name: 'Garganta del Eco', depth: 135,
  pts: [[2150, -1000], [2040, -560], [2120, -120], [2170, 260], [1960, 640], [1900, 980], [2090, 1290], [1930, 1660], [1950, 2150]],
};
export const CLIFFS = [
  // side: 1 = el vacío queda a la derecha del sentido de los puntos (visto en planta con z al sur)
  { name: 'Muro de la Bruja', pts: [[-2380, -120], [-2620, 220], [-2790, 640], [-2720, 1060], [-2430, 1400]], side: 1, depth: 330, run: 46, reach: 640 },
  { name: 'Cara Norte', pts: [[-700, -1990], [-420, -1840], [-150, -1770], [80, -1790], [330, -1960], [650, -2130], [950, -2080]], side: -1, depth: 430, run: 80, reach: 780 },
  { name: 'Balcón del Quebrantahuesos', pts: [[1660, -1400], [1790, -1050], [1790, -640], [1660, -200]], side: -1, depth: 210, run: 40, reach: 420 },
];
export const SITES = [
  // snap: busca el punto más alto alrededor antes de allanar
  { id: 'pueblo', x: -150, z: 2120, r: 235, slope: 0.05, soft: 1.8 },
  { id: 'media', x: 300, z: 330, r: 105, slope: 0.07, soft: 2.1 },
  { id: 'alta', x: 120, z: -1010, r: 34, slope: 0.08, soft: 2.6 },
  { id: 'cima', x: 70, z: -1740, r: 13, slope: 0.05, soft: 3, snap: 150 },
  { id: 'aguja', x: -2150, z: -1730, r: 11, slope: 0.05, soft: 3, snap: 150 },
  { id: 'queb', x: 1575, z: -1480, r: 12, slope: 0.05, soft: 3, snap: 150 },
  { id: 'hermanas', x: 2700, z: -1790, r: 12, slope: 0.05, soft: 3, snap: 150 },
  { id: 'lobo', x: -2640, z: 690, r: 22, slope: 0.08, soft: 2.4 },
  { id: 'umbria', x: -900, z: 3600, r: 18, slope: 0.05, soft: 3, snap: 110 },
];
