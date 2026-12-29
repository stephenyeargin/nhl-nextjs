import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import GameCompanion from './GameCompanion';
import { GameContext } from '../contexts/GameContext';

jest.mock('./TeamLogo', () => {
  const Logo: React.FC<{ team?: string }> = ({ team }) => <span data-team={team} />;
  Logo.displayName = 'TeamLogoMock';

  return Logo;
});

const team = (abbrev: string, id: number, score: number) => ({
  id,
  abbrev,
  score,
  sog: 7,
  placeName: { default: 'City' },
  commonName: { default: `City ${abbrev}s` },
});

const game = (awayScore: number, overrides: Record<string, unknown> = {}) => ({
  id: 1,
  gameState: 'LIVE',
  awayTeam: team('AWY', 1, awayScore),
  homeTeam: team('HOM', 2, 0),
  periodDescriptor: { number: 2, periodType: 'REG', maxRegulationPeriods: 3 },
  clock: { timeRemaining: '12:34', running: false, inIntermission: false },
  situation: {
    awayTeam: { strength: 5, situationDescriptions: ['PP'] },
    homeTeam: { strength: 4 },
    timeRemaining: '01:30',
  },
  summary: {
    scoring: [
      {
        periodDescriptor: { number: 2, periodType: 'REG' },
        goals: Array.from({ length: awayScore }, () => ({
          firstName: { default: 'Sam' },
          lastName: { default: 'Sniper' },
          teamAbbrev: { default: 'AWY' },
          strength: 'pp',
          assists: [],
          awayScore,
          homeScore: 0,
          timeInPeriod: '05:00',
        })),
      },
    ],
  },
  ...overrides,
});

type Ctx = NonNullable<React.ComponentProps<typeof GameContext.Provider>['value']>;

const wrap = (g: ReturnType<typeof game>, onClose = jest.fn()) => (
  <GameContext.Provider
    value={
      {
        gameData: {
          game: g,
          rightRail: {
            teamGameStats: [
              { category: 'hits', awayValue: 3, homeValue: 5 },
              { category: 'takeaways', awayValue: 0, homeValue: 0 },
            ],
          },
        },
        gameState: g.gameState,
        pageError: null,
      } as unknown as Ctx
    }
  >
    <GameCompanion onClose={onClose} />
  </GameContext.Provider>
);

const renderCompanion = async (ui: React.ReactElement) => {
  const result = render(ui);
  await act(async () => {});

  return result;
};

const boxscore = {
  playerByGameStats: {
    awayTeam: {
      forwards: [
        {
          playerId: 11,
          name: { default: 'A. Sniper' },
          goals: 2,
          assists: 0,
          points: 2,
          sog: 5,
          toi: '10:00',
        },
        {
          playerId: 12,
          name: { default: 'A. Grinder' },
          goals: 0,
          assists: 0,
          points: 0,
          sog: 1,
          toi: '08:00',
        },
      ],
      defense: [],
      goalies: [
        {
          playerId: 13,
          name: { default: 'A. Goalie' },
          saves: 9,
          shotsAgainst: 10,
          savePctg: 0.9,
          toi: '20:00',
        },
      ],
    },
    homeTeam: { forwards: [], defense: [], goalies: [] },
  },
};

beforeEach(() => {
  global.fetch = jest.fn().mockImplementation(async (url: string) => ({
    ok: true,
    json: async () =>
      url.endsWith('/boxscore')
        ? boxscore
        : {
            plays: [
              {
                eventId: 9,
                typeDescKey: 'hit',
                timeInPeriod: '07:00',
                periodDescriptor: { number: 2 },
                details: { eventOwnerTeamId: 2, hittingPlayerId: 55 },
              },
            ],
            rosterSpots: [
              { playerId: 55, firstName: { default: 'Big' }, lastName: { default: 'Hitter' } },
            ],
          },
  })) as jest.Mock;
});

describe('GameCompanion', () => {
  it('renders scoreboard, power play, stats, and latest plays', async () => {
    await renderCompanion(wrap(game(1)));

    expect(screen.getByRole('dialog', { name: 'Fullscreen mode' })).toBeInTheDocument();
    expect(screen.getByText('12:34')).toBeInTheDocument();
    expect(screen.getByText(/AWY PP/)).toBeInTheDocument();
    expect(screen.getByText('Hits')).toBeInTheDocument();
    expect(await screen.findByText(/Hitter/)).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/nhl/gamecenter/1/play-by-play',
      expect.anything()
    );
  });

  it('splits a 0–0 stat bar evenly', async () => {
    await renderCompanion(wrap(game(1)));

    const bar = screen.getByText('Takeaways').parentElement?.nextElementSibling;
    const [awayFill, homeFill] = Array.from(bar?.children || []) as HTMLElement[];
    expect(awayFill.style.width).toBe('50%');
    expect(homeFill.style.width).toBe('50%');
  });

  it('labels a pulled goalie as an empty net rather than a power play', async () => {
    await renderCompanion(
      wrap(
        game(0, {
          situation: {
            awayTeam: { strength: 5 },
            homeTeam: { strength: 6, situationDescriptions: ['EN'] },
          },
        })
      )
    );

    expect(screen.getByText(/HOM Empty net/)).toBeInTheDocument();
    expect(screen.queryByText(/ PP/)).not.toBeInTheDocument();
  });

  it('keeps assists on older goals in the shorter rows', async () => {
    const g = game(3, { gameState: 'OFF' });
    const goals = (g.summary.scoring[0].goals as Record<string, unknown>[]).map((goal, i) => ({
      ...goal,
      lastName: { default: `Scorer${i}` },
      assists: i === 0 ? [{ lastName: { default: 'Helper' }, name: { default: 'H. Helper' } }] : [],
    }));
    g.summary.scoring[0].goals = goals as (typeof g.summary.scoring)[0]['goals'];
    await renderCompanion(wrap(g));

    expect(screen.getByText('Helper')).toBeInTheDocument();
    expect(screen.getAllByText('Unassisted')).toHaveLength(2);
  });

  const shootoutEvents = [
    { sequence: 1, teamAbbrev: { default: 'AWY' }, lastName: { default: 'Miss' }, result: 'save' },
    { sequence: 2, teamAbbrev: { default: 'HOM' }, lastName: { default: 'Saved' }, result: 'save' },
    {
      sequence: 3,
      teamAbbrev: { default: 'AWY' },
      firstName: { default: 'Sam' },
      lastName: { default: 'Deke' },
      result: 'goal',
    },
  ];

  it('shows the shootout tally and labels the winner after a shootout', async () => {
    const g = game(1, {
      gameState: 'OFF',
      periodDescriptor: { number: 5, periodType: 'SO', maxRegulationPeriods: 3 },
    });
    g.summary.scoring[0].periodDescriptor = { number: 5, periodType: 'SO' };
    (g.summary as Record<string, unknown>).shootout = { events: shootoutEvents };
    await renderCompanion(wrap(g));

    expect(screen.getByText('Final/SO')).toBeInTheDocument();
    expect(screen.getByText('Shootout')).toBeInTheDocument();
    expect(screen.getByText('Shootout winner')).toBeInTheDocument();
    expect(screen.getByText('SO')).toBeInTheDocument();
    expect(screen.getAllByTitle(/· Goal$/)).toHaveLength(1);
    expect(screen.getAllByTitle('Not taken')).toHaveLength(1);
  });

  it('replaces On Ice with the shootout during a live shootout', async () => {
    const g = game(0, {
      periodDescriptor: { number: 5, periodType: 'SO', maxRegulationPeriods: 3 },
      situation: undefined,
    });
    (g.summary as Record<string, unknown>).shootout = { events: shootoutEvents };
    await renderCompanion(wrap(g));

    expect(screen.getByText('Shootout', { selector: 'div' })).toBeInTheDocument();
    expect(screen.getByText('1–0')).toBeInTheDocument();
    expect(screen.getByText('Attempts')).toBeInTheDocument();
    expect(screen.getByText('Sam Deke')).toBeInTheDocument();
    expect(screen.getAllByTitle('Not taken')).toHaveLength(3);
    expect(screen.queryByText('On Ice')).not.toBeInTheDocument();
  });

  it('shows a goal alert when a score increases', async () => {
    const { rerender } = await renderCompanion(wrap(game(0)));
    expect(screen.queryByText('Goal!')).not.toBeInTheDocument();

    rerender(wrap(game(1)));
    expect(screen.getByText('Goal!')).toBeInTheDocument();
  });

  it('closes on Escape when not fullscreen', async () => {
    const onClose = jest.fn();
    await renderCompanion(wrap(game(0), onClose));
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('shows players on ice, empty net, and the penalty box during live play', async () => {
    const g = game(0);
    const skater = (playerId: number, name: string, totalSOI = 90) => ({
      playerId,
      name: { default: name },
      sweaterNumber: playerId,
      positionCode: 'C',
      totalSOI,
    });
    (g.summary as Record<string, unknown>).iceSurface = {
      awayTeam: {
        forwards: [skater(21, 'A. Center')],
        defensemen: [],
        goalies: [{ ...skater(30, 'A. Keeper', 1200), positionCode: 'G' }],
        penaltyBox: [],
      },
      homeTeam: {
        forwards: [skater(41, 'H. Winger', 75)],
        defensemen: [],
        goalies: [],
        penaltyBox: [{ ...skater(17, 'H. Boxed'), secondsRemaining: 74 }],
      },
    };
    await renderCompanion(wrap(g));

    expect(screen.getByText('On Ice')).toBeInTheDocument();
    expect(screen.getByText('A. Center')).toBeInTheDocument();
    expect(screen.getByText('1:15')).toBeInTheDocument();
    expect(screen.getByText('Empty Net')).toBeInTheDocument();
    expect(screen.getByText('H. Boxed')).toBeInTheDocument();
    expect(screen.getByText('01:14')).toBeInTheDocument();
  });

  it('shows goaltending and top skaters during intermission', async () => {
    await renderCompanion(
      wrap(game(1, { clock: { timeRemaining: '15:00', running: true, inIntermission: true } }))
    );

    expect(screen.getByText(/Intermission/)).toBeInTheDocument();
    expect(await screen.findByText('A. Goalie')).toBeInTheDocument();
    expect(screen.getByText('9/10')).toBeInTheDocument();
    expect(screen.getByText('A. Sniper')).toBeInTheDocument();
    expect(screen.queryByText('Latest Plays')).not.toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith('/api/nhl/gamecenter/1/boxscore', expect.anything());
  });

  it('shows three stars and top players after the game', async () => {
    const g = game(1, { gameState: 'OFF' });
    (g.summary as Record<string, unknown>).threeStars = [
      {
        star: 1,
        playerId: 11,
        teamAbbrev: 'AWY',
        name: { default: 'A. Sniper' },
        goals: 2,
        assists: 0,
      },
    ];
    await renderCompanion(wrap(g));

    expect(screen.getByText('Final')).toBeInTheDocument();
    expect(screen.getByText('Three Stars')).toBeInTheDocument();
    expect(screen.getByText('AWY · 2G 0A')).toBeInTheDocument();
    expect(await screen.findByText('A. Goalie')).toBeInTheDocument();
    expect(screen.queryByText('Latest Plays')).not.toBeInTheDocument();
  });

  describe('fullscreen and keyboard handling', () => {
    let fullscreenElement: Element | null = null;
    const requestFullscreen = jest.fn().mockResolvedValue(undefined);
    const exitFullscreen = jest.fn().mockResolvedValue(undefined);

    beforeEach(() => {
      fullscreenElement = null;
      requestFullscreen.mockClear();
      exitFullscreen.mockClear();
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        get: () => fullscreenElement,
      });
      Object.defineProperty(document, 'exitFullscreen', {
        configurable: true,
        value: exitFullscreen,
      });
      Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
        configurable: true,
        value: requestFullscreen,
      });
    });

    const setFullscreen = (active: boolean) => {
      fullscreenElement = active ? document.documentElement : null;
      act(() => {
        document.dispatchEvent(new Event('fullscreenchange'));
      });
    };

    it('asks for the fullscreen mode view itself to go fullscreen when it opens', async () => {
      await renderCompanion(wrap(game(0)));
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
    });

    it('closes when the browser leaves fullscreen on its own', async () => {
      const onClose = jest.fn();
      await renderCompanion(wrap(game(0), onClose));
      setFullscreen(true);
      setFullscreen(false);
      expect(onClose).toHaveBeenCalled();
    });

    it('stays open when F switches back to a windowed view', async () => {
      const onClose = jest.fn();
      await renderCompanion(wrap(game(0), onClose));
      setFullscreen(true);
      fireEvent.keyDown(window, { key: 'f' });
      expect(exitFullscreen).toHaveBeenCalled();
      setFullscreen(false);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('closes on Escape even while in browser fullscreen', async () => {
      const onClose = jest.fn();
      await renderCompanion(wrap(game(0), onClose));
      setFullscreen(true);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(exitFullscreen).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });

    it('ignores F with modifier keys or while typing', async () => {
      await renderCompanion(
        <>
          <input aria-label="search" />
          {wrap(game(0))}
        </>
      );
      requestFullscreen.mockClear();
      fireEvent.keyDown(window, { key: 'f', metaKey: true });
      fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
      fireEvent.keyDown(screen.getByLabelText('search', { selector: 'input' }), { key: 'f' });
      expect(requestFullscreen).not.toHaveBeenCalled();

      fireEvent.keyDown(window, { key: 'f' });
      expect(requestFullscreen).toHaveBeenCalled();
    });
  });

  it('releases a wake lock that arrives after closing', async () => {
    let resolve: (sentinel: { release: jest.Mock }) => void = () => undefined;
    const sentinel = { release: jest.fn().mockResolvedValue(undefined) };
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request: () => new Promise((r) => (resolve = r)) },
    });
    const { unmount } = await renderCompanion(wrap(game(0)));
    unmount();
    await act(async () => {
      resolve(sentinel);
    });
    expect(sentinel.release).toHaveBeenCalled();
  });

  it('shows goalie time on ice in the TOI column', async () => {
    await renderCompanion(
      wrap(game(1, { clock: { timeRemaining: '15:00', running: true, inIntermission: true } }))
    );
    expect(await screen.findByText('A. Goalie')).toBeInTheDocument();
    expect(screen.getByText('20:00')).toBeInTheDocument();
    expect(screen.getByText(/SV · \.900/)).toBeInTheDocument();
  });
  describe('before the game', () => {
    const pregame = (gameState: string) =>
      game(0, {
        gameState,
        startTimeUTC: new Date(Date.now() + (2 * 3600 + 5 * 60) * 1000).toISOString(),
        venue: { default: 'Big Arena' },
        awayTeam: { ...team('AWY', 1, 0), record: '20-10-2' },
        clock: undefined,
        situation: undefined,
        summary: undefined,
        matchup: {
          skaterComparison: {
            contextLabel: 'last_5_games',
            leaders: [
              {
                category: 'goals',
                awayLeader: {
                  playerId: 1,
                  firstName: { default: 'Away' },
                  lastName: { default: 'Scorer' },
                  value: 4,
                },
                homeLeader: {
                  playerId: 2,
                  firstName: { default: 'Home' },
                  lastName: { default: 'Shooter' },
                  value: 3,
                },
              },
            ],
          },
        },
      });

    const wrapPreview = (g: Record<string, unknown>) => (
      <GameContext.Provider
        value={
          {
            gameData: {
              game: g,
              rightRail: {
                seasonSeries: [
                  {
                    id: 10,
                    gameState: 'OFF',
                    startTimeUTC: '2026-11-02T00:00:00Z',
                    awayTeam: { abbrev: 'HOM', score: 3 },
                    homeTeam: { abbrev: 'AWY', score: 4 },
                    gameOutcome: { lastPeriodType: 'SO' },
                  },
                  {
                    id: 1,
                    gameState: g.gameState,
                    startTimeUTC: g.startTimeUTC,
                    awayTeam: { abbrev: 'AWY' },
                    homeTeam: { abbrev: 'HOM' },
                  },
                  {
                    id: 30,
                    gameState: 'FUT',
                    startTimeUTC: '2027-02-14T00:00:00Z',
                    awayTeam: { abbrev: 'HOM' },
                    homeTeam: { abbrev: 'AWY' },
                  },
                ],
                last10Record: {
                  awayTeam: {
                    record: '6-2-2',
                    pastGameResults: [
                      { gameResult: 'W', opponentAbbrev: 'BOS' },
                      { gameResult: 'OTL', opponentAbbrev: 'TOR' },
                      { gameResult: 'SOL', opponentAbbrev: 'MTL' },
                      { gameResult: 'L', opponentAbbrev: 'OTT' },
                    ],
                  },
                },
                teamSeasonStats: {
                  awayTeam: { ppPctg: 0.25, ppPctgRank: 3 },
                  homeTeam: { ppPctg: 0.2, ppPctgRank: 12 },
                },
              },
            },
            gameState: g.gameState,
            pageError: null,
          } as unknown as Ctx
        }
      >
        <GameCompanion onClose={jest.fn()} />
      </GameContext.Provider>
    );

    afterEach(() => {
      jest.useRealTimers();
    });

    it('shows a countdown, game details, and the matchup for an upcoming game', async () => {
      jest.useFakeTimers();
      await renderCompanion(wrapPreview(pregame('FUT')));

      expect(screen.getByText('Upcoming')).toBeInTheDocument();
      expect(screen.getByLabelText('Time until puck drop')).toHaveTextContent('2:05:00');
      expect(screen.getByText(/Puck drop .* · Big Arena/)).toBeInTheDocument();
      expect(screen.getByText('20-10-2')).toBeInTheDocument();
      expect(screen.getByText('A. Scorer')).toBeInTheDocument();
      expect(screen.getByText('25.0%')).toBeInTheDocument();
      expect(screen.getByText('3rd')).toBeInTheDocument();
      expect(screen.getByText('F/SO')).toBeInTheDocument();
      expect(screen.getByText('This game')).toBeInTheDocument();
      expect(screen.getAllByText(/^(Nov|Feb) \d+$/)).toHaveLength(2);
      expect(screen.getByTitle('OTL vs TOR')).toHaveTextContent('OTL');
      expect(screen.getByTitle('SOL vs MTL')).toHaveTextContent('SOL');
      expect(screen.getByTitle('L vs OTT')).toHaveTextContent('L');
      expect(screen.queryByText('No plays yet.')).not.toBeInTheDocument();
      expect(screen.queryByText(/SOG/)).not.toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(65 * 1000);
      });
      expect(screen.getByLabelText('Time until puck drop')).toHaveTextContent('2:03:55');
    });

    it('keeps every meeting and drops the Last 10 detail when the column overflows', async () => {
      const scroll = jest
        .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
        .mockImplementation(function (this: HTMLElement) {
          return this.tagName === 'SECTION' ? 1000 : 0;
        });
      const client = jest
        .spyOn(HTMLElement.prototype, 'clientHeight', 'get')
        .mockImplementation(function (this: HTMLElement) {
          return this.tagName === 'SECTION' ? 500 : 0;
        });

      await renderCompanion(wrapPreview(pregame('FUT')));

      expect(screen.getByText('F/SO')).toBeInTheDocument();
      expect(screen.getByText('This game')).toBeInTheDocument();
      expect(screen.getAllByText(/^(Nov|Feb) \d+$/)).toHaveLength(2);
      expect(screen.getByText('6-2-2')).toBeInTheDocument();
      expect(screen.queryByTitle('OTL vs TOR')).not.toBeInTheDocument();

      scroll.mockRestore();
      client.mockRestore();
    });

    it('keeps the preview columns and countdown during pregame', async () => {
      jest.useFakeTimers();
      await renderCompanion(wrapPreview(pregame('PRE')));

      expect(screen.getByText('Pregame')).toBeInTheDocument();
      expect(screen.getByLabelText('Time until puck drop')).toHaveTextContent('2:05:00');
      expect(screen.getByText('Season Series')).toBeInTheDocument();
      expect(screen.getByText('Players to Watch', { exact: false })).toBeInTheDocument();
      expect(screen.getByText('Season Stats')).toBeInTheDocument();
      expect(screen.getByText('A. Scorer')).toBeInTheDocument();
      expect(screen.queryByText('Latest Plays')).not.toBeInTheDocument();
      expect(screen.queryByText('Game Stats')).not.toBeInTheDocument();
      expect(global.fetch).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(65 * 1000);
      });
      expect(screen.getByLabelText('Time until puck drop')).toHaveTextContent('2:03:55');
    });

    it('shows "Starting soon" when a pregame game passes its start time', async () => {
      await renderCompanion(
        wrapPreview({ ...pregame('PRE'), startTimeUTC: new Date(Date.now() - 60000).toISOString() })
      );

      expect(screen.getByLabelText('Time until puck drop')).toHaveTextContent('Starting soon');
      expect(screen.getByText('Season Stats')).toBeInTheDocument();
    });
  });
});
