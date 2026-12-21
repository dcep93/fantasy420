import { fireEvent, render, screen } from "@testing-library/react";
import type { WrappedType } from "../../FetchWrapped";
import allWrapped from "../allWrapped";
import { wrappedModules } from "..";
import {
  ALL_YEARS,
  completedWeeks,
  managerKey,
  normalizeYear,
  scopeLabel,
  seasonOnlyViews,
} from "../scope";
import { buildHistory, managerReports } from "./allYearsData";
import { aggregateReports } from "./allYearsReports";
import { AggregateTable } from "./AllYears";
import { nflRecords, RecordsView } from "./AllTimeRecords";
import * as playerStats from "./PlayerStats/usePlayerStats";

function season(
  year: string,
  scores: number[],
  opponent: number[],
  id = "1",
): WrappedType {
  const players = Object.fromEntries(
    [
      ["a", scores],
      ["b", opponent],
    ].map(([key, values]) => {
      const pid = key as string,
        points = values as number[];
      return [
        pid,
        {
          id: pid,
          name: pid,
          position: "QB",
          nflTeamId: pid,
          scores: Object.fromEntries([
            ["0", 9999],
            ...points.map((s, i) => [String(i + 1), s]),
          ]),
          total: 9999,
          average: 0,
          projection: 0,
        },
      ];
    }),
  );
  return {
    year,
    latestScoringPeriod: scores.length,
    nflPlayers: players,
    nflTeams: {},
    ffTeams: Object.fromEntries(
      [
        [id, "a"],
        ["9", "b"],
      ].map(([tid, pid]) => {
        const rosters: WrappedType["ffTeams"][string]["rosters"] = {
          0: { weekNum: "0", starting: [], rostered: [pid], projections: {} },
        };
        scores.forEach((_, i) => {
          rosters[i + 1] = {
            weekNum: String(i + 1),
            starting: [pid],
            rostered: [pid],
            projections: { [pid]: 10 },
          };
        });
        return [
          tid,
          { id: tid, name: `Team ${tid} ${year}`, draft: [], rosters },
        ];
      }),
    ),
    ffMatchups: Object.fromEntries(
      scores.map((_, i) => [String(i + 1), [[id, "9"]]]),
    ),
  };
}

test("scope validates years and distinguishes manager turnover", () => {
  const seasons = { 2025: season("2025", [10], [8]) };
  expect(normalizeYear("bogus", seasons, "2025")).toBe("2025");
  expect(normalizeYear(ALL_YEARS, seasons, "2025")).toBe("all");
  expect(scopeLabel("all", ["2026", "2021"])).toBe("All years (2021–2026)");
  expect(managerKey("2", "2023")).not.toBe(managerKey("2", "2024"));
  expect(managerKey("2", "2024")).not.toBe(managerKey("2", "2025"));
  expect(managerKey("2", "2025")).toBe(managerKey("2", "2026"));
});

test("pooled totals and rates weight weeks, preserve ties, and exclude week zero", () => {
  const h = buildHistory({
    2024: season("2024", [10], [10]),
    2025: season("2025", [20, 30, 40], [1, 50, 10]),
  });
  const r = managerReports(h, "ManagerPlot", 10)![0].rows.find((r) =>
    String(r[0]).startsWith("Team 1"),
  )!;
  expect(r.slice(1, 9)).toEqual([4, 100, 25, 4, 2, 1, 1, 50]);
  const unique = managerReports(h, "UniquesStarted", 10)![0].rows.find((r) =>
    String(r[0]).startsWith("Team 1"),
  )!;
  expect(unique[2]).toBe(1);
  expect(h.teams.every((t) => Number(t.week) > 0)).toBe(true);
  expect(
    aggregateReports(h, "HeadToHead")[0]
      .rows.find((r) => String(r[0]).startsWith("Team 1"))
      ?.slice(2, 7),
  ).toEqual([4, 2, 1, 1, 50]);
});

test("no unfinished weeks and no merging different managers with a reused ID", () => {
  const old = season("2023", [10, 50], [8, 20], "2");
  old.latestScoringPeriod = 1;
  const next = season("2024", [20], [8], "2");
  const empty = season("2026", [90], [40], "2");
  empty.latestScoringPeriod = 0;
  expect(completedWeeks(empty)).toEqual([]);
  const h = buildHistory({ 2023: old, 2024: next, 2026: empty });
  expect(h.teams).toHaveLength(4);
  expect(
    new Set(h.teams.filter((t) => t.team.id === "2").map((t) => t.manager))
      .size,
  ).toBe(2);
  expect(
    aggregateReports(h, "SqueezesAndStomps")[0].rows.map((r) => r[0]),
  ).toEqual(["2023", "2024"]);
});

test("points allowed uses weighted game counts and omits absent positional data", () => {
  const a = season("2024", [10], [8]),
    b = season("2025", [20, 30, 40], [1, 2, 3]);
  for (const w of [a, b])
    w.nflTeams = {
      def: {
        id: "def",
        name: "Defense",
        byeWeek: 0,
        nflGamesByScoringPeriod: Object.fromEntries(
          completedWeeks(w).map((week) => [
            week,
            {
              opp: "a",
              fieldGoals: [],
              pointsAllowed: 0,
              yardsAllowed: 0,
              punts: [],
              punter: "",
            },
          ]),
        ),
      },
    };
  a.nflTeams.def.name = "Previous franchise name";
  const row = aggregateReports(
    buildHistory({ 2024: a, 2025: b }),
    "PointsAgainst",
  )[0].rows[0];
  expect(row.slice(0, 5)).toEqual(["Defense", "QB", 4, 100, 25]);
});

test("lowest manager records preserve completed weekly scores and open lowest first", () => {
  const old = season("2024", [2], [100]);
  const current = season("2025", [-3, 0, -999], [10, -50, -999]);
  current.latestScoringPeriod = 2;
  current.ffTeams["9"].rosters[2].starting = [];
  for (const team of Object.values(current.ffTeams))
    team.rosters[0].starting = [...team.rosters[0].rostered];

  const reports = aggregateReports(
    buildHistory({ 2024: old, 2025: current }),
    "AllTimeRecords",
  );
  const [high, low] = reports;
  expect(high.title).toBe("Manager weekly records");
  expect(high.rows.map((row) => row[3])).toEqual([100, 10, 2, 0, -3]);
  expect(low.title).toBe("Lowest manager weekly scores");
  expect(low.columns).toEqual(["Year", "Week", "Manager", "Points"]);
  expect(low.rows).toEqual([
    ["2025", 1, "Team 1 2025", -3],
    ["2025", 2, "Team 1 2025", 0],
    ["2024", 1, "Team 1 2024", 2],
    ["2025", 1, "Team 9 2025", 10],
    ["2024", 1, "Team 9 2024", 100],
  ]);
  expect(
    aggregateReports(buildHistory({ 2025: current }), "AllTimeRecords")[1]
      .rows,
  ).toEqual(low.rows.filter((row) => row[0] === "2025"));

  render(<AggregateTable report={low} />);
  expect(screen.getAllByRole("row")[1]).toHaveTextContent("20251Team 1 2025-3");
});

test("no ownership moves are invented across seasons", () => {
  const a = season("2024", [10], [8]),
    b = season("2025", [20], [8]);
  b.ffTeams["1"].rosters[1].rostered = ["b"];
  b.ffTeams["9"].rosters[1].rostered = ["a"];
  expect(
    aggregateReports(buildHistory({ 2024: a, 2025: b }), "Trades")[0].rows,
  ).toEqual([]);
});

test("every remaining view has an explicit scope policy and every pooled report handles real history", () => {
  for (const removed of [
    "MondayNight",
    "StandingsPrediction",
    "StdDev",
    "Punts",
  ])
    expect(wrappedModules).not.toHaveProperty(removed);
  const specialized = new Set([
    "PlayerStats",
    "PositionTrends",
    "SpiciestMatchups",
    "SinglePlay",
    "Injuries",
    "json",
  ]);
  const h = buildHistory(allWrapped);
  for (const tab of Object.keys(wrappedModules)) {
    if (seasonOnlyViews[tab] || specialized.has(tab)) continue;
    const reports = aggregateReports(h, tab);
    expect(reports.length, tab).toBeGreaterThan(0);
    for (const r of reports)
      for (const row of r.rows) {
        expect(row.length, `${tab}: ${r.title}`).toBe(r.columns.length);
        for (const value of row)
          if (typeof value === "number")
            expect(Number.isFinite(value), tab).toBe(true);
      }
  }
}, 20000);

test("aggregate tables sort numerically, filter, and preserve year context", () => {
  render(
    <AggregateTable
      report={{
        title: "Records",
        columns: ["Year", "Points"],
        rows: [
          [2024, 2],
          [2025, 10],
        ],
      }}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Points" }));
  expect(screen.getAllByRole("row")[1]).toHaveTextContent("202510");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "2024" } });
  expect(screen.getAllByRole("row")).toHaveLength(2);
  expect(screen.getAllByRole("row")[1]).toHaveTextContent("20242");
});

const recordPlayers = [
  {
    name: "Two Seasons", position: "WR", total: 600,
    years: [
      { year: 2021, total: 310, scores: [310, null] },
      { year: 2022, total: 290, scores: [290, 0] },
    ],
  },
  {
    name: "LaDainian Tomlinson", position: "RB", total: 481.1,
    years: [{ year: 2006, total: 481.1, scores: [250, 231.1] }],
  },
];

test("NFL single-season records rank each season independently and respect the selected year", () => {
  const all = nflRecords(recordPlayers, "all", "season");
  expect(all.years).toEqual([2006, 2021, 2022]);
  expect(all.table.rows).toEqual([
    ["LaDainian Tomlinson", 2006, 481.1, "RB"],
    ["Two Seasons", 2021, 310, "WR"],
    ["Two Seasons", 2022, 290, "WR"],
  ]);
  expect(nflRecords(recordPlayers, "2022", "season").table.rows).toEqual([
    ["Two Seasons", 2022, 290, "WR"],
  ]);
  expect(nflRecords(recordPlayers, "all", "career").table.rows[0][2]).toBe(600);
  expect(nflRecords(recordPlayers, "all", "week").table.rows.at(-1)).toEqual(
    ["Two Seasons", 2022, 0, "WR", 2],
  );
  expect(nflRecords(recordPlayers, "all", "week").table.rows).toHaveLength(5);
});

test("records open on the NFL season leader and keep league history separate", () => {
  const stats = vi.spyOn(playerStats, "usePlayerStats").mockReturnValue({
    data: recordPlayers, loading: false, failedYears: [], retry: vi.fn(),
  });
  try {
    const seasons = { 2021: season("2021", [12], [4]) };
    render(<RecordsView year="all" seasons={seasons} />);
    expect(screen.getByRole("button", { name: "Single season" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("LaDainian Tomlinson · 2006")).toBeInTheDocument();
    expect(screen.getByText("481.10 pts")).toBeInTheDocument();
    expect(screen.getByText(/NFL history · 2006–2022/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Career" }));
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Two Seasons2600");
    fireEvent.click(screen.getByRole("button", { name: "Manager lows" }));
    expect(screen.getByText(/Our league · 2021/)).toBeInTheDocument();
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Team 9 20214");
    expect(screen.queryByText(/Tomlinson/)).toBeNull();
  } finally {
    stats.mockRestore();
  }
});
