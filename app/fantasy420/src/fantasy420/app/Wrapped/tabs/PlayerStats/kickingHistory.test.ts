import { expect, test } from "vitest";
import aubrey from "./fixtures/aubrey.json";
import { mergeSeasons, seasonToPlayers } from "./nflquery";

// Expected weekly points are from the checked-in ESPN league snapshots.
test("restores every Aubrey game in 2023–2025, including his rushing points and bye gaps", () => {
  const [player] = mergeSeasons(aubrey.map(seasonToPlayers));
  expect(player).toEqual({
    name: "Brandon Aubrey", position: "K", total: 551.6,
    years: [
      { year: 2023, total: 180, scores: [10, 18, 11, 12, 6, 8, null, 13, 7, 7, 9, 9, 15, 23, 4, 9, 11, 8] },
      { year: 2024, total: 187, scores: [21, 17, 12, 11, 9, 12, null, 6, 9, 7, 5, 10, 9, 9, 15, 21, 0, 14] },
      { year: 2025, total: 184.6, scores: [11, 23, 8, 8, 7, 9, 18, 6, 4, null, 9, 6, 12, 24, 14.6, 5, 16, 4] },
    ],
  });
});

test("an incomplete kicking score hides the whole weekly total, including any offensive points", () => {
  const [player] = seasonToPlayers({ year: 2005, games: [{ week: 1, teams: [{ boxScore: [
    { category: "rushing", labels: ["YDS"], players: [{ name: "Kicker", stats: ["6"] }] },
    { category: "kicking", labels: ["FG", "XP", "LONG"], players: [{ name: "Kicker", stats: ["3/3", "2/2", "50"] }] },
  ] }] }] }).players;
  expect(player.years[0]).toEqual({ year: 2005, total: 0, scores: [null], missingScoreWeeks: [1] });
});

test("adds emergency kicking points to offensive scores, records zero games, and excludes playoffs", () => {
  const boxScore = [
    { category: "kicking", labels: ["FG", "XP", "LONG"], players: [{ name: "Emergency Runner", stats: ["1/1", "0/0", "29"] }] },
    { category: "rushing", labels: ["YDS"], players: [{ name: "Emergency Runner", stats: ["10"] }] },
  ];
  const [player] = seasonToPlayers({ year: 2023, games: [
    { week: 1, teams: [{ boxScore }] },
    { week: 3, teams: [{ boxScore: [{ category: "rushing", labels: ["YDS"], players: [{ name: "Emergency Runner", stats: ["0"] }] }] }] },
    { week: -1, teams: [{ boxScore }] },
  ] }).players;
  expect(player).toEqual({ name: "Emergency Runner", position: "RB", total: 4, years: [{ year: 2023, total: 4, scores: [4, null, 0] }] });
});
