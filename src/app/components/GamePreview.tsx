'use-client';

import React, { useState } from 'react';
import { STAT_CONTEXT, PLAYER_STATS } from '../utils/constants';
import Headshot from './Headshot';
import StatsTable from './StatsTable';
import { formatStat } from '../utils/formatters';
import TeamLogo from './TeamLogo';
import { getTeamDataByAbbreviation } from '../utils/teamData';
import TeamToggle from './TeamToggle';
import PlayerLink from './PlayerLink';

interface NameParts {
  default?: string;
}

interface TeamData {
  abbreviation?: string;
  teamColor?: string;
  secondaryTeamColor?: string;
}

interface TeamPreview {
  id?: number | string;
  abbrev: string;
  logo?: string;
  commonName: NameParts;
  placeName?: NameParts;
  data?: TeamData;
}

interface LeaderPlayer {
  playerId: number | string;
  headshot?: string;
  firstName?: NameParts;
  lastName?: NameParts;
  sweaterNumber?: number | string;
  positionCode?: string;
  value?: number | string;
}

interface SkaterLeader {
  category: string;
  awayLeader?: LeaderPlayer;
  homeLeader?: LeaderPlayer;
}

interface TeamTotals {
  record?: string;
  gaa?: number | string;
  savePctg?: number | string;
  shutouts?: number | string;
}

interface Goaltender {
  playerId: number | string;
  headshot?: string;
  firstName?: NameParts;
  lastName?: NameParts;
  sweaterNumber?: number | string;
  positionCode?: string;
  record?: string;
  gaa?: number | string;
  savePctg?: number | string;
  shutouts?: number | string;
}

interface GoalieComparisonTeam {
  teamTotals?: TeamTotals;
  leaders: Goaltender[];
}

interface TeamStatPlayer {
  playerId: number | string;
  teamId?: string | number;
  position?: string;
  [key: string]: unknown;
}

interface MatchupData {
  skaterComparison?: {
    contextLabel?: string;
    leaders: SkaterLeader[];
  };
  goalieComparison?: {
    awayTeam: GoalieComparisonTeam;
    homeTeam: GoalieComparisonTeam;
  };
  skaterSeasonStats?: {
    skaters: TeamStatPlayer[];
  };
  goalieSeasonStats?: {
    goalies: TeamStatPlayer[];
  };
}

interface GamePreviewProps {
  game: {
    gameScheduleState?: string;
    matchup: MatchupData;
    awayTeam: TeamPreview;
    homeTeam: TeamPreview;
  };
}

const GamePreview: React.FC<GamePreviewProps> = ({ game }) => {
  const [activeStatTeam, setActiveStatTeam] = useState<'awayTeam' | 'homeTeam'>('awayTeam');

  const { matchup, awayTeam, homeTeam } = game;
  const skaterSeasonStats = matchup.skaterSeasonStats || { skaters: [] };
  const goalieSeasonStats = matchup.goalieSeasonStats || { goalies: [] };
  const goalieComparison = matchup.goalieComparison || {
    awayTeam: { leaders: [] },
    homeTeam: { leaders: [] },
  };

  const contextLabel = matchup.skaterComparison?.contextLabel as
    | keyof typeof STAT_CONTEXT
    | undefined;

  const logos: Record<string, string> = {};
  logos[homeTeam.abbrev] = homeTeam.logo || '';
  logos[awayTeam.abbrev] = awayTeam.logo || '';

  homeTeam.data = getTeamDataByAbbreviation(homeTeam.abbrev, true) || {};
  awayTeam.data = getTeamDataByAbbreviation(awayTeam.abbrev, false) || {};

  const handleStatTeamClick = (team: 'awayTeam' | 'homeTeam') => {
    setActiveStatTeam(team);
  };

  const renderGoaltenderTeamTotals = ({
    team,
    teamAbbrev,
  }: {
    team: GoalieComparisonTeam;
    teamAbbrev: string;
  }) => (
    <div className="grid grid-cols-12 mb-0 py-2 items-center">
      <div className="col-span-4">
        <TeamLogo src={logos[teamAbbrev]} alt={teamAbbrev} className="w-20 h-20" />
      </div>
      {team.teamTotals && (
        <>
          <div className="col-span-2 flex flex-col items-center">
            <div className="text-lg font-bold">{team.teamTotals.record}</div>
            <div className="text-sm font-light">Record</div>
          </div>
          <div className="col-span-2 flex flex-col items-center">
            <div className="text-lg font-bold">{formatStat(team.teamTotals.gaa, 3, undefined)}</div>
            <div className="text-sm font-light">GAA</div>
          </div>
          <div className="col-span-2 flex flex-col items-center">
            <div className="text-lg font-bold">
              {formatStat(team.teamTotals.savePctg, 3, undefined)}
            </div>
            <div className="text-sm font-light">Save %</div>
          </div>
          <div className="col-span-2 flex flex-col items-center">
            <div className="text-lg font-bold">{team.teamTotals.shutouts}</div>
            <div className="text-sm font-light">Shutouts</div>
          </div>
        </>
      )}
    </div>
  );

  const renderGoaltender = ({ goaltender, team }: { goaltender: Goaltender; team: string }) => {
    return (
      <div className="border grid grid-cols-12 mb-3 py-2 items-center">
        <div className="col-span-4 p-2 flex">
          <Headshot
            playerId={goaltender.playerId}
            src={goaltender.headshot}
            alt={`${goaltender.firstName?.default} ${goaltender.lastName?.default}`}
            className="mr-2 hidden md:block"
            size="4"
            team={team}
          />
          <div className="mx-1">
            <PlayerLink playerId={goaltender.playerId}>
              <div>{goaltender.firstName?.default}</div>
              <div className="font-bold">{goaltender.lastName?.default}</div>
              <div className="text-sm">
                #{goaltender.sweaterNumber} • {goaltender.positionCode}
              </div>
            </PlayerLink>
          </div>
        </div>
        <div className="col-span-2 flex flex-col items-center">
          <div className="text-lg font-bold">
            {formatStat(goaltender.record, undefined, undefined)}
          </div>
          <div className="text-sm font-light">Record</div>
        </div>
        <div className="col-span-2 flex flex-col items-center">
          <div className="text-lg font-bold">{formatStat(goaltender.gaa, 3, undefined)}</div>
          <div className="text-sm font-light">GAA</div>
        </div>
        <div className="col-span-2 flex flex-col items-center">
          <div className="text-lg font-bold">{formatStat(goaltender.savePctg, 3, undefined)}</div>
          <div className="text-sm font-light">Save %</div>
        </div>
        <div className="col-span-2 flex flex-col items-center">
          <div className="text-lg font-bold">
            {formatStat(goaltender.shutouts, undefined, undefined)}
          </div>
          <div className="text-sm font-light">Shutouts</div>
        </div>
      </div>
    );
  };

  // Handle canceled game
  if (game.gameScheduleState === 'CNCL') {
    return (
      <div className="py-10 text-center">
        <h2 className="text-2xl">Game canceled.</h2>
      </div>
    );
  }

  if (homeTeam.abbrev === 'TBD' || awayTeam.abbrev === 'TBD') {
    return (
      <div className="py-10 text-center">
        <h2 className="text-2xl">Matchup pending outcome of prior games.</h2>
      </div>
    );
  }

  if (matchup.skaterComparison?.leaders[0]?.awayLeader === undefined) {
    return (
      <div className="col-span-1 md:col-span-2">
        <div className="text-center font-bold py-20">Game preview unavailable.</div>
      </div>
    );
  }

  return (
    <div className="my-5">
      <div className="flex justify-between">
        <div className="">
          <TeamLogo
            team={awayTeam.abbrev}
            src={logos[awayTeam.abbrev]}
            alt={awayTeam.commonName.default}
            className="w-20 h-20 mx-auto mb-2"
          />
        </div>
        <div className="text-center">
          <div className="text-3xl font-bold">Players to Watch</div>
          <div className="text-xl">{contextLabel ? STAT_CONTEXT[contextLabel] : ''}</div>
        </div>
        <div className="">
          <TeamLogo
            team={homeTeam.abbrev}
            src={logos[homeTeam.abbrev]}
            alt={homeTeam.commonName.default}
            className="w-20 h-20 mx-auto mb-2"
          />
        </div>
      </div>
      {matchup.skaterComparison?.leaders.map((leader: SkaterLeader) => (
        <div key={leader.category} className="border grid grid-cols-12 mb-3 py-2 items-center">
          {leader.awayLeader && (
            <div className="col-span-3 p-2 flex">
              <Headshot
                playerId={leader.awayLeader.playerId}
                src={leader.awayLeader.headshot}
                alt={`${leader.awayLeader.firstName?.default} ${leader.awayLeader.lastName?.default}`}
                size="4"
                className="mr-2 hidden md:block"
                team={awayTeam.abbrev}
              />
              <div className="mx-1">
                <PlayerLink playerId={leader.awayLeader.playerId}>
                  <div>{leader.awayLeader.firstName?.default}</div>
                  <div className="font-bold">{leader.awayLeader.lastName?.default}</div>
                  <div className="text-sm">
                    #{leader.awayLeader.sweaterNumber} • {leader.awayLeader.positionCode}
                  </div>
                </PlayerLink>
              </div>
            </div>
          )}
          <div className="col-span-2 text-center text-xl md:text-5xl font-black">
            {leader.awayLeader?.value}
          </div>
          <div className="col-span-2 text-center">
            {PLAYER_STATS[leader.category as keyof typeof PLAYER_STATS]}
          </div>
          <div className="col-span-2 text-center text-xl md:text-5xl font-black">
            {leader.homeLeader?.value}
          </div>
          {leader.homeLeader && (
            <div className="col-span-3 p-2 flex justify-end">
              <div className="mx-1 text-right">
                <PlayerLink playerId={leader.homeLeader.playerId}>
                  <div>{leader.homeLeader.firstName?.default}</div>
                  <div className="font-bold">{leader.homeLeader.lastName?.default}</div>
                  <div className="text-sm">
                    #{leader.homeLeader.sweaterNumber} • {leader.homeLeader.positionCode}
                  </div>
                </PlayerLink>
              </div>
              <Headshot
                playerId={leader.homeLeader.playerId}
                src={leader.homeLeader.headshot}
                alt={`${leader.homeLeader.firstName?.default} ${leader.homeLeader.lastName?.default}`}
                size="4"
                className="ml-2 hidden md:block"
                team={homeTeam.abbrev}
              />
            </div>
          )}
        </div>
      ))}
      <div className="my-5">
        <div className="text-3xl font-bold my-3">Goalie Comparison</div>
        {/* Away Team */}
        <div>
          {renderGoaltenderTeamTotals({
            team: goalieComparison.awayTeam,
            teamAbbrev: awayTeam.abbrev,
          })}
          {goalieComparison.awayTeam.leaders.map((goaltender: Goaltender) => (
            <div key={goaltender.playerId}>
              {renderGoaltender({ goaltender, team: awayTeam.abbrev })}
            </div>
          ))}
        </div>

        {/* Home Team */}
        <div>
          {renderGoaltenderTeamTotals({
            team: goalieComparison.homeTeam,
            teamAbbrev: homeTeam.abbrev,
          })}
          {goalieComparison.homeTeam.leaders.map((goaltender: Goaltender) => (
            <div key={goaltender.playerId}>
              {renderGoaltender({ goaltender, team: homeTeam.abbrev })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-between">
        <div className="text-3xl font-bold">Team Stats</div>
        <TeamToggle
          homeTeam={homeTeam as React.ComponentProps<typeof TeamToggle>['homeTeam']}
          awayTeam={awayTeam as React.ComponentProps<typeof TeamToggle>['awayTeam']}
          handleStatTeamClick={handleStatTeamClick}
          activeStatTeam={activeStatTeam}
        />
      </div>

      {skaterSeasonStats?.skaters.length > 0 && (
        <>
          <div
            id="awayTeamStats"
            className={`${activeStatTeam === 'awayTeam' ? '' : 'hidden'} my-5`}
          >
            <div className="font-bold my-2">
              Forwards (
              {
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === awayTeam.id && t.position !== 'D'
                ).length
              }
              )
            </div>
            <StatsTable
              tableId="away-fwd"
              stats={
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === awayTeam.id && t.position !== 'D'
                ) as React.ComponentProps<typeof StatsTable>['stats']
              }
              team={awayTeam.data.abbreviation}
            />
            <div className="font-bold my-2">
              Defensemen (
              {
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === awayTeam.id && t.position === 'D'
                ).length
              }
              )
            </div>
            <StatsTable
              tableId="away-def"
              stats={
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === awayTeam.id && t.position === 'D'
                ) as React.ComponentProps<typeof StatsTable>['stats']
              }
              team={awayTeam.data.abbreviation}
            />
            <div className="font-bold my-2">
              Goalies (
              {
                goalieSeasonStats.goalies.filter((t: TeamStatPlayer) => t.teamId === awayTeam.id)
                  .length
              }
              )
            </div>
            <StatsTable
              tableId="away-g"
              stats={
                goalieSeasonStats.goalies.filter(
                  (t: TeamStatPlayer) => t.teamId === awayTeam.id
                ) as React.ComponentProps<typeof StatsTable>['stats']
              }
              team={awayTeam.data.abbreviation}
            />
          </div>

          <div
            id="homeTeamStats"
            className={`${activeStatTeam === 'homeTeam' ? '' : 'hidden'} my-5`}
          >
            <div className="font-bold my-2">
              Forwards (
              {
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === homeTeam.id && t.position !== 'D'
                ).length
              }
              )
            </div>
            <StatsTable
              tableId="home-fwd"
              stats={
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === homeTeam.id && t.position !== 'D'
                ) as React.ComponentProps<typeof StatsTable>['stats']
              }
              team={homeTeam.data.abbreviation}
            />
            <div className="font-bold my-2">
              Defensemen (
              {
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === homeTeam.id && t.position === 'D'
                ).length
              }
              )
            </div>
            <StatsTable
              tableId="home-def"
              stats={
                skaterSeasonStats.skaters.filter(
                  (t: TeamStatPlayer) => t.teamId === homeTeam.id && t.position === 'D'
                ) as React.ComponentProps<typeof StatsTable>['stats']
              }
              team={homeTeam.data.abbreviation}
            />
            <div className="font-bold my-2">
              Goalies (
              {
                goalieSeasonStats.goalies.filter((t: TeamStatPlayer) => t.teamId === homeTeam.id)
                  .length
              }
              )
            </div>
            <StatsTable
              tableId="home-g"
              stats={
                goalieSeasonStats.goalies.filter(
                  (t: TeamStatPlayer) => t.teamId === homeTeam.id
                ) as React.ComponentProps<typeof StatsTable>['stats']
              }
              team={homeTeam.data.abbreviation}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default GamePreview;
