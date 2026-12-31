// PIECE (f): localStorage that never throws: it can be full, switched off or hold nonsense.
const PREFIX = 'solitaire.';

function backing(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // Some browsers throw just for looking at localStorage.
  }
}

/** The value saved under a key, or null. */
export function load(key, storage) {
  try {
    const raw = backing(storage)?.getItem(PREFIX + key);
    return raw == null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Save a plain value. Returns false when it could not. */
export function save(key, value, storage) {
  try {
    const store = backing(storage);
    if (!store) return false;
    store.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function remove(key, storage) {
  try {
    backing(storage)?.removeItem(PREFIX + key);
  } catch {
    // Nothing was saved, so there is nothing to remove.
  }
}
