// PIECE (f): a modal panel that works with mouse, touch, keyboard and screen readers.

/**
 * A <dialog> appended to document.body, with a heading, body and footer buttons.
 * @param {{id: string, title: string, content?: Node[], footer?: Node[], onOpen?: () => void, onClose?: () => void}} options
 */
export function createPanel({ id, title, content = [], footer = [], onOpen, onClose }) {
  const dialog = document.createElement('dialog');
  dialog.id = id;
  dialog.className = 'panel';
  dialog.setAttribute('aria-labelledby', `${id}-title`);

  const inner = document.createElement('div');
  inner.className = 'panel-inner';

  const heading = document.createElement('h2');
  heading.id = `${id}-title`;
  heading.className = 'panel-title';
  heading.textContent = title;
  heading.tabIndex = -1;

  const body = document.createElement('div');
  body.className = 'panel-body';
  body.append(...content);

  const actions = document.createElement('div');
  actions.className = 'panel-actions';
  actions.append(...footer);

  inner.append(heading, body, actions);
  dialog.append(inner);
  document.body.append(dialog);

  let opener = null;

  const restoreFocus = () => {
    const target = opener;
    opener = null;
    target?.focus?.();
  };

  const fallbackKeys = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  };

  function close() {
    if (!dialog.open) return;
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      dialog.classList.remove('is-fallback');
      dialog.removeEventListener('keydown', fallbackKeys);
      onClose?.();
      restoreFocus();
    }
  }

  dialog.addEventListener('close', () => {
    onClose?.();
    restoreFocus();
  });

  // A click on the backdrop lands on the dialog itself, outside its box.
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) close();
  });

  function open(from, focusTarget) {
    if (dialog.open) return;
    opener = from ?? document.activeElement;
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
      dialog.classList.add('is-fallback');
      dialog.addEventListener('keydown', fallbackKeys);
    }
    onOpen?.();
    (focusTarget ?? heading).focus?.();
  }

  return { dialog, body, heading, open, close, isOpen: () => dialog.open };
}
