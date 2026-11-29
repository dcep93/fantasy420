import type { WrappedType } from "../../FetchWrapped";
import type { SeasonData } from "./spiciestMatchupsData";
import { analyzeSinglePlay, loadSinglePlaySeasons, parseCompletedPass, savedRosterWeeks, selectSinglePlays } from "./singlePlayData";

function fixture(text = "(Shotgun) P.Mahomes pass short right to T.Hill for 10 yards (D.Ward).", week = 1) {
  const wrapped: WrappedType = {
    year: "2021", latestScoringPeriod: 1, ffMatchups: {}, nflTeams: {},
    nflPlayers: Object.fromEntries([
      ["q", "Patrick Mahomes", "QB"], ["w", "Tyreek Hill", "WR"], ["t", "Travis Kelce", "TE"],
    ].map(([id, name, position]) => [id, { id, name, position, nflTeamId: "unrelated-current-team", scores: {}, projection: 0, total: 0, average: 0 }])),
    ffTeams: { "1": { id: "1", name: "Started stack", draft: [], rosters: {
      0: { weekNum: "0", starting: ["q", "w"], rostered: ["q", "w"], projections: {} },
      [week]: { weekNum: String(week), starting: ["q", "w", "t"], rostered: ["q", "w", "t"], projections: {} },
    } } },
  };
  const data: SeasonData = { year: 2021, games: [{ gameId: 401326314, week, timestamp: 100,
    teams: [{ name: "KC", boxScore: [
      { category: "passing", players: [{ name: "Patrick Mahomes" }] },
      { category: "receiving", players: [{ name: "Tyreek Hill" }, { name: "Travis Kelce" }] },
    ] }, { name: "CLE", boxScore: [] }],
    drives: [{ team: "KC", plays: [{ clock: "Q1 10:00", text }] }],
  }] };
  return { wrapped, data };
}

const leader = "Tyreek Hill Pass From Patrick Mahomes for 75 Yrds H.Butker extra point is GOOD, Center-J.Winchester, Holder-T.Townsend.";
test("real 2021 leader, ordinary completions and saved playoff weeks require neither schedule nor projections", () => {
  const { wrapped, data } = fixture(leader, 17);
  const result = analyzeSinglePlay(wrapped, data);
  expect(result.plays).toHaveLength(1);
  expect(result.plays[0]).toMatchObject({ week: 17, yards: 75, qbPoints: 7, wrPoints: 14.5, points: 21.5, gameId: "401326314" });
  expect(savedRosterWeeks({ 2021: wrapped })).toEqual([17]);
  expect(result.coverage).toMatchObject({ savedWeeks: [17], loadedGames: 1, gamesWithPlays: 1, weeksWithPlays: [17] });
  const normal = fixture();
  expect(analyzeSinglePlay(normal.wrapped, normal.data).plays[0].points).toBe(2.4);
});

test("both must start on the same fantasy team, with no week-zero fallback and only WR receivers", () => {
  const { wrapped, data } = fixture();
  wrapped.ffTeams["1"].rosters[1].starting = ["q"];
  wrapped.ffTeams["2"] = { ...wrapped.ffTeams["1"], id: "2", rosters: { 1: { weekNum: "1", starting: ["w"], rostered: ["w"], projections: {} } } };
  expect(analyzeSinglePlay(wrapped, data).plays).toEqual([]);
  delete wrapped.ffTeams["1"].rosters[1];
  expect(analyzeSinglePlay(wrapped, data).plays).toEqual([]);
  const te = fixture("P.Mahomes pass short right to T.Kelce for 75 yards, TOUCHDOWN.");
  expect(analyzeSinglePlay(te.wrapped, te.data).plays).toEqual([]);
});

test.each([
  ["(Shotgun) J.Burrow pass deep middle to J.Chase for 70 yards, TOUCHDOWN.E.McPherson extra point is GOOD, Center-C.Adomitis, Holder-R.Rehkow.", 70, true],
  ["T.Hill 75 Yd pass from Patrick Mahomes (Harrison Butker Kick)", 75, true],
  ["Tyreek Hill 75 Yd pass from Patrick Mahomes TWO-POINT CONVERSION ATTEMPT. P.Mahomes pass incomplete.", 75, true],
  ["P.Mahomes pass deep left to T.Hill for 75 yards, TOUCHDOWN.TWO-POINT CONVERSION ATTEMPT. P.Mahomes pass to T.Hill is complete. ATTEMPT SUCCEEDS.", 75, true],
  ["P.Mahomes pass short right to T.Hill to KC 35 for no gain.", 0, false],
  ["P.Mahomes pass short right to T.Hill to KC 32 for -3 yards.", -3, false],
  ["P.Mahomes pass short right to T.Hill to KC 35 for 10 yards. Penalty on CLE, Offside, declined.", 10, false],
  ["P.Mahomes pass short right to T.Hill to KC 35 for 10 yards. PENALTY on CLE-D.Ward, Unnecessary Roughness, 15 yards, enforced at KC 35.", 10, false],
])("parses %s", (text, yards, touchdown) => {
  expect(parseCompletedPass(text)).toMatchObject({ yards, touchdown });
});

test.each([
  "P.Mahomes pass incomplete short right to T.Hill.",
  "P.Mahomes pass short right intended for T.Hill INTERCEPTED by D.Ward.",
  "P.Mahomes pass short right to T.Hill for 75 yards, TOUCHDOWN. PENALTY on KC, Holding - No Play.",
  "P.Mahomes pass short right to T.Hill for 10 yards. Lateral to T.Kelce for 20 yards.",
  "P.Mahomes pass short right to T.Hill for 10 yards. FUMBLES, recovered by CLE-D.Ward. FUMBLES, recovered by KC-T.Hill.",
  "P.Mahomes pass short right to T.Hill for 10 yards. PENALTY on KC-T.Kelce, Offensive Holding, 10 yards, enforced at KC 30.",
  "TWO-POINT CONVERSION ATTEMPT. P.Mahomes pass short right to T.Hill for 2 yards. ATTEMPT SUCCEEDS.",
  "P.Mahomes pass short right to T.Hill for 10 yards. FUMBLES, out of bounds.",
])("rejects unsupported or non-scoring completion: %s", text => expect(parseCompletedPass(text)).toBeNull());

test("uses final reversed ruling, including a restored completion after an original interception", () => {
  const original = "P.Mahomes pass short right to T.Hill for 75 yards, TOUCHDOWN.";
  expect(parseCompletedPass(original + " The play was REVERSED. P.Mahomes pass incomplete short right to T.Hill.")).toBeNull();
  expect(parseCompletedPass(original + " The play was REVERSED. P.Mahomes pass short right to T.Hill for 15 yards.")).toMatchObject({ yards: 15, touchdown: false });
  expect(parseCompletedPass("P.Mahomes pass INTERCEPTED. The play was REVERSED. " + original)).toMatchObject({ yards: 75, touchdown: true });
});

test.each([["CLE", 0], ["KC", 2]])("subtracts receiver lost fumble only when recovered by opponent %s", (recovery, wrPoints) => {
  const { wrapped, data } = fixture(`P.Mahomes pass short right to T.Hill to KC 35 for 10 yards (D.Ward). FUMBLES (D.Ward), RECOVERED by ${recovery}-D.Ward at KC 35.`);
  expect(analyzeSinglePlay(wrapped, data).plays[0]).toMatchObject({ wrPoints, qbPoints: 0.4, lostFumble: recovery === "CLE" });
});

test.each([
  ["R.Anderson", "Robby Anderson", "Robbie Chosen"],
  ["R.Chosen", "Robbie Chosen", "Robby Anderson"],
  ["M.Brown", "Marquise Brown", "Hollywood Brown"],
  ["D.Harris", "Deonte Harris", "Deonte Harty"],
  ["T.Dell", "Tank Dell", "Nathaniel Dell"],
  ["M.Mims", "Marvin Mims Jr.", "Marvin Mims"],
  ["A.St. Brown", "Amon-Ra St. Brown", "Amon-Ra St. Brown"],
])("resolves initials, suffixes and aliases: %s", (short, boxName, leagueName) => {
  const { wrapped, data } = fixture(`P.Mahomes pass short right to ${short} for 10 yards.`);
  wrapped.nflPlayers.w.name = leagueName;
  data.games[0].teams[0].boxScore![1].players[0].name = boxName;
  expect(analyzeSinglePlay(wrapped, data).plays).toHaveLength(1);
});

test("category boxes disambiguate other roles but ambiguous receiving identities are excluded", () => {
  const { wrapped, data } = fixture();
  data.games[0].teams[0].boxScore!.push({ category: "defensive", players: [{ name: "Taysom Hill" }] });
  expect(analyzeSinglePlay(wrapped, data).plays).toHaveLength(1);
  data.games[0].teams[0].boxScore![1].players.push({ name: "Taysom Hill" });
  expect(analyzeSinglePlay(wrapped, data).plays).toEqual([]);
});

test("filters before paginating, keeps deterministic tied ranks across pages, and retains every row", () => {
  const { wrapped, data } = fixture();
  const base = analyzeSinglePlay(wrapped, data).plays[0];
  const rows = Array.from({ length: 103 }, (_, index) => ({ ...base, id: String(index).padStart(3, "0"), week: index < 52 ? 1 : 17, points: index < 51 ? 10 : 5 }));
  expect(selectSinglePlays(rows).plays).toHaveLength(50);
  expect(selectSinglePlays(rows, null, 2).plays.slice(0, 2).map(play => play.rank)).toEqual([1, 52]);
  expect(selectSinglePlays(rows, null, 3).plays).toHaveLength(3);
  const filtered = selectSinglePlays(rows, 17, 2);
  expect(filtered.total).toBe(51);
  expect(filtered.plays).toHaveLength(1);
  expect(filtered.plays[0].rank).toBe(1);
});

test("loads all seasons, reports partial failures, validates payload years and rejects complete failure", async () => {
  const { wrapped, data } = fixture();
  const seasons = { 2021: wrapped, 2022: { ...wrapped, year: "2022" } };
  const loaded = await loadSinglePlaySeasons(seasons, async year => { if (year === 2022) throw new Error("offline"); return data; });
  expect(loaded.excluded).toEqual(["2022"]);
  expect(loaded.plays).toHaveLength(1);
  expect((await loadSinglePlaySeasons(seasons, async () => data)).excluded).toEqual(["2022"]);
  await expect(loadSinglePlaySeasons(seasons, async () => { throw new Error("offline"); })).rejects.toThrow("2021, 2022");
});


test("a reversed two-point attempt does not replace the original touchdown", () => {
  // Dallas–Washington, 2023 Week 12, game 401547551.
  const text = "CeeDee Lamb Pass From Dak Prescott for 15 Yds TWO-POINT CONVERSION ATTEMPT. D.Prescott pass to C.Lamb is incomplete. ATTEMPT FAILS. The Replay Official reviewed the incomplete pass ruling, and the play was REVERSED. TWO-POINT CONVERSION ATTEMPT. D.Prescott pass to C.Lamb is complete. ATTEMPT SUCCEEDS.";
  const { wrapped, data } = fixture(text);
  wrapped.nflPlayers.q.name = "Dak Prescott";
  wrapped.nflPlayers.w.name = "CeeDee Lamb";
  data.games[0].teams[0].boxScore![0].players[0].name = "Dak Prescott";
  data.games[0].teams[0].boxScore![1].players[0].name = "CeeDee Lamb";
  expect(analyzeSinglePlay(wrapped, data).plays[0]).toMatchObject({ yards: 15, qbPoints: 4.6, wrPoints: 8.5, points: 13.1 });
});


test.each([
  ["D.Brunskill reported in as eligible.  T.Tagovailoa pass deep right to J.Waddle for 38 yards, TOUCHDOWN.Penalty on BUF-M.Hairston, Defensive Pass Interference, declined. R.Patterson extra point is No Good, Wide Right, Center-J.Cardona, Holder-J.Bailey.", 38, 16.32],
  ["(Shotgun) D.Brunskill reported in as eligible.  T.Tagovailoa pass short middle to J.Waddle to BUF 37 for 14 yards (C.Bishop).", 14, 2.96],
])("eligible-player announcements preserve ordinary completions: %s", (text, yards, points) => {
  // Miami–Buffalo, 2025 Week 10, game 401772771.
  const { wrapped, data } = fixture(text);
  wrapped.nflPlayers.q.name = "Tua Tagovailoa";
  wrapped.nflPlayers.w.name = "Jaylen Waddle";
  data.games[0].teams[0].boxScore![0].players[0].name = "Tua Tagovailoa";
  data.games[0].teams[0].boxScore![1].players[0].name = "Jaylen Waddle";
  expect(analyzeSinglePlay(wrapped, data).plays[0]).toMatchObject({ yards, points });
});
