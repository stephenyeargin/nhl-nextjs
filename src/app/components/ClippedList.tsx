'use client';

import React, { useEffect, useRef, useState } from 'react';

interface ClippedListProps {
  className?: string;
  listClassName?: string;
  moreLabel?: (_hidden: number) => string;
  children: React.ReactNode;
}

// Shows as many whole rows as fit and replaces the rest with a "+N" line, instead of
// cutting a row in half.
const ClippedList: React.FC<ClippedListProps> = ({
  className = '',
  listClassName = '',
  moreLabel = (hidden) => `+${hidden} earlier`,
  children,
}) => {
  const listRef = useRef<HTMLUListElement>(null);
  const [hidden, setHidden] = useState(0);

  useEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    const measure = () => {
      const rows = Array.from(list.children) as HTMLElement[];
      const firstHidden = rows.findIndex(
        (row) => row.offsetTop + row.offsetHeight > list.clientHeight
      );
      const visible = firstHidden < 0 ? rows.length : firstHidden;
      rows.forEach((row, i) => {
        row.style.visibility = i < visible ? '' : 'hidden';
      });
      setHidden(rows.length - visible);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(list);

    return () => observer.disconnect();
  });

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <ul ref={listRef} className={`relative min-h-0 overflow-hidden ${listClassName}`}>
        {children}
      </ul>
      {hidden > 0 && (
        <div className="shrink-0 pt-[0.5vh] text-[2vh] font-semibold text-slate-500">
          {moreLabel(hidden)}
        </div>
      )}
    </div>
  );
};

export default ClippedList;
