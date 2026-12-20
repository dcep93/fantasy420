import { fireEvent, render, screen } from "@testing-library/react";
import allWrapped from "../allWrapped";
import { managerKey } from "../scope";
import { draftWeight, formatWeeks, injuryImpact, injuryLuck } from "./injuryLuck";
import { InjuryReport } from "./Injuries";

const rice = "4428331";
const current = allWrapped["2026"];

test("every pick decays at a constant ratio, and long absences carry a premium", () => {
  expect(draftWeight(1, 10)).toBe(1);
  expect(draftWeight(41, 10)).toBeCloseTo(0.5);
  for (let pick = 1; pick <= 160; pick++) {
    expect(draftWeight(pick + 1, 10) / draftWeight(pick, 10)).toBeCloseTo(2 ** (-1 / 40), 10);
  }
  expect(injuryImpact(4, 1, 10)).toBeCloseTo(5.28);
  expect(injuryImpact(4, 28, 10)).toBeGreaterThan(4 * injuryImpact(1, 28, 10));
});

test("Rice's zero-point exit and bye precede a single two-game absence", () => {
  const report = injuryLuck({ 2026: current });
  const events = report.losses.filter(row => row.playerId === rice);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
    team: "better be beanless", pick: 28, previous: 4, snapPct: 10,
    reason: "Hamstring", weeks: [6, 7],
  });
  expect(events[0].lost).toBeCloseTo(1.44);
  expect(report.ranking).toHaveLength(10);
  expect(report.ranking.reduce((n, row) => n + row.luck, 0)).toBeCloseTo(0);
  expect(report.ranking[0].luck).toBeLessThan(report.ranking.at(-1)!.luck);
});

test("historical injuries survive drops, skip byes, and exclude the 2025 suspension", () => {
  const { losses, ranking } = injuryLuck(allWrapped);
  const events = losses.filter(row => row.playerId === rice);
  expect(events).toHaveLength(3);
  const long = events.find(row => row.year === "2024")!;
  expect(long.weeks).toHaveLength(12);
  expect(formatWeeks(long.weeks)).toBe("W5, W7–17");
  expect(events.find(row => row.year === "2025")?.weeks).toEqual([16, 17]);
  expect(ranking.find(row => row.id === managerKey("2", "2024"))?.years).toEqual(["2024"]);
  for (const row of ranking) {
    expect(row.luck).toBeCloseTo((row.expected - row.lost) * 17 / row.weeks);
  }
});

test("neither the NFL snapshot nor the live league can extend the other's cutoff", () => {
  const partial = injuryLuck({ 2026: { ...current, latestScoringPeriod: 6 } });
  const event = partial.losses.find(row => row.playerId === rice)!;
  expect(event.weeks).toEqual([6]);
  expect(event.lost).toBeCloseTo(draftWeight(28, 10));
  const delayed = injuryLuck({ 2026: current }, { 2026: { through: 5, events: [event] } });
  expect(delayed.losses).toEqual([]);
  expect(delayed.ranking.every(row => row.luck === 0)).toBe(true);
  expect(delayed.coverage[0].behind).toBe(true);
  expect(injuryLuck({ 2026: { ...current, latestScoringPeriod: 0 } }).ranking).toEqual([]);
});

test("all seasons have valid, nonoverlapping records with no scoring games", () => {
  const { losses, coverage } = injuryLuck(allWrapped);
  expect(coverage.every(c => c.through > 0)).toBe(true);
  const seen = new Set<string>();
  for (const event of losses) {
    const p = allWrapped[event.year].nflPlayers[event.playerId];
    for (const week of event.weeks) {
      const key = [event.year, event.playerId, week].join("/");
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
      expect(p.scores[week] ?? 0, key).toBe(0);
    }
  }
});

test("manager selection and player search combine without changing the rankings", () => {
  const report = injuryLuck({ 2026: current });
  render(<InjuryReport report={report} />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "rashee" } });
  expect(screen.getByText("Rashee Rice")).toBeInTheDocument();
  expect(screen.getByText("W6–7")).toBeInTheDocument();
  const other = report.ranking.find(row => row.name !== "better be beanless")!;
  const button = screen.getByRole("button", { name: name => name.startsWith(other.name) });
  fireEvent.click(button);
  expect(screen.getByText("No matching absences.")).toBeInTheDocument();
  fireEvent.click(button);
  expect(screen.getByText("1.44 impact")).toBeInTheDocument();
});
