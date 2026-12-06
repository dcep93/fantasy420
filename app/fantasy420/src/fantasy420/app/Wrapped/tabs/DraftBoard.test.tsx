import { fireEvent, render, screen, within } from "@testing-library/react";

import { getCompositeForYear } from "../../Draft/yearComposite";
import allWrapped from "../allWrapped";
import {
  DraftBoardForSeason,
  DraftBoardColumn,
  formatDraftBoardSummary,
  getDraftBoardColumns,
  sortDraftBoardColumns,
} from "./DraftBoard";
import { getPerformance } from "./DraftValue";
import { getDraftResultOpacities } from "./draftResultOpacity";

const resultEntry = (pickIndex: number, position: string, draftRank: number, totalRank?: number): DraftBoardColumn[number] => ({
  pick: { pickIndex, playerId: pickIndex },
  player: { id: String(pickIndex), name: String(pickIndex), position, total: totalRank === undefined ? 0 : 100 },
  performance: { draftRank, totalRank },
  team: { id: "team", name: "Manager" },
} as DraftBoardColumn[number]);

test("emphasizes both rank-change extremes within each position and fades unchanged results", () => {
  const receivers = Array.from({ length: 9 }, (_, rank) => resultEntry(rank, "WR", rank, rank % 2 === 0 ? 8 - rank : rank));
  const quarterbacks = Array.from({ length: 3 }, (_, rank) => resultEntry(9 + rank, "QB", rank, 2 - rank));
  const columns = [receivers, quarterbacks];
  const opacity = getDraftResultOpacities(columns);
  expect(opacity.get(0)).toBe(1); // WR1 -> WR9: strongest miss.
  expect(opacity.get(8)).toBe(1); // WR9 -> WR1: strongest hit.
  expect(opacity.get(2)).toBeCloseTo(0.55);
  expect(opacity.get(6)).toBeCloseTo(0.55);
  expect(opacity.get(4)).toBe(0.1);
  expect(opacity.get(9)).toBe(1); // Smaller QB pool gets its own scale.
  expect(opacity.get(11)).toBe(1);
  expect(opacity.get(10)).toBe(0.1);
  expect(getDraftResultOpacities(columns.map((column) => [...column].reverse()))).toEqual(opacity);
});

test("keeps zero-point early picks visible as busts, but does not classify missing or preseason results", () => {
  const missing = { ...resultEntry(3, "WR", 3, 3), performance: undefined };
  const opacity = getDraftResultOpacities([[
    resultEntry(0, "WR", 0), resultEntry(1, "WR", 1, 0),
    resultEntry(2, "WR", 2, 1), missing,
  ]]);
  expect(opacity.get(0)).toBe(1);
  expect(opacity.get(1)).toBe(1);
  expect(opacity.get(3)).toBe(1);
  expect([...getDraftResultOpacities([[resultEntry(0, "WR", 0), resultEntry(1, "WR", 1)]]).values()]).toEqual([1, 1]);
  expect([...getDraftResultOpacities([[resultEntry(0, "TE", 0, 0)]]).values()]).toEqual([0.1]);
});

test("checkbox changes opacity without sorting, survives sorting, and recalculates when results change", () => {
  const { rerender } = render(<DraftBoardForSeason year="2025" wrapped={allWrapped["2025"]} />);
  const checkbox = screen.getByRole("checkbox", { name: "Highlight hits and misses" });
  const board = screen.getByTestId("draft-board");
  const cards = () => screen.getAllByTestId(/^draft-pick-/);
  const opacityByPick = () => Object.fromEntries(cards().map((card) => [card.dataset.testid, card.style.getPropertyValue("--draft-result-opacity")]));
  expect(checkbox).not.toBeChecked();
  expect(cards().every((card) => !card.style.getPropertyValue("--draft-result-opacity"))).toBe(true);
  fireEvent.click(checkbox);
  expect(checkbox).toBeChecked();
  expect(board).toHaveAccessibleName(/sorted by rounds/i);
  const highlighted = opacityByPick();
  expect(Object.values(highlighted)).toContain("0.1");
  expect(Object.values(highlighted)).toContain("1");
  expect(Object.values(highlighted).some((value) => Number(value) > 0.1 && Number(value) < 1)).toBe(true);
  fireEvent.keyDown(checkbox, { key: " " });
  expect(board).toHaveAccessibleName(/sorted by rounds/i);
  fireEvent.click(cards()[0]);
  expect(board).toHaveAccessibleName(/sorted by position/i);
  expect(opacityByPick()).toEqual(highlighted);
  fireEvent.click(checkbox);
  expect(cards().every((card) => !card.style.getPropertyValue("--draft-result-opacity"))).toBe(true);
  expect(board).toHaveAccessibleName(/sorted by position/i);
  fireEvent.click(checkbox);
  rerender(<DraftBoardForSeason year="2026" wrapped={{
    ...allWrapped["2025"],
    nflPlayers: Object.fromEntries(Object.entries(allWrapped["2025"].nflPlayers).map(([id, player]) => [id, { ...player, total: 0 }])),
  }} />);
  expect(checkbox).toBeChecked();
  expect(cards().every((card) => card.style.getPropertyValue("--draft-result-opacity") === "1")).toBe(true);
});

test("formats pick, composite ADP, and both positional ranks", () => {
  expect(
    formatDraftBoardSummary({
      pickIndex: 19,
      compositeRank: 14,
      position: "WR",
      draftRank: 7,
      performanceRank: 32,
    })
  ).toBe("20 / 14) WR8/WR33");

  expect(
    formatDraftBoardSummary({
      pickIndex: 19,
      position: "WR",
      draftRank: 7,
    })
  ).toBe("20 / —) WR8/WR—");
});

test("drops empty manager columns instead of reading a missing first pick", () => {
  const wrappedWithoutPicks = {
    ...allWrapped["2026"],
    ffTeams: Object.fromEntries(
      Object.entries(allWrapped["2026"].ffTeams).map(([id, team]) => [
        id,
        { ...team, draft: [] },
      ])
    ),
  };

  expect(
    getDraftBoardColumns(wrappedWithoutPicks, {}, getCompositeForYear("2026"))
  ).toEqual([]);
});

test("sorts picks by position without changing manager columns", () => {
  const columns = getDraftBoardColumns(
    allWrapped["2025"],
    getPerformance(allWrapped["2025"]),
    getCompositeForYear("2025")
  );
  const originalTeamIds = columns.map((column) => column[0].team.id);
  const sorted = sortDraftBoardColumns(columns, "position");

  expect(sorted.map((column) => column[0].team.id)).toEqual(originalTeamIds);
  expect(
    sorted.every((column) =>
      column.every((entry) => entry.team.id === column[0].team.id)
    )
  ).toBe(true);

  const positionOrder = ["QB", "RB", "WR", "TE", "K", "DST"];
  sorted.forEach((column) => {
    const indexes = column.map((entry) => {
      const index = positionOrder.indexOf(entry.player.position);
      return index === -1 ? positionOrder.length : index;
    });
    expect(indexes).toEqual([...indexes].sort((left, right) => left - right));
  });
});

test("keeps same-position and unknown-position picks in stable order", () => {
  const makeEntry = (
    position: string,
    pickIndex: number
  ): DraftBoardColumn[number] =>
    ({
      pick: { pickIndex, playerId: pickIndex },
      player: { id: String(pickIndex), name: String(pickIndex), position },
      team: { id: "team", name: "Manager" },
    } as DraftBoardColumn[number]);
  const sorted = sortDraftBoardColumns(
    [
      [
        makeEntry("P", 4),
        makeEntry("WR", 8),
        makeEntry("QB", 9),
        makeEntry("WR", 2),
        makeEntry("DL", 6),
      ],
    ],
    "position"
  )[0];

  expect(
    sorted.map((entry) => [entry.player.position, entry.pick.pickIndex])
  ).toEqual([
    ["QB", 9],
    ["WR", 2],
    ["WR", 8],
    ["DL", 6],
    ["P", 4],
  ]);
});

test("toggles the whole board between round and position order", () => {
  render(<DraftBoardForSeason year="2025" wrapped={allWrapped["2025"]} />);
  const board = screen.getByTestId("draft-board");
  const firstColumn = screen.getByTestId("draft-board-column-1");
  const pickIndexes = () =>
    within(firstColumn)
      .getAllByTestId(/^draft-pick-/)
      .map((element) =>
        Number(element.dataset.testid?.replace("draft-pick-", ""))
      );
  const roundOrder = pickIndexes();

  expect(board).toHaveAccessibleName(/sorted by rounds/i);
  expect(roundOrder).toEqual(
    [...roundOrder].sort((left, right) => left - right)
  );

  fireEvent.click(within(firstColumn).getAllByTestId(/^draft-pick-/)[0]);
  expect(board).toHaveAccessibleName(/sorted by position/i);
  expect(pickIndexes()).not.toEqual(roundOrder);

  board.focus();
  fireEvent.keyDown(board, { key: "Enter" });
  expect(board).toHaveAccessibleName(/sorted by rounds/i);

  fireEvent.keyDown(board, { key: " " });
  expect(board).toHaveAccessibleName(/sorted by position/i);
});

test("uses fixed CSS grid tracks for headers and pick rows", () => {
  render(<DraftBoardForSeason year="2025" wrapped={allWrapped["2025"]} />);

  const grid = screen.getByTestId("draft-board-grid");
  const firstColumn = screen.getByTestId("draft-board-column-1");
  const header = firstColumn.firstElementChild;
  const firstPick = within(firstColumn).getAllByTestId(/^draft-pick-/)[0];

  expect(grid).toHaveClass("draft-board-grid");
  expect(
    getComputedStyle(grid)
      .getPropertyValue("--draft-board-column-width")
      .trim()
  ).toBe("7em");
  expect(firstColumn).toHaveClass("draft-board-grid__column");
  expect(header).toHaveClass("draft-board-grid__header");
  expect(firstPick).toHaveClass("draft-board-grid__card");
});

test("switches seasons without substituting another year's composite", () => {
  const { rerender } = render(
    <DraftBoardForSeason year="2025" wrapped={allWrapped["2025"]} />
  );
  const first2025Entry = getDraftBoardColumns(
    allWrapped["2025"],
    getPerformance(allWrapped["2025"]),
    getCompositeForYear("2025")
  )
    .flat()
    .sort((left, right) => left.pick.pickIndex - right.pick.pickIndex)[0];
  const first2025Summary = formatDraftBoardSummary({
    pickIndex: first2025Entry.pick.pickIndex,
    compositeRank: first2025Entry.compositeRank,
    position: first2025Entry.player.position,
    draftRank: first2025Entry.performance?.draftRank,
    performanceRank: first2025Entry.performance?.totalRank,
  });
  expect(screen.getByText(first2025Summary)).toBeInTheDocument();

  rerender(<DraftBoardForSeason year="2021" wrapped={allWrapped["2021"]} />);
  expect(screen.getAllByText(/^\d+ \/ —\) /).length).toBeGreaterThan(0);

  rerender(
    <DraftBoardForSeason
      year="2026"
      wrapped={{
        ...allWrapped["2026"],
        ffTeams: Object.fromEntries(
          Object.entries(allWrapped["2026"].ffTeams).map(([id, team]) => [
            id,
            { ...team, draft: [] },
          ])
        ),
      }}
    />
  );
  expect(screen.getByText("No draft picks yet for 2026.")).toBeInTheDocument();
});
