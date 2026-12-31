// PIECE (f): the settings. Fills #slot-settings. Styled by css/settings.css.
// Installed before the renderer, because the first deal needs drawCount and the theme.
import { load, save } from './storage.js';
import { createPanel } from './panels.js';
import { CELEBRATIONS } from '../../src/celebration/registry.js';
import {
  THEMES,
  isValidThemeId,
  normalizeThemeId,
  themeById,
} from '../themes/registry.js';
import {
  celebrationChoices, isValidCelebrationChoice, normalizeCelebrationChoice,
} from '../animations/choice.js';

const DRAW_COUNTS = [1, 3]; // the first value is the default

/** The settings made from whatever was in storage. Damaged values fall back to the default. */
export function normalizeSettings(raw, celebrations = CELEBRATIONS, themes = THEMES) {
  const value = (name) => (raw && typeof raw === 'object' ? raw[name] : undefined);
  const drawCount = value('drawCount');
  return {
    drawCount: DRAW_COUNTS.includes(drawCount) ? drawCount : DRAW_COUNTS[0],
    celebration: normalizeCelebrationChoice(value('celebration'), celebrations),
    theme: normalizeThemeId(value('theme'), themes),
  };
}

/** @returns {{get: (name: string) => any, set: (name: string, value: any) => void|Promise}} */
export function installSettings(game, { themes = THEMES, celebrations = CELEBRATIONS } = {}) {
  const { slots, announce } = game;
  const raw = load('settings');
  const values = normalizeSettings(raw, celebrations, themes);
  // If the theme manager could not load the saved theme, show and keep Classic.
  if (game.theme && isValidThemeId(game.theme.id, themes)) values.theme = game.theme.id;
  if (raw && typeof raw === 'object' && raw.theme !== values.theme) save('settings', values);

  const settings = {
    get: (name) => values[name],
    set(name, value) {
      if (name === 'theme') {
        if (!isValidThemeId(value, themes)) throw new Error(`Not a setting: ${name} = ${value}`);
        values.theme = value;
        save('settings', values);
        sync();
        return game.theme ? game.theme.apply(value) : Promise.resolve({ id: value, ok: true });
      }
      const allowed = name === 'drawCount' ? DRAW_COUNTS.includes(value)
        : name === 'celebration' ? isValidCelebrationChoice(value, celebrations)
          : false;
      if (!allowed) throw new Error(`Not a setting: ${name} = ${value}`);
      values[name] = value;
      save('settings', values);
      sync();
    },
  };

  // A quick control in the toolbar, and the full panel.
  const select = document.createElement('select');
  for (const n of DRAW_COUNTS) {
    const option = document.createElement('option');
    option.value = String(n);
    option.textContent = `Draw ${n === 1 ? 'one' : 'three'}`;
    select.append(option);
  }
  select.setAttribute('aria-label', 'Cards to draw for new games');

  const settingsButton = document.createElement('button');
  settingsButton.type = 'button';
  settingsButton.textContent = 'Settings';
  settingsButton.setAttribute('aria-haspopup', 'dialog');

  const fieldset = document.createElement('fieldset');
  fieldset.className = 'settings-group settings-draw';
  const legend = document.createElement('legend');
  legend.textContent = 'Cards to draw';
  fieldset.append(legend);

  const drawRow = document.createElement('div');
  drawRow.className = 'draw-row';

  const drawSwitch = document.createElement('div');
  drawSwitch.className = 'draw-switch';

  const radios = DRAW_COUNTS.map((n) => {
    const label = document.createElement('label');
    label.className = 'draw-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'draw-count';
    input.value = String(n);
    const text = document.createElement('span');
    text.textContent = `Draw ${n === 1 ? 'one' : 'three'}`;
    label.append(input, text);
    drawSwitch.append(label);
    return input;
  });

  const note = document.createElement('p');
  note.className = 'settings-note';
  note.textContent = 'This counts from the next new game.';
  drawRow.append(drawSwitch, note);
  fieldset.append(drawRow);

  const themeFieldset = document.createElement('fieldset');
  themeFieldset.className = 'settings-group settings-theme';
  themeFieldset.hidden = themes.length < 2;
  const themeLegend = document.createElement('legend');
  themeLegend.textContent = 'Theme';
  const themeChoicesBox = document.createElement('div');
  themeChoicesBox.className = 'theme-choices';

  const themeRadios = themes.map((entry) => {
    const label = document.createElement('label');
    label.className = 'theme-choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'theme';
    input.value = entry.id;
    const swatch = document.createElement('span');
    swatch.className = 'theme-swatch';
    swatch.setAttribute('aria-hidden', 'true');
    const swatchCard = document.createElement('span');
    swatchCard.className = 'theme-swatch-card';
    swatch.append(swatchCard);
    if (typeof entry.swatch === 'string') {
      swatch.style.background = entry.swatch;
    } else if (entry.swatch && typeof entry.swatch === 'object') {
      if (typeof entry.swatch.table === 'string') {
        swatch.style.setProperty('--swatch-table', entry.swatch.table);
      }
      if (typeof entry.swatch.card === 'string') {
        swatch.style.setProperty('--swatch-card', entry.swatch.card);
      }
      if (typeof entry.swatch.ink === 'string') {
        swatch.style.setProperty('--swatch-ink', entry.swatch.ink);
      }
      if (typeof entry.swatch.back === 'string') {
        swatch.style.setProperty('--swatch-back', entry.swatch.back);
      }
    }
    const text = document.createElement('span');
    text.className = 'theme-choice-name';
    text.textContent = entry.name;
    label.append(input, swatch, text);
    themeChoicesBox.append(label);
    return input;
  });
  themeFieldset.append(themeLegend, themeChoicesBox);

  const celebrationFieldset = document.createElement('fieldset');
  celebrationFieldset.className = 'settings-group settings-celebration';
  const celebrationLegend = document.createElement('legend');
  celebrationLegend.textContent = 'Win celebration';

  const celebrationChoicesBox = document.createElement('div');
  celebrationChoicesBox.className = 'celebration-choices';

  const celebrationRadios = celebrationChoices(celebrations).map((option) => {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'win-celebration';
    input.value = option.id;
    const text = document.createElement('span');
    text.textContent = option.name;
    label.append(input, text);
    celebrationChoicesBox.append(label);
    return input;
  });

  const previewButton = document.createElement('button');
  previewButton.type = 'button';
  previewButton.textContent = 'Preview';
  previewButton.setAttribute('aria-label', 'Preview the chosen win celebration');

  const celebrationRow = document.createElement('div');
  celebrationRow.className = 'celebration-row';
  celebrationRow.append(celebrationChoicesBox, previewButton);
  celebrationFieldset.append(celebrationLegend, celebrationRow);

  const panel = createPanel({
    id: 'settings-panel',
    title: 'Settings',
    content: [fieldset, themeFieldset, celebrationFieldset],
  });

  function sync() {
    select.value = String(values.drawCount);
    for (const radio of radios) radio.checked = Number(radio.value) === values.drawCount;
    for (const radio of themeRadios) radio.checked = radio.value === values.theme;
    for (const radio of celebrationRadios) radio.checked = radio.value === values.celebration;
  }

  function choose(value) {
    if (!DRAW_COUNTS.includes(value)) return;
    const changed = values.drawCount !== value;
    settings.set('drawCount', value);
    if (changed) announce('This counts from the next new game.');
  }

  function chooseCelebration(value) {
    if (!isValidCelebrationChoice(value, celebrations)) return;
    const changed = values.celebration !== value;
    settings.set('celebration', value);
    if (!changed) return;
    const option = celebrationChoices(celebrations).find((entry) => entry.id === value);
    announce(`Win celebration: ${option?.name ?? 'Surprise me'}.`);
  }

  async function chooseTheme(value) {
    if (!isValidThemeId(value, themes)) return;
    if (values.theme === value && game.theme?.id === value) return;
    const result = await settings.set('theme', value);
    if (result?.stale) return;
    const option = themeById(result?.id ?? values.theme, themes);
    if (result?.ok) announce(`Theme: ${option?.name ?? 'Classic'}.`);
    else announce('That theme could not be loaded. Classic theme is on.');
  }

  select.addEventListener('change', () => choose(Number(select.value)));
  for (const radio of radios) {
    radio.addEventListener('change', () => {
      if (radio.checked) choose(Number(radio.value));
    });
  }
  for (const radio of celebrationRadios) {
    radio.addEventListener('change', () => {
      if (radio.checked) chooseCelebration(radio.value);
    });
  }

  for (const radio of themeRadios) {
    radio.addEventListener('change', () => {
      if (radio.checked) chooseTheme(radio.value);
    });
  }

  game.theme?.onChange(({ id, fallbackFrom }) => {
    if (values.theme !== id) {
      values.theme = id;
      save('settings', values);
      sync();
    }
    if (fallbackFrom) announce('That theme could not be loaded. Classic theme is on.');
  });

  previewButton.addEventListener('click', () => {
    panel.close();
    game.animations?.preview?.();
  });

  settingsButton.addEventListener('click', () => {
    panel.open(settingsButton, radios.find((radio) => radio.checked) ?? radios[0]);
  });

  slots.settings.append(select, settingsButton);
  sync();
  return settings;
}
