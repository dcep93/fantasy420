import { fireEvent, render, screen } from "@testing-library/react";
import type { WrappedType } from "../../FetchWrapped";
import { readMatchupSchedule } from "../../FetchWrapped/matchupSchedule";
import { selectedWrapped } from "..";
import allWrapped from "../allWrapped";
import GooseEggs from "./GooseEggs";
import { gooseEggs, matchupFor } from "./gooseEggData";

vi.mock("..", () => ({ selectedWrapped: vi.fn() }));

function season(): WrappedType {
  const team = (id: string, starting: string[]) => ({
    id, name: "Team " + id, draft: [],
    rosters: Object.fromEntries([1, 14, 15].map(week => [week, {
      weekNum: String(week), starting, rostered: [...starting, "bench"], projections: {},
    }])),
  });
  const player = (id: string, scores: Record<string, number>) => ({
    id, name: id, scores, position: "WR", nflTeamId: "1", total: 0, average: 0, projection: 0,
  });
  return {
    year: "2026", latestScoringPeriod: 14, nflTeams: {},
    ffTeams: { a: team("a", ["Drake London", "A"]), b: team("b", ["B", "Pending"]) },
    ffMatchups: { 1: [["a", "b"]] },
    ffPlayoffs: [{ weeks: [14, 15], matchups: [["b", "a"]] }],
    nflPlayers: {
      "Drake London": player("Drake London", { 1: -1, 14: 10, 15: 0 }),
      A: player("A", { 1: 101.01, 14: 150, 15: 105 }),
      B: player("B", { 1: 100.02, 14: 100, 15: 120 }),
      Pending: player("Pending", { 1: 0, 14: 5 }),
      bench: player("bench", { 1: 0, 15: -2 }),
    },
  };
}

test("a losing week can be a winning two-week goose egg, even before Monday night", () => {
  const s = season();
  vi.mocked(selectedWrapped).mockReturnValue(s);
  render(<GooseEggs />);
  expect(screen.getByText("Win by 40.00")).toBeInTheDocument();
  expect(screen.getByText("265.00 – 225.00")).toBeInTheDocument();
  expect(screen.getByText("Live")).toBeInTheDocument();
  expect(screen.getByText(/Weeks 14–15/)).toBeInTheDocument();
  expect(screen.getByText("Loss by 0.01")).toBeInTheDocument();
  expect(screen.getAllByText("Pending")).toHaveLength(1);
  expect(screen.queryByText("bench")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Wins 2" }));
  expect(screen.getAllByText("Drake London")).toHaveLength(1);
  expect(screen.getByText("Week 15 · 0 pts")).toBeInTheDocument();
  expect(screen.queryByText("Loss by 0.01")).toBeNull();
});

test("both weeks use the final round margin, with ties and missing opponents handled explicitly", () => {
  const s = season();
  s.latestScoringPeriod = 15;
  s.nflPlayers.Pending.scores[15] = 40;
  for (const week of [14, 15]) {
    expect(matchupFor(s, s.ffTeams.a, week)).toMatchObject({
      live: false, result: { outcome: "Tie", margin: 0 },
    });
  }
  delete s.ffTeams.b.rosters[15];
  expect(matchupFor(s, s.ffTeams.a, 14).result).toBeUndefined();
  delete s.ffMatchups[1];
  expect(matchupFor(s, s.ffTeams.a, 1).result).toBeUndefined();
});

test("ESPN matchup periods stay separate from regular-season standings and skip unassigned opponents", () => {
  const game = { home: { teamId: 1 }, away: { teamId: 9 } };
  const schedule = readMatchupSchedule({
    settings: { scheduleSettings: { matchupPeriodCount: 1, matchupPeriods: { 1: [1], 2: [2, 3], 3: [4, 5] } } },
    schedule: [
      { matchupPeriodId: 1, ...game }, { matchupPeriodId: 2, ...game },
      { matchupPeriodId: 3, home: game.home },
    ],
  });
  expect(schedule.ffMatchups).toEqual({ 1: [["1", "9"]] });
  expect(schedule.ffPlayoffs).toEqual([
    { weeks: [2, 3], matchups: [["1", "9"]] }, { weeks: [4, 5], matchups: [] },
  ]);
});

test("the saved playoff schedules cover both rounds and London's Week 15 start", () => {
  for (const year of ["2021", "2022", "2023", "2024", "2025"]) {
    const s = allWrapped[year];
    for (const team of Object.values(s.ffTeams)) {
      for (const week of [14, 16]) {
        const matchup = matchupFor(s, team, week);
        expect(matchup.result).toBeDefined();
        expect(matchupFor(s, team, week + 1)).toEqual(matchup);
      }
    }
  }
  const london = gooseEggs(allWrapped["2026"]).flatMap(t => t.eggs)
    .find(e => e.week === 15 && e.player.name === "Drake London");
  expect(london).toMatchObject({ score: 0, matchup: { period: "Weeks 14–15", result: { outcome: "Win" } } });
});
