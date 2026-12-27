'use client';

import React, { useEffect } from 'react';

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="keyboard-shortcuts-title"
        className="w-full max-w-sm rounded-lg border p-5 text-sm shadow-lg"
        style={{ background: 'var(--background)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="keyboard-shortcuts-title" className="text-lg font-bold">
            Keyboard Shortcuts
          </h2>
          <button onClick={onClose} className="text-xs font-bold underline">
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
    </div>
  );
};

export default KeyboardShortcutsDialog;
