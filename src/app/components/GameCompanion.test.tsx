import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import GameCompanion, { accentColor } from './GameCompanion';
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
    awayTeam: { strength: 5 },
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
            teamGameStats: [{ category: 'hits', awayValue: 3, homeValue: 5 }],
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
    render(wrap(game(1)));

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

  it('shows a goal alert when a score increases', () => {
    const { rerender } = render(wrap(game(0)));
    expect(screen.queryByText('Goal!')).not.toBeInTheDocument();

    rerender(wrap(game(1)));
    expect(screen.getByText('Goal!')).toBeInTheDocument();
  });

  it('closes on Escape when not fullscreen', async () => {
    const onClose = jest.fn();
    render(wrap(game(0), onClose));
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('shows players on ice, empty net, and the penalty box during live play', () => {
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
    render(wrap(g));

    expect(screen.getByText('On Ice')).toBeInTheDocument();
    expect(screen.getByText('A. Center')).toBeInTheDocument();
    expect(screen.getByText('1:15')).toBeInTheDocument();
    expect(screen.getByText('Empty Net')).toBeInTheDocument();
    expect(screen.getByText('H. Boxed')).toBeInTheDocument();
    expect(screen.getByText('01:14')).toBeInTheDocument();
  });

  it('shows goaltending and top skaters during intermission', async () => {
    render(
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
    render(wrap(g));

    expect(screen.getByText('Final')).toBeInTheDocument();
    expect(screen.getByText('Three Stars')).toBeInTheDocument();
    expect(screen.getByText('AWY · 2G 0A')).toBeInTheDocument();
    expect(await screen.findByText('A. Goalie')).toBeInTheDocument();
    expect(screen.queryByText('Latest Plays')).not.toBeInTheDocument();
  });
});

describe('accentColor', () => {
  const team = (abbrev: string) => ({ abbrev });

  it('keeps a primary color that reads on the dark background', () => {
    expect(accentColor(team('CAR'), true)).toBe('#c8102e');
  });

  it('falls back to the secondary color when the primary is too dark', () => {
    expect(accentColor(team('TBL'), true)).toBe('#FFFFFF');
    expect(accentColor(team('FLA'), true)).toBe('#c8102E');
  });

  it('lightens the primary color when neither color reads', () => {
    expect(accentColor(team('WPG'), true)).not.toBe('#041e42');
    expect(accentColor(team('WPG'), true)).toMatch(/^#[0-9a-f]{6}$/);
  });
});
