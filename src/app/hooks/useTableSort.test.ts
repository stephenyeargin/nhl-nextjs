import { nextSortState, parseSortParam, parseTimeToSeconds, sortRows } from './useTableSort';

describe('sortRows', () => {
  const rows = [
    { id: 'a', v: 3 },
    { id: 'b', v: null },
    { id: 'c', v: 10 },
    { id: 'd', v: 3 },
    { id: 'e', v: '--' },
  ];
  const ids = (list: typeof rows) => list.map((r) => r.id).join('');

  test('sorts numbers ascending and descending with empty values last', () => {
    expect(ids(sortRows(rows, (r) => r.v, 'asc'))).toBe('adcbe');
    expect(ids(sortRows(rows, (r) => r.v, 'desc'))).toBe('cadbe');
  });

  test('keeps original order for ties', () => {
    expect(ids(sortRows(rows, () => 1, 'desc'))).toBe('abcde');
  });

  test('sorts strings with localeCompare', () => {
    const names = [{ n: 'Zed' }, { n: 'alpha' }, { n: 'Mike' }];
    expect(sortRows(names, (r) => r.n, 'asc').map((r) => r.n)).toEqual(['alpha', 'Mike', 'Zed']);
  });
});

test('sorts numeric strings, including signed plus/minus, by value', () => {
  const pm = [{ v: '+3' }, { v: '-6' }, { v: '+40' }, { v: '0' }, { v: '100' }, { v: '-1' }];
  expect(sortRows(pm, (r) => r.v, 'desc').map((r) => r.v)).toEqual([
    '100',
    '+40',
    '+3',
    '0',
    '-1',
    '-6',
  ]);
});

describe('parseTimeToSeconds', () => {
  test('parses MM:SS strings and passes numbers through', () => {
    expect(parseTimeToSeconds('18:32')).toBe(1112);
    expect(parseTimeToSeconds('9:05')).toBe(545);
    expect(parseTimeToSeconds(120)).toBe(120);
    expect(parseTimeToSeconds('abc')).toBeNull();
    expect(parseTimeToSeconds(undefined)).toBeNull();
  });
});

describe('parseSortParam', () => {
  test('parses valid values and rejects invalid ones', () => {
    expect(parseSortParam('points:desc')).toEqual({ key: 'points', dir: 'desc' });
    expect(parseSortParam('points:sideways')).toBeNull();
    expect(parseSortParam(null)).toBeNull();
  });
});

describe('nextSortState', () => {
  test('cycles default direction, opposite, then cleared', () => {
    const first = nextSortState(null, 'points', 'desc');
    expect(first).toEqual({ key: 'points', dir: 'desc' });
    const second = nextSortState(first, 'points', 'desc');
    expect(second).toEqual({ key: 'points', dir: 'asc' });
    expect(nextSortState(second, 'points', 'desc')).toBeNull();
  });

  test('switching columns starts at that column default', () => {
    expect(nextSortState({ key: 'points', dir: 'asc' }, 'team', 'asc')).toEqual({
      key: 'team',
      dir: 'asc',
    });
  });
});
