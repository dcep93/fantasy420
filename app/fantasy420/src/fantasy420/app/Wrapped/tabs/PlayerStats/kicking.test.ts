import { expect, test } from "vitest";
import { getKickingPoints, readMadeFieldGoals } from "./kicking";

const labels = ["FG", "XP", "LONG"];
const kicker = (fg: string, xp: string, longest: string) => ({ name: "Brandon Aubrey", stats: [fg, xp, longest] });
const goal = (yards: number, name = "B.Aubrey", clock = `Q1 ${yards}:00`) => ({
  type: "FG", text: `${name} ${yards} yard field goal is GOOD.`, clock,
});

test("uses league distance tiers, made extra points, and missed field-goal penalties", () => {
  const goals = readMadeFieldGoals([39, 40, 49, 50, 59, 60, 65].map((yards) => goal(yards)));
  expect(getKickingPoints(kicker("7/9", "3/4", "65"), labels, goals)).toBe(34);
  expect(getKickingPoints(kicker("0/0", "0/1", "0"), labels, [])).toBe(0);
  expect(getKickingPoints(kicker("0/2", "1/1", "0"), labels, [])).toBe(-1);
});

test("matches full and abbreviated names instead of attributing every goal to a team's regular kicker", () => {
  const goals = readMadeFieldGoals([
    goal(40, "Brandon Aubrey"), goal(50), goal(65, "J.Elliott"),
    goal(60, "D.Ogunbowale"),
  ]);
  expect(getKickingPoints(kicker("2/2", "2/2", "50"), labels, goals)).toBe(11);
});

test("handles historical clock prefixes and Parker Romo's play-by-play name", () => {
  const goals = readMadeFieldGoals([
    { type: "FG", text: "(10:21) N.Folk 27 yard field goal is GOOD." },
    { type: "FG", text: "(:03) N.Folk 42 yard field goal is GOOD." },
    { type: "FG", text: "(2:54) N.Folk 33 yard field goal is GOOD." },
    goal(40, "J.Romo"), goal(50, "J.Romo"),
  ]);
  expect(getKickingPoints({ name: "Nick Folk", stats: ["3/3", "1/1", "42"] }, labels, goals)).toBe(11);
  expect(getKickingPoints({ name: "Parker Romo", stats: ["2/2", "0/0", "50"] }, labels, goals)).toBe(9);
});

test("reads made-goal summaries and eligibility announcements before the kick", () => {
  const goals = readMadeFieldGoals([
    { type: "FG", text: "Eddy Pineiro Made 42 Yd Field Goal" },
    { type: "FG", text: "(1:49) C.McDermott reported in as eligible. E.Pineiro 20 yard field goal is GOOD." },
  ]);
  expect(getKickingPoints({ name: "Eddy Pineiro", stats: ["2/2", "2/3", "42"] }, labels, goals)).toBe(9);
});

test("reconciles duplicated summaries and detailed plays without counting misses or nullified kicks", () => {
  const goals = readMadeFieldGoals([
    goal(40), goal(40), goal(50),
    { type: "FG", text: "Brandon Aubrey 40 Yd Field Goal", clock: "Q1 3:01" },
    { type: "FG", text: "Brandon Aubrey 50 Yd Field Goal", clock: "Q2 3:01" },
    { type: "FGM", text: "B.Aubrey 55 yard field goal is No Good." },
    { type: "FG", text: "B.Aubrey 65 yard field goal is GOOD. No Play." },
    { type: "FG", text: "B.Aubrey 60 yard field goal is BLOCKED." },
    { type: "FG", text: "B.Aubrey 60 yard field goal is GOOD. Ruling REVERSED." },
  ]);
  expect(getKickingPoints(kicker("2/3", "0/0", "50"), labels, goals)).toBe(8);
});

test("uses box-score evidence when it uniquely determines points and leaves ambiguous history missing", () => {
  expect(getKickingPoints(kicker("1/1", "2/2", "61"), labels, [])).toBe(8);
  expect(getKickingPoints(kicker("3/4", "1/1", "38"), labels, [])).toBe(9);
  expect(getKickingPoints(kicker("2/2", "0/0", "50"), labels, readMadeFieldGoals([goal(35)]))).toBe(8);
  expect(getKickingPoints(kicker("3/3", "0/0", "50"), labels, [])).toBeNull();
  expect(getKickingPoints(kicker("2/2", "0/0", "50"), labels, readMadeFieldGoals([goal(50)]))).toBeNull();
  expect(getKickingPoints(kicker("2/2", "0/0", "50"), labels, readMadeFieldGoals([goal(60), goal(40)]))).toBeNull();
  expect(getKickingPoints(kicker("1/1", "0/0", ""), labels, [])).toBeNull();
  expect(getKickingPoints(kicker("2/1", "0/0", "50"), labels, [])).toBeNull();
});
