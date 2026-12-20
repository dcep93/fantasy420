import type { WrappedType } from "../../FetchWrapped";
import { completedWeeks, managerKey } from "../scope";
import injuryHistory from "./injuryHistory.json";

type Absence = {
  playerId: string;
  previous: number | null;
  snapPct?: number;
  reason: string;
  weeks: number[];
};
type History = Record<string, { through: number; events: Absence[] }>;

type Loss = Absence & {
  year: string;
  player: string;
  team: string;
  manager: string;
  pick: number | undefined;
  lost: number;
};

type Manager = {
  id: string;
  name: string;
  years: string[];
  weeks: number;
  missed: number;
  lost: number;
  expected: number;
};

// One unit is one full game missed by the first overall pick. Four rounds
// later a game costs half as much. Undrafted players follow the last pick.
export function draftWeight(pick: number, teamCount: number) {
  return 2 ** (-(pick - 1) / (4 * teamCount));
}

// A sustained absence hurts more than isolated scratches. Apply the premium
// to each uninterrupted absence, never to a player's or manager's season total.
export function injuryImpact(games: number, pick: number, teamCount: number) {
  return games ** 1.2 * draftWeight(pick, teamCount);
}

export function injuryLuck(
  seasons: Record<string, WrappedType>,
  history: History = injuryHistory,
) {
  const managers = new Map<string, Manager>();
  const losses: Loss[] = [];
  const coverage = [];
  const pooled = Object.keys(seasons).length > 1;

  for (const year of Object.keys(seasons).sort()) {
    const season = seasons[year];
    const data = history[year];
    const completed = completedWeeks(season).map(Number);
    const weeks = new Set(completed.filter(w => w <= (data?.through ?? 0)));
    const through = Math.max(0, ...weeks);
    coverage.push({ year, through, behind: through < Math.max(0, ...completed) });
    const teams = Object.values(season.ffTeams);
    if (!weeks.size || !teams.length) continue;

    const picks = new Map(teams.flatMap(t =>
      t.draft.map(p => [String(p.playerId), p.pickIndex + 1] as const),
    ));
    const afterDraft = Math.max(0, ...picks.values()) + 1;
    const entries = teams.map(team => {
      const id = managerKey(team.id, year);
      const entry = managers.get(id) ?? {
        id, name: team.name, years: [] as string[], weeks: 0, missed: 0, lost: 0, expected: 0,
      };
      entry.name = team.name;
      entry.years.push(year);
      entry.weeks += weeks.size;
      managers.set(id, entry);
      return entry;
    });

    let total = 0;
    for (const event of data.events) {
      const player = season.nflPlayers[event.playerId];
      if (!player || player.position === "DST") continue;
      const missed = event.weeks.filter(w => weeks.has(w));
      if (!missed.length) continue;

      // Freeze ownership at the last game played. A subsequent drop or IR
      // pickup must neither erase the original loss nor charge it twice.
      const owner = teams.findIndex(t =>
        t.rosters[event.previous ?? 1]?.rostered.includes(player.id),
      );
      if (owner < 0) continue;
      const manager = entries[owner];
      const pick = picks.get(player.id);
      const lost = injuryImpact(missed.length, pick ?? afterDraft, teams.length);
      manager.missed += missed.length;
      manager.lost += lost;
      total += lost;
      losses.push({
        ...event, weeks: missed, year, player: player.name, team: teams[owner].name,
        manager: manager.id, pick, lost,
      });
    }
    for (const entry of entries) entry.expected += total / teams.length;
  }

  const ranking = [...managers.values()].map(entry => ({
    ...entry,
    luck: (entry.expected - entry.lost) * (pooled ? 17 / entry.weeks : 1),
  })).sort((a, b) => a.luck - b.luck || a.name.localeCompare(b.name));

  losses.sort((a, b) => b.lost - a.lost || a.player.localeCompare(b.player));
  return { ranking, losses, coverage, pooled };
}

export function formatWeeks(weeks: number[]) {
  const ranges: string[] = [];
  for (let i = 0; i < weeks.length; i++) {
    const start = weeks[i];
    while (weeks[i + 1] === weeks[i] + 1) i++;
    ranges.push(start === weeks[i] ? `W${start}` : `W${start}–${weeks[i]}`);
  }
  return ranges.join(", ");
}
