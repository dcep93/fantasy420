import type { FFTeamType, WrappedType } from "../../FetchWrapped";

export type Outcome = "Win" | "Loss" | "Tie";

function lineupPoints(season: WrappedType, team: FFTeamType, weeks: number[]) {
  let cents = 0;
  for (const week of weeks) {
    const starters = team.rosters[week]?.starting;
    if (!starters?.length) return;
    const scores = starters.map(id => season.nflPlayers[id]?.scores[week]);
    if (!scores.some(Number.isFinite)) return;
    // Unplayed starters contribute nothing to a live total, but aren't goose eggs.
    for (const score of scores) {
      if (Number.isFinite(score)) cents += Math.round(score * 100);
    }
  }
  return cents;
}

export function matchupFor(season: WrappedType, team: FFTeamType, week: number) {
  const round = season.ffPlayoffs?.find(r => r.weeks.includes(week));
  const weeks = round?.weeks ?? [week];
  const schedule = round ? round.matchups : season.ffMatchups[week];
  const opponentId = schedule?.find(pair => pair.includes(team.id))?.find(id => id !== team.id);
  const opponent = opponentId && season.ffTeams[opponentId];
  const last = weeks[weeks.length - 1];
  const period = weeks.length > 1 ? `Weeks ${weeks[0]}–${last}` : "";
  const live = last > (season.latestScoringPeriod ?? Infinity);
  const context = { period, live, opponent: opponent ? opponent.name : undefined };
  if (!opponent) return { ...context, result: undefined };

  const points = lineupPoints(season, team, weeks);
  const against = lineupPoints(season, opponent, weeks);
  if (points === undefined || against === undefined) return { ...context, result: undefined };

  const outcome: Outcome = points > against ? "Win" : points < against ? "Loss" : "Tie";
  const margin = Math.abs(points - against) / 100;
  const score = `${(points / 100).toFixed(2)} – ${(against / 100).toFixed(2)}`;
  return { ...context, result: { outcome, margin, score } };
}

export function gooseEggs(season: WrappedType) {
  return Object.values(season.ffTeams).map(team => {
    const eggs = Object.values(team.rosters).flatMap(roster => {
      const week = Number(roster.weekNum);
      if (week <= 0 || week > (season.latestScoringPeriod ?? Infinity) + 1) return [];
      return roster.starting.flatMap(id => {
        const player = season.nflPlayers[id];
        const score = player?.scores[week];
        if (!Number.isFinite(score) || score > 0) return [];
        return [{ player, score, week, matchup: matchupFor(season, team, week) }];
      });
    }).sort((a, b) => b.week - a.week);
    return { team, eggs };
  }).sort((a, b) => (b.eggs[0]?.week ?? 0) - (a.eggs[0]?.week ?? 0));
}
