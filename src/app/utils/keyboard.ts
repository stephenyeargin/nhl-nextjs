export const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export const isPlainKeyPress = (e: KeyboardEvent): boolean =>
  !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target);
