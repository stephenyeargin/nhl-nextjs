import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import StatsTable from './StatsTable';
import StandingsTable from './StandingsTable';
import type { StandingsEntry } from './StandingsTable';

const mockReplace = jest.fn();
let mockQuery = '';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/test',
  useSearchParams: () => new URLSearchParams(mockQuery),
}));
jest.mock(
  'next/link',
  () =>
    ({ children }: { children?: React.ReactNode }) =>
      children
);
jest.mock('./Headshot', () => () => null);
jest.mock('./TeamLogo', () => () => null);
jest.mock('./PlayerLink', () => ({ children }: { children: React.ReactNode }) => <>{children}</>);
jest.mock('../utils/teamData', () => ({
  getTeamDataByAbbreviation: () => ({ teamColor: '#000000' }),
}));

beforeEach(() => {
  mockReplace.mockClear();
  mockQuery = '';
});

const bodyText = (rowIndex: number, cellIndex: number) => {
  const cells = within(screen.getAllByRole('row')[rowIndex + 1]).getAllByRole('cell');

  return cells[cellIndex].textContent?.trim();
};

describe('StatsTable sorting', () => {
  const stats = [
    { playerId: 1, sweaterNumber: 9, name: { default: 'A. Low' }, points: 5, avgTimeOnIce: '9:30' },
    {
      playerId: 2,
      sweaterNumber: 4,
      name: { default: 'B. High' },
      points: 20,
      avgTimeOnIce: '18:05',
    },
    {
      playerId: 3,
      sweaterNumber: 7,
      name: { default: 'C. Mid' },
      points: 12,
      avgTimeOnIce: '12:00',
    },
  ];

  test('clicking a header writes the sort to the URL', () => {
    render(<StatsTable tableId="fwd" stats={stats} />);
    fireEvent.click(screen.getByRole('button', { name: /P$/ }));
    expect(mockReplace).toHaveBeenCalledWith('/test?sort-fwd=points%3Adesc', { scroll: false });
  });

  test('renders rows in the order given by the URL param', () => {
    mockQuery = 'sort-fwd=points:desc';
    render(<StatsTable tableId="fwd" stats={stats} />);
    expect([0, 1, 2].map((i) => bodyText(i, 1))).toEqual(['B. High', 'C. Mid', 'A. Low']);
    expect(screen.getByRole('columnheader', { name: /^P/ })).toHaveAttribute(
      'aria-sort',
      'descending'
    );
  });

  test('sorts time on ice numerically', () => {
    mockQuery = 'sort-fwd=avgTimeOnIce:asc';
    render(<StatsTable tableId="fwd" stats={stats} />);
    expect([0, 1, 2].map((i) => bodyText(i, 1))).toEqual(['A. Low', 'C. Mid', 'B. High']);
  });

  test('ignores sort params for other tables and clears on third click', () => {
    mockQuery = 'sort-other=points:desc&sort-fwd=points:asc';
    render(<StatsTable tableId="fwd" stats={stats} />);
    fireEvent.click(screen.getByRole('button', { name: /P$/ }));
    expect(mockReplace).toHaveBeenCalledWith('/test?sort-other=points%3Adesc', { scroll: false });
  });

  test('clicking a row toggles its pinned state', () => {
    render(<StatsTable tableId="fwd" stats={stats} />);
    const row = screen.getAllByRole('row')[1];
    fireEvent.click(within(row).getAllByRole('cell')[2]);
    expect(row).toHaveAttribute('data-pinned', 'true');
    fireEvent.click(within(row).getAllByRole('cell')[2]);
    expect(row).toHaveAttribute('data-pinned', 'false');
  });
});

describe('StandingsTable sorting', () => {
  const team = (abbrev: string, points: number, goalDifferential: number): StandingsEntry => ({
    wildcardSequence: 0,
    divisionAbbrev: 'A',
    divisionSequence: 1,
    points,
    teamAbbrev: { default: abbrev },
    teamName: { default: `${abbrev} Name` },
    gamesPlayed: 10,
    wins: 5,
    losses: 3,
    otLosses: 2,
    pointPctg: points / 20,
    regulationWins: 3,
    regulationPlusOtWins: 5,
    goalFor: 30,
    goalAgainst: 25,
    goalDifferential,
    homeWins: 3,
    homeLosses: 1,
    homeOtLosses: 1,
    roadWins: 2,
    roadLosses: 2,
    roadOtLosses: 1,
    shootoutWins: 0,
    shootoutLosses: 0,
    l10Wins: 5,
    l10Losses: 3,
    l10OtLosses: 2,
    streakCode: 'W',
    streakCount: 1,
  });

  test('keeps the official rank when sorted by another column', () => {
    mockQuery = 'sort-league=goalDifferential:desc';
    render(
      <StandingsTable
        tableId="league"
        view="league"
        standings={[team('AAA', 30, 1), team('BBB', 20, 15), team('CCC', 10, 5)]}
      />
    );
    expect([0, 1, 2].map((i) => [bodyText(i, 0), bodyText(i, 1)])).toEqual([
      ['2', 'BBB BBB Name'],
      ['3', 'CCC CCC Name'],
      ['1', 'AAA AAA Name'],
    ]);
  });
});
