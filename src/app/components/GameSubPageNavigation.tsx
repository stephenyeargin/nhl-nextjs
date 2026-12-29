'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faExpand,
  faHockeyPuck,
  faList,
  faRadio,
  faTable,
  faTelevision,
  faVideo,
} from '@fortawesome/free-solid-svg-icons';
import { usePathname, useRouter } from 'next/navigation';
import { formatBroadcasts } from '../utils/formatters';
import FloatingAudioPlayer from './FloatingAudioPlayer';
import GameCompanion from './GameCompanion';
import KeyboardShortcutsDialog, { type KeyboardShortcut } from './KeyboardShortcutsDialog';
import { useGameContext } from '../contexts/GameContext';
import { isPlainKeyPress } from '../utils/keyboard';

interface GameShortcut extends KeyboardShortcut {
  href?: string;
  hidden?: boolean;
  displayOnly?: boolean;
}

interface ShortcutContext {
  id?: string | number;
  gameState?: string;
  gameScheduleState?: string;
  gameType?: number;
  pathname?: string | null;
  periods?: number;
  periodType?: string;
}

const buildTabs = ({ id, gameState, gameType }: ShortcutContext) => {
  const started = !['FUT', 'PRE'].includes(gameState || '');

  return [
    { key: 's', label: started ? 'Summary' : 'Preview', href: `/game/${id}` },
    ...(started ? [{ key: 'b', label: 'Box score', href: `/game/${id}/boxscore` }] : []),
    ...(started && gameType !== 9
      ? [{ key: 'p', label: 'Play-by-play', href: `/game/${id}/play-by-play` }]
      : []),
    ...(started ? [{ key: 'h', label: 'Highlights', href: `/game/${id}/highlights` }] : []),
  ];
};

const periodShortcuts = (periods = 3, periodType?: string): GameShortcut[] => [
  { key: '1–3', label: 'Jump to period', displayOnly: true },
  ...(periods >= 4
    ? [
        {
          key: periods > 4 ? `4–${Math.min(periods, 9)}` : '4',
          label: periodType === 'SO' ? 'Overtime / shootout' : 'Overtime',
          displayOnly: true,
        },
      ]
    : []),
  { key: '0', label: 'All periods', displayOnly: true },
];

const buildShortcuts = (ctx: ShortcutContext): GameShortcut[] => {
  const tabs = buildTabs(ctx);

  return [
    ...tabs,
    { key: 'g', label: 'Gamecenter', href: `/game/${ctx.id}`, hidden: true },
    ...(tabs.length > 1
      ? [
          { key: '[', label: 'Previous tab' },
          { key: ']', label: 'Next tab' },
        ]
      : []),
    ...(ctx.gameScheduleState === 'OK' ? [{ key: 'f', label: 'Fullscreen mode' }] : []),
    ...(ctx.pathname?.endsWith('/play-by-play')
      ? periodShortcuts(ctx.periods, ctx.periodType)
      : []),
    { key: '?', label: 'Show keyboard shortcuts' },
  ];
};

const adjacentTab = (ctx: ShortcutContext, step: number) => {
  const tabs = buildTabs(ctx);
  const current = Math.max(
    0,
    tabs.findIndex((t) => t.href === ctx.pathname)
  );

  return tabs[(current + step + tabs.length) % tabs.length];
};

const GameSubPageNavigation: React.FC = () => {
  const [audioPlayerUrl, setAudioPlayerUrl] = useState<string | null>(null);
  const [audioPlayerLabel, setAudioPlayerLabel] = useState<string | null>(null);
  const [isAudioPlayerVisible, setAudioPlayerVisible] = useState<boolean>(false);
  const [isAudioPlayerPlaying, setAudioPlayerPlaying] = useState<boolean>(true);
  const [isCompanionOpen, setCompanionOpen] = useState<boolean>(false);
  const closeCompanion = useCallback(() => setCompanionOpen(false), []);
  const [isShortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
  const router = useRouter();

  const { gameData } = useGameContext();
  const gameId = gameData?.game?.id;
  const gameState = gameData?.game?.gameState;
  const gameScheduleState = gameData?.game?.gameScheduleState;
  const gameType = gameData?.game?.gameType;
  const periods = gameData?.game?.periodDescriptor?.number;
  const periodType = gameData?.game?.periodDescriptor?.periodType;
  const activeRoute = usePathname();

  useEffect(() => {
    if (!gameId || isCompanionOpen) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (!isPlainKeyPress(e)) {
        return;
      }
      const ctx = {
        id: gameId,
        gameState,
        gameScheduleState,
        gameType,
        pathname: activeRoute,
        periods,
        periodType,
      };
      const shortcut = buildShortcuts(ctx).find((s) => s.key === e.key && !s.displayOnly);
      if (!shortcut) {
        return;
      }
      e.preventDefault();
      if (shortcut.key === '[' || shortcut.key === ']') {
        setShortcutsOpen(false);
        router.push(adjacentTab(ctx, shortcut.key === ']' ? 1 : -1).href);
      } else if (shortcut.href) {
        setShortcutsOpen(false);
        router.push(shortcut.href);
      } else if (shortcut.key === 'f') {
        setShortcutsOpen(false);
        setCompanionOpen(true);
      } else if (shortcut.key === '?') {
        setShortcutsOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [
    gameId,
    gameState,
    gameScheduleState,
    gameType,
    periods,
    periodType,
    activeRoute,
    isCompanionOpen,
    router,
  ]);

  const activeClasses = 'bg-slate-500/10 border-slate-500 border-b-2';

  if (!gameData || !gameData.game) {
    return <></>;
  }

  // Destructure data for rendering
  const { game } = gameData;
  const { id } = game;

  const handleAudioPlayerClose = () => {
    setAudioPlayerVisible(false);
  };

  const handleTogglePlaying = () => {
    setAudioPlayerPlaying(!isAudioPlayerPlaying);
  };

  return (
    <div className="my-5 text-xs font-bold flex flex-wrap md:justify-between items-center border-b-2">
      <div className="md:text-sm flex items-center justify-left order-last lg:order-first">
        <Link
          href={`/game/${id}`}
          className={`p-3 ${activeRoute === `/game/${id}` ? activeClasses : ''}`}
        >
          <FontAwesomeIcon icon={faHockeyPuck} fixedWidth className="mr-1 hidden md:inline" />
          {!['FUT', 'PRE'].includes(game.gameState || '') ? 'Summary' : 'Preview'}
        </Link>
        {!['FUT', 'PRE'].includes(game.gameState || '') && (
          <Link
            href={`/game/${id}/boxscore`}
            className={`p-3 ${activeRoute === `/game/${id}/boxscore` ? activeClasses : ''}`}
          >
            <FontAwesomeIcon icon={faTable} fixedWidth className="mr-1 hidden md:inline" />
            Box Score
          </Link>
        )}
        {!['FUT', 'PRE'].includes(game.gameState || '') && game.gameType !== 9 && (
          <Link
            href={`/game/${id}/play-by-play`}
            className={`p-3 ${activeRoute === `/game/${id}/play-by-play` ? activeClasses : ''}`}
          >
            <FontAwesomeIcon icon={faList} fixedWidth className="mr-1 hidden md:inline" />
            Play-by-Play
          </Link>
        )}
        {!['FUT', 'PRE'].includes(game.gameState || '') && (
          <Link
            href={`/game/${id}/highlights`}
            className={`p-3 ${activeRoute === `/game/${id}/highlights` ? activeClasses : ''}`}
          >
            <FontAwesomeIcon icon={faVideo} fixedWidth className="mr-1 hidden md:inline" />
            Highlights
          </Link>
        )}
      </div>
      <div className="order-first lg:order-last p-3 flex-fill text-center flex gap-4 mb-3 md:mb-0 justify-center items-center lg:justify-end">
        {game.gameScheduleState === 'OK' && (
          <button
            className="hidden font-bold underline md:inline"
            title="Fullscreen mode (F)"
            onClick={() => setCompanionOpen(true)}
          >
            <FontAwesomeIcon icon={faExpand} fixedWidth className="mr-1" />
            Fullscreen Mode
          </button>
        )}
        <span className="">
          <FontAwesomeIcon icon={faHockeyPuck} fixedWidth className="mr-1" />
          <Link href={`https://www.nhl.com/gamecenter/${game.id}`} className="underline">
            NHL.com GameCenter
          </Link>
        </span>
        {Array.isArray(game.tvBroadcasts) && game.tvBroadcasts.length > 0 && (
          <span className="text-center">
            <FontAwesomeIcon icon={faTelevision} fixedWidth className="mr-1" />{' '}
            {formatBroadcasts(game.tvBroadcasts)}
          </span>
        )}
        {game.homeTeam?.radioLink && (
          <span className="text-center">
            <FontAwesomeIcon icon={faRadio} fixedWidth className="mr-1" />{' '}
            <button
              className="font-bold underline"
              onClick={() => {
                setAudioPlayerUrl(game.homeTeam.radioLink as string);
                setAudioPlayerLabel(game.homeTeam.placeName?.default || game.homeTeam.abbrev);
                setAudioPlayerPlaying(true);
                setAudioPlayerVisible(true);
              }}
            >
              Home
            </button>{' '}
            |{' '}
            <button
              className="font-bold underline"
              onClick={() => {
                setAudioPlayerUrl(game.awayTeam.radioLink as string);
                setAudioPlayerLabel(game.awayTeam.placeName?.default || game.awayTeam.abbrev);
                setAudioPlayerPlaying(true);
                setAudioPlayerVisible(true);
              }}
            >
              Away
            </button>
          </span>
        )}
      </div>
      <FloatingAudioPlayer
        isVisible={isAudioPlayerVisible}
        isPlaying={isAudioPlayerPlaying}
        url={audioPlayerUrl || ''}
        label={audioPlayerLabel || ''}
        onTogglePlay={handleTogglePlaying}
        onClose={handleAudioPlayerClose}
      />
      {isCompanionOpen && <GameCompanion onClose={closeCompanion} />}
      {isShortcutsOpen && (
        <KeyboardShortcutsDialog
          shortcuts={buildShortcuts({
            id,
            gameState: game.gameState,
            gameScheduleState: game.gameScheduleState,
            gameType: game.gameType,
            pathname: activeRoute,
            periods: game.periodDescriptor?.number,
            periodType: game.periodDescriptor?.periodType,
          }).filter((s) => !s.hidden)}
          onClose={closeShortcuts}
        />
      )}
    </div>
  );
};

export default GameSubPageNavigation;
