'use client';

import React from 'react';
import TeamLogo from '@/app/components/TeamLogo';
import SortableHeader from '@/app/components/SortableHeader';
import statsStyles from '@/app/components/StatsTable.module.scss';
import { formatSeason, formatStat } from '@/app/utils/formatters';
import { parseTimeToSeconds, useRowPin, useTableSort } from '@/app/hooks/useTableSort';
import type { SortColumns, SortValue } from '@/app/hooks/useTableSort';

type StatHeader = {
  key: string;
  label: string;
  title: string;
  altKey?: string;
  precision?: number;
};

export interface PlayerSeasonTotals {
  season: string | number;
  leagueAbbrev: string;
  gameTypeId: number;
  teamName?: { default?: string };
  [stat: string]: string | number | { default?: string } | undefined;
}

interface PlayerStatsTableProps {
  tableId: string;
  stats: PlayerSeasonTotals[];
  statHeaders: readonly StatHeader[];
  showLeague: boolean;
  headerColorClass: string;
  headerStyle?: React.CSSProperties;
}

const teamNameOf = (season: PlayerSeasonTotals) =>
  typeof season.teamName === 'object' && season.teamName !== null
    ? season.teamName.default
    : undefined;

const statValueOf = (season: PlayerSeasonTotals, key: string, altKey?: string) => {
  const primaryVal = season[key];
  const altVal = altKey ? season[altKey] : undefined;
  if (typeof primaryVal === 'number' || typeof primaryVal === 'string') {
    return primaryVal;
  }
  if (typeof altVal === 'number' || typeof altVal === 'string') {
    return altVal;
  }

  return undefined;
};

const toSortValue = (value: string | number | undefined): SortValue =>
  typeof value === 'string' && value.includes(':') ? parseTimeToSeconds(value) : value;

const PlayerStatsTable: React.FC<PlayerStatsTableProps> = ({
  tableId,
  stats,
  statHeaders,
  showLeague,
  headerColorClass,
  headerStyle,
}) => {
  const visibleHeaders = statHeaders.filter((h) => {
    const key = h.key as string;
    const altKey = h.altKey;
    const present = stats.some(
      (season) =>
        Object.prototype.hasOwnProperty.call(season, key) ||
        (altKey && Object.prototype.hasOwnProperty.call(season, altKey))
    );

    return present;
  });

  const columns: SortColumns<PlayerSeasonTotals> = {
    season: { accessor: (s) => Number(s.season), defaultDir: 'asc' },
    team: { accessor: teamNameOf, defaultDir: 'asc' },
    league: { accessor: (s) => s.leagueAbbrev, defaultDir: 'asc' },
  };
  visibleHeaders.forEach(({ key, altKey }) => {
    columns[key] = {
      accessor: (s) => toSortValue(statValueOf(s, key, altKey)),
      defaultDir: key === 'goalsAgainstAvg' ? 'asc' : 'desc',
    };
  });

  const { sortedRows, sort, getSortProps } = useTableSort({ id: tableId, columns, rows: stats });
  const { getPinProps } = useRowPin();
  const cellClass = (key: string, base: string) =>
    sort?.key === key ? `${base} ${statsStyles.sorted}` : base;

  return (
    <div className={statsStyles.scroller}>
      <table className={statsStyles.statsTable}>
        <thead>
          <tr className={`text-xs border ${headerColorClass}`}>
            <SortableHeader
              sortProps={getSortProps('season')}
              label="Season"
              className="p-2 text-center"
              style={headerStyle}
            />
            <SortableHeader
              sortProps={getSortProps('team')}
              label="Team"
              className={`p-2 text-left ${statsStyles.stickyCol}`}
              style={headerStyle}
            />
            {showLeague && (
              <SortableHeader
                sortProps={getSortProps('league')}
                label="League"
                className="p-2 text-left"
                style={headerStyle}
              />
            )}
            {visibleHeaders.map((h) => (
              <SortableHeader
                key={h.key}
                sortProps={getSortProps(h.key)}
                label={h.label}
                title={h.title}
                className={`p-2 text-center ${headerColorClass}`}
                style={headerStyle}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((season) => {
            const teamName = teamNameOf(season);
            const rowId = stats.indexOf(season);

            return (
              <tr key={rowId} {...getPinProps(rowId)}>
                <td className={cellClass('season', 'p-2 border text-center')}>
                  {formatSeason(season.season)}
                </td>
                <td className={cellClass('team', statsStyles.stickyCol)}>
                  <div className="flex gap-1 items-center">
                    {season.leagueAbbrev === 'NHL' && (
                      <TeamLogo
                        team={teamName}
                        className="h-8 w-8 hidden md:block"
                        alt={String(teamName)}
                      />
                    )}
                    {teamName}
                  </div>
                </td>
                {showLeague && (
                  <td className={cellClass('league', 'text-left')}>{season.leagueAbbrev}</td>
                )}
                {visibleHeaders.map((h) => {
                  const value = statValueOf(season, h.key, h.altKey);

                  const content = (() => {
                    if (value === undefined) {
                      return '--';
                    }
                    if (h.key === 'plusMinus') {
                      const n = typeof value === 'number' ? value : Number(value);
                      if (Number.isNaN(n)) {
                        return '--';
                      }

                      return n > 0 ? `+${n}` : `${n}`;
                    }

                    return formatStat(value, h.precision);
                  })();

                  return (
                    <td key={h.key} className={cellClass(h.key, 'p-2 border text-center text-xs')}>
                      {content}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default PlayerStatsTable;
