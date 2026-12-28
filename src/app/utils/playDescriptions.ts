import {
  GAME_EVENTS,
  MISS_TYPES,
  PENALTY_DESCRIPTIONS,
  ZONE_DESCRIPTIONS,
} from '@/app/utils/constants';
import { formatPeriodLabel } from '@/app/utils/formatters';

interface RosterPlayer {
  playerId?: number;
  firstName?: { default?: string };
  lastName?: { default?: string };
}

interface DescribablePlay {
  typeDescKey?: string;
  periodDescriptor?: { number?: number; periodType?: string; maxRegulationPeriods?: number };
  details?: Record<string, unknown>;
}

const lookup = (table: Record<string, string>, key: unknown) =>
  typeof key === 'string' ? table[key] : undefined;

export const formatPlayLabel = (typeDescKey?: string): string =>
  lookup(GAME_EVENTS, typeDescKey) || (typeDescKey || '').replace(/-/g, ' ');

export const formatPlayDescription = (play: DescribablePlay, rosterSpots: RosterPlayer[]) => {
  const e = play.details || {};
  const name = (id: unknown) => {
    const p = rosterSpots.find((r) => r.playerId === id);

    return p
      ? `${p.firstName?.default ?? ''} ${p.lastName?.default ?? ''}`.trim()
      : 'Unnamed Player';
  };
  const zone = lookup(ZONE_DESCRIPTIONS, e.zoneCode);
  const inZone = zone ? ` in the ${zone}` : '';

  switch (play.typeDescKey) {
    case 'period-start':
      return `Start of ${formatPeriodLabel(play.periodDescriptor, true)}`;
    case 'period-end':
      return `End of ${formatPeriodLabel(play.periodDescriptor, true)}`;
    case 'faceoff':
      return `${name(e.winningPlayerId)} won a faceoff against ${name(e.losingPlayerId)}${inZone}`;
    case 'blocked-shot':
      return `${name(e.shootingPlayerId)}'s shot was blocked by ${e.reason === 'teammate-blocked' ? 'teammate ' : ''}${name(e.blockingPlayerId)}`;
    case 'shot-on-goal':
      return e.goalieInNetId
        ? `${name(e.shootingPlayerId)} took a shot on ${name(e.goalieInNetId)}`
        : `${name(e.shootingPlayerId)} took a shot on an empty net`;
    case 'missed-shot': {
      const miss = e.reason ? ` (${lookup(MISS_TYPES, e.reason) || e.reason})` : '';

      return `${name(e.shootingPlayerId)} missed a${e.shotType ? ` ${e.shotType}` : ''} shot${miss}`;
    }
    case 'hit':
      return `${name(e.hittingPlayerId)} hit ${name(e.hitteePlayerId)}${inZone}`;
    case 'giveaway':
      return `${name(e.playerId)} gave the puck away${inZone}`;
    case 'takeaway':
      return `${name(e.playerId)} took the puck away${inZone}`;
    case 'stoppage': {
      const reason = lookup(GAME_EVENTS, e.reason) || '';
      const secondary =
        e.secondaryReason && e.secondaryReason !== e.reason
          ? `, ${lookup(GAME_EVENTS, e.secondaryReason) || e.secondaryReason}`
          : '';

      return `${reason}${secondary}`;
    }
    case 'goal': {
      const shot = lookup(GAME_EVENTS, e.shotType)?.toLowerCase();
      const assists = [e.assist1PlayerId, e.assist2PlayerId].filter(Boolean).map(name);

      return `${name(e.scoringPlayerId)}${e.scoringPlayerTotal ? ` (${e.scoringPlayerTotal})` : ''} scored${shot ? ` (${shot})` : ''}. ${assists.length ? `Assisted by ${assists.join(' and ')}` : 'Unassisted'}`;
    }
    case 'penalty': {
      const who = e.committedByPlayerId ? name(e.committedByPlayerId) : 'Team Penalty';
      const desc = lookup(PENALTY_DESCRIPTIONS, e.descKey);

      return [who, desc, e.duration ? `${e.duration} minutes` : ''].filter(Boolean).join(' · ');
    }
    case 'shootout-complete':
      return 'Shootout complete';
    case 'delayed-penalty':
      return 'Delayed penalty';
    case 'game-end':
      return 'End of game';
    default:
      return '';
  }
};
