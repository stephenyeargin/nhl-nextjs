'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCompress, faExpand, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useGameContext } from '@/app/contexts/GameContext';
import GameClock from './GameClock';
import GameCompanionSummary, { type ThreeStar } from './GameCompanionSummary';
import GameCompanionPreview, {
  type PreviewMatchup,
  type PreviewRightRail,
} from './GameCompanionPreview';
import TeamLogo from './TeamLogo';
import ClippedList from './ClippedList';
import Headshot from './Headshot';
import { getTeamDataByAbbreviation } from '@/app/utils/teamData';
import { accentColors } from '@/app/utils/teamColors';
import {
  formatBroadcasts,
  formatLocalizedTime,
  formatPeriodLabel,
  formatStatValue,
  formatTextColorByBackgroundColor,
} from '@/app/utils/formatters';
import { sortPlaysByTimeRemaining } from '@/app/utils/sortPlays';
import { isGameFinal } from '@/app/utils/constants';
import { isPlainKeyPress } from '@/app/utils/keyboard';
import { useModalDialog } from '@/app/hooks/useModalDialog';
import { formatPlayDescription, formatPlayLabel } from '@/app/utils/playDescriptions';
import { PENALTY_DESCRIPTIONS, SHOOTOUT_RESULT, TEAM_STATS } from '@/app/utils/constants';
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

interface ShootoutAttempt {
  sequence?: number | string;
  playerId?: number;
  teamAbbrev?: Name;
  firstName?: Name;
  lastName?: Name;
  shotType?: string;
  result?: string;
  gameWinner?: boolean;
}

interface CompanionSummary {
  shootout?: { events?: ShootoutAttempt[] };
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
const SHOOTOUT_ROUNDS = 3;
const STAT_ROWS: (keyof typeof TEAM_STATS)[] = [
  'faceoffWinningPctg',
  'hits',
  'blockedShots',
  'giveaways',
  'takeaways',
  'pim',
];

const goalName = (goal: CompanionGoal) =>
  goal.name?.default || `${goal.firstName?.default ?? ''} ${goal.lastName?.default ?? ''}`.trim();

const formatSeconds = (total = 0) =>
  `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;

const teamColor = (team: GameTeam, isHome: boolean) =>
  getTeamDataByAbbreviation(team.abbrev, isHome)?.teamColor || '#334155';

const useWakeLock = () => {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let disposed = false;
    const acquire = async () => {
      try {
        const sentinel = (await navigator.wakeLock?.request('screen')) ?? null;
        if (disposed) {
          sentinel?.release().catch(() => undefined);

          return;
        }
        lock = sentinel;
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
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      lock?.release().catch(() => undefined);
    };
  }, []);
};

const formatCountdown = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(minutes)}`;
  }

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
};

const useCountdown = (target: string | number | Date | undefined, enabled: boolean) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const id = setInterval(() => setNow(Date.now()), 1000);

    return () => clearInterval(id);
  }, [enabled]);

  const time = target ? new Date(target).getTime() : NaN;

  return Number.isNaN(time) ? null : Math.max(0, time - now);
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
  const live = ['LIVE', 'CRIT'].includes(game?.gameState || '');
  const isPregame = ['FUT', 'PRE'].includes(game?.gameState || '');
  const { plays, roster } = usePlayByPlay(isPregame ? undefined : game?.id, live);
  const countdown = useCountdown(game?.startTimeUTC, isPregame);
  const [idle, setIdle] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [goalAlert, setGoalAlert] = useState<{ team: GameTeam; isHome: boolean } | null>(null);
  const lastScore = useRef<{ away: number; home: number } | null>(null);
  const togglingFullscreen = useRef(false);
  const dialogRef = useModalDialog();
  const fullscreenRef = useRef<HTMLDivElement>(null);

  useWakeLock();

  // The view's own container goes fullscreen (rather than the page, which would cover the modal
  // dialog, or the dialog itself, which browsers refuse). The opening click or key press still
  // counts as the required gesture.
  useEffect(() => {
    fullscreenRef.current?.requestFullscreen?.().catch(() => undefined);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      togglingFullscreen.current = true;
      document.exitFullscreen();
    } else {
      fullscreenRef.current?.requestFullscreen?.().catch(() => undefined);
    }
  }, []);

  const exit = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const onChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      // Leaving browser fullscreen any way other than our own toggle (Esc, browser UI)
      // means the visitor wants the regular page back.
      if (!active && !togglingFullscreen.current) {
        onClose();
      }
      togglingFullscreen.current = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        exit();
      } else if ((e.key === 'f' || e.key === 'F') && isPlainKeyPress(e)) {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose, exit, toggleFullscreen]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    const events = ['mousemove', 'touchstart', 'keydown', 'focusin'];
    events.forEach((name) => window.addEventListener(name, wake));

    return () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, wake));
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
    if (
      !prev ||
      !['LIVE', 'CRIT'].includes(game.gameState || '') ||
      game.periodDescriptor?.periodType === 'SO'
    ) {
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
  const { awayColor, homeColor } = accentColors(awayTeam.abbrev, homeTeam.abbrev);
  const isLive = ['LIVE', 'CRIT'].includes(gameState || '');
  const isFinal = isGameFinal(gameState);
  const showSummary = isFinal || (isLive && Boolean(clock?.inIntermission));
  const isShootout = periodDescriptor?.periodType === 'SO';
  const shootoutAttempts = [...(summary?.shootout?.events || [])]
    .filter(Boolean)
    .sort((a, b) => Number(a.sequence ?? 0) - Number(b.sequence ?? 0));
  const shootoutGoals = (team: GameTeam) =>
    shootoutAttempts.filter((a) => a.teamAbbrev?.default === team.abbrev && a.result === 'goal')
      .length;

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
    !isShootout &&
    !clock?.inIntermission &&
    iceSides.some(({ group }) => (group?.forwards?.length ?? 0) + (group?.defensemen?.length ?? 0));
  const penaltyBox = iceSides
    .flatMap(({ team, group }) => (group?.penaltyBox || []).map((player) => ({ team, player })))
    .sort((a, b) => (a.player.secondsRemaining ?? 0) - (b.player.secondsRemaining ?? 0));

  const recentPlays = plays.filter((p) => !NOISE_EVENTS.includes(p.typeDescKey || '')).slice(0, 5);

  const awayStrength = situation?.awayTeam?.strength;
  const homeStrength = situation?.homeTeam?.strength;
  const SITUATION_LABELS: Record<string, string> = { PP: 'PP', EN: 'Empty net' };
  const situationBadge = [
    { team: awayTeam, codes: situation?.awayTeam?.situationDescriptions },
    { team: homeTeam, codes: situation?.homeTeam?.situationDescriptions },
  ]
    .map(({ team, codes }) => ({
      team,
      labels: (codes || []).map((c) => SITUATION_LABELS[c]).filter(Boolean),
    }))
    .find(({ labels }) => labels.length > 0);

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

    if (isShootout) {
      return 'Shootout';
    }

    return `${formatPeriodLabel(periodDescriptor)}${clock?.inIntermission ? ' Intermission' : ''}`;
  })();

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
        {isPregame ? (
          team.record && <div className="text-[2.6vh] text-slate-400">{team.record}</div>
        ) : (
          <div className="text-[2.6vh] text-slate-400">SOG {team.sog ?? 0}</div>
        )}
      </div>
    </div>
  );

  const renderScore = (team: GameTeam) => (
    <div className={`text-center text-[17vh] font-black tabular-nums leading-none ${dimmed(team)}`}>
      {isPregame ? '' : (team.score ?? 0)}
    </div>
  );

  type PeriodRow = { periodDescriptor?: PeriodDescriptor; away?: number; home?: number };

  const renderPeriodTable = (
    rows: PeriodRow[],
    totals?: { away?: number; home?: number },
    title?: string
  ) => (
    <table className="mb-[1.5vh] w-full shrink-0 text-center text-[2.6vh] tabular-nums">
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
    const shots = (gameData?.rightRail?.shotsByPeriod as PeriodRow[] | undefined)?.filter(
      (p) => p.periodDescriptor?.periodType !== 'SO'
    );

    return shots && shots.length > 0 ? renderPeriodTable(shots, undefined, 'Shots') : null;
  };

  const penaltyName = (pen: (typeof penalties)[number]) =>
    pen.committedByPlayer?.default ||
    pen.committedByPlayer?.lastName?.default ||
    pen.teamAbbrev?.default;

  const penaltyDescription = (pen: (typeof penalties)[number]) =>
    (PENALTY_DESCRIPTIONS as Record<string, string>)[pen.descKey || ''] ||
    (pen.descKey || '').replace(/-/g, ' ');

  const penaltyTime = (pen: (typeof penalties)[number]) =>
    `${pen.timeInPeriod} ${formatPeriodLabel({ ...periodDescriptor, ...pen.period })}`;

  const renderPenaltyRow = (pen: (typeof penalties)[number], i: number) => (
    <li key={i} className="flex items-center gap-[0.8vw] text-[2.1vh]">
      <TeamLogo
        team={pen.teamAbbrev?.default}
        colorMode="dark"
        noLink
        className="h-[3vh] w-[3vh] shrink-0"
      />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-semibold">{penaltyName(pen)}</span>
        <span className="text-slate-400">
          {' '}
          · {penaltyDescription(pen)}
          {pen.duration && pen.duration !== 2 ? ` (${pen.duration})` : ''}
        </span>
      </span>
      <span className="shrink-0 tabular-nums text-slate-400">{penaltyTime(pen)}</span>
    </li>
  );

  const goalTime = (goal: (typeof goals)[number]) =>
    `${goal.timeInPeriod} ${formatPeriodLabel({ ...periodDescriptor, ...goal.period })}`;

  const renderStrengthBadge = (goal: (typeof goals)[number], size: string) =>
    goal.strength && goal.strength !== 'ev' ? (
      <span className={`shrink-0 rounded-sm bg-red-800 px-[0.4vw] uppercase ${size}`}>
        {goal.strength}G
      </span>
    ) : null;

  const assistNames = (goal: (typeof goals)[number]) =>
    goal.assists && goal.assists.length > 0
      ? goal.assists.map((a) => a.lastName?.default || a.name?.default).join(', ')
      : 'Unassisted';

  const renderGoalRow = (goal: (typeof goals)[number], i: number) => {
    const isShootoutGoal = goal.period?.periodType === 'SO';

    return (
      <li key={i} className="flex items-center gap-[0.8vw]">
        <TeamLogo
          team={goal.teamAbbrev.default}
          colorMode="dark"
          noLink
          className="h-[3.5vh] w-[3.5vh] shrink-0"
        />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-[0.5vw] text-[2.2vh] font-semibold">
            <span className="truncate">
              {goalName(goal)}
              {goal.goalsToDate ? ` (${goal.goalsToDate})` : ''}
            </span>
            {renderStrengthBadge(goal, 'text-[1.6vh]')}
          </div>
          <div className="truncate text-[1.8vh] text-slate-400">
            {isShootoutGoal ? 'Shootout winner' : assistNames(goal)}
          </div>
        </div>
        <span className="shrink-0 self-start text-[2vh] tabular-nums text-slate-400">
          {isShootoutGoal ? 'SO' : goalTime(goal)}
        </span>
      </li>
    );
  };

  const renderShootout = () => {
    const rounds = Math.max(
      isLive ? SHOOTOUT_ROUNDS : 0,
      ...[awayTeam, homeTeam].map(
        (team) => shootoutAttempts.filter((a) => a.teamAbbrev?.default === team.abbrev).length
      )
    );

    return (
      <div className="mb-[2.5vh] shrink-0">
        <h2 className="mb-[1.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
          Shootout
        </h2>
        <div className="space-y-[1vh]">
          {[awayTeam, homeTeam].map((team) => {
            const attempts = shootoutAttempts.filter((a) => a.teamAbbrev?.default === team.abbrev);

            return (
              <div key={team.abbrev} className="flex items-center gap-[0.8vw]">
                <TeamLogo
                  team={team.abbrev}
                  colorMode="dark"
                  noLink
                  className="h-[3.5vh] w-[3.5vh] shrink-0"
                />
                <span className="w-[3.5vw] shrink-0 text-[2.4vh] font-bold">{team.abbrev}</span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-[0.5vw]">
                  {Array.from({ length: rounds }, (_, i) => {
                    const attempt = attempts[i];
                    const scored = attempt?.result === 'goal';

                    return (
                      <span
                        key={i}
                        title={
                          attempt
                            ? `${attempt.lastName?.default ?? ''} · ${scored ? 'Goal' : 'No goal'}`
                            : 'Not taken'
                        }
                        className={`flex h-[3vh] w-[3vh] items-center justify-center rounded-full text-[1.6vh] ${
                          !attempt
                            ? 'border border-slate-600'
                            : scored
                              ? 'bg-green-600 text-white'
                              : 'bg-slate-700 text-slate-400'
                        }`}
                      >
                        {attempt && <FontAwesomeIcon icon={scored ? faCheck : faXmark} />}
                      </span>
                    );
                  })}
                </span>
                <span className="shrink-0 text-[2.6vh] font-black tabular-nums">
                  {shootoutGoals(team)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderShootoutAttempts = () => (
    <>
      <h2 className="mb-[1.5vh] shrink-0 text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
        Attempts
      </h2>
      <ClippedList className="shrink" listClassName="space-y-[1vh]">
        {shootoutAttempts.length === 0 && (
          <li className="text-[2.4vh] text-slate-500">No attempts yet.</li>
        )}
        {[...shootoutAttempts].reverse().map((a, i) => (
          <li key={a.sequence ?? i} className="flex items-center gap-[0.8vw] text-[2.2vh]">
            <TeamLogo
              team={a.teamAbbrev?.default}
              colorMode="dark"
              noLink
              className="h-[3.5vh] w-[3.5vh] shrink-0"
            />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold">
                {a.firstName?.default} {a.lastName?.default}
              </span>
              {a.shotType && <span className="capitalize text-slate-400"> · {a.shotType}</span>}
            </span>
            <span
              className={`shrink-0 font-bold uppercase ${a.result === 'goal' ? 'text-green-500' : 'text-slate-400'}`}
            >
              {(SHOOTOUT_RESULT as Record<string, string>)[a.result || ''] || a.result}
            </span>
          </li>
        ))}
      </ClippedList>
    </>
  );

  const renderScoring = () => (
    <>
      <h2 className="mb-[1.5vh] shrink-0 text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
        Scoring
      </h2>
      <ClippedList className="shrink" listClassName="space-y-[1.5vh]">
        {goals.length === 0 && <li className="text-[2.6vh] text-slate-500">No goals yet.</li>}
        {goals.map(renderGoalRow)}
      </ClippedList>
      {penalties.length > 0 && (
        <div className="flex min-h-0 flex-1 basis-0 flex-col overflow-hidden">
          <h2 className="mb-[1vh] mt-[2.5vh] shrink-0 text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
            Penalties
          </h2>
          <ClippedList className="shrink" listClassName="space-y-[1.2vh]">
            {penalties.map(renderPenaltyRow)}
          </ClippedList>
        </div>
      )}
    </>
  );

  const renderCompactScoring = () => (
    <div className="flex min-h-0 flex-1 basis-0 flex-col overflow-hidden">
      <h2 className="mb-[1vh] mt-[2.5vh] shrink-0 text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
        Scoring
      </h2>
      <ClippedList className="shrink" listClassName="space-y-[0.8vh]">
        {goals.length === 0 && <li className="text-[2.4vh] text-slate-500">No goals yet.</li>}
        {goals.map(renderGoalRow)}
      </ClippedList>
    </div>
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
                  <span className="ml-auto whitespace-nowrap rounded-sm bg-red-800 px-[0.4vw] text-[1.6vh] font-bold uppercase">
                    Empty Net
                  </span>
                )}
                {(group?.goalies?.length ?? 0) > 0 && (
                  <span className="ml-auto text-[1.8vh] font-semibold uppercase text-slate-500">
                    TOI
                  </span>
                )}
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
          <h2 className="mb-[1vh] mt-[2.5vh] shrink-0 text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
            Penalty Box
          </h2>
          <ClippedList
            className="shrink"
            listClassName="space-y-[0.8vh]"
            moreLabel={(hidden) => `+${hidden} more`}
          >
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
          </ClippedList>
        </>
      )}
      {renderCompactScoring()}
    </>
  );

  return (
    <dialog
      ref={dialogRef}
      className="fixed inset-0 z-[100] m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-slate-950 p-0 text-white"
      aria-label="Fullscreen mode"
      onCancel={(e) => e.preventDefault()}
    >
      <div
        ref={fullscreenRef}
        className={`relative flex h-full w-full flex-col overflow-hidden bg-slate-950 ${idle ? 'cursor-none' : ''}`}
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
            data-autofocus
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
            {isPregame && countdown !== null && (
              <div
                className={`mt-[1vh] font-black tabular-nums leading-none ${countdown > 0 ? 'text-[10vh]' : 'whitespace-nowrap text-[4vh] uppercase'}`}
                aria-label="Time until puck drop"
              >
                {countdown > 0 ? formatCountdown(countdown) : 'Starting soon'}
              </div>
            )}
            {isPregame && (
              <div className="mt-[1.5vh] w-full space-y-[0.3vh] text-[2.2vh] text-slate-400">
                <div className="truncate">
                  {[
                    game.startTimeUTC && `Puck drop ${formatLocalizedTime(game.startTimeUTC)}`,
                    game.venue?.default,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                {Array.isArray(game.tvBroadcasts) && game.tvBroadcasts.length > 0 && (
                  <div className="truncate" title={formatBroadcasts(game.tvBroadcasts)}>
                    {formatBroadcasts(game.tvBroadcasts)}
                  </div>
                )}
              </div>
            )}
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
            {isLive && isShootout && (
              <div className="mt-[1vh] text-[10vh] font-black tabular-nums leading-none">
                {shootoutGoals(awayTeam)}–{shootoutGoals(homeTeam)}
              </div>
            )}
            {situationBadge && isLive && !isShootout && (
              <div
                className="mt-[1.5vh] inline-flex items-center gap-[0.8vw] whitespace-nowrap rounded-sm px-[1vw] py-[0.3vh] text-[2.4vh] font-bold uppercase"
                style={{
                  backgroundColor: teamColor(situationBadge.team, situationBadge.team === homeTeam),
                  color: formatTextColorByBackgroundColor(
                    teamColor(situationBadge.team, situationBadge.team === homeTeam)
                  ),
                }}
              >
                {situationBadge.team.abbrev} {situationBadge.labels.join(' · ')} · {awayStrength}
                -on-
                {homeStrength}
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
          {isPregame ? (
            <GameCompanionPreview
              gameId={game.id}
              away={{ team: awayTeam, color: awayColor }}
              home={{ team: homeTeam, color: homeColor }}
              matchup={game.matchup as PreviewMatchup | undefined}
              rightRail={gameData?.rightRail as PreviewRightRail | null | undefined}
            />
          ) : showSummary && game.id ? (
            <>
              <section className="flex min-h-0 flex-col rounded-xl bg-white/[0.04] p-[3vh]">
                {shootoutAttempts.length > 0 && renderShootout()}
                {renderScoring()}
              </section>
              <section className="flex min-h-0 flex-col overflow-hidden rounded-xl bg-white/[0.04] p-[3vh]">
                <GameCompanionSummary
                  key={`${gameState}-${periodDescriptor?.number}`}
                  gameId={game.id}
                  away={{ team: awayTeam, color: awayColor }}
                  home={{ team: homeTeam, color: homeColor }}
                  threeStars={
                    isFinal ? (summary?.threeStars as ThreeStar[] | undefined) : undefined
                  }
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
                {isLive && isShootout ? (
                  <>
                    {renderShootout()}
                    {renderShootoutAttempts()}
                  </>
                ) : showOnIce ? (
                  renderOnIce()
                ) : (
                  renderScoring()
                )}
              </section>
            </>
          )}
          {!isPregame && (
            <section className="flex min-h-0 flex-col rounded-xl bg-white/[0.04] p-[3vh]">
              {linescore?.byPeriod &&
                linescore.byPeriod.length > 0 &&
                renderPeriodTable(linescore.byPeriod, linescore.totals, 'Goals')}
              {renderShotsByPeriod()}
              <h2 className="mb-[1vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400">
                Game Stats
              </h2>
              <div className="shrink-0 space-y-[0.8vh]">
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
                        <div className="flex justify-between text-[2.2vh]">
                          <span className="font-bold tabular-nums">
                            {isPP ? s.awayValue : formatStatValue(key, away)}
                          </span>
                          <span className="text-slate-400">{TEAM_STATS[key]}</span>
                          <span className="font-bold tabular-nums">
                            {isPP ? s.homeValue : formatStatValue(key, home)}
                          </span>
                        </div>
                        {!isPP && (
                          <div className="mt-[0.3vh] flex h-[0.7vh] overflow-hidden rounded-full">
                            <div style={{ width: `${awayPct}%`, backgroundColor: awayColor }} />
                            <div
                              style={{ width: `${100 - awayPct}%`, backgroundColor: homeColor }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
              {isLive && isShootout && renderCompactScoring()}
            </section>
          )}
        </main>

        {goalAlert && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[3vh] animate-pulse"
            style={{
              backgroundColor: teamColor(goalAlert.team, goalAlert.isHome),
              color: formatTextColorByBackgroundColor(teamColor(goalAlert.team, goalAlert.isHome)),
            }}
            onClick={() => setGoalAlert(null)}
          >
            <TeamLogo
              team={goalAlert.team.abbrev}
              colorMode="dark"
              noLink
              className="h-[30vh] w-[30vh]"
            />
            <div className="text-[18vh] font-black uppercase leading-none tracking-wider">
              Goal!
            </div>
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
    </dialog>
  );
};

export default GameCompanion;
