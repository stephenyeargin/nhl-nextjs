'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCompress, faExpand, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useGameContext } from '@/app/contexts/GameContext';
import GameClock from './GameClock';
import GameCompanionSummary, { type ThreeStar } from './GameCompanionSummary';
import TeamLogo from './TeamLogo';
import Headshot from './Headshot';
import { getTeamDataByAbbreviation } from '@/app/utils/teamData';
import { formatPeriodLabel, formatStatValue } from '@/app/utils/formatters';
import { sortPlaysByTimeRemaining } from '@/app/utils/sortPlays';
import { formatPlayDescription, formatPlayLabel } from '@/app/utils/playDescriptions';
import { PENALTY_DESCRIPTIONS, TEAM_STATS } from '@/app/utils/constants';
import type { Game, GameTeam, PeriodDescriptor } from '@/app/types/game';

interface Name {
  default?: string;
}

interface CompanionGoal {
  playerId?: number;
  headshot?: string;
  firstName?: Name;
  lastName?: Name;
  name?: Name;
  goalsToDate?: number;
  strength?: string;
  teamAbbrev: Name;
  assists?: { firstName?: Name; lastName?: Name; name?: Name }[];
  awayScore?: number;
  homeScore?: number;
  timeInPeriod?: string;
}

interface CompanionPenalty {
  timeInPeriod?: string;
  teamAbbrev?: Name;
  committedByPlayer?: { default?: string; firstName?: Name; lastName?: Name };
  duration?: number;
  descKey?: string;
}

interface IcePlayer {
  playerId: number;
  name?: Name;
  sweaterNumber?: number;
  positionCode?: string;
  totalSOI?: number;
  secondsRemaining?: number;
}

interface IceGroup {
  forwards?: IcePlayer[];
  defensemen?: IcePlayer[];
  goalies?: IcePlayer[];
  penaltyBox?: IcePlayer[];
}

interface CompanionSummary {
  iceSurface?: { awayTeam?: IceGroup; homeTeam?: IceGroup };
  scoring?: { periodDescriptor: PeriodDescriptor; goals?: CompanionGoal[] }[];
  threeStars?: unknown[];
  penalties?: { periodDescriptor?: PeriodDescriptor; penalties?: CompanionPenalty[] }[];
}

interface Play {
  eventId?: number;
  typeDescKey?: string;
  periodDescriptor?: PeriodDescriptor;
  timeInPeriod?: string;
  timeRemaining?: string;
  sortOrder?: number;
  details?: Record<string, unknown>;
}

interface RosterSpot {
  playerId?: number;
  firstName?: Name;
  lastName?: Name;
  sweaterNumber?: number;
}

interface TeamStat {
  category?: string;
  awayValue?: number | string;
  homeValue?: number | string;
}

const REFRESH_MS = 15 * 1000;
const GOAL_ALERT_MS = 12 * 1000;
const IDLE_MS = 3 * 1000;
const NOISE_EVENTS = ['game-scheduled', 'period-official'];
const FADE = '[mask-image:linear-gradient(to_bottom,black_80%,transparent)]';
const STAT_ROWS: (keyof typeof TEAM_STATS)[] = [
  'faceoffWinningPctg',
  'hits',
  'blockedShots',
  'pim',
];

const goalName = (goal: CompanionGoal) =>
  goal.name?.default || `${goal.firstName?.default ?? ''} ${goal.lastName?.default ?? ''}`.trim();

const formatSeconds = (total = 0) =>
  `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;

const BACKGROUND = '#020617';
const MIN_CONTRAST = 3;
const HEX = /^#[0-9a-f]{6}$/i;

const teamColor = (team: GameTeam, isHome: boolean) =>
  getTeamDataByAbbreviation(team.abbrev, isHome)?.teamColor || '#334155';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (hex: string) => (luminance(hex) + 0.05) / (luminance(BACKGROUND) + 0.05);

const lighten = (hex: string, amount: number) =>
  `#${[1, 3, 5]
    .map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16);

      return Math.round(c + (255 - c) * amount)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;

// Team colors used as thin accents (bars, borders) on the dark background need enough contrast.
export const accentColor = (team: GameTeam, isHome: boolean) => {
  const { teamColor: primary, secondaryTeamColor: secondary } =
    getTeamDataByAbbreviation(team.abbrev, isHome) || {};
  const candidates = [primary, secondary].filter((c): c is string => HEX.test(c || ''));
  const readable = candidates.find((c) => contrast(c) >= MIN_CONTRAST);
  if (readable) {
    return readable;
  }
  const base = candidates[0] || '#334155';
  for (let amount = 0.1; amount < 1; amount += 0.1) {
    const lighter = lighten(base, amount);
    if (contrast(lighter) >= MIN_CONTRAST) {
      return lighter;
    }
  }

  return '#94a3b8';
};

const FadeList: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className = '',
  children,
}) => {
  const ref = useRef<HTMLUListElement>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const check = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    check();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(check);
    observer.observe(el);

    return () => observer.disconnect();
  });

  return (
    <ul ref={ref} className={`min-h-0 overflow-hidden ${overflowing ? FADE : ''} ${className}`}>
      {children}
    </ul>
  );
};

const useWakeLock = () => {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => {
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null;
      } catch {
        lock = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquire();
      }
    };
    acquire();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      lock?.release().catch(() => undefined);
    };
  }, []);
};

const usePlayByPlay = (gameId: string | number | undefined, live: boolean) => {
  const [plays, setPlays] = useState<Play[]>([]);
  const [roster, setRoster] = useState<RosterSpot[]>([]);

  useEffect(() => {
    if (!gameId) {
      return;
    }
    const load = async () => {
      try {
        const res = await fetch(`/api/nhl/gamecenter/${gameId}/play-by-play`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          return;
        }
        const data = await res.json();
        setPlays(sortPlaysByTimeRemaining((data.plays || []) as Play[]));
        setRoster((data.rosterSpots || []) as RosterSpot[]);
      } catch (error) {
        console.error('Error fetching play-by-play:', error);
      }
    };
    load();
    if (!live) {
      return;
    }
    const id = setInterval(load, REFRESH_MS);

    return () => clearInterval(id);
  }, [gameId, live]);

  return { plays, roster };
};

interface GameCompanionProps {
  onClose: () => void;
}

const GameCompanion: React.FC<GameCompanionProps> = ({ onClose }) => {
  const { gameData } = useGameContext();
  const game = gameData?.game as Game | undefined;
  const live = ['LIVE', 'CRIT', 'PRE'].includes(game?.gameState || '');
  const { plays, roster } = usePlayByPlay(game?.id, live);
  const [idle, setIdle] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [goalAlert, setGoalAlert] = useState<{ team: GameTeam; isHome: boolean } | null>(null);
  const lastScore = useRef<{ away: number; home: number } | null>(null);

  useWakeLock();

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      }
      if (e.key === 'f' || e.key === 'F') {
        if (document.fullscreenElement) {
          document.exitFullscreen();
        } else {
          document.documentElement.requestFullscreen?.().catch(() => undefined);
        }
      }
    };
    onChange();
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    window.addEventListener('mousemove', wake);
    window.addEventListener('touchstart', wake);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('touchstart', wake);
    };
  }, []);

  const awayScore = game?.awayTeam?.score ?? 0;
  const homeScore = game?.homeTeam?.score ?? 0;

  useEffect(() => {
    if (!game) {
      return;
    }
    const prev = lastScore.current;
    lastScore.current = { away: awayScore, home: homeScore };
    if (!prev || !['LIVE', 'CRIT'].includes(game.gameState || '')) {
      return;
    }
    if (awayScore > prev.away) {
      setGoalAlert({ team: game.awayTeam, isHome: false });
    } else if (homeScore > prev.home) {
      setGoalAlert({ team: game.homeTeam, isHome: true });
    }
  }, [awayScore, homeScore, game]);

  useEffect(() => {
    if (!goalAlert) {
      return;
    }
    const timer = setTimeout(() => setGoalAlert(null), GOAL_ALERT_MS);

    return () => clearTimeout(timer);
  }, [goalAlert]);

  if (!game) {
    return null;
  }

  const { awayTeam, homeTeam, clock, periodDescriptor, situation, gameState } = game;
  const summary = game.summary as CompanionSummary | undefined;
  const awayColor = accentColor(awayTeam, false);
  const homeColor = accentColor(homeTeam, true);
  const isLive = ['LIVE', 'CRIT'].includes(gameState || '');
  const isFinal = ['FINAL', 'OFF'].includes(gameState || '');
  const showSummary = isFinal || (isLive && Boolean(clock?.inIntermission));

  const goals = (summary?.scoring || [])
    .flatMap((p) => (p.goals || []).map((g) => ({ ...g, period: p.periodDescriptor })))
    .reverse();
  const latestGoal = goals[0];

  const penalties = (summary?.penalties || [])
    .flatMap((p, i) =>
      (p.penalties || []).map((pen) => ({
        ...pen,
        period: p.periodDescriptor ?? { ...periodDescriptor, number: i + 1 },
      }))
    )
    .reverse();

  const rawStats = ((gameData?.rightRail?.teamGameStats as TeamStat[] | undefined) ??
    (gameData?.story?.summary?.teamGameStats as TeamStat[] | undefined) ??
    []) as TeamStat[];
  const stats = Object.fromEntries(rawStats.map((s) => [s.category, s]));

  const linescore = gameData?.rightRail?.linescore;

  const teamById = (id: unknown) =>
    id === awayTeam.id ? awayTeam : id === homeTeam.id ? homeTeam : undefined;

  const iceSurface = summary?.iceSurface;
  const iceSides = [
    { team: awayTeam, group: iceSurface?.awayTeam, isHome: false },
    { team: homeTeam, group: iceSurface?.homeTeam, isHome: true },
  ];
  const showOnIce =
    isLive &&
    !clock?.inIntermission &&
    iceSides.some(({ group }) => (group?.forwards?.length ?? 0) + (group?.defensemen?.length ?? 0));
  const penaltyBox = iceSides
    .flatMap(({ team, group }) => (group?.penaltyBox || []).map((player) => ({ team, player })))
    .sort((a, b) => (a.player.secondsRemaining ?? 0) - (b.player.secondsRemaining ?? 0));

  const recentPlays = plays.filter((p) => !NOISE_EVENTS.includes(p.typeDescKey || '')).slice(0, 5);

  const awayStrength = situation?.awayTeam?.strength;
  const homeStrength = situation?.homeTeam?.strength;
  const powerPlayTeam =
    awayStrength && homeStrength && awayStrength !== homeStrength
      ? awayStrength > homeStrength
        ? awayTeam
        : homeTeam
      : undefined;

  const statusLabel = (() => {
    if (isFinal) {
      return `Final${periodDescriptor?.periodType && periodDescriptor.periodType !== 'REG' ? `/${periodDescriptor.periodType}` : ''}`;
    }
    if (gameState === 'PRE') {
      return 'Pregame';
    }
    if (gameState === 'FUT') {
      return 'Upcoming';
    }

    return `${formatPeriodLabel(periodDescriptor)}${clock?.inIntermission ? ' Intermission' : ''}`;
  })();

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };

  const dimmed = (team: GameTeam) =>
    isFinal && (team.score ?? 0) < (team === homeTeam ? awayScore : homeScore) ? 'opacity-50' : '';

  const renderTeamInfo = (team: GameTeam, isHome: boolean) => (
    <div
      className={`flex items-center gap-[1.5vw] ${isHome ? 'flex-row-reverse text-right' : ''} ${dimmed(team)}`}
    >
      <TeamLogo
        team={team.abbrev}
        src={team.logo}
        alt={team.commonName?.default || team.abbrev}
        colorMode="dark"
        noLink
        className="h-[12vh] w-[12vh] shrink-0"
      />
      <div className="min-w-0">
        <div className="text-[2.6vh] font-semibold uppercase tracking-wider text-slate-400">
          {team.placeName?.default}
        </div>
        <div className="truncate text-[4vh] font-black leading-tight">
          {team.commonName?.default?.replace(team.placeName?.default || '', '').trim() ||
            team.abbrev}
        </div>
        {gameState !== 'FUT' && (
          <div className="text-[2.6vh] text-slate-400">SOG {team.sog ?? 0}</div>
        )}
      </div>
    </div>
  );

  const renderScore = (team: GameTeam) => (
    <div className={`text-center text-[17vh] font-black tabular-nums leading-none ${dimmed(team)}`}>
      {gameState === 'FUT' || gameState === 'PRE' ? '' : (team.score ?? 0)}
    </div>
  );

  type PeriodRow = { periodDescriptor?: PeriodDescriptor; away?: number; home?: number };

  const renderPeriodTable = (
    rows: PeriodRow[],
    totals?: { away?: number; home?: number },
    title?: string
  ) => (
    <table className="mb-[2vh] w-full shrink-0 text-center text-[2.6vh] tabular-nums">
      <thead>
        <tr className="text-[2vh] uppercase text-slate-400">
          <th className="text-left font-bold tracking-widest">{title}</th>
          {rows.map((p, i) => (
            <th key={i} className="font-semibold">
              {formatPeriodLabel({ ...periodDescriptor, ...p.periodDescriptor })}
            </th>
          ))}
          <th className="font-semibold">T</th>
        </tr>
      </thead>
      <tbody>
        {(['away', 'home'] as const).map((side) => (
          <tr key={side}>
            <td className="text-left font-bold">
              {(side === 'away' ? awayTeam : homeTeam).abbrev}
            </td>
            {rows.map((p, i) => (
              <td key={i}>{p[side] ?? 0}</td>
            ))}
            <td className="font-black">
              {totals?.[side] ?? rows.reduce((sum, p) => sum + (p[side] ?? 0), 0)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const renderShotsByPeriod = () => {
    const shots = gameData?.rightRail?.shotsByPeriod as PeriodRow[] | undefined;

    return shots && shots.length > 0 ? renderPeriodTable(shots, undefined, 'Shots') : null;
  };

  const renderPenalties = () => (
    <>
      {penalties.length > 0 && (
        <>
          <h2 className="mb-[1vh] mt-[2.5vh] shrink-0 text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
            Penalties
          </h2>
          <FadeList className="space-y-[1.5vh]">
            {penalties.map((pen, i) => (
              <li key={i} className="flex items-center gap-[1vw]">
                <TeamLogo
                  team={pen.teamAbbrev?.default}
                  colorMode="dark"
                  noLink
                  className="h-[4vh] w-[4vh] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[2.4vh] font-semibold">
                    {pen.committedByPlayer?.default ||
                      pen.committedByPlayer?.lastName?.default ||
                      pen.teamAbbrev?.default}
                  </div>
                  <div className="truncate text-[2vh] text-slate-400">
                    {(PENALTY_DESCRIPTIONS as Record<string, string>)[pen.descKey || ''] ||
                      (pen.descKey || '').replace(/-/g, ' ')}
                    {pen.duration ? ` · ${pen.duration} min` : ''}
                  </div>
                </div>
                <span className="shrink-0 self-start text-[2vh] tabular-nums text-slate-400">
                  {pen.timeInPeriod} {formatPeriodLabel({ ...periodDescriptor, ...pen.period })}
                </span>
              </li>
            ))}
          </FadeList>
        </>
      )}
    </>
  );

  const renderScoring = () => (
    <>
      <h2 className="mb-[1.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
        Scoring
      </h2>
      <FadeList className="space-y-[2vh]">
        {goals.length === 0 && <li className="text-[2.6vh] text-slate-500">No goals yet.</li>}
        {goals.map((goal, i) => (
          <li key={i} className="flex items-center gap-[1vw] text-[2.6vh]">
            <TeamLogo
              team={goal.teamAbbrev.default}
              colorMode="dark"
              noLink
              className="h-[5vh] w-[5vh] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-[0.5vw] font-bold">
                <span className="truncate">
                  {goalName(goal)}
                  {goal.goalsToDate ? ` (${goal.goalsToDate})` : ''}
                </span>
                {goal.strength && goal.strength !== 'ev' && (
                  <span className="shrink-0 rounded-sm bg-red-800 px-[0.4vw] text-[2vh] uppercase">
                    {goal.strength}G
                  </span>
                )}
              </div>
              <div className="truncate text-[2vh] text-slate-400">
                {goal.assists && goal.assists.length > 0
                  ? goal.assists.map((a) => a.name?.default || a.lastName?.default).join(', ')
                  : 'Unassisted'}
              </div>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <div className="font-bold">
                {goal.awayScore}-{goal.homeScore}
              </div>
              <div className="text-[2vh] text-slate-400">
                {goal.timeInPeriod} {formatPeriodLabel({ ...periodDescriptor, ...goal.period })}
              </div>
            </div>
          </li>
        ))}
      </FadeList>
      {renderPenalties()}
    </>
  );

  const renderCompactScoring = () => (
    <>
      <h2 className="mb-[1vh] mt-[2.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
        Scoring
      </h2>
      <FadeList className="space-y-[0.8vh]">
        {goals.length === 0 && <li className="text-[2.4vh] text-slate-500">No goals yet.</li>}
        {goals.map((goal, i) => (
          <li key={i} className="flex items-center gap-[0.8vw] text-[2.3vh]">
            <TeamLogo
              team={goal.teamAbbrev.default}
              colorMode="dark"
              noLink
              className="h-[3.5vh] w-[3.5vh] shrink-0"
            />
            <span className="flex min-w-0 flex-1 items-center gap-[0.5vw] font-semibold">
              <span className="truncate">{goalName(goal)}</span>
              {goal.strength && goal.strength !== 'ev' && (
                <span className="shrink-0 rounded-sm bg-red-800 px-[0.4vw] text-[1.8vh] uppercase">
                  {goal.strength}G
                </span>
              )}
            </span>
            <span className="shrink-0 tabular-nums text-slate-400">
              {goal.timeInPeriod} {formatPeriodLabel({ ...periodDescriptor, ...goal.period })}
            </span>
          </li>
        ))}
      </FadeList>
    </>
  );

  const renderOnIce = () => (
    <>
      <h2 className="mb-[1.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
        On Ice
      </h2>
      <div className="grid grid-cols-2 gap-[1.5vw]">
        {iceSides.map(({ team, group, isHome }) => {
          const players = [
            ...(group?.forwards || []),
            ...(group?.defensemen || []),
            ...(group?.goalies || []),
          ];

          return (
            <div key={team.abbrev} className="min-w-0">
              <div
                className="mb-[1vh] flex items-center gap-[0.6vw] border-b-2 pb-[0.6vh]"
                style={{ borderColor: isHome ? homeColor : awayColor }}
              >
                <TeamLogo
                  team={team.abbrev}
                  colorMode="dark"
                  noLink
                  className="h-[3.5vh] w-[3.5vh] shrink-0"
                />
                <span className="text-[2.4vh] font-bold">{team.abbrev}</span>
                {(group?.goalies?.length ?? 0) === 0 && (
                  <span className="rounded-sm bg-red-800 px-[0.4vw] text-[1.8vh] font-bold uppercase">
                    Empty Net
                  </span>
                )}
                <span className="ml-auto text-[1.8vh] font-semibold uppercase text-slate-500">
                  TOI
                </span>
              </div>
              <ul className="space-y-[0.7vh]">
                {players.map((p) => {
                  const isGoalie = p.positionCode === 'G';

                  return (
                    <li
                      key={p.playerId}
                      className={`flex items-baseline gap-[0.5vw] text-[2.3vh] ${isGoalie ? 'mt-[1vh]' : ''}`}
                    >
                      <span className="w-[2vw] shrink-0 text-right tabular-nums text-slate-500">
                        {p.sweaterNumber}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold">
                        {p.name?.default}
                      </span>
                      <span className="shrink-0 text-[2vh] tabular-nums text-slate-400">
                        {isGoalie ? 'G' : formatSeconds(p.totalSOI)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {penaltyBox.length > 0 && (
        <>
          <h2 className="mb-[1vh] mt-auto shrink-0 pt-[2vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
            Penalty Box
          </h2>
          <FadeList className="space-y-[0.8vh]">
            {penaltyBox.map(({ team, player }, i) => (
              <li
                key={`${team.abbrev}-${player.playerId}-${i}`}
                className="flex items-center gap-[0.8vw] text-[2.4vh]"
              >
                <TeamLogo
                  team={team.abbrev}
                  colorMode="dark"
                  noLink
                  className="h-[3.5vh] w-[3.5vh] shrink-0"
                />
                <span className="w-[2vw] shrink-0 text-right tabular-nums text-slate-500">
                  {player.sweaterNumber}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {player.name?.default}
                </span>
                <span className="shrink-0 font-bold tabular-nums text-amber-400">
                  <GameClock
                    timeRemaining={formatSeconds(player.secondsRemaining).padStart(5, '0')}
                    running={clock?.running && !clock?.inIntermission}
                  />
                </span>
              </li>
            ))}
          </FadeList>
        </>
      )}
    </>
  );

  const exit = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    }
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col overflow-hidden bg-slate-950 text-white ${idle ? 'cursor-none' : ''}`}
      role="dialog"
      aria-label="Fullscreen mode"
    >
      <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center md:hidden">
        <p className="text-lg font-bold">Fullscreen mode needs a wider screen</p>
        <p className="text-sm text-slate-400">
          Use a screen at least 768px wide, such as a tablet or laptop.
        </p>
        <button
          onClick={exit}
          className="rounded-sm bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20"
        >
          Exit
        </button>
      </div>
      <div
        className="h-[1vh]"
        style={{ background: `linear-gradient(to right, ${awayColor} 50%, ${homeColor} 50%)` }}
      />

      <div
        className={`absolute right-4 top-4 z-10 flex gap-2 transition-opacity duration-500 ${idle ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
      >
        <button
          onClick={toggleFullscreen}
          className="rounded-sm bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20"
          title="Toggle fullscreen (F)"
        >
          <FontAwesomeIcon icon={isFullscreen ? faCompress : faExpand} fixedWidth />
        </button>
        <button
          onClick={exit}
          className="rounded-sm bg-white/10 px-3 py-2 text-sm font-bold hover:bg-white/20"
          title="Exit fullscreen mode (Esc)"
        >
          <FontAwesomeIcon icon={faXmark} fixedWidth /> Exit
        </button>
      </div>

      <header className="grid grid-cols-[minmax(0,1fr)_minmax(8vw,auto)_24vw_minmax(8vw,auto)_minmax(0,1fr)] items-center gap-[1vw] px-[4vw] pb-[4vh] pt-[5vh]">
        {renderTeamInfo(awayTeam, false)}
        {renderScore(awayTeam)}
        <div className="flex flex-col items-center text-center">
          <div
            className={`rounded-sm px-[1.2vw] py-[0.3vh] text-[2.8vh] font-bold uppercase tracking-wider ${isLive ? 'bg-red-800' : 'bg-white/10'}`}
          >
            {statusLabel}
          </div>
          {isLive && clock?.timeRemaining && periodDescriptor?.periodType !== 'SO' && (
            <div
              className={`mt-[1vh] text-[10vh] font-black tabular-nums leading-none ${!clock.inIntermission && !clock.running ? 'text-slate-400' : ''}`}
              title={!clock.inIntermission && !clock.running ? 'Clock stopped' : undefined}
            >
              <GameClock
                timeRemaining={clock.timeRemaining}
                running={clock.inIntermission || clock.running}
              />
            </div>
          )}
          {powerPlayTeam && isLive && (
            <div
              className="mt-[1.5vh] inline-flex items-center gap-[0.8vw] whitespace-nowrap rounded-sm px-[1vw] py-[0.3vh] text-[2.4vh] font-bold uppercase"
              style={{ backgroundColor: teamColor(powerPlayTeam, powerPlayTeam === homeTeam) }}
            >
              {powerPlayTeam.abbrev} PP · {awayStrength}-on-{homeStrength}
              {situation?.timeRemaining && (
                <span className="tabular-nums">
                  <GameClock
                    timeRemaining={situation.timeRemaining}
                    running={clock?.running && !clock?.inIntermission}
                  />
                </span>
              )}
            </div>
          )}
        </div>
        {renderScore(homeTeam)}
        {renderTeamInfo(homeTeam, true)}
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] gap-[2.5vw] px-[4vw] pb-[4vh]">
        {showSummary && game.id ? (
          <>
            <section className="flex min-h-0 flex-col rounded-xl bg-white/[0.04] p-[3vh]">
              {renderScoring()}
            </section>
            <section className="flex min-h-0 flex-col overflow-hidden rounded-xl bg-white/[0.04] p-[3vh]">
              <GameCompanionSummary
                key={`${gameState}-${periodDescriptor?.number}`}
                gameId={game.id}
                away={{ team: awayTeam, color: awayColor }}
                home={{ team: homeTeam, color: homeColor }}
                threeStars={isFinal ? (summary?.threeStars as ThreeStar[] | undefined) : undefined}
              />
            </section>
          </>
        ) : (
          <>
            <section className="flex min-h-0 flex-col rounded-xl bg-white/[0.04] p-[3vh]">
              <h2 className="mb-[1.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
                Latest Plays
              </h2>
              <ul className="min-h-0 flex-1 space-y-[2vh] overflow-hidden">
                {recentPlays.length === 0 && (
                  <li className="text-[2.6vh] text-slate-500">No plays yet.</li>
                )}
                {recentPlays.map((play, i) => {
                  const team = teamById(play.details?.eventOwnerTeamId);
                  const label = formatPlayLabel(play.typeDescKey);
                  const description = formatPlayDescription(play, roster);

                  return (
                    <li
                      key={play.eventId ?? i}
                      className={`flex items-center gap-[1vw] ${i === 0 ? '' : 'opacity-60'} ${play.typeDescKey === 'goal' ? 'text-yellow-300' : ''}`}
                    >
                      <span className="w-[4.5vw] shrink-0 text-[2.4vh] tabular-nums text-slate-400">
                        {play.timeRemaining}
                      </span>
                      {team ? (
                        <TeamLogo
                          team={team.abbrev}
                          colorMode="dark"
                          noLink
                          className="h-[4vh] w-[4vh] shrink-0"
                        />
                      ) : (
                        <span className="w-[4vh] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-[2.6vh] font-semibold">{label}</div>
                        {description && description.toLowerCase() !== label.toLowerCase() && (
                          <div className="line-clamp-2 text-[2.2vh] text-slate-400">
                            {description}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="flex min-h-0 flex-col rounded-xl bg-white/[0.04] p-[3vh]">
              {showOnIce ? renderOnIce() : renderScoring()}
            </section>
          </>
        )}
        <section className="flex min-h-0 flex-col rounded-xl bg-white/[0.04] p-[3vh]">
          {linescore?.byPeriod &&
            linescore.byPeriod.length > 0 &&
            renderPeriodTable(
              linescore.byPeriod,
              linescore.totals,
              showSummary ? 'Goals' : undefined
            )}
          {showSummary && renderShotsByPeriod()}
          <h2 className="mb-[1.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
            Game Stats
          </h2>
          <div className="shrink-0 space-y-[1.4vh]">
            {rawStats.length === 0 && (
              <div className="text-[2.6vh] text-slate-500">No stats yet.</div>
            )}
            {rawStats.length > 0 &&
              (['powerPlay', ...STAT_ROWS] as (keyof typeof TEAM_STATS)[]).map((key) => {
                const s = stats[key];
                if (!s) {
                  return null;
                }
                const isPP = key === 'powerPlay';
                const away = isPP ? 0 : Number(s.awayValue) || 0;
                const home = isPP ? 0 : Number(s.homeValue) || 0;
                const total = away + home;
                const awayPct = total > 0 ? (away / total) * 100 : 50;

                return (
                  <div key={key}>
                    <div className="flex justify-between text-[2.4vh]">
                      <span className="font-bold tabular-nums">
                        {isPP ? s.awayValue : formatStatValue(key, away)}
                      </span>
                      <span className="text-slate-400">{TEAM_STATS[key]}</span>
                      <span className="font-bold tabular-nums">
                        {isPP ? s.homeValue : formatStatValue(key, home)}
                      </span>
                    </div>
                    {!isPP && total > 0 && (
                      <div className="mt-[0.4vh] flex h-[0.8vh] overflow-hidden rounded-full">
                        <div style={{ width: `${awayPct}%`, backgroundColor: awayColor }} />
                        <div style={{ width: `${100 - awayPct}%`, backgroundColor: homeColor }} />
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
          {showOnIce && renderCompactScoring()}
        </section>
      </main>

      {goalAlert && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[3vh] animate-pulse"
          style={{ backgroundColor: teamColor(goalAlert.team, goalAlert.isHome) }}
          onClick={() => setGoalAlert(null)}
        >
          <TeamLogo
            team={goalAlert.team.abbrev}
            colorMode="dark"
            noLink
            className="h-[30vh] w-[30vh]"
          />
          <div className="text-[18vh] font-black uppercase leading-none tracking-wider">Goal!</div>
          {latestGoal && latestGoal.teamAbbrev.default === goalAlert.team.abbrev && (
            <div className="flex items-center gap-[2vw] text-[5vh] font-bold">
              <Headshot
                src={latestGoal.headshot}
                alt={goalName(latestGoal)}
                team={latestGoal.teamAbbrev.default}
                size="8"
                className="h-[12vh] w-[12vh]"
              />
              {goalName(latestGoal)}
            </div>
          )}
          <div className="text-[8vh] font-black tabular-nums">
            {awayTeam.abbrev} {awayScore} – {homeScore} {homeTeam.abbrev}
          </div>
        </div>
      )}
    </div>
  );
};

export default GameCompanion;
