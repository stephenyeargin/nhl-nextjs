import React, { createContext, useState, useEffect, useContext } from 'react';
import { GAME_STATES } from '@/app/utils/constants';
import { formatHeadTitle } from '@/app/utils/formatters';
import type { Game as SharedGame, GameTeam, GameVideo } from '@/app/types/game';
import type { LocalizedString } from '../types';
interface GameLanding extends SharedGame {
  [k: string]: unknown;
}
interface RightRailLinescore {
  byPeriod?: { periodDescriptor?: { number?: number }; away?: number; home?: number }[];
  totals?: { away?: number; home?: number };
}
interface Last10RecordTeam {
  record?: string;
  streakType?: string;
  streak?: string;
  pastGameResults?: { gameResult?: string; opponentAbbrev?: string }[];
}
interface Last10Record {
  awayTeam?: Last10RecordTeam;
  homeTeam?: Last10RecordTeam;
}
interface TeamSeasonStatsTeam {
  ppPctg?: number;
  ppPctgRank?: number;
  pkPctg?: number;
  pkPctgRank?: number;
  faceoffWinningPctg?: number;
  faceoffWinningPctgRank?: number;
  goalsForPerGamePlayed?: number;
  goalsForPerGamePlayedRank?: number;
  goalsAgainstPerGamePlayed?: number;
  goalsAgainstPerGamePlayedRank?: number;
}
interface TeamSeasonStats {
  contextLabel?: string;
  contextSeason?: string | number;
  awayTeam?: TeamSeasonStatsTeam;
  homeTeam?: TeamSeasonStatsTeam;
}
interface GameInfo {
  referees?: { fullName?: { default?: string } }[];
  linesmen?: { fullName?: { default?: string } }[];
  awayTeam?: { headCoach?: { default: string }; scratches?: Array<{ id?: string | number }> };
  homeTeam?: { headCoach?: { default: string }; scratches?: Array<{ id?: string | number }> };
}
interface RightRailData {
  linescore?: RightRailLinescore;
  last10Record?: Last10Record;
  shotsByPeriod?: { periodDescriptor?: { number?: number } }[];
  seasonSeries?: { gameType?: number }[];
  seasonSeriesFullCoverageUrl?: LocalizedString;
  teamSeasonStats?: TeamSeasonStats | null;
  gameVideo?: GameVideo;
  gameInfo?: GameInfo;
  gameReports?: Record<string, string>;
  [k: string]: unknown;
}
interface GameStoryData {
  summary?: { teamGameStats?: Array<Record<string, unknown>> };
  [k: string]: unknown;
}

interface GameDataShape {
  homeTeam?: GameTeam;
  awayTeam?: GameTeam;
  gameDate?: string;
  venue?: unknown;
  venueLocation?: unknown;
  summary?: unknown;
  matchup?: unknown;
  game?: GameLanding | null;
  rightRail?: RightRailData | null;
  story?: GameStoryData | null;
}

interface PageError {
  message: string;
  error: { status?: number } | unknown;
}

interface GameContextValue {
  gameData: GameDataShape | null;
  gameState: string | null;
  pageError: PageError | null;
}

export const GameContext = createContext<GameContextValue | undefined>(undefined);
export const useGameContext = (): GameContextValue => {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGameContext must be used within a GameProvider');
  }

  return ctx;
};

const GAME_REFRESH_TTL = 15 * 1000; // 15 seconds
// Upcoming games refetch once this long before puck drop, when the NHL switches them to PRE.
const PREGAME_LEAD_MS = 30 * 60 * 1000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

interface GameProviderProps {
  gameId: string;
  children: React.ReactNode;
}

export const GameProvider: React.FC<GameProviderProps> = ({ gameId, children }) => {
  const [gameData, setGameData] = useState<GameDataShape | null>(null);
  const [gameState, setGameState] = useState<string | null>(null);
  const [gameScheduleState, setGameScheduleState] = useState<string | null>(null);
  const [startTimeUTC, setStartTimeUTC] = useState<string | null>(null);
  const [pageError, setPageError] = useState<PageError | null>(null);

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const fetchGameData = async () => {
      let game: GameLanding | undefined;
      let rightRail: RightRailData | undefined;
      let story: GameStoryData | undefined;
      try {
        const [gameResponse, rightRailResponse, storyResponse] = await Promise.all([
          fetch(`/api/nhl/gamecenter/${gameId}/landing`, { cache: 'no-store' }),
          fetch(`/api/nhl/gamecenter/${gameId}/right-rail`, { cache: 'no-store' }),
          fetch(`/api/nhl/wsc/game-story/${gameId}`, { cache: 'no-store' }),
        ]);

        if (!gameResponse.ok || !rightRailResponse.ok || !storyResponse.ok) {
          const notFound = gameResponse.status === 404;
          setPageError({
            message: notFound
              ? 'Game not found.'
              : 'Failed to load the game data. Please try again later.',
            error: { status: notFound ? 404 : 500 },
          });
          throw new Error('Error loading game data.');
        }

        game = await gameResponse.json();
        rightRail = await rightRailResponse.json();
        story = await storyResponse.json();

        // Set page title
        if (game?.homeTeam?.abbrev && game?.awayTeam?.abbrev) {
          formatHeadTitle(`${game.homeTeam.abbrev} vs. ${game.awayTeam.abbrev}`);
          if (game.gameState && !['FUT', 'PRE'].includes(game.gameState)) {
            const readable =
              GAME_STATES[game.gameState as keyof typeof GAME_STATES] || game.gameState;
            formatHeadTitle(
              `${game.awayTeam.abbrev} (${game.awayTeam.score}) vs. ${game.homeTeam.abbrev} (${game.homeTeam.score}) - ${readable}`
            );
          }
        }
      } catch (error) {
        // Already captured high-level error above; just log for diagnostics

        console.error('Error fetching game data:', error);
      }

      const { homeTeam, awayTeam, gameDate, venue, venueLocation, summary, matchup } =
        game || ({} as GameLanding);
      setGameData({
        homeTeam,
        awayTeam,
        gameDate,
        venue,
        venueLocation,
        summary,
        matchup,
        game: game || null,
        rightRail: rightRail || null,
        story: story || null,
      });
      setGameState(game ? game.gameState || null : null);
      setGameScheduleState(game ? game.gameScheduleState || null : null);
      setStartTimeUTC(game?.startTimeUTC ? String(game.startTimeUTC) : null);
    };

    fetchGameData();

    if (!['OFF'].includes(gameState || '') && gameScheduleState === 'OK') {
      const startPolling = () => {
        intervalId = setInterval(fetchGameData, GAME_REFRESH_TTL);
      };
      const wakeAt = startTimeUTC ? new Date(startTimeUTC).getTime() - PREGAME_LEAD_MS : NaN;
      const delay = wakeAt - Date.now();
      if (gameState === 'FUT' && delay > 0) {
        if (delay <= MAX_TIMEOUT_MS) {
          timeoutId = setTimeout(() => {
            fetchGameData();
            startPolling();
          }, delay);
        }
      } else {
        startPolling();
      }
    }

    return () => {
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [gameId, gameState, gameScheduleState, startTimeUTC]);

  const value: GameContextValue = { gameData, gameState, pageError };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

export default GameProvider;
