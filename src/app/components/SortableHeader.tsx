import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSort, faSortDown, faSortUp } from '@fortawesome/free-solid-svg-icons';
import type { SortProps } from '@/app/hooks/useTableSort';

interface SortableHeaderProps {
  sortProps: SortProps;
  label: React.ReactNode;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}

const SortableHeader: React.FC<SortableHeaderProps> = ({
  sortProps,
  label,
  title,
  className = '',
  style,
}) => {
  const { sortDir, onSort } = sortProps;
  const icon = sortDir === 'asc' ? faSortUp : sortDir === 'desc' ? faSortDown : faSort;

  return (
    <th aria-sort={sortProps['aria-sort']} className={className} style={style}>
      <button
        type="button"
        onClick={onSort}
        className="cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
      >
        {title ? (
          <abbr className="underline decoration-dashed" title={title}>
            {label}
          </abbr>
        ) : (
          label
        )}
        <FontAwesomeIcon icon={icon} className={sortDir ? '' : 'opacity-30'} />
      </button>
    </th>
  );
};

export default SortableHeader;
