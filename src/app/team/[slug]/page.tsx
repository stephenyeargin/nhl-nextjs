import React from 'react';
import GameTile from '@/app/components/GameTile';
import StatsTable from '@/app/components/StatsTable';
import TeamLogo from '@/app/components/TeamLogo';
import { getTeamDataByAbbreviation, getTeamDataBySlug } from '@/app/utils/teamData';
import {
  formatOrdinalNumber,
  formatSeason,
  formatTextColorByBackgroundColor,
} from '@/app/utils/formatters';
import type { TeamSlugParam } from '@/app/types/routeParams';
import StoryCard from '@/app/components/StoryCard';
import TeamSchedule from '@/app/components/TeamSchedule';
import Link from 'next/link';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGlobe, faNewspaper } from '@fortawesome/free-solid-svg-icons';
import TeamStatsSummary from '@/app/components/TeamStatsSummary';

// Deliberately avoid strict typing on route params due to Next.js build-time PageProps typing expectations
// (can be a plain object or promise-like depending on internal inference). We unwrap defensively below.

// Flexible interfaces (avoid over-fitting to upstream API)
interface TeamStanding {
  conferenceSequence?: number;
  conferenceName?: string;
  divisionSequence?: number;
  divisionName?: string;
  gamesPlayed?: number;
  wins?: number;
  losses?: number;
  otLosses?: number;
  points?: number;
  pointPctg?: number;
  regulationWins?: number;
  regulationPlusOtWins?: number;
  goalFor?: number;
  goalAgainst?: number;
  goalDifferential?: number;
  homeWins?: number;
  homeLosses?: number;
  homeOtLosses?: number;
  roadWins?: number;
  roadLosses?: number;
  roadOtLosses?: number;
  shootoutWins?: number;
  shootoutLosses?: number;
  l10Wins?: number;
  l10Losses?: number;
  l10OtLosses?: number;
  streakCode?: string;
  streakCount?: number;
  clinchIndicator?: string;
  teamAbbrev?: { default: string } | string;
  [k: string]: unknown;
}

interface NewsItem {
  _entityId: string | number;
  slug: string;
  [k: string]: unknown;
}

type TeamPageProps = {
  params: TeamSlugParam | Promise<TeamSlugParam>;
};

export async function generateMetadata(props: TeamPageProps) {
  const rawParams = (await props?.params) as TeamSlugParam | Promise<TeamSlugParam>;
  const { slug } = await rawParams;
  let team = getTeamDataByAbbreviation(slug?.toUpperCase(), true);
  if (!team.teamId || team.abbreviation === 'NHL') {
    team = getTeamDataBySlug(slug, true);
  }

  if (!team.teamId || team.abbreviation === 'NHL') {
    return {
      title: 'Team Schedule & Stats',
      description: 'View the schedule and stats for a team in the NHL.',
    };
  }

  return {
    title: `${team.name} - Stats & Schedule`,
    description: 'View the schedule and stats for a team in the NHL.',
  };
}

type GameTileItem = React.ComponentProps<typeof GameTile>['game'];
type StatsRows = React.ComponentProps<typeof StatsTable>['stats'];
type TeamScheduleGames = React.ComponentProps<typeof TeamSchedule>['fullSeasonSchedule']['games'];

interface StandingsResponse {
  standings: TeamStanding[];
}

interface TeamStatsResponse {
  season?: number;
  gameType?: number;
  skaters: StatsRows;
  goalies: StatsRows;
  [k: string]: unknown;
}

interface NewsResponse {
  items: unknown[];
  [k: string]: unknown;
}

interface ScoreboardResponse {
  gamesByDate: { games: GameTileItem[] }[];
  [k: string]: unknown;
}

interface FullSeasonScheduleResponse {
  games: TeamScheduleGames;
  [k: string]: unknown;
}

export default async function TeamPage(props: TeamPageProps) {
  const rawParams = (await props?.params) as TeamSlugParam | Promise<TeamSlugParam>;
  const { slug } = await rawParams;
  let team = getTeamDataByAbbreviation(slug?.toUpperCase(), true);
  if (!team.teamId || team.abbreviation === 'NHL') {
    team = getTeamDataBySlug(slug, true);
  }

  if (!team.teamId || team.abbreviation === 'NHL') {
    return (
      <div className="py-10 text-center text-2xl" style={{ minHeight: '60vh' }}>
        Team not found matching {slug}.
      </div>
    );
  }

  let headerStyle: React.CSSProperties = {};
  if (team.teamColor) {
    headerStyle = {
      backgroundColor: team.teamColor,
      color: formatTextColorByBackgroundColor(team.teamColor),
    };
  }

  const [
    teamStatsResponse,
    standingsResponse,
    scheduleResponse,
    fullSeasonScheduleResponse,
    newsResponse,
  ] = await Promise.all([
    fetch(`https://api-web.nhle.com/v1/club-stats/${team.abbreviation}/now`, { cache: 'no-store' }),
    fetch('https://api-web.nhle.com/v1/standings/now', { cache: 'no-store' }),
    fetch(`https://api-web.nhle.com/v1/scoreboard/${team.abbreviation}/now`, { cache: 'no-store' }),
    fetch(`https://api-web.nhle.com/v1/club-schedule-season/${team.abbreviation}/now`, {
      cache: 'no-store',
    }),
    fetch(
      `https://forge-dapi.d3.nhle.com/v2/content/en-us/stories?tags.slug=teamid-${team.teamId}&context.slug=teamid-${team.teamId}&$limit=8`,
      { cache: 'no-store' }
    ),
  ]);

  let schedule: ScoreboardResponse = { gamesByDate: [] },
    standings: StandingsResponse = { standings: [] },
    fullSeasonSchedule: FullSeasonScheduleResponse = { games: [] },
    teamStats: TeamStatsResponse = { skaters: [], goalies: [] },
    news: NewsResponse = { items: [] };

  try {
    standings = await standingsResponse.json();
    teamStats = await teamStatsResponse.json();
    news = await newsResponse.json();
    fullSeasonSchedule = await fullSeasonScheduleResponse.json();
    schedule = await scheduleResponse.json();
  } catch {
    // nothing
  }

  const teamStanding: TeamStanding | undefined = standings.standings.find(
    (standing: TeamStanding) => {
      const abbrev =
        typeof standing.teamAbbrev === 'string'
          ? standing.teamAbbrev
          : standing.teamAbbrev?.default;

      return abbrev === team.abbreviation.toUpperCase();
    }
  );

  return (
    <div className="container mx-auto px-2 py-8">
      <div
        style={{
          backgroundColor: team.teamColor,
          borderWidth: 4,
          borderColor: team.secondaryTeamColor,
        }}
        className="mb-5 flex items-center rounded-xl"
      >
        <div className="p-5 grow">
          <h1
            className="text-3xl font-bold mb-3"
            style={{ color: formatTextColorByBackgroundColor(team.teamColor) }}
          >
            {team.name}
            {teamStanding?.clinchIndicator && <> ({teamStanding.clinchIndicator})</>}
          </h1>
          {teamStanding && (
            <div
              className="flex gap-2"
              style={{ color: formatTextColorByBackgroundColor(team.teamColor) }}
            >
              <div className="">
                {formatOrdinalNumber(teamStanding.conferenceSequence)} {teamStanding.conferenceName}{' '}
                Conference
              </div>
              <div className="hidden sm:block">•</div>
              <div className="">
                {formatOrdinalNumber(teamStanding.divisionSequence)} {teamStanding.divisionName}{' '}
                Division
              </div>
            </div>
          )}
        </div>
        <TeamLogo
          team={team.abbreviation}
          className="w-64 h-64 mx-auto hidden md:block"
          colorMode="dark"
        />
        <h1
          className="text-5xl font-bold opacity-25 p-5 italic hidden lg:block"
          style={{ color: formatTextColorByBackgroundColor(team.teamColor) }}
        >
          {team.hashtag && <>#{team.hashtag}</>}
        </h1>
      </div>

      {teamStanding && <TeamStatsSummary className="mb-8" standing={teamStanding} />}

      {team.slug && (
        <div className="my-3 text-center text-xs">
          <Link href={`https://nhl.com/${team.slug}`} className="underline font-bold">
            <FontAwesomeIcon icon={faGlobe} fixedWidth className="mr-1" />
            Official Website
          </Link>
        </div>
      )}

      {schedule.gamesByDate?.length > 0 && (
        <>
          <h1 className="text-3xl font-bold mb-6">Recent &amp; Upcoming Games</h1>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-5">
            {schedule.gamesByDate?.map((date: { games: GameTileItem[] }) =>
              date.games.map((game: GameTileItem) => <GameTile key={game.id} game={game} />)
            )}
            {schedule.gamesByDate?.length === 0 && (
              <div className="text-2xl">No upcoming games</div>
            )}
          </div>
        </>
      )}

      {news.items?.length > 0 && (
        <>
          <div className="flex justify-between items-center">
            <h1 className="text-3xl font-bold mb-4">Latest News</h1>
            <Link className="block text-sm" href={`/news/topic/teamid-${team.teamId}`}>
              <FontAwesomeIcon icon={faNewspaper} fixedWidth />{' '}
              <span className="font-bold underline">Team News</span>
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5 mb-5">
            {news.items.map((item: unknown) => {
              const record = item as Record<string, unknown>;
              const enriched: NewsItem = {
                ...(record as Record<string, unknown>),
                _entityId:
                  (record._entityId as string | number | undefined) ||
                  (record.slug as string | undefined) ||
                  'story',
                slug: (record.slug as string | undefined) || String(record._entityId),
              };

              return <StoryCard key={enriched._entityId} item={enriched} showDate />;
            })}
          </div>
        </>
      )}

      {teamStats.skaters?.length > 0 && (
        <>
          <h1 className="text-3xl font-bold mb-2">Team Stats</h1>
          <h2 className="text-lg mb-6">
            {formatSeason(teamStats.season)}{' '}
            {teamStats.gameType === 2 ? 'Regular Season' : 'Playoffs'}
          </h2>

          <React.Suspense>
            <div className="mb-5">
              <div className="font-bold my-2">Forwards</div>
              <StatsTable
                tableId="fwd"
                stats={teamStats.skaters?.filter((t) => {
                  const row = t as { positionCode?: string };

                  return row.positionCode !== 'D';
                })}
                team={team.abbreviation}
              />
              <div className="font-bold my-2">Defensemen</div>
              <StatsTable
                tableId="def"
                stats={teamStats.skaters?.filter((t) => {
                  const row = t as { positionCode?: string };

                  return row.positionCode === 'D';
                })}
                team={team.abbreviation}
              />
              <div className="font-bold my-2">Goalies</div>
              <StatsTable tableId="g" stats={teamStats.goalies} team={team.abbreviation} />
            </div>
          </React.Suspense>
        </>
      )}

      <h1 className="text-3xl font-bold mb-6">Season Schedule</h1>
      <TeamSchedule team={team} fullSeasonSchedule={fullSeasonSchedule} headerStyle={headerStyle} />
    </div>
  );
}
