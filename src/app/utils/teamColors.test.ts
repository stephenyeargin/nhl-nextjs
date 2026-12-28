import { accentColor, accentColors, getGameTeamData } from './teamColors';

describe('accentColor', () => {
  it('keeps a primary color that reads on the dark background', () => {
    expect(accentColor('CAR', true)).toBe('#c8102e');
  });

  it('falls back to the secondary color when the primary is too dark', () => {
    expect(accentColor('TBL', true)).toBe('#FFFFFF');
    expect(accentColor('FLA', true)).toBe('#c8102E');
  });

  it('lightens the primary color when neither color reads', () => {
    expect(accentColor('WPG', true)).not.toBe('#041e42');
    expect(accentColor('WPG', true)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('accentColors', () => {
  it('keeps the two teams distinguishable when their accents are similar', () => {
    expect(accentColors('CBJ', 'WSH')).toEqual({ awayColor: '#ce1126', homeColor: '#cbd5e1' });
    expect(accentColors('TBL', 'FLA')).toEqual({ awayColor: '#FFFFFF', homeColor: '#c8102E' });
  });
});

describe('getGameTeamData', () => {
  it('leaves both teams alone when their primary colors differ', () => {
    const { awayTeamData, homeTeamData } = getGameTeamData('DET', 'NSH');
    expect(awayTeamData.teamColor).toBe('#c8102e');
    expect(homeTeamData.teamColor).toBe('#ffb81c');
  });

  it('keeps the home primary and switches the away team to its secondary color', () => {
    const { awayTeamData, homeTeamData } = getGameTeamData('CBJ', 'WSH');
    expect(homeTeamData.teamColor).toBe('#041E42');
    expect(awayTeamData.teamColor).toBe('#ce1126');
    expect(awayTeamData.secondaryTeamColor).toBe('#041e42');
  });

  it('falls back to a neutral away color when neither away color is distinct', () => {
    const { awayTeamData } = getGameTeamData('WPG', 'CBJ');
    expect(awayTeamData.teamColor).toBe('#64748b');
  });
});
