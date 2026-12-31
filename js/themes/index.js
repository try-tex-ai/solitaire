// Loads card art and stylesheets only for the chosen theme, and swaps them atomically.
import * as classicArt from '../../assets/cards/card-art.js';
import { load } from '../persistence/storage.js';
import { DEFAULT_THEME, THEMES, normalizeThemeId, themeById } from './registry.js';

const THEME_BASE = new URL('../../assets/themes/', import.meta.url);

/** The URL of a local file in a theme folder. */
export function themeAssetUrl(id, file) {
  return new URL(`${id}/${file}`, THEME_BASE).href;
}

function isCardArt(art) {
  return (
    art &&
    typeof art.cardFaceSvg === 'function' &&
    typeof art.cardBackSvg === 'function'
  );
}

function browserLoadStylesheet(id) {
  const existing = [...document.querySelectorAll('link[data-theme-css]')]
    .find((link) => link.dataset.themeCss === id);
  if (existing?.dataset.themeBoot === 'loaded') {
    return Promise.resolve({ remove: () => existing.remove() });
  }
  if (existing?.dataset.themeBoot === 'error') {
    existing.remove();
    return Promise.reject(new Error(`Could not load theme stylesheet: ${id}`));
  }
  if (existing?.dataset.themeBoot === 'loading') {
    return new Promise((resolve, reject) => {
      const clean = () => {
        existing.removeEventListener('load', onLoad);
        existing.removeEventListener('error', onError);
      };
      const onLoad = () => {
        clean();
        resolve({ remove: () => existing.remove() });
      };
      const onError = () => {
        clean();
        existing.remove();
        reject(new Error(`Could not load theme stylesheet: ${id}`));
      };
      existing.addEventListener('load', onLoad);
      existing.addEventListener('error', onError);
    });
  }
  existing?.remove();

  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = themeAssetUrl(id, 'theme.css');
    link.dataset.themeCss = id;
    const clean = () => {
      link.removeEventListener('load', onLoad);
      link.removeEventListener('error', onError);
    };
    const onLoad = () => {
      clean();
      resolve({ remove: () => link.remove() });
    };
    const onError = () => {
      clean();
      link.remove();
      reject(new Error(`Could not load theme stylesheet: ${id}`));
    };
    link.addEventListener('load', onLoad);
    link.addEventListener('error', onError);
    document.head.append(link);
  });
}

function browserLoadCards(id) {
  return import(themeAssetUrl(id, 'cards.js'));
}

/**
 * The theme switcher, with its browser loading replaced by callbacks in tests.
 * `apply` resolves to { id, requested, ok, changed?, fallback?, stale? }.
 */
export function createThemeManager({
  themes = THEMES,
  root = globalThis.document?.documentElement ?? null,
  loadStylesheet = browserLoadStylesheet,
  loadCards = browserLoadCards,
  classic = classicArt,
  onFallback,
} = {}) {
  const fallbackEntry = themeById(DEFAULT_THEME, themes);
  let active = {
    id: DEFAULT_THEME,
    entry: fallbackEntry,
    art: classic,
  };
  let styleHandle = null;
  let applied = false;
  let token = 0;
  const listeners = new Set();

  function commit(id, art, nextStyle = null, extra = {}) {
    const previous = active.id;
    const entry = themeById(id, themes) ?? fallbackEntry;
    active = { id: entry.id, entry, art };
    applied = true;
    root?.setAttribute('data-theme', active.id);
    const oldStyle = styleHandle;
    styleHandle = nextStyle;
    oldStyle?.remove?.();
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      for (const link of document.querySelectorAll('link[data-theme-css]')) {
        if (active.id === DEFAULT_THEME || link.dataset.themeCss !== active.id) link.remove();
      }
    }
    const change = {
      id: active.id,
      entry,
      art,
      previous,
      ...extra,
    };
    for (const listener of [...listeners]) listener(change);
    return change;
  }

  async function apply(value) {
    const requested = normalizeThemeId(value, themes);
    const mine = ++token;
    if (
      applied &&
      requested === active.id &&
      root?.getAttribute('data-theme') === requested &&
      (requested === DEFAULT_THEME || styleHandle)
    ) {
      return {
        id: active.id,
        requested: value,
        ok: true,
        changed: false,
      };
    }
    if (requested === DEFAULT_THEME) {
      const change = commit(DEFAULT_THEME, classic, null);
      return {
        id: DEFAULT_THEME,
        requested: value,
        ok: true,
        changed: change.previous !== DEFAULT_THEME,
      };
    }

    const results = await Promise.allSettled([
      Promise.resolve().then(() => loadStylesheet(requested)),
      Promise.resolve().then(() => loadCards(requested)),
    ]);
    const nextStyle = results[0].status === 'fulfilled' ? results[0].value : null;
    const nextArt = results[1].status === 'fulfilled' ? results[1].value : null;
    try {
      if (results.some((result) => result.status === 'rejected')) {
        const failure = results.find((result) => result.status === 'rejected').reason;
        throw failure;
      }
      if (!isCardArt(nextArt)) {
        throw new Error(`Theme ${requested} has no cardFaceSvg and cardBackSvg`);
      }
      if (mine !== token) {
        nextStyle?.remove?.();
        return {
          id: active.id,
          requested,
          ok: false,
          changed: false,
          stale: true,
        };
      }
      const previous = active.id;
      commit(requested, nextArt, nextStyle);
      return {
        id: requested,
        requested,
        ok: true,
        changed: previous !== requested,
      };
    } catch (error) {
      nextStyle?.remove?.();
      if (mine !== token) {
        return {
          id: active.id,
          requested,
          ok: false,
          changed: false,
          stale: true,
        };
      }
      commit(DEFAULT_THEME, classic, null, { fallbackFrom: requested });
      onFallback?.({ requested, error });
      return {
        id: DEFAULT_THEME,
        requested,
        ok: false,
        changed: active.id !== requested,
        fallback: true,
      };
    }
  }

  return {
    apply,
    get id() {
      return active.id;
    },
    get entry() {
      return active.entry;
    },
    get art() {
      return active.art;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Apply the saved theme before the game is drawn, falling back to Classic on failure. */
export async function installThemes({
  themes = THEMES,
  initial,
  ...options
} = {}) {
  const raw = initial === undefined ? load('settings') : null;
  const saved = initial === undefined
    ? (raw && typeof raw === 'object' ? raw.theme : undefined)
    : initial;
  let failed = null;
  const manager = createThemeManager({
    themes,
    ...options,
    onFallback(info) {
      failed = info.requested;
      options.onFallback?.(info);
    },
  });
  const result = await manager.apply(saved);
  Object.defineProperty(manager, 'initialResult', { value: result, enumerable: true });
  Object.defineProperty(manager, 'initialFallback', {
    get: () => failed,
    enumerable: true,
  });
  return manager;
}
