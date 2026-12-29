import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import GameSubPageNavigation from './GameSubPageNavigation';

const push = jest.fn();
let mockPathname = '/game/1';
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push }),
}));

jest.mock('./GameCompanion', () => ({
  __esModule: true,
  default: () => <div data-testid="fullscreen-mode" />,
}));

let mockGame: Record<string, unknown> = {};

// Mock FontAwesome to avoid heavy DOM
jest.mock('@fortawesome/react-fontawesome', () => ({
  FontAwesomeIcon: (props: { icon?: { iconName?: string } }) => (
    <span data-icon={props.icon?.iconName || 'icon'} />
  ),
}));

// Mock FloatingAudioPlayer to a simple placeholder to prevent extra async/state side effects
jest.mock('./FloatingAudioPlayer', () => ({
  __esModule: true,
  default: ({ isVisible, label }: { isVisible?: boolean; label?: string }) =>
    isVisible ? <div data-testid="audio-player">Audio {label}</div> : null,
}));

// Provide minimal GameContext
jest.mock('../contexts/GameContext', () => ({
  useGameContext: () => ({
    gameData: {
      game: mockGame,
    },
  }),
}));

const baseGame = {
  id: 1,
  gameState: 'FUT',
  gameScheduleState: 'OK',
  tvBroadcasts: [],
  homeTeam: { radioLink: 'homeRadio', placeName: { default: 'HomeCity' } },
  awayTeam: { radioLink: 'awayRadio', placeName: { default: 'AwayCity' } },
};

beforeEach(() => {
  mockGame = { ...baseGame };
  mockPathname = '/game/1';
  push.mockClear();
});

describe('GameSubPageNavigation (smoke)', () => {
  it('shows preview when FUT state and opens audio player (home)', () => {
    render(<GameSubPageNavigation />);
    expect(screen.getByText(/Preview/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Home'));
    // After clicking we expect buttons still present (ensures no crash)
    expect(screen.getByText('Away')).toBeInTheDocument();
  });
});

describe('GameSubPageNavigation hotkeys', () => {
  it('navigates between game pages', () => {
    mockGame = { ...baseGame, gameState: 'LIVE', gameType: 2 };
    render(<GameSubPageNavigation />);

    fireEvent.keyDown(window, { key: 'p' });
    expect(push).toHaveBeenLastCalledWith('/game/1/play-by-play');
    fireEvent.keyDown(window, { key: 'b' });
    expect(push).toHaveBeenLastCalledWith('/game/1/boxscore');
    fireEvent.keyDown(window, { key: 'h' });
    expect(push).toHaveBeenLastCalledWith('/game/1/highlights');
    fireEvent.keyDown(window, { key: 'g' });
    expect(push).toHaveBeenLastCalledWith('/game/1');
    push.mockClear();
    fireEvent.keyDown(window, { key: 's' });
    expect(push).toHaveBeenLastCalledWith('/game/1');
  });

  it('opens fullscreen mode with f', () => {
    mockGame = { ...baseGame, gameState: 'LIVE' };
    render(<GameSubPageNavigation />);

    expect(screen.getByText('Fullscreen Mode').closest('button')).toHaveClass(
      'hidden',
      'md:inline'
    );
    fireEvent.keyDown(window, { key: 'f' });
    expect(screen.getByTestId('fullscreen-mode')).toBeInTheDocument();
  });

  it('offers fullscreen mode for upcoming games', () => {
    render(<GameSubPageNavigation />);

    expect(screen.getByText('Fullscreen Mode')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'f' });
    expect(screen.getByTestId('fullscreen-mode')).toBeInTheDocument();
  });

  it('only offers shortcuts for pages that exist yet', () => {
    mockGame = { ...baseGame, gameScheduleState: 'PPD' };
    render(<GameSubPageNavigation />);

    expect(screen.queryByText('Fullscreen Mode')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'p' });
    fireEvent.keyDown(window, { key: 'b' });
    fireEvent.keyDown(window, { key: 'f' });
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByTestId('fullscreen-mode')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: '?' });
    const dialog = screen.getByRole('dialog', { name: 'Keyboard Shortcuts' });
    expect(within(dialog).getByText('Preview')).toBeInTheDocument();
    expect(within(dialog).queryByText('Gamecenter')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Box score')).not.toBeInTheDocument();
  });

  it('ignores keys while typing or with modifiers, and closes the dialog with Escape', () => {
    mockGame = { ...baseGame, gameState: 'LIVE' };
    render(
      <>
        <input aria-label="search" />
        <GameSubPageNavigation />
      </>
    );

    fireEvent.keyDown(screen.getByLabelText('search'), { key: 'b' });
    fireEvent.keyDown(window, { key: 'b', metaKey: true });
    expect(push).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cycles through available tabs with [ and ]', () => {
    mockGame = { ...baseGame, gameState: 'LIVE', gameType: 2 };
    mockPathname = '/game/1/highlights';
    render(<GameSubPageNavigation />);

    fireEvent.keyDown(window, { key: ']' });
    expect(push).toHaveBeenLastCalledWith('/game/1');
    fireEvent.keyDown(window, { key: '[' });
    expect(push).toHaveBeenLastCalledWith('/game/1/play-by-play');
  });

  it('lists period shortcuts on the play-by-play page', () => {
    mockGame = { ...baseGame, gameState: 'LIVE', periodDescriptor: { number: 4 } };
    mockPathname = '/game/1/play-by-play';
    render(<GameSubPageNavigation />);

    fireEvent.keyDown(window, { key: '?' });
    const dialog = screen.getByRole('dialog', { name: 'Keyboard Shortcuts' });
    expect(within(dialog).getByText('Jump to period')).toBeInTheDocument();
    expect(within(dialog).getByText('Overtime')).toBeInTheDocument();
    expect(within(dialog).getByText('All periods')).toBeInTheDocument();
    expect(within(dialog).getByText('Next tab')).toBeInTheDocument();
  });
});
