// The themes the game can wear. To add one, make assets/themes/<id>/theme.css and
// cards.js, then add one short entry here. Classic is built in and has no folder.
export const DEFAULT_THEME = 'classic';

export const THEMES = [
  {
    id: 'classic',
    name: 'Classic',
    swatch: { table: '#17643f', card: '#fffdf6', ink: '#b3261e', back: '#1f3b63' },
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
