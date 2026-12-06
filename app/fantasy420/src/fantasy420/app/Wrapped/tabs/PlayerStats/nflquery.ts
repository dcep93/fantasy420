import type { PlayerStatsRecord } from "./refreshSnapshot";
import { getKickingPoints, KickingPlay, readMadeFieldGoals } from "./kicking";

export const FIRST_YEAR = 2005;
// V1 compact seasons omitted kicking points and must be rebuilt from raw data.
const CACHE_NAME = "nflquery-player-scores-v2";
const scoring: Record<string, Record<string, number>> = {
  passing: { YDS: 0.04, TD: 4, INT: -2 },
  rushing: { YDS: 0.1, TD: 6 },
  receiving: { REC: 1, YDS: 0.1, TD: 6 },
  fumbles: { LOST: -2 },
};

export type NFLQuerySeason = {
  year: number;
  games: {
    week: number;
    drives?: { plays: KickingPlay[] }[];
    teams: {
      boxScore: {
        category: string;
        labels: string[];
        players: { name: string; stats: string[] }[];
      }[];
    }[];
  }[];
};

export type PlayerSeason = { year: number; players: PlayerStatsRecord[] };
const round = (n: number) => Number(n.toFixed(2));

// NFLQuery's fantasy scoring: full PPR, 4-point passing TDs, -2 INT/lost fumble.
export function seasonToPlayers(data: NFLQuerySeason): PlayerSeason {
  const games = data.games.filter((game) => game.week > 0);
  const weeks = Math.max(0, ...games.map((game) => game.week));
  const players = new Map<string, {
    scores: (number | null)[];
    categories: Record<string, number>;
    missingScoreWeeks: Set<number>;
  }>();
  for (const game of games) {
    const fieldGoals = readMadeFieldGoals(game.drives?.flatMap((drive) => drive.plays) ?? []);
    for (const team of game.teams) {
      for (const category of team.boxScore) {
        const rules = scoring[category.category];
        if (!rules && category.category !== "kicking") continue;
        for (const player of category.players) {
          let entry = players.get(player.name);
          if (!entry) {
            entry = { scores: Array(weeks).fill(null), categories: {}, missingScoreWeeks: new Set() };
            players.set(player.name, entry);
          }
          entry.categories[category.category] = (entry.categories[category.category] ?? 0) + 1;
          const points = category.category === "kicking"
            ? getKickingPoints(player, category.labels, fieldGoals)
            : Object.entries(rules).reduce((sum, [label, multiplier]) => {
              const value = Number.parseFloat(player.stats[category.labels.indexOf(label)]);
              return sum + (Number.isFinite(value) ? value * multiplier : 0);
            }, 0);
          if (points === null) {
            entry.missingScoreWeeks.add(game.week);
            continue;
          }
          entry.scores[game.week - 1] = (entry.scores[game.week - 1] ?? 0) + points;
        }
      }
    }
  }
  return {
    year: data.year,
    players: Array.from(players, ([name, { scores, categories, missingScoreWeeks }]) => {
      const count = Object.values(categories).reduce((a, b) => a + b, 0);
      const position = [["passing", "QB"], ["rushing", "RB"], ["receiving", "WR"], ["kicking", "K"], ["fumbles", "FUMBLE"]]
        .find(([category]) => (categories[category] ?? 0) / count >= 0.3)?.[1] ?? "X";
      const rounded = scores.map((score, index) => score === null || missingScoreWeeks.has(index + 1) ? null : round(score));
      const total = round(rounded.reduce<number>((sum, score) => sum + (score ?? 0), 0));
      return { name, position, total, years: [{
        year: data.year, total, scores: rounded,
        ...(missingScoreWeeks.size ? { missingScoreWeeks: [...missingScoreWeeks].sort((a, b) => a - b) } : {}),
      }] };
    }),
  };
}

export function mergeSeasons(seasons: PlayerSeason[]): PlayerStatsRecord[] {
  const players = new Map<string, PlayerStatsRecord>();
  for (const season of [...seasons].sort((a, b) => a.year - b.year)) {
    for (const player of season.players) {
      const previous = players.get(player.name);
      const years = [...(previous?.years ?? []), ...player.years];
      players.set(player.name, {
        ...player, years,
        total: round(years.reduce((total, year) => total + year.total, 0)),
      });
    }
  }
  return [...players.values()].sort((a, b) => b.total - a.total);
}

const history = new Map<number, PlayerSeason>();
const pending = new Map<string, Promise<PlayerSeason>>();

async function openHistoryCache(): Promise<Cache | undefined> {
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return undefined;
  }
}

async function readCachedSeason(year: number, cache?: Cache): Promise<PlayerSeason | undefined> {
  const loaded = history.get(year);
  if (loaded) return loaded;
  try {
    const cached = await cache?.match(seasonUrl(year));
    if (cached) {
      const data = await cached.json() as PlayerSeason;
      if (data.year === year && Array.isArray(data.players)) {
        history.set(year, data);
        return data;
      }
    }
  } catch { /* A bad cache entry must not prevent a network refresh. */ }
  return undefined;
}

export async function readCachedHistory(currentYear: number): Promise<PlayerSeason[]> {
  const cache = await openHistoryCache();
  const seasons = await Promise.all(
    Array.from({ length: currentYear - FIRST_YEAR }, (_, i) =>
      readCachedSeason(FIRST_YEAR + i, cache))
  );
  return seasons.filter((season): season is PlayerSeason => season !== undefined);
}

function seasonUrl(year: number) {
  return `https://dcep93.github.io/nflquery/data_v6/${year}.json`;
}

export async function fetchPlayerSeason(year: number, currentYear: number): Promise<PlayerSeason> {
  if (year < currentYear && history.has(year)) return history.get(year)!;
  const key = `${year}:${currentYear}`;
  const existing = pending.get(key);
  if (existing) return existing;
  const request = fetchSeason(year, currentYear);
  pending.set(key, request);
  try {
    const data = await request;
    if (year < currentYear) history.set(year, data);
    return data;
  } finally {
    pending.delete(key);
  }
}

async function fetchSeason(year: number, currentYear: number): Promise<PlayerSeason> {
  const url = seasonUrl(year);
  let cache: Cache | undefined;
  // Storage restrictions/quota must not prevent loading scores from the network.
  if (year < currentYear) {
    cache = await openHistoryCache();
    const cached = await readCachedSeason(year, cache);
    if (cached) return cached;
  }
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${year}: HTTP ${response.status}`);
  const raw = await response.json() as NFLQuerySeason;
  if (raw.year !== year || !Array.isArray(raw.games)) throw new Error(`${year}: invalid NFLQuery season`);
  const data = seasonToPlayers(raw);
  if (cache) {
    try {
      await cache.put(url, new Response(JSON.stringify(data), {
        headers: { "Content-Type": "application/json" },
      }));
    } catch { /* Scores remain usable if the cache is full. */ }
  }
  return data;
}
