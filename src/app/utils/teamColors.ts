import type { TeamDataEntry } from '@/app/types/team';
import { getTeamDataByAbbreviation } from './teamData';

const HEX = /^#[0-9a-f]{6}$/i;
const MIN_COLOR_DISTANCE = 120;
const FULLSCREEN_BACKGROUND = '#020617';
const FULLSCREEN_MIN_CONTRAST = 3;
const FULLSCREEN_NEUTRAL = '#cbd5e1';
const PAGE_NEUTRAL = '#64748b';

const isHex = (color: string | undefined): color is string => HEX.test(color || '');

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;

    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (hex: string, background: string) =>
  (luminance(hex) + 0.05) / (luminance(background) + 0.05);

const lighten = (hex: string, amount: number) =>
  `#${channels(hex)
    .map((c) =>
      Math.round(c + (255 - c) * amount)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;

const isDistinct = (a: string, b: string) => {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);

  return Math.hypot(ar - br, ag - bg, ab - bb) >= MIN_COLOR_DISTANCE;
};

const teamColors = (abbrev: string, isHome: boolean) => {
  const { teamColor, secondaryTeamColor } = getTeamDataByAbbreviation(abbrev, isHome);

  return [teamColor, secondaryTeamColor].filter(isHex);
};

// Fullscreen mode draws thin accents on a dark background, so colors must contrast with it.
const fullscreenCandidates = (abbrev: string, isHome: boolean) => {
  const colors = teamColors(abbrev, isHome);
  const readable = colors.filter(
    (c) => contrast(c, FULLSCREEN_BACKGROUND) >= FULLSCREEN_MIN_CONTRAST
  );
  if (readable.length === 0 && colors[0]) {
    for (let amount = 0.1; amount < 1; amount += 0.1) {
      const lighter = lighten(colors[0], amount);
      if (contrast(lighter, FULLSCREEN_BACKGROUND) >= FULLSCREEN_MIN_CONTRAST) {
        readable.push(lighter);
        break;
      }
    }
  }

  return [...readable, FULLSCREEN_NEUTRAL];
};

export const accentColor = (abbrev: string, isHome: boolean) =>
  fullscreenCandidates(abbrev, isHome)[0];

export const accentColors = (awayAbbrev: string, homeAbbrev: string) => {
  const awayCandidates = fullscreenCandidates(awayAbbrev, false);
  const homeCandidates = fullscreenCandidates(homeAbbrev, true);
  for (const awayColor of awayCandidates) {
    const homeColor = homeCandidates.find((c) => isDistinct(c, awayColor));
    if (homeColor) {
      return { awayColor, homeColor };
    }
  }

  return { awayColor: awayCandidates[0], homeColor: homeCandidates[0] };
};

// Game pages keep the home team's primary color and pick an away color that can be told apart
// from it, swapping the away team's colors when its secondary is used.
export const getGameTeamData = (
  awayAbbrev: string,
  homeAbbrev: string
): { awayTeamData: TeamDataEntry; homeTeamData: TeamDataEntry } => {
  const homeTeamData = getTeamDataByAbbreviation(homeAbbrev, true);
  const awayTeamData = getTeamDataByAbbreviation(awayAbbrev, false);
  const homeColor = homeTeamData.teamColor;
  if (!isHex(homeColor) || !isHex(awayTeamData.teamColor)) {
    return { awayTeamData, homeTeamData };
  }
  const awayColor =
    teamColors(awayAbbrev, false).find((c) => isDistinct(c, homeColor)) ?? PAGE_NEUTRAL;
  if (awayColor === awayTeamData.teamColor) {
    return { awayTeamData, homeTeamData };
  }

  return {
    awayTeamData: {
      ...awayTeamData,
      teamColor: awayColor,
      secondaryTeamColor: awayTeamData.teamColor,
    },
    homeTeamData,
  };
};
