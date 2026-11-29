import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { WrappedType } from "../../FetchWrapped";
import type { SinglePlayResult } from "./singlePlayData";
import SinglePlay from "./SinglePlay";
import { loadSinglePlaySeasons } from "./singlePlayData";

const state = vi.hoisted(() => ({ year: "2021" }));
const seasons = vi.hoisted(() => Object.fromEntries(["2021", "2022"].map(year => [year, {
  year, ffTeams: { "1": { rosters: { 0: {}, 1: {}, 17: {} } } }, nflPlayers: {}, nflTeams: {}, ffMatchups: {},
} as unknown as WrappedType])));
vi.mock("..", () => ({ get selectedYear() { return state.year; }, selectedWrapped: () => seasons[state.year] }));
vi.mock("../allWrapped", () => ({ default: seasons }));
vi.mock("./singlePlayData", async () => ({ ...await vi.importActual<object>("./singlePlayData"), loadSinglePlaySeasons: vi.fn() }));
const load = vi.mocked(loadSinglePlaySeasons);
const result = (count = 1, name = "Team 2021"): SinglePlayResult => ({ excluded: [], coverage: [{ year: "2021", savedWeeks: [1, 17], loadedGames: 2, gamesWithPlays: 1, weeksWithPlays: [1] }],
  plays: Array.from({ length: count }, (_, index) => ({ id: String(index), year: "2021", week: index === 50 ? 17 : 1,
    teamId: "1", teamName: name, qbId: "q", qbName: "Patrick Mahomes", wrId: "w", wrName: "Tyreek Hill",
    yards: 75, qbPoints: 7, wrPoints: 14.5, points: 21.5, touchdown: true, lostFumble: false,
    matchup: "KC vs CLE", timestamp: 100, clock: "Q4 10:10", text: "A saved completion", gameId: "401326314" })),
});
beforeEach(() => { state.year = "2021"; load.mockReset(); });
afterEach(cleanup);

test("loads scope, shows coverage/details and paginates then filters playoff weeks", async () => {
  load.mockResolvedValue(result(51));
  render(<SinglePlay />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading SinglePlay");
  expect(await screen.findByText("Showing 1–50 of 51 qualifying plays.", { exact: false })).toBeInTheDocument();
  expect(screen.getAllByRole("row")).toHaveLength(51);
  expect(screen.getAllByRole("link", { name: "NFL game" })[0]).toHaveAttribute("href", "https://www.espn.com/nfl/game/_/gameId/401326314");
  expect(screen.getByText(/1 of 2 loaded NFL games/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  expect(screen.getByText("2021 · W17")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Week"), { target: { value: "17" } });
  expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
  expect(screen.getAllByRole("row")).toHaveLength(2);
});

test("all years loads every saved snapshot and reports partial failure", async () => {
  state.year = "all";
  load.mockResolvedValue({ ...result(), excluded: ["2022"] });
  render(<SinglePlay />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Unavailable years: 2022");
  expect(load).toHaveBeenCalledWith(seasons);
});

test("handles empty and complete failure states", async () => {
  load.mockResolvedValueOnce(result(0));
  const view = render(<SinglePlay />);
  expect(await screen.findByText(/No qualifying plays/)).toBeInTheDocument();
  state.year = "2022";
  load.mockRejectedValueOnce(new Error("offline"));
  view.rerender(<SinglePlay />);
  expect(await screen.findByRole("alert")).toHaveTextContent("offline");
});

test("year changes clear prior results, reset filters, and ignore an older request completing last", async () => {
  let resolveOld!: (value: SinglePlayResult) => void;
  load.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
  const view = render(<SinglePlay />);
  state.year = "2022";
  load.mockResolvedValueOnce(result(1, "New season"));
  view.rerender(<SinglePlay />);
  expect(await screen.findByText("New season")).toBeInTheDocument();
  await act(async () => resolveOld(result(1, "Old season")));
  expect(screen.queryByText("Old season")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Week"), { target: { value: "17" } });
  state.year = "2021";
  load.mockImplementationOnce(() => new Promise(() => {}));
  view.rerender(<SinglePlay />);
  expect(screen.queryByText("New season")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Week")).toHaveValue("all");
  expect(screen.getByRole("status")).toHaveTextContent("Loading");
});
