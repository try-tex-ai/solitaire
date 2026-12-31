// The themes the game can wear. To add one, make assets/themes/<id>/theme.css and
// cards.js, then add one short entry here. Classic is built in and has no folder.
export const DEFAULT_THEME = 'classic';

export const THEMES = [
  {
    id: 'classic',
    name: 'Classic',
    swatch: { table: '#17643f', card: '#fffdf6', ink: '#b3261e', back: '#1f3b63' },
  },
  {
    id: 'neon',
    name: 'Neon Nights',
    swatch: { table: '#120a30', card: '#0b0824', ink: '#ff2d8a', back: '#120a35' },
  },
  {
    id: 'pixel',
    name: 'Pixel Quest',
    swatch: { table: '#82d0eb', card: '#fff6d8', ink: '#cf2d78', back: '#182443' },
  },
  {
    id: 'woodblock',
    name: 'Woodblock',
    swatch: { table: '#ead8b3', card: '#fbf2dc', ink: '#bd3a24', back: '#244f73' },
  },
];

/** The registry entry for an id, or undefined. */
export function themeById(id, themes = THEMES) {
  return themes.find((entry) => entry.id === id);
}

/** True when id names a theme in the list. */
export function isValidThemeId(value, themes = THEMES) {
  return typeof value === 'string' && themes.some((entry) => entry.id === value);
}

/** A stored or picked theme id, or Classic when it names no theme in the list. */
export function normalizeThemeId(value, themes = THEMES) {
  return isValidThemeId(value, themes) ? value : DEFAULT_THEME;
}
