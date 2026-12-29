'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import TeamLogo from './TeamLogo';
import Headshot from './Headshot';
import {
  formatLocalizedDate,
  formatOrdinalNumber,
  formatSeriesStatus,
  formatStat,
  formatStatValue,
  formatTextColorByBackgroundColor,
} from '@/app/utils/formatters';
import { isGameFinal, PLAYER_STATS, STAT_CONTEXT } from '@/app/utils/constants';
import type { GameTeam } from '@/app/types/game';

interface Name {
  default?: string;
}

interface Leader {
  playerId: number | string;
  headshot?: string;
  firstName?: Name;
  lastName?: Name;
  sweaterNumber?: number | string;
  positionCode?: string;
  value?: number | string;
}

interface Goalie extends Leader {
  record?: string;
  gaa?: number;
  savePctg?: number;
}

export interface PreviewMatchup {
  skaterComparison?: {
    contextLabel?: string;
    leaders?: { category: string; awayLeader?: Leader; homeLeader?: Leader }[];
  };
  goalieComparison?: {
    awayTeam?: { leaders?: Goalie[] };
    homeTeam?: { leaders?: Goalie[] };
  };
}

interface SeriesGame {
  id?: number | string;
  gameState?: string;
  startTimeUTC?: string;
  awayTeam: { abbrev: string; score?: number };
  homeTeam: { abbrev: string; score?: number };
  gameOutcome?: { lastPeriodType?: string };
}

interface Last10Team {
  record?: string;
  streakType?: string;
  streak?: string | number;
  pastGameResults?: { gameResult?: string; opponentAbbrev?: string }[];
}

export interface PreviewRightRail {
  seasonSeries?: unknown[];
  seasonSeriesWins?: { homeTeamWins: number; awayTeamWins: number; neededToWin: number };
  last10Record?: { awayTeam?: Last10Team; homeTeam?: Last10Team };
  teamSeasonStats?: {
    contextLabel?: string;
    awayTeam?: Record<string, number | undefined>;
    homeTeam?: Record<string, number | undefined>;
  } | null;
}

interface Side {
  team: GameTeam;
  color: string;
}

interface GameCompanionPreviewProps {
  gameId?: number | string;
  away: Side;
  home: Side;
  matchup?: PreviewMatchup;
  rightRail?: PreviewRightRail | null;
}

const headingClass = 'mb-[1.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400';
const emptyClass = 'text-[2.4vh] text-slate-500';
const sectionClass = 'flex min-h-0 flex-col overflow-hidden rounded-xl bg-white/[0.04] p-[3vh]';

const SEASON_STATS = [
  { stat: 'ppPctg', label: 'Power Play' },
  { stat: 'pkPctg', label: 'Penalty Kill' },
  { stat: 'faceoffWinningPctg', label: 'Faceoffs' },
  { stat: 'goalsForPerGamePlayed', label: 'Goals For / GP' },
  { stat: 'goalsAgainstPerGamePlayed', label: 'Goals Against / GP' },
] as const;

const WIN_RESULTS = ['W', 'OTW', 'SOW'];
const POINT_RESULTS = ['OTL', 'SOL'];

const leaderName = (p: Leader) =>
  `${p.firstName?.default?.[0] ?? ''}. ${p.lastName?.default ?? ''}`;

const formatSeasonStat = (stat: (typeof SEASON_STATS)[number]['stat'], value: number) =>
  stat.endsWith('PerGamePlayed') ? value.toFixed(2) : formatStatValue(stat, value);

const GameCompanionPreview: React.FC<GameCompanionPreviewProps> = ({
  gameId,
  away,
  home,
  matchup,
  rightRail,
}) => {
  const series = (rightRail?.seasonSeries || []) as SeriesGame[];
  const seriesStatus = formatSeriesStatus(
    { awayTeam: away.team, homeTeam: home.team },
    rightRail || {}
  );
  const last10 = [
    { ...away, record: rightRail?.last10Record?.awayTeam },
    { ...home, record: rightRail?.last10Record?.homeTeam },
  ];
  const leaders = (matchup?.skaterComparison?.leaders || []).filter(
    (l) => l.awayLeader || l.homeLeader
  );
  const contextLabel = matchup?.skaterComparison?.contextLabel as
    | keyof typeof STAT_CONTEXT
    | undefined;
  const goalies = [
    { ...away, goalies: matchup?.goalieComparison?.awayTeam?.leaders || [] },
    { ...home, goalies: matchup?.goalieComparison?.homeTeam?.leaders || [] },
  ];
  const seasonStats = rightRail?.teamSeasonStats;

  // Every meeting stays listed; Last 10 sheds opponent labels, then its result chips, until the
  // column fits.
  const seriesSectionRef = useRef<HTMLElement>(null);
  const [last10Density, setLast10Density] = useState(0);

  useLayoutEffect(() => {
    const el = seriesSectionRef.current;
    if (el && last10Density < 2 && el.scrollHeight > el.clientHeight + 1) {
      setLast10Density((d) => d + 1);
    }
  }, [last10Density, rightRail]);

  useEffect(() => {
    const el = seriesSectionRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => setLast10Density(0));
    observer.observe(el);

    return () => observer.disconnect();
  }, [series.length]);

  const renderLeader = (p: Leader | undefined, team: GameTeam, isHome: boolean) =>
    p ? (
      <div
        className={`flex min-w-0 flex-1 items-center gap-[0.6vw] ${isHome ? 'flex-row-reverse text-right' : ''}`}
      >
        <Headshot
          src={p.headshot}
          alt={leaderName(p)}
          team={team.abbrev}
          size="4"
          className="h-[4vh] w-[4vh] shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[2.1vh] font-semibold" title={leaderName(p)}>
            {leaderName(p)}
          </div>
          <div className="text-[1.7vh] text-slate-400">
            #{p.sweaterNumber} · {p.positionCode}
          </div>
        </div>
      </div>
    ) : (
      <div className="flex-1" />
    );

  return (
    <>
      <section ref={seriesSectionRef} className={sectionClass}>
        <h2 className={headingClass}>
          {series[0] && (series[0] as { gameType?: number }).gameType === 3
            ? 'Playoff Series'
            : 'Season Series'}
        </h2>
        {seriesStatus && <div className="mb-[1vh] text-[2.4vh] font-semibold">{seriesStatus}</div>}
        <ul className="mb-[2vh] shrink-0 space-y-[0.2vh]">
          {series.map((g, i) => {
            const played = isGameFinal(g.gameState);
            const isThisGame = String(g.id) === String(gameId);
            const awayWon = (g.awayTeam.score ?? 0) > (g.homeTeam.score ?? 0);
            const outcome = g.gameOutcome?.lastPeriodType;
            const renderSide = (side: SeriesGame['awayTeam'], won: boolean) => (
              <span
                className={`flex min-w-0 items-center gap-[0.5vw] ${
                  !played ? 'font-semibold' : won ? 'font-bold' : 'text-slate-500'
                }`}
              >
                <TeamLogo
                  team={side.abbrev}
                  colorMode="dark"
                  noLink
                  className={`h-[2.6vh] w-[2.6vh] shrink-0 ${played && !won ? 'opacity-50' : ''}`}
                />
                <span>{side.abbrev}</span>
                {played && (
                  <span className="ml-auto pr-[0.8vw] text-[2.4vh] tabular-nums">{side.score}</span>
                )}
              </span>
            );

            return (
              <li
                key={g.id ?? i}
                className={`grid grid-cols-[4.5vw_minmax(0,1fr)_minmax(0,1fr)_5vw] items-center rounded-md px-[0.6vw] py-[0.2vh] text-[2.1vh] ${
                  isThisGame ? 'bg-white/10' : ''
                } ${!played && !isThisGame ? 'text-slate-300' : ''}`}
              >
                <span className="text-[1.8vh] text-slate-400">
                  {g.startTimeUTC ? formatLocalizedDate(g.startTimeUTC, 'MMM D') : ''}
                </span>
                {renderSide(g.awayTeam, awayWon)}
                {renderSide(g.homeTeam, !awayWon)}
                <span className="text-right text-[1.6vh] font-semibold uppercase text-slate-400">
                  {played
                    ? outcome && outcome !== 'REG'
                      ? `F/${outcome}`
                      : 'Final'
                    : isThisGame
                      ? 'This game'
                      : g.startTimeUTC
                        ? formatLocalizedDate(g.startTimeUTC, 'h:mm A')
                        : ''}
                </span>
              </li>
            );
          })}
        </ul>

        <h2 className={`${headingClass} shrink-0`}>Last 10 Games</h2>
        {last10.every(({ record }) => !record?.record) && (
          <div className={emptyClass}>Not available yet.</div>
        )}
        <div className="shrink-0 space-y-[1.2vh]">
          {last10
            .filter(({ record }) => record?.record)
            .map(({ team, color, record }) => (
              <div key={team.abbrev}>
                <div className="flex items-center gap-[0.6vw]">
                  <TeamLogo
                    team={team.abbrev}
                    colorMode="dark"
                    noLink
                    className="h-[3vh] w-[3vh] shrink-0"
                  />
                  <span className="text-[2.2vh] font-bold">{team.abbrev}</span>
                  <span className="ml-auto text-[2.2vh] font-semibold tabular-nums">
                    {record?.record}
                  </span>
                  {record?.streakType && (
                    <span className="text-[2vh] text-slate-400">
                      {record.streakType}
                      {record.streak}
                    </span>
                  )}
                </div>
                {last10Density < 2 && (
                  <ol className="mt-[0.6vh] grid grid-cols-10 gap-[0.3vw]">
                    {(record?.pastGameResults || []).map((r, i) => {
                      const result = r.gameResult || '';
                      const won = WIN_RESULTS.includes(result);
                      const point = POINT_RESULTS.includes(result);

                      return (
                        <li
                          key={i}
                          title={`${result} vs ${r.opponentAbbrev}`}
                          className="flex min-w-0 flex-col items-center"
                        >
                          <span
                            className={`flex h-[3vh] w-full items-center justify-center overflow-hidden rounded-sm border-2 text-[1.25vh] font-bold leading-none ${
                              won || point ? '' : 'border-transparent bg-slate-800 text-slate-400'
                            }`}
                            style={
                              won
                                ? {
                                    backgroundColor: color,
                                    borderColor: color,
                                    color: formatTextColorByBackgroundColor(color),
                                  }
                                : point
                                  ? { borderColor: color }
                                  : undefined
                            }
                          >
                            {result}
                          </span>
                          {last10Density < 1 && (
                            <span className="mt-[0.2vh] text-[1.3vh] leading-none text-slate-500">
                              {r.opponentAbbrev}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            ))}
        </div>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>
          Players to Watch
          {contextLabel && STAT_CONTEXT[contextLabel] && (
            <span className="normal-case tracking-normal"> · {STAT_CONTEXT[contextLabel]}</span>
          )}
        </h2>
        {leaders.length === 0 && <div className={emptyClass}>Not available yet.</div>}
        <ul className="mb-[2.5vh] shrink-0 space-y-[1.2vh]">
          {leaders.map((l) => (
            <li key={l.category} className="flex items-center gap-[0.6vw]">
              {renderLeader(l.awayLeader, away.team, false)}
              <div className="w-[6vw] shrink-0 text-center">
                <div className="text-[1.4vh] font-semibold uppercase tracking-wider text-slate-500">
                  {PLAYER_STATS[l.category as keyof typeof PLAYER_STATS] || l.category}
                </div>
                <div className="grid grid-cols-2 text-[3.4vh] font-black leading-none tabular-nums">
                  <span>{l.awayLeader?.value}</span>
                  <span>{l.homeLeader?.value}</span>
                </div>
              </div>
              {renderLeader(l.homeLeader, home.team, true)}
            </li>
          ))}
        </ul>

        <h2 className={headingClass}>Goaltenders</h2>
        {goalies.every(({ goalies: g }) => g.length === 0) && (
          <div className={emptyClass}>Not available yet.</div>
        )}
        <div className="grid min-h-0 grid-cols-2 gap-[1.5vw]">
          {goalies
            .filter(({ goalies: g }) => g.length > 0)
            .map(({ team, color, goalies: list }) => (
              <ul key={team.abbrev} className="min-w-0 space-y-[0.6vh]">
                <li
                  className="flex items-center gap-[0.6vw] border-b-2 pb-[0.4vh]"
                  style={{ borderColor: color }}
                >
                  <TeamLogo
                    team={team.abbrev}
                    colorMode="dark"
                    noLink
                    className="h-[3vh] w-[3vh] shrink-0"
                  />
                  <span className="text-[2.2vh] font-bold">{team.abbrev}</span>
                </li>
                {list.slice(0, 2).map((g) => (
                  <li key={g.playerId} className="leading-tight">
                    <div className="truncate text-[2.2vh] font-semibold">{leaderName(g)}</div>
                    <div className="truncate text-[1.8vh] tabular-nums text-slate-400">
                      {g.record} · {formatStat(g.gaa, 2)} GAA · {formatStat(g.savePctg, 3)}
                    </div>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      </section>

      <section className={sectionClass}>
        <h2 className={headingClass}>Season Stats</h2>
        {!seasonStats?.awayTeam || !seasonStats?.homeTeam ? (
          <div className={emptyClass}>Not available yet.</div>
        ) : (
          <div className="space-y-[2.2vh]">
            {SEASON_STATS.map(({ stat, label }) => {
              const awayValue = Number(seasonStats.awayTeam?.[stat]) || 0;
              const homeValue = Number(seasonStats.homeTeam?.[stat]) || 0;
              const total = awayValue + homeValue;
              const awayPct = total > 0 ? (awayValue / total) * 100 : 50;
              const renderValue = (side: 'awayTeam' | 'homeTeam', value: number) => {
                const rank = seasonStats[side]?.[`${stat}Rank`];

                return (
                  <div className={side === 'homeTeam' ? 'text-right' : ''}>
                    <span className="text-[2.8vh] font-bold leading-tight tabular-nums">
                      {formatSeasonStat(stat, value)}
                    </span>
                    {rank ? (
                      <div className="text-[1.6vh] leading-tight text-slate-500">
                        {formatOrdinalNumber(rank)}
                      </div>
                    ) : null}
                  </div>
                );
              };

              return (
                <div
                  key={stat}
                  className="grid grid-cols-[6vw_minmax(0,1fr)_6vw] items-center gap-[1vw]"
                >
                  {renderValue('awayTeam', awayValue)}
                  <div>
                    <div className="mb-[0.6vh] text-center text-[1.6vh] font-semibold uppercase tracking-wider text-slate-500">
                      {label}
                    </div>
                    <div className="flex h-[0.8vh] overflow-hidden rounded-full">
                      <div style={{ width: `${awayPct}%`, backgroundColor: away.color }} />
                      <div style={{ width: `${100 - awayPct}%`, backgroundColor: home.color }} />
                    </div>
                  </div>
                  {renderValue('homeTeam', homeValue)}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
};

export default GameCompanionPreview;
