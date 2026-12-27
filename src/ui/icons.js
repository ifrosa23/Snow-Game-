// Pictogramas de la estación, dibujados a mano en una rejilla de 24 × 24.
const I = {
  // Deportes
  ski: '<path d="M4.2 3.2c-.9-.7-1.9 0-1.4 1l8.7 16.900M9.500 2.300c-.9-.7-1.900 0-1.400 1l8.700 16.900"/><path d="M20.500 3.500 14.800 14M18.600 2.600l3.200 1.700"/>',
  board: '<g transform="rotate(38 12 12)"><rect x="8.300" y="1.300" width="7.400" height="21.400" rx="3.700"/><path d="M8.700 8.200h6.600M8.700 15.800h6.600"/></g>',
  sled: '<path d="M2 18.500h16c2.500 0 4-1.700 4-4"/><path d="M3.500 11.500h15"/><path d="M6.500 11.500v7M15.500 11.500v7"/><path d="M18.500 11.500c.2-2 1.200-3.200 3-3.500"/>',
  bike: '<circle cx="5.400" cy="16.200" r="3.900"/><circle cx="18.600" cy="16.200" r="3.900"/><path d="m5.400 16.200 3.900-7.400h6.200l3.100 7.400M9.300 8.800l3.200 7.400H5.400M12.500 16.200l3-7.400M15.500 8.800l-.9-3h3M7.700 6.500h3.200"/>',
  moto: '<path d="M2.800 9.500h5.700l2 2h4.700l1.700-4.700"/><path d="M2.800 9.500 5 14.200h10.200l2.600 5"/><path d="M4.200 20.500h7.600a2.200 2.200 0 0 0 0-4.400H4.200a2.200 2.200 0 0 0 0 4.400zM14.500 20.700h5.300c1.300 0 2.200-.8 2.200-2.100"/>',
  wing: '<circle cx="12" cy="4" r="1.700" fill="currentColor"/><path d="M12 7.200 2.500 13.500l6.700-.3-1.900 8.300 4.700-4.300 4.700 4.300-1.900-8.300 6.700.3z" fill="currentColor"/>',
  rocket: '<path d="M12 1.800c3 2.300 4.300 5.400 4.300 8.900L15 15.200H9l-1.300-4.500c0-3.500 1.300-6.600 4.300-8.900z"/><circle cx="12" cy="8.500" r="1.600"/><path d="m7.900 11.500-3.600 3.300v3.400L8.700 16M16.100 11.500l3.600 3.300v3.400L15.300 16M12 18v4M9.300 17.800l-.8 2.700M14.700 17.800l.8 2.700"/>',
  para: '<path d="M1.800 9.300C3.200 4.700 7.300 2.500 12 2.500s8.800 2.200 10.200 6.800C19 7.800 15.700 7 12 7S5 7.800 1.800 9.300z" fill="currentColor" fill-opacity=".28"/><path d="m2.500 9.200 9 8.900M21.500 9.200l-9 8.900M8 7.500l3.700 10.300M16 7.500l-3.700 10.300"/><circle cx="12" cy="20" r="1.900" fill="currentColor"/>',
  speed: '<path d="M4 7.200C5.500 3.900 8.600 2.500 12 2.500s6.500 1.400 8 4.700c-5-1.900-11-1.900-16 0z" fill="currentColor" fill-opacity=".28"/><path d="m5 7 6.300 7.300M19 7l-6.300 7.300"/><circle cx="12" cy="15.300" r="1.500" fill="currentColor"/><path d="M2.500 21.800 20 18.300c1.200-.2 1.800-.9 1.900-1.900"/>',
  foot: '<path d="M7.500 2.500h6.800v9.300l4.900 2.500c1.400.7 2 1.800 2 3.500H5c0-3.700 2.500-5 2.500-8.300z"/><path d="M5 21.300h16.200M7.500 6.300h3M7.500 9.600h2.700"/>',
  // Interfaz
  star: '<path d="m12 2.300 3 6.200 6.800.9-5 4.700 1.300 6.800L12 17.600l-6.100 3.300 1.300-6.800-5-4.700 6.800-.9z" fill="currentColor" stroke-linejoin="round"/>',
  lock: '<rect x="4.500" y="10.500" width="15" height="10.500" rx="1.800" fill="currentColor"/><path d="M7.800 10.500V7.300a4.200 4.200 0 0 1 8.400 0v3.200"/>',
  map: '<path d="m2 19.500 7-13 4.300 7.800 2.700-4.600 6 9.800z"/><path d="m6.700 10.800 2.300 1.700 2.200-1.500"/>',
  pause: '<path d="M8 4.500v15M16 4.500v15" stroke-width="3.200"/>',
  play: '<path d="M6.500 3.800 20 12 6.500 20.200z" fill="currentColor"/>',
  camera: '<path d="M2.500 7.500h4.700l1.800-3h6l1.800 3h4.700v12.500h-19z"/><circle cx="12" cy="13.300" r="3.700"/>',
  rewind: '<path d="M11.500 5.500 3 12l8.500 6.500zM21 5.500 12.500 12l8.500 6.500z" fill="currentColor"/>',
  restart: '<path d="M4.500 12a7.700 7.700 0 1 0 2.500-5.600"/><path d="M7.500 2v4.800h4.800"/>',
  back: '<path d="M14.500 4.500 7 12l7.500 7.500"/>',
  close: '<path d="m5.500 5.500 13 13M18.500 5.500l-13 13"/>',
  gear: '<circle cx="12" cy="12" r="3.300"/><path d="M12 2.200v3.200M12 18.600v3.200M2.200 12h3.200M18.600 12h3.200M5.100 5.100l2.200 2.200M16.700 16.700l2.200 2.200M18.900 5.100l-2.200 2.200M7.300 16.700l-2.200 2.200"/>',
  jacket: '<path d="M8.500 3 4 5.200 1.800 13l3.400 1 1.300-3.500V21h11V10.500l1.300 3.500 3.400-1L20 5.200 15.500 3c-.7 1.500-1.900 2.200-3.500 2.200S9.200 4.500 8.500 3zM12 5.200V21"/>',
  bell: '<path d="M8.500 6.500h7l2.700 11.200H5.800z" fill="currentColor"/><path d="M9.300 6.500a2.700 2.700 0 0 1 5.400 0"/><path d="M12 18v3"/>',
  lift: '<path d="M2 5.500 22 2.500"/><path d="M12 4v4.200"/><path d="M5 8.200h14v9.300a2.500 2.500 0 0 1-2.500 2.500h-9A2.500 2.500 0 0 1 5 17.500zM5 13.500h14M12 8.200v5.300"/>',
  flag: '<path d="M5 22V2.500"/><path d="M5 3.500h14l-3.500 5 3.500 5H5z" fill="currentColor"/>',
  balloon: '<path d="M12 2c4.300 0 7.200 3 7.200 6.800 0 3.700-3.500 6-4.900 8.200H9.700C8.300 14.800 4.800 12.500 4.800 8.800 4.800 5 7.700 2 12 2z" fill="currentColor" fill-opacity=".28"/><path d="M12 2c-2.200 1.800-3 4-3 6.800s.8 5.500 1.700 8.200M12 2c2.200 1.800 3 4 3 6.800s-.8 5.500-1.700 8.200"/><path d="M9.700 19h4.600v3H9.700z"/>',
  cup: '<path d="M7 3h10v6.500a5 5 0 0 1-10 0z" fill="currentColor"/><path d="M7 4.800H3.500c0 3.500 1.200 5.400 3.700 5.700M17 4.800h3.500c0 3.500-1.200 5.400-3.700 5.700M12 14.500v4M7.500 21.500h9"/>',
  keys: '<rect x="2" y="6" width="20" height="12.500" rx="1.800"/><path d="M5.500 10h.1M9 10h.1M12.500 10h.1M16 10h.1M19 10h.1M7.500 14.700h9" stroke-width="2.300"/>',
  exit: '<path d="M13 3.500H4.500v17H13M9.500 12h12M17.500 7.500 22 12l-4.500 4.500"/>',
  next: '<path d="m9.500 4.500 7.500 7.500-7.500 7.500"/>',
  up: '<path d="m12 4 7 9h-4.300v7H9.300v-7H5z" fill="currentColor"/>',
  salto: '<path d="M12 13.500V3M7 7.800l5-5 5 5"/><path d="M2.500 20.800c4.300 0 6-4 9.500-4s5.200 4 9.500 4"/>',
  bolt: '<path d="M13.500 2 4.500 13.500h6L9.500 22l9-11.500h-6z" fill="currentColor"/>',
  check: '<path d="m4 12.800 5.300 5.300L20.500 6.500" stroke-width="3"/>',
  clock: '<circle cx="12" cy="12" r="9.300"/><path d="M12 6.500V12l3.800 2.500"/>',
  eye: '<path d="M1.800 12C4.300 7.500 7.800 5.200 12 5.200s7.700 2.300 10.200 6.800c-2.500 4.500-6 6.800-10.200 6.800S4.300 16.500 1.800 12z"/><circle cx="12" cy="12" r="3"/>',
};
/** Devuelve el SVG como texto. Los pictogramas son decorativos: el nombre va siempre en el botón. */
export const icon = (id, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[id] || ''}</svg>`;
/** Disco de pista con pictograma dentro. */
export const disc = (dif, id, cls = '') => `<span class="disc ${dif} ${cls}">${icon(id)}</span>`;
export const stars = (arr = [], cls = '') => `<span class="stars ${cls}" role="img" aria-label="${arr.filter(Boolean).length} de 3 estrellas">${[0, 1, 2].map((i) => `<i class="${arr[i] ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;
