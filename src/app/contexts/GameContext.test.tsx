import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import GameProvider, { useGameContext } from './GameContext';
import * as formatters from '@/app/utils/formatters';

jest.mock('@/app/utils/formatters', () => ({
  formatHeadTitle: jest.fn(),
}));

const TestConsumer: React.FC = () => {
  const { gameState, gameData, pageError } = useGameContext();

  return (
    <div>
      <span data-testid="game-state">{gameState}</span>
      {gameData?.game?.homeTeam?.abbrev && (
        <span data-testid="home-team">{gameData.game.homeTeam.abbrev}</span>
      )}
      {pageError && <span data-testid="page-error">{pageError.message}</span>}
    </div>
  );
};

const makeFetchResponse = (ok: boolean, jsonData: unknown, status = 200) =>
  ({
    ok,
    status,
    json: async () => jsonData,
  }) as Response;

const mockFetch = jest.fn() as jest.MockedFunction<typeof fetch>;

describe('GameContext', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    // use real timers for async data resolution
    // Silence expected error logs so test output is clean; unexpected errors will still fail tests
    jest.spyOn(console, 'error').mockImplementation(() => {
      /* silent expected error */
    });
  });

  afterEach(() => {
    // nothing to cleanup for real timers
    (console.error as unknown as jest.Mock).mockRestore?.();
  });

  test('loads game data and sets state', async () => {
    const gameLanding = {
      homeTeam: { abbrev: 'HOM', score: 2 },
      awayTeam: { abbrev: 'AWY', score: 1 },
      gameState: 'LIVE',
      gameScheduleState: 'OK',
    };
    global.fetch = mockFetch;
    mockFetch.mockReset();
    mockFetch
      .mockResolvedValueOnce(makeFetchResponse(true, gameLanding))
      .mockResolvedValueOnce(makeFetchResponse(true, { some: 'right-rail' }))
      .mockResolvedValueOnce(makeFetchResponse(true, { some: 'story' }));

    render(
      <GameProvider gameId="1234">
        <TestConsumer />
      </GameProvider>
    );

    await waitFor(() => expect(screen.getByTestId('game-state').textContent).toBe('LIVE'));
    expect(screen.getByTestId('home-team').textContent).toBe('HOM');
    // formatHeadTitle should have been called twice (initial and live update)
    expect(formatters.formatHeadTitle).toHaveBeenCalled();
  });

  test('sets pageError on 404', async () => {
    global.fetch = mockFetch;
    mockFetch.mockReset();
    mockFetch
      .mockResolvedValueOnce({ ok: false, status: 404 } as Response)
      .mockResolvedValueOnce(makeFetchResponse(true, {}))
      .mockResolvedValueOnce(makeFetchResponse(true, {}));

    render(
      <GameProvider gameId="9999">
        <TestConsumer />
      </GameProvider>
    );

    await waitFor(() => expect(screen.getByTestId('page-error')).toBeTruthy());
    expect(screen.getByTestId('page-error').textContent).toMatch(/Game not found/);
  });
  describe('refresh schedule', () => {
    const MIN = 60 * 1000;
    const landingCalls = () =>
      mockFetch.mock.calls.filter(([url]) => String(url).endsWith('/landing')).length;

    const renderWith = async (landing: Record<string, unknown>) => {
      global.fetch = mockFetch;
      mockFetch.mockImplementation(async (url) =>
        makeFetchResponse(true, String(url).endsWith('/landing') ? landing : {})
      );
      render(
        <GameProvider gameId="1">
          <TestConsumer />
        </GameProvider>
      );
      await act(async () => {});
      mockFetch.mockClear();
    };

    const advance = async (ms: number) => {
      await act(async () => {
        jest.advanceTimersByTime(ms);
      });
    };

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('waits until 30 minutes before an upcoming game starts', async () => {
      await renderWith({
        gameState: 'FUT',
        gameScheduleState: 'OK',
        startTimeUTC: new Date(Date.now() + 120 * MIN).toISOString(),
      });

      await advance(60 * MIN);
      expect(landingCalls()).toBe(0);

      await advance(30 * MIN);
      expect(landingCalls()).toBe(1);

      await advance(15 * 1000);
      expect(landingCalls()).toBe(2);
    });

    test('polls an upcoming game that is less than 30 minutes away', async () => {
      await renderWith({
        gameState: 'FUT',
        gameScheduleState: 'OK',
        startTimeUTC: new Date(Date.now() + 10 * MIN).toISOString(),
      });

      await advance(15 * 1000);
      expect(landingCalls()).toBe(1);
    });

    test('polls a pregame game', async () => {
      await renderWith({
        gameState: 'PRE',
        gameScheduleState: 'OK',
        startTimeUTC: new Date(Date.now() + 20 * MIN).toISOString(),
      });

      await advance(30 * 1000);
      expect(landingCalls()).toBe(2);
    });
  });
});
