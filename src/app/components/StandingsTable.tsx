'use client';

import React from 'react';
import Link from 'next/link';
import TeamLogo from '@/app/components/TeamLogo';
import { formatStat } from '@/app/utils/formatters';
import { SEASON_GAMES } from '@/app/utils/constants';
import type { LocalizedString } from '@/app/types/content';
import SortableHeader from '@/app/components/SortableHeader';
import { useRowPin, useTableSort } from '@/app/hooks/useTableSort';
import type { SortColumns, SortValue } from '@/app/hooks/useTableSort';
import styles from '@/app/components/StandingsTable.module.scss';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheckCircle,
  faMagicWandSparkles,
  faSadTear,
  faXmarkCircle,
} from '@fortawesome/free-solid-svg-icons';

export interface StandingsEntry {
  wildcardSequence: number;
  divisionAbbrev: string;
  divisionSequence: number;
  conferenceAbbrev?: string;
  points: number;
  teamAbbrev: LocalizedString;
  teamLogo?: string;
  teamName: LocalizedString;
  clinchIndicator?: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  otLosses: number;
  pointPctg: number;
  regulationWins: number;
  regulationPlusOtWins: number;
  goalFor: number;
  goalAgainst: number;
  goalDifferential: number;
  homeWins: number;
  homeLosses: number;
  homeOtLosses: number;
  roadWins: number;
  roadLosses: number;
  roadOtLosses: number;
  shootoutWins: number;
  shootoutLosses: number;
  l10Wins: number;
  l10Losses: number;
  l10OtLosses: number;
  streakCode?: string;
  streakCount?: number;
}

export type StandingsView = 'wildcard' | 'division' | 'conference' | 'league';

interface StandingsTableProps {
  tableId: string;
  standings: StandingsEntry[];
  view?: StandingsView;
  seasonGames?: number;
}

const columnHeadings = [
  {
    key: 'gamesPlayed',
    label: 'GP',
    title: 'Games Played',
    className: 'w-15',
  },
  {
    key: 'wins',
    label: 'W',
    title: 'Wins',
    className: 'w-15',
  },
  {
    key: 'losses',
    label: 'L',
    title: 'Losses',
    className: 'w-15',
  },
  {
    key: 'otLosses',
    label: 'OT',
    title: 'Overtime Losses',
    className: 'w-15',
  },
  {
    key: 'points',
    label: 'PTS',
    title: 'Points',
    className: 'w-15',
  },
  {
    key: 'pointPctg',
    label: 'P%',
    title: 'Points Percentage',
    className: 'w-15',
  },
  {
    key: 'regulationWins',
    label: 'RW',
    title: 'Regulation Wins',
    className: 'w-15',
  },
  {
    key: 'regulationPlusOtWins',
    label: 'ROW',
    title: 'Regulation plus Overtime Wins',
    className: 'w-15',
  },
  {
    key: 'goalFor',
    label: 'GF',
    title: 'Goals For',
    className: 'w-15',
  },
  {
    key: 'goalAgainst',
    label: 'GA',
    title: 'Goals Against',
    className: 'w-15',
  },
  {
    key: 'goalDifferential',
    label: 'DIFF',
    title: 'Goal Differential',
    className: 'w-15',
  },
  {
    key: 'homeRecord',
    label: 'HOME',
    title: 'Home Record',
    className: 'w-15',
  },
  {
    key: 'roadRecord',
    label: 'AWAY',
    title: 'Away Record',
    className: 'w-15',
  },
  {
    key: 'shootoutRecord',
    label: 'S/O',
    title: 'Shootout Record',
    className: 'w-15',
  },
  {
    key: 'l10Record',
    label: 'L10',
    title: 'Last 10 Games Record',
    className: 'w-15',
  },
  {
    key: 'streak',
    label: 'STRK',
    title: 'Current Streak',
    className: 'w-15',
  },
];

const divisionNames: Record<string, string> = {
  A: 'Atlantic',
  M: 'Metropolitan',
  C: 'Central',
  P: 'Pacific',
  ATL: 'Atlantic',
  MET: 'Metropolitan',
  CEN: 'Central',
  PAC: 'Pacific',
};

const conferenceNames: Record<string, string> = {
  E: 'Eastern Conference',
  W: 'Western Conference',
};

const sortByWildcard = (a: StandingsEntry, b: StandingsEntry) => {
  if (a.wildcardSequence === b.wildcardSequence) {
    if (a.divisionAbbrev === b.divisionAbbrev) {
      return a.divisionSequence > b.divisionSequence ? 1 : -1;
    }

    return a.divisionAbbrev > b.divisionAbbrev ? 1 : -1;
  }

  return a.wildcardSequence > b.wildcardSequence ? 1 : -1;
};

const sortByPointsDesc = (a: StandingsEntry, b: StandingsEntry) => {
  if (a.points === b.points) {
    if (a.pointPctg === b.pointPctg) {
      return b.regulationWins - a.regulationWins;
    }

    return b.pointPctg - a.pointPctg;
  }

  return b.points - a.points;
};

const recordPoints = (wins: number, otLosses: number) => wins * 2 + otLosses;

const streakValue = (team: StandingsEntry) => {
  if (!team.streakCode || team.streakCount === undefined) {
    return null;
  }

  return team.streakCode === 'W' ? team.streakCount : -team.streakCount;
};

const baseColumns: SortColumns<StandingsEntry> = {
  team: { accessor: (t) => t.teamName.default, defaultDir: 'asc' },
  gamesPlayed: { accessor: (t) => t.gamesPlayed },
  wins: { accessor: (t) => t.wins },
  losses: { accessor: (t) => t.losses },
  otLosses: { accessor: (t) => t.otLosses },
  points: { accessor: (t) => t.points },
  pointPctg: { accessor: (t) => t.pointPctg },
  regulationWins: { accessor: (t) => t.regulationWins },
  regulationPlusOtWins: { accessor: (t) => t.regulationPlusOtWins },
  goalFor: { accessor: (t) => t.goalFor },
  goalAgainst: { accessor: (t) => t.goalAgainst, defaultDir: 'asc' },
  goalDifferential: { accessor: (t) => t.goalDifferential },
  homeRecord: { accessor: (t) => recordPoints(t.homeWins, t.homeOtLosses) },
  roadRecord: { accessor: (t) => recordPoints(t.roadWins, t.roadOtLosses) },
  shootoutRecord: { accessor: (t) => t.shootoutWins },
  l10Record: { accessor: (t) => recordPoints(t.l10Wins, t.l10OtLosses) },
  streak: { accessor: streakValue },
};

const StandingsTable: React.FC<StandingsTableProps> = ({
  tableId,
  standings,
  view = 'wildcard',
  seasonGames = SEASON_GAMES,
}) => {
  const tableRows = React.useMemo(() => [...standings], [standings]);

  if (view === 'wildcard') {
    tableRows.sort(sortByWildcard);

    if (tableRows.length >= 6 && tableRows[0].points < tableRows[3].points) {
      const temp = tableRows[0];
      tableRows[0] = tableRows[3];
      tableRows[3] = temp;
      const temp2 = tableRows[1];
      tableRows[1] = tableRows[4];
      tableRows[4] = temp2;
      const temp3 = tableRows[2];
      tableRows[2] = tableRows[5];
      tableRows[5] = temp3;
    }
  } else if (view === 'league') {
    tableRows.sort(sortByPointsDesc);
  }

  const wildcardRankings = [
    '1',
    '2',
    '3',
    '1',
    '2',
    '3',
    'WC1',
    'WC2',
    '9',
    '10',
    '11',
    '12',
    '13',
    '14',
    '15',
    '16',
  ];

  const groupedRows = React.useMemo(() => {
    if (view === 'division') {
      const groups = tableRows.reduce<Record<string, StandingsEntry[]>>((acc, row) => {
        const key = row.divisionAbbrev;
        acc[key] = acc[key] || [];
        acc[key].push(row);

        return acc;
      }, {});
      Object.values(groups).forEach((rows) =>
        rows.sort((a, b) => a.divisionSequence - b.divisionSequence || sortByPointsDesc(a, b))
      );

      return groups;
    }
    if (view === 'conference') {
      const groups = tableRows.reduce<Record<string, StandingsEntry[]>>((acc, row) => {
        const key = row.conferenceAbbrev || 'Unknown';
        acc[key] = acc[key] || [];
        acc[key].push(row);

        return acc;
      }, {});
      Object.values(groups).forEach((rows) => rows.sort(sortByPointsDesc));

      return groups;
    }

    return null;
  }, [tableRows, view]);

  const showRaceColumns =
    view === 'wildcard' && tableRows.length > 7 && tableRows.some((team) => team.gamesPlayed > 60);
  const totalColumns = 2 + columnHeadings.length + (showRaceColumns ? 2 : 0);
  const maxPossiblePoints = (team: StandingsEntry) =>
    team.points + (seasonGames - team.gamesPlayed) * 2;

  // The reference is the outside team with the highest ceiling (max possible points).
  // This is the "strongest team that could still finish 9th" per hockeymagicnumbers.com.
  const ninthPlaceTeam = showRaceColumns
    ? tableRows.slice(8).reduce<StandingsEntry | null>((best, team) => {
        if (!best || maxPossiblePoints(team) > maxPossiblePoints(best)) {
          return team;
        }

        return best;
      }, null)
    : null;

  const eighthPlaceTeam = showRaceColumns ? tableRows[7] || null : null;

  // The actual current 9th-place team (by real standings order), as opposed to
  // ninthPlaceTeam's "best possible finish" pick. This is the direct chaser a
  // playoff team risks being overtaken by today, used for the tragic number.
  const currentNinthPlaceTeam = showRaceColumns ? tableRows[8] || null : null;

  const getMagicNumber = (team: StandingsEntry) => {
    if (!ninthPlaceTeam || !eighthPlaceTeam) {
      return null;
    }

    const teamIndex = tableRows.indexOf(team);
    const isInPlayoffPosition = teamIndex > -1 && teamIndex < 8;

    // Points needed to finish strictly above the 9th-place ceiling.
    // Reaches 0 when the team has clinched a playoff spot.
    if (isInPlayoffPosition) {
      return Math.max(0, maxPossiblePoints(ninthPlaceTeam) - team.points + 1);
    }

    // For teams outside the playoff line, anchor to the current 8th-place ceiling.
    // This matches how external race trackers compute the in-hunt magic values.
    return Math.max(0, maxPossiblePoints(eighthPlaceTeam) - team.points);
  };

  const getTragicNumber = (team: StandingsEntry) => {
    if (!currentNinthPlaceTeam || !eighthPlaceTeam) {
      return null;
    }

    const teamIndex = tableRows.indexOf(team);
    const isInPlayoffPosition = teamIndex > -1 && teamIndex < 8;
    const tragicAnchorPoints = isInPlayoffPosition
      ? currentNinthPlaceTeam.points
      : eighthPlaceTeam.points;

    // Teams in playoff position are anchored to the actual current 9th-place
    // chaser's points (the real threat today), not the highest-ceiling chaser
    // used for the magic number. Teams outside are anchored to the current
    // 8th-place cutoff line.
    // +1 requires finishing strictly ahead to avoid elimination.
    // Reaches 0 when the team is mathematically eliminated.
    return Math.max(0, maxPossiblePoints(team) - tragicAnchorPoints + 1);
  };

  const renderRaceValue = (value: number | null, kind: 'magic' | 'tragic', isSettled: boolean) => {
    if (value === null) {
      return '—';
    }

    if (value === 0 && isSettled) {
      return kind === 'magic' ? (
        <span title="Clinched" aria-label="Clinched">
          <FontAwesomeIcon icon={faCheckCircle} fixedWidth />
        </span>
      ) : (
        <span title="Eliminated" aria-label="Eliminated">
          <FontAwesomeIcon icon={faXmarkCircle} fixedWidth />
        </span>
      );
    }
    // Special case: Tied with eighth place, lost other tie breaker
    if (value === 0) {
      return kind === 'magic' ? '0*' : formatStat(value);
    }

    return formatStat(value);
  };

  const getRaceNumbers = (team: StandingsEntry) => {
    const isClinched = ['x', 'y', 'z', 'p'].includes(team.clinchIndicator || '');
    const isEliminated = team.clinchIndicator === 'e';

    return {
      isClinched,
      isEliminated,
      magicNumber: isClinched ? 0 : getMagicNumber(team),
      tragicNumber: isEliminated ? 0 : getTragicNumber(team),
    };
  };

  const columns: SortColumns<StandingsEntry> = showRaceColumns
    ? {
        ...baseColumns,
        magic: { accessor: (t): SortValue => getRaceNumbers(t).magicNumber, defaultDir: 'asc' },
        tragic: { accessor: (t): SortValue => getRaceNumbers(t).tragicNumber, defaultDir: 'asc' },
      }
    : baseColumns;

  const { applySort, sort, getSortProps } = useTableSort({ id: tableId, columns, rows: tableRows });
  const { getPinProps } = useRowPin();
  const cellClass = (key: string, base: string) =>
    sort?.key === key ? `${base} ${styles.sorted}` : base;

  const groups: [string | null, StandingsEntry[]][] = groupedRows
    ? Object.entries(groupedRows)
    : [[null, tableRows]];

  const renderRaceNumberCells = (team: StandingsEntry) => {
    if (!showRaceColumns) {
      return null;
    }

    const { isClinched, isEliminated, magicNumber, tragicNumber } = getRaceNumbers(team);

    return (
      <>
        <td className={cellClass('magic', `text-center ${isEliminated ? 'opacity-50' : ''}`)}>
          <span className="bg-blue-500 text-white border border-blue-950 rounded p-1 px-3 font-bold">
            {renderRaceValue(magicNumber, 'magic', isClinched)}
          </span>
        </td>
        <td className={cellClass('tragic', `text-center ${isClinched ? 'opacity-50' : ''}`)}>
          <span className="bg-red-500 text-white border border-red-950 rounded p-1 px-3 font-bold">
            {renderRaceValue(tragicNumber, 'tragic', isEliminated)}
          </span>
        </td>
      </>
    );
  };

  const renderTeamRow = (team: StandingsEntry, rank: string, className: string) => (
    <tr
      key={team.teamAbbrev.default}
      className={className}
      {...getPinProps(team.teamAbbrev.default ?? '')}
    >
      <td className="text-center border ranking">{rank}</td>
      <td
        className={cellClass(
          'team',
          `border p-1 text-center text-sm font-semibold ${styles.stickyCol}`
        )}
      >
        <Link
          href={`/team/${team.teamAbbrev.default}`}
          className={team.clinchIndicator === 'e' ? 'opacity-40' : ''}
        >
          <div className="flex items-center gap-2">
            <TeamLogo src={team.teamLogo} className="h-6 w-6 hidden sm:block" alt="Logo" />
            <div className="block md:hidden">
              {team.teamAbbrev.default}{' '}
              {team.clinchIndicator && <span>({team.clinchIndicator})</span>}
            </div>
            <div className="hidden md:block">
              {team.teamName.default}{' '}
              {team.clinchIndicator && <span>({team.clinchIndicator})</span>}
            </div>
          </div>
        </Link>
      </td>
      {renderRaceNumberCells(team)}
      <td className={cellClass('gamesPlayed', 'text-center')}>{formatStat(team.gamesPlayed)}</td>
      <td className={cellClass('wins', 'text-center')}>{formatStat(team.wins)}</td>
      <td className={cellClass('losses', 'text-center')}>{formatStat(team.losses)}</td>
      <td className={cellClass('otLosses', 'text-center')}>{formatStat(team.otLosses)}</td>
      <td className={cellClass('points', 'text-center')}>{formatStat(team.points)}</td>
      <td className={cellClass('pointPctg', 'text-center')}>{formatStat(team.pointPctg, 3)}</td>
      <td className={cellClass('regulationWins', 'text-center')}>
        {formatStat(team.regulationWins)}
      </td>
      <td className={cellClass('regulationPlusOtWins', 'text-center')}>
        {formatStat(team.regulationPlusOtWins)}
      </td>
      <td className={cellClass('goalFor', 'text-center')}>{formatStat(team.goalFor)}</td>
      <td className={cellClass('goalAgainst', 'text-center')}>{formatStat(team.goalAgainst)}</td>
      <td className={cellClass('goalDifferential', 'text-center')}>
        {formatStat(team.goalDifferential, 0, 'plusMinus')}
      </td>
      <td className={cellClass('homeRecord', 'text-center')}>
        {formatStat(team.homeWins)}-{formatStat(team.homeLosses)}-{formatStat(team.homeOtLosses)}
      </td>
      <td className={cellClass('roadRecord', 'text-center')}>
        {formatStat(team.roadWins)}-{formatStat(team.roadLosses)}-{formatStat(team.roadOtLosses)}
      </td>
      <td className={cellClass('shootoutRecord', 'text-center')}>
        {formatStat(team.shootoutWins)}-{formatStat(team.shootoutLosses)}
      </td>
      <td className={cellClass('l10Record', 'text-center')}>
        {formatStat(team.l10Wins)}-{formatStat(team.l10Losses)}-{formatStat(team.l10OtLosses)}
      </td>
      <td className={cellClass('streak', 'text-center')}>
        {formatStat(team.streakCode)}
        {formatStat(team.streakCount)}
      </td>
    </tr>
  );

  const renderBodyRows = () =>
    groups.map(([groupKey, rows]) => {
      const rankByTeam = new Map(
        rows.map((team, i) => [
          team.teamAbbrev.default,
          view === 'wildcard' ? (wildcardRankings[i] ?? String(i + 1)) : String(i + 1),
        ])
      );
      const showDividers = view === 'wildcard' && !sort;

      return (
        <React.Fragment key={groupKey ?? 'all'}>
          {view === 'division' && groupKey && (
            <tr className={styles.groupHeader}>
              <th colSpan={totalColumns} className="bg-slate-200 dark:bg-slate-800">
                {divisionNames[groupKey] || conferenceNames[groupKey] || groupKey}
              </th>
            </tr>
          )}
          {applySort(rows).map((team, i) =>
            renderTeamRow(
              team,
              rankByTeam.get(team.teamAbbrev.default) ?? '',
              showDividers && [2, 5, 7].includes(i) ? 'border-double border-b-4' : ''
            )
          )}
        </React.Fragment>
      );
    });

  const headerBg = 'bg-slate-200 dark:bg-slate-800';

  return (
    <div className={`${styles.scroller} scrollbar-hidden`}>
      <table className={styles.standingsTable}>
        <thead>
          {showRaceColumns && (
            <tr className="text-xs text-nowrap bg-slate-200 dark:bg-slate-800">
              <th colSpan={2} />
              <th
                colSpan={2}
                className="text-center font-medium tracking-wide bg-yellow-100 dark:bg-yellow-900"
              >
                Playoff Race
              </th>
              <th colSpan={columnHeadings.length} />
            </tr>
          )}
          <tr className="text-sm text-nowrap">
            <th className={`w-10 text-center ${headerBg}`}></th>
            <SortableHeader
              sortProps={getSortProps('team')}
              label="Team"
              className={`text-center ${headerBg} ${styles.stickyCol}`}
            />
            {showRaceColumns && (
              <>
                <SortableHeader
                  sortProps={getSortProps('magic')}
                  label={<FontAwesomeIcon icon={faMagicWandSparkles} />}
                  title="Magic Number"
                  className="w-15 text-center bg-blue-100 dark:bg-blue-900"
                />
                <SortableHeader
                  sortProps={getSortProps('tragic')}
                  label={<FontAwesomeIcon icon={faSadTear} />}
                  title="Tragic Number"
                  className="w-15 text-center bg-red-100 dark:bg-red-900"
                />
              </>
            )}
            {columnHeadings.map(({ key, label, title, className }) => (
              <SortableHeader
                key={key}
                sortProps={getSortProps(key)}
                label={label}
                title={title}
                className={`${className} text-center ${headerBg}`}
              />
            ))}
          </tr>
        </thead>
        <tbody>{renderBodyRows()}</tbody>
      </table>
    </div>
  );
};

export default StandingsTable;
