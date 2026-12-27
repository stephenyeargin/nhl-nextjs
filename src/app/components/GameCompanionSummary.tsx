'use client';

import React, { useEffect, useState } from 'react';
import TeamLogo from './TeamLogo';
import Headshot from './Headshot';
import { formatStat } from '@/app/utils/formatters';
import type { GameTeam } from '@/app/types/game';

interface BoxSkater {
  playerId: number;
  sweaterNumber?: number;
  name?: { default?: string };
  goals?: number;
  assists?: number;
  points?: number;
  sog?: number;
  toi?: string;
}

interface BoxGoalie {
  playerId: number;
  sweaterNumber?: number;
  name?: { default?: string };
  saves?: number;
  shotsAgainst?: number;
  savePctg?: number;
  toi?: string;
}

interface BoxTeam {
  forwards?: BoxSkater[];
  defense?: BoxSkater[];
  goalies?: BoxGoalie[];
}

export interface ThreeStar {
  star?: number;
  playerId: number;
  teamAbbrev?: string;
  headshot?: string;
  name?: { default?: string };
  position?: string;
  goals?: number;
  assists?: number;
  points?: number;
  goalsAgainstAverage?: number;
  savePctg?: number;
}

interface Side {
  team: GameTeam;
  color: string;
}

interface GameCompanionSummaryProps {
  gameId: string | number;
  away: Side;
  home: Side;
  threeStars?: ThreeStar[];
}

const headingClass = 'mb-[1.5vh] text-[2.6vh] font-bold uppercase tracking-widest text-slate-400';

const toiSeconds = (toi?: string) => {
  const [m, s] = (toi || '0:0').split(':').map(Number);

  return (m || 0) * 60 + (s || 0);
};

const topSkaters = (team: BoxTeam | undefined, count: number) =>
  [...(team?.forwards || []), ...(team?.defense || [])]
    .sort(
      (a, b) =>
        (b.points ?? 0) - (a.points ?? 0) ||
        (b.goals ?? 0) - (a.goals ?? 0) ||
        (b.sog ?? 0) - (a.sog ?? 0) ||
        toiSeconds(b.toi) - toiSeconds(a.toi)
    )
    .slice(0, count);

const starLine = (s: ThreeStar) =>
  s.position === 'G' ? `${formatStat(s.savePctg, 3)} SV%` : `${s.goals ?? 0}G ${s.assists ?? 0}A`;

const GameCompanionSummary: React.FC<GameCompanionSummaryProps> = ({
  gameId,
  away,
  home,
  threeStars = [],
}) => {
  const [box, setBox] = useState<{ awayTeam?: BoxTeam; homeTeam?: BoxTeam } | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/nhl/gamecenter/${gameId}/boxscore`, { cache: 'no-store' });
        if (res.ok) {
          setBox((await res.json()).playerByGameStats ?? null);
        }
      } catch (error) {
        console.error('Error fetching boxscore:', error);
      }
    };
    load();
  }, [gameId]);

  const sides = [
    { ...away, box: box?.awayTeam, key: 'away' },
    { ...home, box: box?.homeTeam, key: 'home' },
  ];
  const skaterCount = threeStars.length > 0 ? 3 : 4;

  return (
    <>
      {threeStars.length > 0 && (
        <>
          <h2 className={headingClass}>Three Stars</h2>
          <ul className="mb-[2vh] grid grid-cols-3 gap-[1vw]">
            {threeStars.map((s) => (
              <li key={s.playerId} className="flex min-w-0 flex-col items-center text-center">
                <div className="relative">
                  <Headshot
                    src={s.headshot}
                    alt={s.name?.default || ''}
                    team={s.teamAbbrev}
                    size="6"
                    className="h-[7vh] w-[7vh]"
                  />
                  <span className="absolute -bottom-[0.4vh] -left-[0.4vh] flex h-[2.8vh] w-[2.8vh] items-center justify-center rounded-full bg-yellow-400 text-[1.7vh] font-black text-black">
                    {s.star}
                  </span>
                </div>
                <div className="mt-[0.8vh] w-full truncate text-[2.1vh] font-semibold">
                  {s.name?.default}
                </div>
                <div className="w-full truncate text-[1.8vh] text-slate-400">
                  {s.teamAbbrev} · {starLine(s)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className={headingClass}>Top Players</h2>
      {!box && <div className="text-[2.4vh] text-slate-500">Loading…</div>}
      {box && (
        <div className="space-y-[1.8vh]">
          {sides.map(({ team, color, box: teamBox, key }) => (
            <table key={key} className="w-full table-fixed text-[2.3vh] tabular-nums">
              <thead>
                <tr
                  className="border-b-2 text-[2vh] uppercase text-slate-400"
                  style={{ borderColor: color }}
                >
                  <th className="pb-[0.6vh] text-left">
                    <span className="flex items-center gap-[0.6vw]">
                      <TeamLogo
                        team={team.abbrev}
                        colorMode="dark"
                        noLink
                        className="h-[3.5vh] w-[3.5vh] shrink-0"
                      />
                      <span className="text-[2.4vh] font-bold text-white">{team.abbrev}</span>
                    </span>
                  </th>
                  <th className="w-[3vw] font-semibold">G</th>
                  <th className="w-[3vw] font-semibold">A</th>
                  <th className="w-[4vw] font-semibold">SOG</th>
                  <th className="w-[4.5vw] text-right font-semibold">TOI</th>
                </tr>
              </thead>
              <tbody>
                {topSkaters(teamBox, skaterCount).map((p) => (
                  <tr key={p.playerId}>
                    <td className="truncate py-[0.2vh] font-semibold">
                      <span className="mr-[0.5vw] inline-block w-[2vw] text-right text-slate-500">
                        {p.sweaterNumber}
                      </span>
                      {p.name?.default}
                    </td>
                    <td className="text-center">{p.goals ?? 0}</td>
                    <td className="text-center">{p.assists ?? 0}</td>
                    <td className="text-center">{p.sog ?? 0}</td>
                    <td className="text-right text-slate-400">{p.toi}</td>
                  </tr>
                ))}
                {(teamBox?.goalies || [])
                  .filter((g) => toiSeconds(g.toi) > 0)
                  .map((g) => (
                    <tr key={g.playerId} className="border-t border-white/10">
                      <td className="truncate py-[0.2vh] font-semibold">
                        <span className="mr-[0.5vw] inline-block w-[2vw] text-right text-slate-500">
                          {g.sweaterNumber}
                        </span>
                        {g.name?.default}
                      </td>
                      <td colSpan={3} className="text-center">
                        {g.saves ?? 0}/{g.shotsAgainst ?? 0}{' '}
                        <span className="text-[1.9vh] text-slate-400">
                          SV{g.shotsAgainst ? ` · ${formatStat(g.savePctg, 3)}` : ''}
                        </span>
                      </td>
                      <td className="text-right text-slate-400">{g.toi}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ))}
        </div>
      )}
    </>
  );
};

export default GameCompanionSummary;
