// PIECE (f): the settings. Fills #slot-settings. Styled by css/settings.css.
// Installed first, because the first deal needs drawCount.
import { load, save } from './storage.js';
import { createPanel } from './panels.js';

const ALLOWED = { drawCount: [1, 3] }; // the first value is the default

/** The settings made from whatever was in storage. Damaged values fall back to the default. */
export function normalizeSettings(raw) {
  const values = {};
  for (const [name, allowed] of Object.entries(ALLOWED)) {
    const value = raw && typeof raw === 'object' ? raw[name] : undefined;
    values[name] = allowed.includes(value) ? value : allowed[0];
  }
  return values;
}

/** @returns {{get: (name: string) => any, set: (name: string, value: any) => void}} */
export function installSettings({ slots, announce }) {
  const values = normalizeSettings(load('settings'));

  const settings = {
    get: (name) => values[name],
    set(name, value) {
      if (!ALLOWED[name]?.includes(value)) throw new Error(`Not a setting: ${name} = ${value}`);
      values[name] = value;
      save('settings', values);
      sync();
    },
  };

  // A quick control in the toolbar, and the full panel.
  const select = document.createElement('select');
  for (const n of ALLOWED.drawCount) {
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

  const radios = ALLOWED.drawCount.map((n) => {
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

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.textContent = 'Close';

  const panel = createPanel({
    id: 'settings-panel',
    title: 'Settings',
    content: [fieldset, note],
    footer: [closeButton],
  });
  closeButton.addEventListener('click', panel.close);

  function sync() {
    select.value = String(values.drawCount);
    for (const radio of radios) radio.checked = Number(radio.value) === values.drawCount;
  }

  function choose(value) {
    if (!ALLOWED.drawCount.includes(value)) return;
    const changed = values.drawCount !== value;
    settings.set('drawCount', value);
    if (changed) announce('This counts from the next new game.');
  }

  select.addEventListener('change', () => choose(Number(select.value)));
  for (const radio of radios) {
    radio.addEventListener('change', () => {
      if (radio.checked) choose(Number(radio.value));
    });
  }

  settingsButton.addEventListener('click', () => {
    panel.open(settingsButton, radios.find((radio) => radio.checked) ?? radios[0]);
  });

  slots.settings.append(select, settingsButton);
  sync();
  return settings;
}
