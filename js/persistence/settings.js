// PIECE (f): the settings. Fills #slot-settings. Styled by css/settings.css.
// Installed first, because the first deal needs drawCount.
import { load, save } from './storage.js';
import { createPanel } from './panels.js';
import { CELEBRATIONS } from '../../src/celebration/registry.js';
import {
  celebrationChoices, isValidCelebrationChoice, normalizeCelebrationChoice,
} from '../animations/choice.js';

const DRAW_COUNTS = [1, 3]; // the first value is the default

/** The settings made from whatever was in storage. Damaged values fall back to the default. */
export function normalizeSettings(raw, celebrations = CELEBRATIONS) {
  const value = (name) => (raw && typeof raw === 'object' ? raw[name] : undefined);
  const drawCount = value('drawCount');
  return {
    drawCount: DRAW_COUNTS.includes(drawCount) ? drawCount : DRAW_COUNTS[0],
    celebration: normalizeCelebrationChoice(value('celebration'), celebrations),
  };
}

/** @returns {{get: (name: string) => any, set: (name: string, value: any) => void}} */
export function installSettings(game) {
  const { slots, announce } = game;
  const values = normalizeSettings(load('settings'));

  const settings = {
    get: (name) => values[name],
    set(name, value) {
      const allowed = name === 'drawCount' ? DRAW_COUNTS.includes(value)
        : name === 'celebration' ? isValidCelebrationChoice(value)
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
  fieldset.className = 'settings-group';
  const legend = document.createElement('legend');
  legend.textContent = 'Cards to draw';
  fieldset.append(legend);

  const radios = DRAW_COUNTS.map((n) => {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'draw-count';
    input.value = String(n);
    const text = document.createElement('span');
    text.textContent = `Draw ${n === 1 ? 'one' : 'three'}`;
    label.append(input, text);
    fieldset.append(label);
    return input;
  });

  const note = document.createElement('p');
  note.className = 'settings-note';
  note.textContent = 'This counts from the next new game.';

  const celebrationFieldset = document.createElement('fieldset');
  celebrationFieldset.className = 'settings-group';
  const celebrationLegend = document.createElement('legend');
  celebrationLegend.textContent = 'Win celebration';

  const celebrationChoicesBox = document.createElement('div');
  celebrationChoicesBox.className = 'celebration-choices';

  const celebrationRadios = celebrationChoices().map((option) => {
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

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = 'Close';

  const panel = createPanel({
    id: 'settings-panel',
    title: 'Settings',
    content: [fieldset, note, celebrationFieldset],
    footer: [closeButton],
  });
  closeButton.addEventListener('click', panel.close);

  function sync() {
    select.value = String(values.drawCount);
    for (const radio of radios) radio.checked = Number(radio.value) === values.drawCount;
    for (const radio of celebrationRadios) radio.checked = radio.value === values.celebration;
  }

  function choose(value) {
    if (!DRAW_COUNTS.includes(value)) return;
    const changed = values.drawCount !== value;
    settings.set('drawCount', value);
    if (changed) announce('This counts from the next new game.');
  }

  function chooseCelebration(value) {
    if (!isValidCelebrationChoice(value)) return;
    const changed = values.celebration !== value;
    settings.set('celebration', value);
    if (!changed) return;
    const option = celebrationChoices().find((entry) => entry.id === value);
    announce(`Win celebration: ${option?.name ?? 'Surprise me'}.`);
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
