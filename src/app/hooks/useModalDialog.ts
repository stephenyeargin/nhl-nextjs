import { useEffect, useRef, useState } from 'react';

// Opens a <dialog> as a modal for as long as the component is mounted, so the browser contains
// focus and makes the rest of the page inert, then returns focus to where it was.
export const useModalDialog = () => {
  const ref = useRef<HTMLDialogElement>(null);
  // Captured during the first render, before focus moves into the dialog.
  const [previousFocus] = useState(() =>
    typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)
  );

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();

    return () => {
      if (typeof dialog.close === 'function' && dialog.open) {
        dialog.close();
      }
      previousFocus?.focus?.();
    };
  }, [previousFocus]);

  return ref;
};
