import { useEffect, type RefObject } from 'react';

/**
 * Safari fallback for `<dialog closedby="any">`.
 * In browsers without `HTMLDialogElement.prototype.closedBy`, checks whether a
 * backdrop click landed outside the dialog's bounding box and closes it.
 */
export function useDialogLightDismissFallback(
  dialogRef: RefObject<HTMLDialogElement | null>,
  onClose?: () => void
): void {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => onClose?.();
    dialog.addEventListener('close', handleClose);

    if ('closedBy' in HTMLDialogElement.prototype) {
      return () => dialog.removeEventListener('close', handleClose);
    }

    const handleClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (isDialogContent) return;
      dialog.close();
    };

    dialog.addEventListener('click', handleClick);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('click', handleClick);
    };
  }, [dialogRef, onClose]);
}

let ariaSyncInitialized = false;

/**
 * Keeps `aria-invalid` and `aria-describedby` (via `data-error`) in sync with
 * native `:user-invalid`, and announces newly shown errors via one polite live region.
 */
export function initAriaFormSync(): void {
  if (ariaSyncInitialized || typeof document === 'undefined') return;
  ariaSyncInitialized = true;

  const supportsUserInvalid =
    typeof CSS !== 'undefined' && CSS.supports && CSS.supports('selector(:user-invalid)');

  const announcer = document.createElement('div');
  announcer.setAttribute('aria-live', 'polite');
  announcer.classList.add('visually-hidden');
  document.body.append(announcer);

  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  let announcedField: Element | null = null;
  const flagged = new WeakSet<Element>();
  const announced = new WeakSet<Element>();
  const dirtyFallback = new WeakMap<Element, { interacted: boolean; blurred: boolean }>();

  const linkError = (el: HTMLElement, shown: boolean) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const spokenText = (node: Element): string => {
    const copy = node.cloneNode(true) as Element;
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy
      .querySelectorAll('[role="img"][aria-label]')
      .forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
    return (copy.textContent || '').replace(/\s+/g, ' ').trim();
  };

  const announceError = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const errorEl = document.getElementById(errorId);
    if (!errorEl) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
    clearTimeout(announceTimer);
    announcer.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(errorEl);
    }, 500);
  };

  const syncAria = (target: EventTarget | null, announce = false) => {
    if (!(target instanceof HTMLElement)) return;
    if (!target.matches('input, select, textarea')) return;
    const el = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

    const invalid = supportsUserInvalid
      ? el.matches(':user-invalid')
      : el.classList.contains('user-invalid-fallback');

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = '';
      }
    }
  };

  document.addEventListener(
    'blur',
    (e) => {
      const el = e.target;
      if (!supportsUserInvalid && el instanceof HTMLElement && 'validity' in el) {
        const st = dirtyFallback.get(el) || { interacted: false, blurred: false };
        st.blurred = true;
        dirtyFallback.set(el, st);
        if (st.interacted) {
          const valid = (el as HTMLInputElement).validity.valid;
          el.classList.toggle('user-invalid-fallback', !valid);
          el.classList.toggle('user-valid-fallback', valid);
        }
      }
      syncAria(el, true);
    },
    true
  );

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!supportsUserInvalid && el instanceof HTMLElement && 'validity' in el) {
      const st = dirtyFallback.get(el) || { interacted: false, blurred: false };
      st.interacted = true;
      dirtyFallback.set(el, st);
      if (st.blurred) {
        const valid = (el as HTMLInputElement).validity.valid;
        el.classList.toggle('user-invalid-fallback', !valid);
        el.classList.toggle('user-valid-fallback', valid);
      }
    }
    if (el instanceof HTMLElement && el.hasAttribute('aria-invalid')) {
      syncAria(el);
    }
  });

  document.addEventListener(
    'change',
    (e) => {
      syncAria(e.target, true);
    },
    true
  );

  document.addEventListener(
    'invalid',
    (e) => {
      const el = e.target;
      if (el instanceof HTMLElement) {
        if (!supportsUserInvalid) {
          dirtyFallback.set(el, { interacted: true, blurred: true });
          el.classList.add('user-invalid-fallback');
        }
        announced.add(el);
        syncAria(el);
      }
    },
    true
  );

  document.addEventListener(
    'reset',
    (e) => {
      const form = e.target;
      if (form instanceof HTMLFormElement) {
        setTimeout(() => {
          Array.from(form.elements).forEach((el) => {
            if (el instanceof HTMLElement) {
              dirtyFallback.delete(el);
              el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
              syncAria(el);
            }
          });
        });
      }
    },
    true
  );
}
