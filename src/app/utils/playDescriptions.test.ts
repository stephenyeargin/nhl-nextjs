import { formatPlayDescription, formatPlayLabel } from './playDescriptions';

const roster = [
  { playerId: 1, firstName: { default: 'Filip' }, lastName: { default: 'Forsberg' } },
  { playerId: 2, firstName: { default: 'Juuse' }, lastName: { default: 'Saros' } },
  { playerId: 3, firstName: { default: 'Roman' }, lastName: { default: 'Josi' } },
];

describe('formatPlayLabel', () => {
  test('uses GAME_EVENTS labels', () => {
    expect(formatPlayLabel('shot-on-goal')).toBe('Shot On Goal');
    expect(formatPlayLabel('mystery-event')).toBe('mystery event');
  });
});

describe('formatPlayDescription', () => {
  test('describes stoppages with GAME_EVENTS labels', () => {
    expect(
      formatPlayDescription(
        { typeDescKey: 'stoppage', details: { reason: 'goalie-stopped-after-sog' } },
        roster
      )
    ).toBe('Goalie Stopped Shot');
  });

  test('describes shots, faceoffs, and missed shots like the play-by-play page', () => {
    expect(
      formatPlayDescription(
        { typeDescKey: 'shot-on-goal', details: { shootingPlayerId: 1, goalieInNetId: 2 } },
        roster
      )
    ).toBe('Filip Forsberg took a shot on Juuse Saros');
    expect(
      formatPlayDescription(
        {
          typeDescKey: 'faceoff',
          details: { winningPlayerId: 1, losingPlayerId: 3, zoneCode: 'O' },
        },
        roster
      )
    ).toBe('Filip Forsberg won a faceoff against Roman Josi in the offensive zone');
    expect(
      formatPlayDescription(
        {
          typeDescKey: 'missed-shot',
          details: { shootingPlayerId: 3, shotType: 'wrist', reason: 'wide-left' },
        },
        roster
      )
    ).toBe('Roman Josi missed a wrist shot (wide left)');
  });

  test('describes goals with assists', () => {
    expect(
      formatPlayDescription(
        {
          typeDescKey: 'goal',
          details: {
            scoringPlayerId: 1,
            scoringPlayerTotal: 12,
            shotType: 'wrist',
            assist1PlayerId: 3,
          },
        },
        roster
      )
    ).toMatch(/^Filip Forsberg \(12\) scored.*Assisted by Roman Josi$/);
  });

  test('describes period boundaries', () => {
    expect(
      formatPlayDescription(
        { typeDescKey: 'period-start', periodDescriptor: { number: 2 } },
        roster
      )
    ).toBe('Start of 2nd Period');
  });
});
