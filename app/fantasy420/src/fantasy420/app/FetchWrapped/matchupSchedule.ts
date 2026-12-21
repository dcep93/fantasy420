import type { MatchupsType } from ".";

export type PlayoffRound = { weeks: number[]; matchups: MatchupsType };

type Schedule = {
  settings: {
    scheduleSettings: {
      matchupPeriodCount: number;
      matchupPeriods?: Record<string, number[]>;
    };
  };
  schedule: {
    matchupPeriodId: number;
    home?: { teamId?: number };
    away?: { teamId?: number };
  }[];
};

export function readMatchupSchedule({ settings, schedule }: Schedule) {
  const { matchupPeriodCount, matchupPeriods } = settings.scheduleSettings;
  const pairs = (period: number) => schedule.flatMap(({ matchupPeriodId, home, away }) =>
    matchupPeriodId === period && home?.teamId != null && away?.teamId != null
      ? [[String(home.teamId), String(away.teamId)]]
      : []
  );

  // Standings and playoff simulations expect ffMatchups to end at the regular season.
  const ffMatchups = Object.fromEntries(
    Array.from({ length: matchupPeriodCount }, (_, i) => [i + 1, pairs(i + 1)])
  );
  const ffPlayoffs = Object.entries(matchupPeriods ?? {})
    .filter(([period, weeks]) => Number(period) > matchupPeriodCount && weeks.length)
    .map(([period, weeks]) => ({ weeks, matchups: pairs(Number(period)) }));
  return { ffMatchups, ffPlayoffs };
}
