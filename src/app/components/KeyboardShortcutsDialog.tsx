'use client';

import React, { useEffect } from 'react';
import { useModalDialog } from '@/app/hooks/useModalDialog';

export interface KeyboardShortcut {
  key: string;
  label: string;
}

interface KeyboardShortcutsDialogProps {
  shortcuts: KeyboardShortcut[];
  onClose: () => void;
}

const KeyboardShortcutsDialog: React.FC<KeyboardShortcutsDialogProps> = ({
  shortcuts,
  onClose,
}) => {
  const dialogRef = useModalDialog();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="keyboard-shortcuts-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border p-0 text-sm text-inherit shadow-lg backdrop:bg-black/50"
      style={{ background: 'var(--background)' }}
      onCancel={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="keyboard-shortcuts-title" className="text-lg font-bold">
            Keyboard Shortcuts
          </h2>
          <button onClick={onClose} className="text-xs font-bold underline" data-autofocus>
            Close
          </button>
        </div>
        <ul className="space-y-2">
          {shortcuts.map(({ key, label }) => (
            <li key={key} className="flex items-center justify-between gap-4">
              <span>{label}</span>
              <kbd className="min-w-7 rounded-sm border px-2 py-0.5 text-center font-mono text-xs font-bold shadow-xs">
                {key}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
};

export default KeyboardShortcutsDialog;
