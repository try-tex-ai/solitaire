// PIECE (f): localStorage that never throws: it can be full, switched off or hold nonsense.
const PREFIX = 'solitaire.';

/** The value saved under a key, or null. */
export function load(key) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key));
  } catch {
    return null;
  }
}

/** Save a plain value. Returns false when it could not. */
export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function remove(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing was saved, so there is nothing to remove.
  }
}
