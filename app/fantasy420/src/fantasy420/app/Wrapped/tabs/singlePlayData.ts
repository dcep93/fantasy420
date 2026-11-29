import type { WrappedType } from "../../FetchWrapped";
import type { SeasonData, SeasonGame } from "./spiciestMatchupsData";
import { fetchSeasonData } from "./nflquerySeasonData";

export type CompletedPass = {
  passer: string; receiver: string; yards: number; touchdown: boolean;
  recoveryTeam?: string; fumble: boolean; text: string;
};
export type SinglePlay = {
  id: string; year: string; week: number; teamId: string; teamName: string;
  qbId: string; qbName: string; wrId: string; wrName: string;
  yards: number; qbPoints: number; wrPoints: number; points: number;
  touchdown: boolean; lostFumble: boolean; gameId?: string;
  matchup: string; timestamp: number; clock: string; text: string;
};
export type SinglePlayCoverage = { year: string; savedWeeks: number[]; loadedGames: number; gamesWithPlays: number; weeksWithPlays: number[] };
export type SinglePlayResult = { plays: SinglePlay[]; coverage: SinglePlayCoverage[]; excluded: string[] };

/** The last replay ruling replaces the original. Conversion attempts score separately. */
export function parseCompletedPass(description: string): CompletedPass | null {
  let text = description.trim().replace(/\b(TOUCHDOWN|declined)\.(?=[A-Z])/gi, "$1. ");
  const conversion = text.search(/\bTWO[- ]POINT\b|\b[\w.'’-]+\s+extra point\b/i);
  if (conversion >= 0) text = text.slice(0, conversion);
  // A review of the separate conversion must never replace the touchdown.
  text = text.split(/\bREVERSED[.!]?\s*/i).slice(-1)[0].trim();
  const summary = text.match(/^(.+?)\s+(-?\d+)\s+Y(?:d|ard)s?\s+pass from\s+([^()]+?)(?:\s*\(|$)/i);
  const alternateSummary = text.match(/^(.+?)\s+pass from\s+(.+?)\s+for\s+(-?\d+)\s+Y(?:rd|d|ard)s?\b/i);
  // Ignore a parenthesized kick/conversion but preserve any subsequent ruling.
  if (summary || alternateSummary) text = text.replace(/\([^)]*(?:kick|PAT|two[- ]point|pass failed|pass to)[^)]*\)/gi, "");
  if (/\b(?:no play|nullified|incomplete|intercept(?:ed|ion)|lateral(?:s|ed)?|backward pass|two[- ]point|PAT|ATTEMPT SUCCEEDS|ATTEMPT FAILS)\b/i.test(text)) return null;
  // Only declined or clearly additive personal fouls preserve the stated receiving yards.
  const penalties = text.split(/\bpenalty\b/i).slice(1);
  if (penalties.some(p => !/\bdeclined\b/i.test(p) &&
    !/\b(?:Unnecessary Roughness|Roughing the Passer|Face Mask|Horse Collar Tackle|Unsportsmanlike Conduct|Taunting)\b/i.test(p))) return null;
  let passer: string, receiver: string, yards: number;
  if (summary) {
    [, receiver, , passer] = summary;
    yards = Number(summary[2]);
  } else if (alternateSummary) {
    [, receiver, passer] = alternateSummary;
    yards = Number(alternateSummary[3]);
  } else {
    const clean = text.replace(/^(?:(?:\([^)]*\)|[\p{L}.'’ -]+? reported in as eligible\.)\s*)+/iu, "");
    const detailed = clean.match(/^([\p{L}.'’ -]+?)\s+pass\s+(?:(?:short|deep)\s+)?(?:(?:left|right|middle)\s+)?to\s+([\p{L}.'’ -]+?)\s+(?:to|for|pushed|ran|ob|out of bounds)\b/iu);
    if (!detailed) return null;
    [, passer, receiver] = detailed;
    const gain = text.match(/\bfor\s+(-?\d+)\s+yards?\b|\bfor\s+(no gain)\b/i);
    if (!gain) return null;
    yards = gain[2] ? 0 : Number(gain[1]);
  }
  const fumbles = text.match(/\bFUMBLES\b/gi) ?? [];
  if (fumbles.length > 1) return null;
  const recoveryTeam = text.match(/\brecovered by\s+([A-Z]{2,3})-/i)?.[1];
  // An immediately following fumble belongs to the receiver; an intervening
  // second player action, or unresolved recovery, cannot be scored reliably.
  if (fumbles.length && (!recoveryTeam || !/\bfor (?:-?\d+ yards?|no gain)(?:\s*\([^)]*\)|\s*\[[^\]]*\]|\s*[.,])*\s*FUMBLES\b/i.test(text))) return null;
  if (!Number.isFinite(yards) || yards < -99 || yards > 99) return null;
  return { passer: passer.trim(), receiver: receiver.trim(), yards,
    touchdown: Boolean(summary || alternateSummary) || /\bTOUCHDOWN\b/i.test(text.split(/\bFUMBLES\b/i)[0]),
    fumble: fumbles.length === 1, recoveryTeam, text };
}

function normalizeName(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[’'‘.\-]/g, "").trim().replace(/\s+(?:jr|sr|ii|iii|iv|v)$/, "").replace(/\s+/g, " ");
}
const aliasGroups = [
  ["Robby Anderson", "Robbie Anderson", "Robbie Chosen", "Chosen Anderson"],
  ["Marquise Brown", "Hollywood Brown"], ["Deonte Harris", "Deonte Harty"], ["Nathaniel Dell", "Tank Dell"],
];
function aliases(name: string): string[] {
  const normalized = normalizeName(name);
  return aliasGroups.find(group => group.some(alias => normalizeName(alias) === normalized))?.map(normalizeName) ?? [normalized];
}
function matchesName(raw: string, name: string): boolean {
  const normalized = normalizeName(raw);
  return aliases(name).some(full => {
    if (aliases(raw).includes(full)) return true;
    const [first, ...last] = full.split(" ");
    if (!last.length) return false;
    const surname = last.join("");
    const compact = normalized.replace(/ /g, "");
    // NFL feeds use one or two first-name letters (J.Allen, Ja.Allen).
    return [first.slice(0, 1), first.slice(0, 2)].some(prefix => compact === prefix + surname);
  });
}
function resolveRole(raw: string, game: SeasonGame, category: string) {
  const candidates = game.teams.flatMap(team => (team.boxScore ?? [])
    .filter(box => box.category === category).flatMap(box => box.players)
    .filter(player => matchesName(raw, player.name)).map(player => ({ name: player.name, team: team.name })));
  const unique = [...new Map(candidates.map(player => [player.team + ":" + normalizeName(player.name), player])).values()];
  return unique.length === 1 ? unique[0] : null;
}
function nflTeam(name: string): string {
  const aliases: Record<string, string> = { BLT: "BAL", CLV: "CLE", HST: "HOU", ARZ: "ARI", LA: "LAR", WAS: "WSH", JAC: "JAX", SD: "LAC", OAK: "LV" };
  return aliases[name.toUpperCase()] ?? name.toUpperCase();
}
export function savedRosterWeeks(seasons: Record<string, WrappedType>): number[] {
  return [...new Set(Object.values(seasons).flatMap(season => Object.values(season.ffTeams)
    .flatMap(team => Object.keys(team.rosters).map(Number))))]
    .filter(week => Number.isInteger(week) && week > 0).sort((a, b) => a - b);
}

export function analyzeSinglePlay(wrapped: WrappedType, data: SeasonData): { plays: SinglePlay[]; coverage: SinglePlayCoverage } {
  const savedWeeks = savedRosterWeeks({ [wrapped.year]: wrapped });
  const games = data.games.filter(game => savedWeeks.includes(game.week));
  const gamesWithPlays = games.filter(game => game.drives.some(drive => drive.plays.length));
  const plays: SinglePlay[] = [];
  const leagueIdentities = new Map<string, Set<string>>();
  for (const player of Object.values(wrapped.nflPlayers)) {
    for (const alias of aliases(player.name)) {
      const key = player.position + ":" + alias;
      if (!leagueIdentities.has(key)) leagueIdentities.set(key, new Set());
      leagueIdentities.get(key)!.add(player.id);
    }
  }
  const leaguePlayer = (name: string, position: string) => {
    const ids = [...new Set(aliases(name).flatMap(alias => [...(leagueIdentities.get(position + ":" + alias) ?? [])]))];
    return ids.length === 1 ? wrapped.nflPlayers[ids[0]] : null;
  };
  games.forEach((game, gameIndex) => {
    const identities = new Map<string, ReturnType<typeof resolveRole>>();
    const role = (raw: string, category: string) => {
      const key = category + ":" + raw;
      if (!identities.has(key)) identities.set(key, resolveRole(raw, game, category));
      return identities.get(key)!;
    };
    game.drives.forEach((drive, driveIndex) => drive.plays.forEach((play, playIndex) => {
      const pass = parseCompletedPass(play.text);
      if (!pass) return;
      const passer = role(pass.passer, "passing"), receiver = role(pass.receiver, "receiving");
      if (!passer || !receiver || nflTeam(passer.team) !== nflTeam(receiver.team)) return;
      const qb = leaguePlayer(passer.name, "QB"), wr = leaguePlayer(receiver.name, "WR");
      if (!qb || !wr) return;
      if (pass.fumble && !game.teams.some(team => nflTeam(team.name) === nflTeam(pass.recoveryTeam!))) return;
      const lostFumble = pass.fumble && nflTeam(pass.recoveryTeam!) !== nflTeam(receiver.team);
      const qbPoints = Math.round((pass.yards * 0.04 + (pass.touchdown ? 4 : 0)) * 100) / 100;
      const wrPoints = Math.round((1 + pass.yards * 0.1 + (pass.touchdown ? 6 : 0) - (lostFumble ? 2 : 0)) * 100) / 100;
      Object.entries(wrapped.ffTeams).forEach(([teamId, team]) => {
        const starting = team.rosters[game.week]?.starting;
        if (!starting?.includes(qb.id) || !starting.includes(wr.id)) return;
        plays.push({ id: `${wrapped.year}-${game.gameId ?? gameIndex}-${driveIndex}-${playIndex}-${teamId}`,
          year: wrapped.year, week: game.week, teamId, teamName: team.name,
          qbId: qb.id, qbName: qb.name, wrId: wr.id, wrName: wr.name, yards: pass.yards,
          qbPoints, wrPoints, points: Math.round((qbPoints + wrPoints) * 100) / 100,
          touchdown: pass.touchdown, lostFumble, gameId: game.gameId == null ? undefined : String(game.gameId),
          matchup: game.teams.map(team => team.name).join(" vs "), timestamp: game.timestamp,
          clock: play.clock, text: play.text });
      });
    }));
  });
  return { plays, coverage: { year: wrapped.year, savedWeeks, loadedGames: games.length,
    gamesWithPlays: gamesWithPlays.length, weeksWithPlays: [...new Set(gamesWithPlays.map(game => game.week))].sort((a, b) => a - b) } };
}

export async function loadSinglePlaySeasons(seasons: Record<string, WrappedType>, fetchSeason = fetchSeasonData): Promise<SinglePlayResult> {
  const entries = Object.entries(seasons);
  const results = await Promise.allSettled(entries.map(async ([year, wrapped]) => {
    const data = await fetchSeason(Number(year));
    if (String(data.year) !== year || wrapped.year !== year || !Array.isArray(data.games)) throw new Error(`Invalid NFL season data for ${year}`);
    return analyzeSinglePlay(wrapped, data);
  }));
  const excluded = entries.filter((_, index) => results[index].status === "rejected").map(([year]) => year);
  if (!entries.length || excluded.length === entries.length) throw new Error(`No NFL play data could be loaded for ${excluded.join(", ") || "this selection"}.`);
  return { excluded, plays: results.flatMap(result => result.status === "fulfilled" ? result.value.plays : []),
    coverage: results.flatMap(result => result.status === "fulfilled" ? [result.value.coverage] : []) };
}
export const SINGLE_PLAY_PAGE_SIZE = 50;
export function selectSinglePlays(plays: SinglePlay[], week: number | null = null, page = 1) {
  const sorted = plays.filter(play => week === null || play.week === week).sort((a, b) =>
    b.points - a.points || a.year.localeCompare(b.year) || a.week - b.week || a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  let rank = 0;
  const ranked = sorted.map((play, index) => {
    if (index === 0 || play.points !== sorted[index - 1].points) rank = index + 1;
    return { ...play, rank };
  });
  const pageCount = Math.max(1, Math.ceil(ranked.length / SINGLE_PLAY_PAGE_SIZE));
  const selectedPage = Math.max(1, Math.min(pageCount, page));
  return { plays: ranked.slice((selectedPage - 1) * SINGLE_PLAY_PAGE_SIZE, selectedPage * SINGLE_PLAY_PAGE_SIZE),
    total: ranked.length, page: selectedPage, pageCount };
}
