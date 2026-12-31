// PIECE (f): the settings. Fills #slot-settings. Styled by css/settings.css.
// Installed first, because the first deal needs drawCount.
import { load, save } from './storage.js';

const ALLOWED = { drawCount: [1, 3] }; // the first value is the default

/** @returns {{get: (name: string) => any, set: (name: string, value: any) => void}} */
export function installSettings({ slots, announce }) {
  const saved = load('settings') ?? {};
  const values = {};
  for (const [name, allowed] of Object.entries(ALLOWED)) {
    values[name] = allowed.includes(saved[name]) ? saved[name] : allowed[0];
  }

  const settings = {
    get: (name) => values[name],
    set(name, value) {
      if (!ALLOWED[name]?.includes(value)) throw new Error(`Not a setting: ${name} = ${value}`);
      values[name] = value;
      save('settings', values);
      select.value = String(values.drawCount);
    },
  };

  const select = document.createElement('select');
  for (const n of ALLOWED.drawCount) {
    const option = document.createElement('option');
    option.value = String(n);
    option.textContent = `Draw ${n === 1 ? 'one' : 'three'}`;
    select.append(option);
  }
  select.value = String(values.drawCount);
  select.setAttribute('aria-label', 'Cards to draw');
  select.addEventListener('change', () => {
    settings.set('drawCount', Number(select.value));
    announce('This counts from the next new game.');
  });
  slots.settings.append(select);
  return settings;
}
