import type { ObjectDirective } from "vue";

// Keep keyboard interaction inside confirmations and restore the invoking control.
const activeDialogs = new WeakMap<
  HTMLElement,
  { previous: HTMLElement | null; handler: (event: KeyboardEvent) => void }
>();
const focusable = (element: HTMLElement) =>
  [
    ...element.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
    ),
  ].filter((entry) => entry.getClientRects().length > 0);
export const vDialogFocus: ObjectDirective<HTMLElement> = {
  mounted(element) {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    element.tabIndex = -1;
    const handler = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const entries = focusable(element),
        first = entries[0],
        last = entries.at(-1);
      if (!first || !last) {
        event.preventDefault();
        element.focus();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === element)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    element.addEventListener("keydown", handler);
    activeDialogs.set(element, { previous, handler });
    queueMicrotask(() => (focusable(element)[0] || element).focus());
  },
  // Tombol yang dimatikan saat menyimpan melepas fokus, lalu Escape tidak sampai ke sini.
  updated(element) {
    if (document.activeElement === document.body) element.focus();
  },
  unmounted(element) {
    const entry = activeDialogs.get(element);
    if (entry) {
      element.removeEventListener("keydown", entry.handler);
      if (entry.previous?.isConnected) entry.previous.focus();
    }
    activeDialogs.delete(element);
  },
};
