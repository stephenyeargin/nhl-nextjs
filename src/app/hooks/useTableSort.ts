'use client';

import React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export type SortDir = 'asc' | 'desc';
export type SortValue = number | string | null | undefined;

export interface SortColumn<T> {
  accessor: (row: T) => SortValue;
  defaultDir?: SortDir;
}

export type SortColumns<T> = Record<string, SortColumn<T>>;

export interface SortState {
  key: string;
  dir: SortDir;
}

const isEmpty = (value: SortValue) => value === null || value === undefined || value === '--';

export const parseTimeToSeconds = (value: unknown): number | null => {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value !== 'string' || value === '') {
    return null;
  }
  if (!value.includes(':')) {
    const numeric = Number(value);

    return Number.isNaN(numeric) ? null : numeric;
  }
  const [minutes, seconds] = value.split(':').map(Number);
  if (Number.isNaN(minutes) || Number.isNaN(seconds)) {
    return null;
  }

  return minutes * 60 + seconds;
};

const NUMERIC_STRING = /^[+-]?\d+(\.\d+)?$/;

const normalize = (value: SortValue): SortValue =>
  typeof value === 'string' && NUMERIC_STRING.test(value.trim()) ? Number(value) : value;

export const sortRows = <T>(rows: T[], accessor: (row: T) => SortValue, dir: SortDir): T[] => {
  const factor = dir === 'asc' ? 1 : -1;

  return rows
    .map((row, index) => ({ row, index, value: normalize(accessor(row)) }))
    .sort((a, b) => {
      const aEmpty = isEmpty(a.value);
      const bEmpty = isEmpty(b.value);
      if (aEmpty || bEmpty) {
        return aEmpty === bEmpty ? a.index - b.index : aEmpty ? 1 : -1;
      }

      const cmp =
        typeof a.value === 'number' && typeof b.value === 'number'
          ? a.value - b.value
          : String(a.value).localeCompare(String(b.value));

      return cmp * factor || a.index - b.index;
    })
    .map(({ row }) => row);
};

export const sortParamName = (id: string) => `sort-${id}`;

export const parseSortParam = (raw: string | null): SortState | null => {
  if (!raw) {
    return null;
  }
  const [key, dir] = raw.split(':');
  if (!key || (dir !== 'asc' && dir !== 'desc')) {
    return null;
  }

  return { key, dir };
};

export const nextSortState = (
  current: SortState | null,
  key: string,
  defaultDir: SortDir
): SortState | null => {
  if (!current || current.key !== key) {
    return { key, dir: defaultDir };
  }
  if (current.dir === defaultDir) {
    return { key, dir: defaultDir === 'asc' ? 'desc' : 'asc' };
  }

  return null;
};

export interface SortProps {
  'aria-sort': 'ascending' | 'descending' | 'none';
  sortDir: SortDir | null;
  onSort: () => void;
}

export function useTableSort<T>({
  id,
  columns,
  rows,
}: {
  id: string;
  columns: SortColumns<T>;
  rows: T[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramName = sortParamName(id);

  const parsed = parseSortParam(searchParams.get(paramName));
  const sort = parsed && columns[parsed.key] ? parsed : null;

  const applySort = (input: T[]) =>
    sort ? sortRows(input, columns[sort.key].accessor, sort.dir) : input;
  const sortedRows = applySort(rows);

  const toggleSort = (key: string) => {
    const next = nextSortState(sort, key, columns[key]?.defaultDir ?? 'desc');
    const params = new URLSearchParams(searchParams.toString());
    if (next) {
      params.set(paramName, `${next.key}:${next.dir}`);
    } else {
      params.delete(paramName);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const getSortProps = (key: string): SortProps => {
    const sortDir = sort?.key === key ? sort.dir : null;

    return {
      'aria-sort': sortDir === 'asc' ? 'ascending' : sortDir === 'desc' ? 'descending' : 'none',
      sortDir,
      onSort: () => toggleSort(key),
    };
  };

  return { sortedRows, applySort, sort, getSortProps };
}

export function useRowPin() {
  const [pinnedId, setPinnedId] = React.useState<string | number | null>(null);

  const getPinProps = (rowId: string | number) => ({
    'data-pinned': pinnedId === rowId,
    onClick: (event: React.MouseEvent) => {
      if ((event.target as HTMLElement).closest('a, button')) {
        return;
      }
      setPinnedId((current) => (current === rowId ? null : rowId));
    },
  });

  return { getPinProps };
}
