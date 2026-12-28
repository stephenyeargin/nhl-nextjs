'use client';

import React from 'react';
import PlayerLink from '@/app/components/PlayerLink';
import Headshot from '@/app/components/Headshot';
import { formatStat, formatTextColorByBackgroundColor } from '@/app/utils/formatters';
import SortableHeader from '@/app/components/SortableHeader';
import { parseTimeToSeconds, useRowPin, useTableSort } from '@/app/hooks/useTableSort';
import type { SortColumns, SortValue } from '@/app/hooks/useTableSort';
import styles from '@/app/components/StatsTable.module.scss';
import { getTeamDataByAbbreviation } from '../utils/teamData';
import type { LocalizedString } from '@/app/types/content';
interface PlayerStats {
  playerId: number | string;
  sweaterNumber?: number;
  headshot?: string;
  name?: LocalizedString;
  firstName?: LocalizedString;
  lastName?: LocalizedString;
  [key: string]: unknown; // dynamic stat fields
}
interface StatsTableProps {
  stats: PlayerStats[];
  tableId: string;
  team?: string;
}

const playerName = (player: PlayerStats) =>
  player.name?.default || `${player.firstName?.default} ${player.lastName?.default}`;

const toSortValue = (value: unknown, unit?: string): SortValue => {
  if (unit === 'time' || (typeof value === 'string' && value.includes(':'))) {
    return parseTimeToSeconds(value);
  }
  if (typeof value === 'number' || typeof value === 'string') {
    return value;
  }

  return null;
};

const StatsTable: React.FC<StatsTableProps> = (props) => {
  if (!props.stats || props.stats.length === 0) {
    return null;
  }

  return <SortableStatsTable {...props} />;
};

const SortableStatsTable: React.FC<StatsTableProps> = ({ stats, tableId, team }) => {
  // Add team color if given
  let headerStyle: React.CSSProperties = {};
  if (team) {
    const { teamColor } = getTeamDataByAbbreviation(team, true);
    headerStyle = {
      backgroundColor: teamColor,
      color: formatTextColorByBackgroundColor(teamColor),
    };
  }

  // Get all possible stats in the set
  const properties = new Set<string>();
  stats.forEach((player) => {
    Object.keys(player).forEach((key) => properties.add(key));
  });
  const statsAvailable = Array.from(properties);

  const statHeaders = [
    { key: 'position', label: 'POS', title: 'Position', altKey: 'positionCode' },
    { key: 'gamesPlayed', label: 'GP', title: 'Games Played' },
    { key: 'wins', label: 'W', title: 'Wins' },
    { key: 'losses', label: 'L', title: 'Losses' },
    { key: 'otLosses', label: 'OT', title: 'Overtime Losses', altKey: 'overtimeLosses' },
    { key: 'shotsAgainst', label: 'SA', title: 'Shots Against' },
    { key: 'saves', label: 'SV', title: 'Saves' },
    { key: 'goalsAgainst', label: 'GA', title: 'Goals Against' },
    {
      key: 'savePctg',
      label: 'SV%',
      title: 'Save Percentage',
      altKey: 'savePercentage',
      precision: 3,
    },
    {
      key: 'goalsAgainstAvg',
      label: 'GAA',
      title: 'Goals Against Average',
      altKey: 'goalsAgainstAverage',
      precision: 3,
    },
    { key: 'shutouts', label: 'SO', title: 'Shutouts' },
    { key: 'goals', label: 'G', title: 'Goals Scored' },
    { key: 'assists', label: 'A', title: 'Assists' },
    { key: 'points', label: 'P', title: 'Points' },
    { key: 'plusMinus', label: '+/-', title: 'Plus/Minus', unit: 'plusMinus' },
    { key: 'pim', label: 'PIM', title: 'Penalty Minutes', altKey: 'penaltyMinutes' },
    { key: 'powerPlayGoals', label: 'PPG', title: 'Power Play Goals' },
    { key: 'gameWinningGoals', label: 'GWG', title: 'Game-Winning Goals' },
    { key: 'shots', label: 'S', title: 'Shots on Goal', altKey: 'sog' },
    { key: 'hits', label: 'H', title: 'Hits' },
    { key: 'shifts', label: 'SH', title: 'Shifts' },
    { key: 'takeaways', label: 'TA', title: 'Takeaways' },
    { key: 'giveaways', label: 'GA', title: 'Giveaways' },
    { key: 'avgTimeOnIce', label: 'TOI/G', title: 'Time On Ice per Game' },
    {
      key: 'faceoffWinPctg',
      label: 'FO%',
      title: 'Faceoff Win Percentage',
      altKey: 'faceoffWinningPctg',
      precision: 3,
    },
    { key: 'timeOnIce', label: 'TOI', title: 'Time On Ice', altKey: 'toi', unit: 'time' },
  ];

  const visibleHeaders = statHeaders.filter(
    ({ key, altKey }) => statsAvailable.includes(key) || (altKey && statsAvailable.includes(altKey))
  );

  const columns: SortColumns<PlayerStats> = {
    number: { accessor: (p) => p.sweaterNumber, defaultDir: 'asc' },
    name: {
      accessor: (p) => p.lastName?.default || p.name?.default?.replace(/^\S+\s+/, ''),
      defaultDir: 'asc',
    },
  };
  visibleHeaders.forEach(({ key, altKey, unit }) => {
    columns[key] = {
      accessor: (p) => toSortValue(p[key] !== undefined ? p[key] : p[altKey as string], unit),
      defaultDir: key === 'position' || key === 'goalsAgainstAvg' ? 'asc' : 'desc',
    };
  });

  const { sortedRows, sort, getSortProps } = useTableSort({ id: tableId, columns, rows: stats });
  const { getPinProps } = useRowPin();
  const cellClass = (key: string, base: string) =>
    sort?.key === key ? `${base} ${styles.sorted}` : base;

  const renderHeader = () => (
    <tr>
      <SortableHeader
        sortProps={getSortProps('number')}
        label="#"
        className="text-center"
        style={headerStyle}
      />
      <SortableHeader
        sortProps={getSortProps('name')}
        label="Name"
        className={`text-left ${styles.stickyCol}`}
        style={headerStyle}
      />
      {visibleHeaders.map(({ key, label, title }) => (
        <SortableHeader
          key={key}
          sortProps={getSortProps(key)}
          label={label}
          title={title}
          className="text-center"
          style={headerStyle}
        />
      ))}
    </tr>
  );

  const renderRow = (skater: PlayerStats) => (
    <tr key={skater.playerId} {...getPinProps(skater.playerId)}>
      <td className={cellClass('number', 'text-center w-10')}>
        {skater.sweaterNumber ? (
          <PlayerLink playerId={skater.playerId} className="font-bold">
            {skater.sweaterNumber}
          </PlayerLink>
        ) : (
          <Headshot
            playerId={skater.playerId}
            src={skater.headshot}
            alt={playerName(skater)}
            size="2"
            className="mx-auto"
            team={team}
          />
        )}
      </td>
      <td className={cellClass('name', `text-left text-nowrap ${styles.stickyCol}`)}>
        <PlayerLink playerId={skater.playerId} className="font-bold">
          {playerName(skater)}
        </PlayerLink>
      </td>
      {visibleHeaders.map(({ key, altKey, precision, unit }) => (
        <td key={key} className={cellClass(key, 'text-center')}>
          {formatStat(
            skater[key] !== undefined ? skater[key] : skater[altKey as string],
            precision,
            unit
          )}
        </td>
      ))}
    </tr>
  );

  return (
    <div className={styles.scroller}>
      <table className={styles.statsTable}>
        <thead>{renderHeader()}</thead>
        <tbody>{sortedRows.map(renderRow)}</tbody>
      </table>
    </div>
  );
};

export default StatsTable;
