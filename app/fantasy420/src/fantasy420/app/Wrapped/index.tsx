import { useEffect, useState } from "react";
import { getWrapped, NFLPlayerType, WrappedType } from "../FetchWrapped";
import allWrapped from "./allWrapped";
import { ALL_YEARS, managerChanges, normalizeYear, scopeLabel, seasonOnlyViews } from "./scope";
import AllYears from "./tabs/AllYears";
import { useWrappedTab } from "./hashRoute";
import WrappedNavigation from "./WrappedNavigation";
import ErrorBoundary from "./ErrorBoundary";
import AllTimeRecords from "./tabs/AllTimeRecords";
import Benchwarmers from "./tabs/Benchwarmers";
import BestByPosition from "./tabs/BestByPosition";
import BoomBust from "./tabs/BoomBust";
import Bopped from "./tabs/Bopped";
import ChosenWrong from "./tabs/ChosenWrong";
import ConsistentlyAverage from "./tabs/ConsistentlyAverage";
import DeterminedByDiscreteScoring from "./tabs/DeterminedByDiscreteScoring";
import DraftBoard from "./tabs/DraftBoard";
import DraftValue from "./tabs/DraftValue";
import ExtremeStuds from "./tabs/ExtremeStuds";
import FantasyCalc from "./tabs/FantasyCalc";
import GooseEggs from "./tabs/GooseEggs";
import HeadToHead from "./tabs/HeadToHead";
import Injuries from "./tabs/Injuries";
import ManagerPlot from "./tabs/ManagerPlot";
import ManagerTrend from "./tabs/ManagerTrend";
import Negatives from "./tabs/Negatives";
import NFLTeams from "./tabs/NFLTeams";
import OwnedTeams from "./tabs/OwnedTeams";
import Performance from "./tabs/Performance";
import PerformanceTotals from "./tabs/PerformanceTotals";
import PlayerPlot from "./tabs/PlayerPlot";
import PlayerStats from "./tabs/PlayerStats";
import PlayoffMachine from "./tabs/PlayoffMachine";
import ProbabilityMachine from "./tabs/ProbabilityMachine";
import WaiverImpact from "./tabs/WaiverImpact";
import PointsAgainst from "./tabs/PointsAgainst";
import PositionTrends from "./tabs/PositionTrends";
import ReachesAndSteals from "./tabs/ReachesAndSteals";
import SecondLost from "./tabs/SecondLost";
import Simps from "./tabs/Simps";
import Scoreboard from "../Scoreboard/LiveScoreboard";
import SinglePlay from "./tabs/SinglePlay";
import SpiciestMatchups from "./tabs/SpiciestMatchups";
import SqueezesAndStomps from "./tabs/SqueezesAndStomps";
import Stacks from "./tabs/Stacks";
import StrengthOfSeason from "./tabs/StrengthOfSeason";
import Trades from "./tabs/Trades";
import UniquesRostered from "./tabs/UniquesRostered";
import UniquesStarted from "./tabs/UniquesStarted";
import WeekTopsAndBottoms from "./tabs/WeekTopsAndBottoms";
import WhatIf from "./tabs/WhatIf";

export const currentYear = "2026";

export var selectedYear =
  normalizeYear(new URLSearchParams(window.location.search).get("year"), allWrapped, currentYear);
export function selectedWrapped(): WrappedType {
  return allWrapped[selectedYear];
}

export const newManagers = managerChanges;

export default function Wrapped() {
  document.title = "Fantasy Wrapped";
  const [requestedYear, updateYear] = useState(() =>
    normalizeYear(new URLSearchParams(window.location.search).get("year"), allWrapped, currentYear));
  useEffect(() => {
    const onPop = () => updateYear(normalizeYear(new URLSearchParams(window.location.search).get("year"), allWrapped, currentYear));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  function chooseYear(year: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("year", year);
    window.history.replaceState(null, "", url);
    updateYear(year);
  }
  const hashKey = useWrappedTab();
  const toRenderKey = toRender[hashKey] ? hashKey : "ManagerPlot";
  const allYearsOnly = ["HeadToHead", "Simps", "PlayerStats"].includes(toRenderKey);
  const yearKey = allYearsOnly ? ALL_YEARS : requestedYear;
  selectedYear = yearKey;

  function B() {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const [_, updateFetched] = useState(false);
    useEffect(() => {
      if (yearKey !== currentYear || toRenderKey === "Scoreboard") return;
      Promise.resolve(yearKey)
        .then(getWrapped)
        .then((wrapped) => (allWrapped[yearKey] = wrapped))
        .then(() => updateFetched(true))
        .catch((err) => console.error(err));
    }, [yearKey]);
    return (
      <div
        style={{
          minHeight: "100vh",
          color: "var(--night-text)",
          background: "var(--night-page)",
          overflow: "scroll",
        }}
      >
        {!allYearsOnly && <div>
          <label htmlFor="wrapped-year">Year: </label>
          <select
            id="wrapped-year"
            onChange={(e) => chooseYear(e.target.value)}
            value={yearKey}
          >
            <option value={ALL_YEARS}>All years</option>
            {Object.keys(allWrapped).sort().reverse().map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>}
        <h1 style={bubbleStyle}>
          {wrappedModuleLabels[toRenderKey] ?? toRenderKey} · {scopeLabel(yearKey, ["PlayerStats", "PositionTrends", "AllTimeRecords"].includes(toRenderKey) ? [] : Object.keys(allWrapped))}
        </h1>
        <div>
          <ErrorBoundary>
            {toRenderKey === "Scoreboard" && yearKey !== currentYear ? <div style={bubbleStyle}>
              <p>Scoreboard shows the live current week of {currentYear}.</p>
              <button onClick={() => chooseYear(currentYear)}>View {currentYear}</button>
            </div> : yearKey === ALL_YEARS && seasonOnlyViews[toRenderKey] ? <div style={bubbleStyle}>
              <p>{seasonOnlyViews[toRenderKey]} Select a year to view {toRenderKey}.</p>
              <button onClick={() => chooseYear(currentYear)}>View {currentYear}</button>
            </div> : yearKey === ALL_YEARS && !["PlayerStats", "PositionTrends", "SpiciestMatchups", "SinglePlay", "Injuries", "json"].includes(toRenderKey)
              ? <AllYears tab={toRenderKey} seasons={allWrapped} /> : ["AllTimeRecords", "HeadToHead", "Simps"].includes(toRenderKey)
              ? <AllYears tab={toRenderKey} seasons={{ [yearKey]: allWrapped[yearKey] }} /> : <Tab />}
          </ErrorBoundary>
        </div>
      </div>
    );
  }

  const Tab = toRender[toRenderKey];
  return (
    <div
      style={{
        minHeight: "100vh",
        color: "var(--night-text)",
        background: "var(--night-page)",
        fontFamily: "'Courier New', Courier, monospace",
      }}
    >
      <WrappedNavigation activeTab={toRenderKey} labels={wrappedModuleLabels} />
      <B />
    </div>
  );
}

export enum Position {
  QB = 1,
  RB = 2,
  WR = 3,
  TE = 4,
  K = 5,
  DST = 16,
  FLEX = -1,
  SUPERFLEX = -2,
}

export function clog<T>(t: T): T {
  console.log(t);
  return t;
}

export function groupByF<T>(
  ts: T[],
  f: (t: T) => string
): { [key: string]: T[] } {
  return ts.reduce((prev, curr) => {
    const key = f(curr);
    if (!prev[key]) prev[key] = [];
    prev[key]!.push(curr);
    return prev;
  }, {} as { [key: string]: T[] });
}

export function mapDict<T, U>(
  d: { [key: string]: T },
  f: (t: T) => U,
  g: (key: string, t: T) => boolean = () => true
) {
  return Object.fromEntries(
    Object.entries(d)
      .filter(([key, t]) => g(key, t))
      .map(([key, t]) => [key, f(t)])
  );
}

export const bubbleStyle = {
  color: "var(--night-text)",
  backgroundColor: "var(--night-surface)",
  display: "inline-block",
  borderRadius: "1em",
  border: "2px solid var(--night-border)",
  padding: "0.7em",
  margin: "0.5em",
};

function json() {
  return <pre>{JSON.stringify(selectedYear === ALL_YEARS ? allWrapped : selectedWrapped(), null, 2)}</pre>;
}

export class Helpers {
  static toFixed(n: number, d: number = 2): number {
    return parseFloat(n.toFixed(d));
  }

  static countStrings(arr: string[]): { [key: string]: number } {
    const c: { [key: string]: number } = {};
    arr.forEach((k) => {
      c[k] = (c[k] || 0) + 1;
    });
    return c;
  }

  static sortByKey<T>(arr: T[], f: (t: T) => number): T[] {
    return arr
      .map((obj) => ({ obj, v: f(obj) }))
      .sort((a, b) => a.v - b.v)
      .map((w) => w.obj);
  }

  static _startables = {
    [Position.QB]: 1,
    [Position.WR]: 2,
    [Position.RB]: 2,
    [Position.TE]: 1,
    [Position.K]: 1,
    [Position.DST]: 1,
    [Position.FLEX]: 1,
    [Position.SUPERFLEX]: 0,
  };

  static getIdeal(
    rostered: string[],
    started: string[],
    weekNum: string
  ): string[] {
    return Helpers.getIdealHelper(
      rostered,
      started,
      (player) => player.scores[weekNum] || 0
    );
  }

  static getIdealHelper(
    rostered: string[],
    started: string[],
    getScore: (player: NFLPlayerType) => number,
    wrapped: WrappedType = selectedWrapped()
  ): string[] {
    const ideal = [] as string[];
    const startables = { ...Helpers._startables };
    if (started.length >= 10) {
      startables[Position.FLEX]++;
    }
    if (started.length >= 11) {
      startables[Position.SUPERFLEX]++;
    }
    Object.entries(startables)
      .flatMap(([position, count]) =>
        Array.from(new Array(count)).map((_) => parseInt(position) as Position)
      )
      .map((position) =>
        position === Position.FLEX
          ? [Position.WR, Position.RB, Position.TE]
          : position === Position.SUPERFLEX
          ? [Position.QB, Position.WR, Position.RB, Position.TE]
          : [position]
      )
      .map((positionChoices) => {
        const idealPlayer = rostered
          .filter((playerId) => !ideal.includes(playerId))
          .map((playerId) => wrapped.nflPlayers[playerId])
          .filter(Boolean)
          .filter((player) =>
            positionChoices.includes(
              Position[player.position as any] as unknown as Position
            )
          )
          .map((player) => ({ ...player, score: getScore(player) }))
          .sort((player) => (started.includes(player.id) ? -1 : 1))
          .sort((a, b) => b.score - a.score)[0];
        if (idealPlayer) {
          ideal.push(idealPlayer.id);
        }
        return idealPlayer;
      });
    return ideal;
  }
}

export const wrappedModules: { [key: string]: () => JSX.Element } = {
  FantasyCalc,
  ManagerPlot,
  PlayerPlot,
  PlayerStats,
  WeekTopsAndBottoms,
  SqueezesAndStomps,
  GooseEggs,
  Bopped,
  ChosenWrong,
  DraftValue,
  DraftBoard,
  ReachesAndSteals,
  StrengthOfSeason,
  Performance,
  PerformanceTotals,
  ManagerTrend,
  DeterminedByDiscreteScoring,
  Stacks,
  Negatives,
  PointsAgainst,
  UniquesStarted,
  UniquesRostered,
  BoomBust,
  OwnedTeams,
  Benchwarmers,
  Injuries,
  BestByPosition,
  ExtremeStuds,
  AllTimeRecords,
  HeadToHead,
  PlayoffMachine,
  ProbabilityMachine,
  WaiverImpact,
  SecondLost,
  WhatIf,
  ConsistentlyAverage,
  Trades,
  Simps,
  PositionTrends,
  SpiciestMatchups,
  SinglePlay,
  Scoreboard,
  NFLTeams,
  json,
};

export const wrappedModuleLabels: Record<string, string> = {
  GooseEggs: "Goose Eggs",
  Injuries: "Injury Luck",
  WaiverImpact: "Waiver Impact",
  ReachesAndSteals: "ReachesAndSteals",
};

const toRender = wrappedModules;
