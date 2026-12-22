// Quién es quién: diez personas inventadas a partir de los moldes de MakeHuman (CC0). Nadie real.
// raza y edad se mezclan; `m` son retoques de rasgos; `x` es el gesto en reposo.
const lr = (g, n, a, b = a) => [[`${g}/l-${n}`, a], [`${g}/r-${n}`, b]];
export const GENTE = [
  { id: 'nil', x: { 'eyebrows-left-inner-up': 0.3, 'eyebrows-right-inner-up': 0.25 }, peinado: 'short02', sexo: 1, raza: { caucasian: 1 }, edad: { young: 0.86, old: 0.14 }, musculo: 0.62, peso: 0.46, piel: [['skin_young_caucasian_male2', 0.6], ['skin_middleage_caucasian_male', 0.4]], tono: [0.9, 0.87, 0.83], cejas: 'eyebrow008', pelo: 0x2b1c13, ojos: 0x4a2f1a, barba: 0.62, pecas: 0,
    m: [['nose/nose-hump-incr', 0.35], ['nose/nose-scale-vert-incr', 0.2], ['nose/nose-point-width-decr', 0.2], ['chin/chin-width-incr', 0.25], ['chin/chin-prominent-incr', 0.25], ['head/head-rectangular', 0.3], ...lr('cheek', 'cheek-bones-incr', 0.35, 0.3), ...lr('eyes', 'eye-height2-decr', 0.25, 0.2), ['mouth/mouth-scale-horiz-incr', 0.3], ['mouth/mouth-upperlip-volume-decr', 0.2]] },
  { id: 'aina', peinado: 'long01', sexo: 0, raza: { caucasian: 1 }, edad: { young: 0.97, old: 0.03 }, musculo: 0.5, peso: 0.45, piel: [['skin_young_caucasian_female', 0.55], ['skin_young_caucasian_female2', 0.45]], tono: [0.95, 0.92, 0.89], cejas: 'eyebrow010', pelo: 0x6b4226, ojos: 0x4c5c3a, barba: 0, pecas: 0.8,
    m: [['nose/nose-scale-horiz-decr', 0.2], ['nose/nose-point-up', 0.3], ['head/head-oval', 0.35], ...lr('cheek', 'cheek-bones-incr', 0.3, 0.35), ['mouth/mouth-scale-horiz-incr', 0.35], ['mouth/mouth-lowerlip-volume-incr', 0.2], ['chin/chin-width-decr', 0.15]] },
  { id: 'koffi', x: { 'eyebrows-left-inner-up': 0.35, 'eyebrows-right-inner-up': 0.3 }, peinado: '', sexo: 1, raza: { african: 1 }, edad: { young: 0.9, old: 0.1 }, musculo: 0.6, peso: 0.48, piel: [['skin_young_african_male', 1]], tono: [1.22, 1.24, 1.26], cejas: 'eyebrow012', pelo: 0x0f0c0b, ojos: 0x2a1810, barba: 0.5, pecas: 0,
    m: [['nose/nose-scale-horiz-decr', 0.2], ['chin/chin-width-incr', 0.2], ['head/head-rectangular', 0.2], ...lr('cheek', 'cheek-bones-incr', 0.3), ['mouth/mouth-scale-horiz-incr', 0.2]] },
  { id: 'hana', x: { 'eyebrows-left-up': 0.1, 'eyebrows-right-up': 0.08, 'eyebrows-left-inner-up': 0.62, 'eyebrows-right-inner-up': 0.6 }, peinado: 'ponytail01', sexo: 0, raza: { asian: 1 }, edad: { young: 1 }, musculo: 0.48, peso: 0.44, piel: [['skin_young_asian_female', 1]], tono: [0.96, 0.94, 0.91], cejas: 'eyebrow005', pelo: 0x14100e, ojos: 0x2e1c12, barba: 0, pecas: 0.1,
    m: [['head/head-round', 0.25], ['nose/nose-scale-horiz-decr', 0.15], ['mouth/mouth-lowerlip-volume-incr', 0.2], ['chin/chin-width-decr', 0.2], ...lr('cheek', 'cheek-volume-incr', 0.2, 0.25)] },
  { id: 'bastian', x: { 'eyebrows-left-inner-up': 0.35, 'eyebrows-right-inner-up': 0.3, 'mouth-corner-puller': 0.3 }, peinado: 'short04', sexo: 1, raza: { caucasian: 1 }, edad: { young: 0.42, old: 0.58 }, musculo: 0.55, peso: 0.55, piel: [['skin_middleage_caucasian_male', 0.55], ['skin_old_caucasian_male', 0.45]], tono: [0.86, 0.81, 0.77], cejas: 'eyebrow009', pelo: 0x8d8780, ojos: 0x4d6272, barba: 1.0, pecas: 0.15,
    m: [['nose/nose-volume-incr', 0.35], ['nose/nose-hump-incr', 0.3], ['chin/chin-width-incr', 0.3], ['head/head-square', 0.25], ...lr('cheek', 'cheek-bones-incr', 0.4), ...lr('eyes', 'eye-bag-incr', 0.3), ['mouth/mouth-laugh-lines-in', 0.5]] },
  { id: 'amara', x: { 'eyebrows-left-inner-up': 0.4, 'eyebrows-right-inner-up': 0.42 }, peinado: 'afro01', sexo: 0, raza: { african: 0.85, caucasian: 0.15 }, edad: { young: 0.95, old: 0.05 }, musculo: 0.5, peso: 0.47, piel: [['skin_young_african_female', 1]], tono: [1.22, 1.26, 1.26], cejas: 'eyebrow011', pelo: 0x120d0b, ojos: 0x2c1a11, barba: 0, pecas: 0,
    m: [['head/head-oval', 0.3], ['nose/nose-scale-horiz-decr', 0.3], ...lr('cheek', 'cheek-bones-incr', 0.4, 0.35), ['chin/chin-width-decr', 0.2]] },
  { id: 'ren', x: { 'eyebrows-left-up': 0.1, 'eyebrows-right-up': 0.06, 'eyebrows-left-inner-up': 0.55, 'eyebrows-right-inner-up': 0.6 }, peinado: 'short01', sexo: 1, raza: { asian: 1 }, edad: { young: 1 }, musculo: 0.52, peso: 0.45, piel: [['skin_young_asian_male', 1]], tono: [0.93, 0.9, 0.86], cejas: 'eyebrow004', pelo: 0x120f0e, ojos: 0x2b1a12, barba: 0.22, pecas: 0,
    m: [['head/head-oval', 0.2], ['nose/nose-hump-incr', 0.2], ...lr('cheek', 'cheek-bones-incr', 0.35), ['chin/chin-prominent-incr', 0.2], ['mouth/mouth-scale-horiz-incr', 0.15]] },
  { id: 'greta', peinado: 'bob02', sexo: 0, raza: { caucasian: 1 }, edad: { young: 0.66, old: 0.34 }, musculo: 0.55, peso: 0.5, piel: [['skin_middleage_caucasian_female', 0.6], ['skin_young_caucasian_female2', 0.4]], tono: [0.96, 0.92, 0.89], cejas: 'eyebrow001', pelo: 0xa38a62, ojos: 0x566f86, barba: 0, pecas: 0.45,
    m: [['nose/nose-scale-vert-incr', 0.2], ['head/head-square', 0.15], ...lr('cheek', 'cheek-bones-incr', 0.4), ['mouth/mouth-laugh-lines-in', 0.3], ['chin/chin-prominent-incr', 0.15], ['mouth/mouth-upperlip-volume-decr', 0.2]] },
  { id: 'leo', x: { 'eyebrows-left-inner-up': 0.4, 'eyebrows-right-inner-up': 0.45, 'mouth-corner-puller': 0.3 }, peinado: 'short03', nino: true, sexo: 1, raza: { caucasian: 0.7, asian: 0.3 }, edad: { child: 0.86, young: 0.14 }, musculo: 0.5, peso: 0.5, piel: [['skin_young_caucasian_male', 1]], tono: [0.95, 0.92, 0.89], cejas: 'eyebrow007', pelo: 0x5a3a22, ojos: 0x4a3220, barba: 0, pecas: 0.6, m: [...lr('cheek', 'cheek-volume-incr', 0.3)] },
  { id: 'mia', x: { 'eyebrows-left-inner-up': 0.35, 'eyebrows-right-inner-up': 0.3, 'mouth-corner-puller': 0.32 }, peinado: 'braid01', nino: true, sexo: 0, raza: { caucasian: 0.75, african: 0.25 }, edad: { child: 0.88, young: 0.12 }, musculo: 0.5, peso: 0.5, piel: [['skin_young_caucasian_female', 0.7], ['skin_young_african_female', 0.3]], tono: [1.0, 0.98, 0.95], cejas: 'eyebrow010', pelo: 0x2a1a12, ojos: 0x3a2416, barba: 0, pecas: 0.2, m: [...lr('cheek', 'cheek-volume-incr', 0.25)] },
];
const cara = (g) => Object.entries(g.raza).sort((a, b) => b[1] - a[1])[0][0];
/** Lista de moldes con su peso. */
export function receta(g) {
  const L = [], S = [['male', g.sexo], ['female', 1 - g.sexo]], E = Object.entries(g.edad), R = Object.entries(g.raza), par = (v, a, b, c) => (v >= 0.5 ? [[b, 1 - (v - 0.5) * 2], [c, (v - 0.5) * 2]] : [[a, 1 - v * 2], [b, v * 2]]);
  for (const [s, ws] of S) for (const [e, we] of E) {
    for (const [r, wr] of R) L.push([`macrodetails/${r}-${s}-${e}`, ws * we * wr]);
    for (const [mu, wm] of par(g.musculo, 'minmuscle', 'averagemuscle', 'maxmuscle')) for (const [pe, wp] of par(g.peso, 'minweight', 'averageweight', 'maxweight')) L.push([`macrodetails/universal-${s}-${e}-${mu}-${pe}`, ws * we * wm * wp]);
  }
  L.push(...g.m); if (g.id) { const u = 'expression/units/' + cara(g) + '/', x = g.x || {}; for (const [n, w] of Object.entries({ 'mouth-corner-puller': 0.22, 'eyebrows-left-up': 0.3, 'eyebrows-right-up': 0.26, 'eyebrows-left-inner-up': 0.12, 'eyebrows-right-inner-up': 0.14, 'eye-left-slit': 0.12, 'eye-right-slit': 0.1, ...x })) L.push([u + n, w]); }
  return L.filter((q) => q[1] > 0.001);
}
/** Gestos que se mueven en el juego: parpadeo, sonrisa, boca abierta (esfuerzo, grito) y ceño apretado. */
export const GESTOS = [
  (r) => [[`${r}/eye-left-closure`, 1], [`${r}/eye-right-closure`, 1]],
  (r) => [[`${r}/mouth-corner-puller`, 1], [`${r}/eye-left-slit`, 0.35], [`${r}/eye-right-slit`, 0.35], [`${r}/nose-left-elevation`, 0.12], [`${r}/nose-right-elevation`, 0.12]],
  (r) => [[`${r}/mouth-open`, 1], [`${r}/eyebrows-left-up`, 0.35], [`${r}/eyebrows-right-up`, 0.35]],
  (r) => [[`${r}/eyebrows-left-down`, 1], [`${r}/eyebrows-right-down`, 1], [`${r}/eye-left-slit`, 0.7], [`${r}/eye-right-slit`, 0.7], [`${r}/mouth-retraction`, 0.3]],
].map((f) => (g) => f('expression/units/' + cara(g)));
