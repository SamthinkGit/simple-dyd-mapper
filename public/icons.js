// Catálogo de iconos (SVG 24×24, trazo) para fichas y marcadores.

// Clases de personaje para los jugadores.
export const HEROES = [
  ['guerrero', 'Guerrero', '<path d="M19 3l2 2-11 11-3-3z"/><path d="M5 14l5 5M7.5 16.5L3.5 20.5"/>'],
  ['mago', 'Mago', '<path d="M5 21L15.5 8.5"/><path d="M17.5 2.5l1 2.3 2.4.4-1.8 1.6.5 2.4-2.1-1.2-2.1 1.2.5-2.4-1.8-1.6 2.4-.4z"/>'],
  ['picaro', 'Pícaro', '<path d="M3 10c3-2 15-2 18 0-1 4-4 6-6 6l-3-2-3 2c-2 0-5-2-6-6z"/><circle cx="8.5" cy="11" r="1.2"/><circle cx="15.5" cy="11" r="1.2"/>'],
  ['clerigo', 'Clérigo', '<circle cx="12" cy="12" r="3.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.5 2.5M16.5 16.5L19 19M19 5l-2.5 2.5M7.5 16.5L5 19"/>'],
  ['explorador', 'Explorador', '<path d="M6 3c8 2 12 7 12 9s-4 7-12 9"/><path d="M6 3v18"/><path d="M3 12h15M15 9l3 3-3 3"/>'],
  ['bardo', 'Bardo', '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'],
  ['paladin', 'Paladín', '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M12 8v8M9 11h6"/>'],
  ['druida', 'Druida', '<path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15z"/><path d="M5 19l9-9"/>'],
  ['barbaro', 'Bárbaro', '<path d="M13.5 7.5c-1-3 1-5.5 4-5.5 0 2 1.5 3.5 4 3.5 0 3-2.5 5-5.5 4"/><path d="M3.5 20.5L15 9"/>'],
  ['brujo', 'Brujo', '<path d="M12 21c-4 0-6-3-6-6 0-4 4-6 4-11 3 2 5 5 5 8 1-1 2-2 2-4 2 2 3 4 3 7 0 3-3 6-8 6z"/>'],
  ['monje', 'Monje', '<circle cx="12" cy="12" r="9"/><path d="M12 3a4.5 4.5 0 0 1 0 9 4.5 4.5 0 0 0 0 9"/><circle cx="12" cy="7.5" r=".9"/><circle cx="12" cy="16.5" r=".9"/>'],
  ['hechicero', 'Hechicero', '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>']
];

// Criaturas para los enemigos.
export const CREATURES = [
  ['humanoide', 'Humanoide', '<circle cx="12" cy="7" r="3.5"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7"/>'],
  ['goblin', 'Goblin', '<path d="M2 8l5 2c1-3 3-4 5-4s4 1 5 4l5-2-4 6c0 4-3 7-6 7s-6-3-6-7z"/><circle cx="9.5" cy="13" r="1"/><circle cx="14.5" cy="13" r="1"/>'],
  ['orco', 'Orco', '<path d="M5 9c0-4 3-6 7-6s7 2 7 6v4c0 5-3 8-7 8s-7-3-7-8z"/><path d="M8.5 17l1-3.5M15.5 17l-1-3.5"/><path d="M8.5 10h2M13.5 10h2"/>'],
  ['esqueleto', 'Esqueleto', '<path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3h9v-3c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/><path d="M10.5 20v-2.5M13.5 20v-2.5"/>'],
  ['espectro', 'Espectro', '<path d="M5 21V11a7 7 0 0 1 14 0v10l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2z"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/>'],
  ['bestia', 'Bestia', '<path d="M5 20c2-6 2-11 0-16M10.5 21c2-6 2-12 0-18M16 20c2-5 2-10 0-15"/>'],
  ['arana', 'Araña', '<ellipse cx="12" cy="14" rx="3" ry="4"/><circle cx="12" cy="8" r="2"/><path d="M9 12L4 9M9 14H3M9 16l-5 3M15 12l5-3M15 14h6M15 16l5 3"/>'],
  ['limo', 'Limo', '<path d="M4 18c0-6 3-11 8-11s8 5 8 11c0 1.5-1 2-2 2H6c-1 0-2-.5-2-2z"/><circle cx="9.5" cy="14" r="1"/><circle cx="14.5" cy="14" r="1"/>'],
  ['cultista', 'Cultista', '<path d="M12 3c-4 0-7 4-7 9v9h14v-9c0-5-3-9-7-9z"/><path d="M8.5 12c1-3.5 6-3.5 7 0"/><path d="M9.5 15.5c1 1 4 1 5 0"/>'],
  ['demonio', 'Demonio', '<path d="M4 3c0 4 2 6 4 7M20 3c0 4-2 6-4 7"/><circle cx="12" cy="14" r="6"/><path d="M9.5 13.5l1.5 1M14.5 13.5l-1.5 1M10 17.5h4"/>'],
  ['dragon', 'Dragón', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><path d="M12 6c-1.5 2-1.5 10 0 12 1.5-2 1.5-10 0-12z"/>'],
  ['jefe', 'Jefe', '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'],
  ['trampa', 'Trampa', '<path d="M3 19h18M5 19l2-7 2 7M10 19l2-9 2 9M15 19l2-7 2 7"/>']
];

export const ICONS = Object.fromEntries([...HEROES, ...CREATURES].map(([id, , p]) => [id, p]));

// Tamaños de criatura de DyD, en casillas de lado.
export const SIZES = [
  [0.5, 'Diminuto'], [1, 'Mediano'], [2, 'Grande'], [3, 'Enorme'], [4, 'Gargantuesco']
];

// Marcadores rápidos al estilo de los pings de un MOBA.
export const MARKERS = [
  { id: 'peligro',  label: 'Peligro',  color: '#ffb547', icon: '<path d="M12 3L2 20h20z"/><path d="M12 9.5v4.5M12 17v.01"/>' },
  { id: 'objetivo', label: 'Objetivo', color: '#ff5d5d', icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>' },
  { id: 'voy',      label: 'Voy',      color: '#5fd4ff', icon: '<path d="M5 5l7 7-7 7M12 5l7 7-7 7"/>' },
  { id: 'ayuda',    label: 'Ayuda',    color: '#4ade80', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M7 12h10"/>' },
  { id: 'duda',     label: 'Duda',     color: '#c084fc', icon: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7V14M12 17v.01"/>' },
  { id: 'vigilar',  label: 'Vigilar',  color: '#93c5fd', icon: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' },
  { id: 'retirada', label: 'Retirada', color: '#fb923c', icon: '<path d="M19 12H5M11 6l-6 6 6 6"/>' }
];
export const MARKER = Object.fromEntries(MARKERS.map(m => [m.id, m]));

export const svg = (paths, cls = 'ti') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${paths}</svg>`;
