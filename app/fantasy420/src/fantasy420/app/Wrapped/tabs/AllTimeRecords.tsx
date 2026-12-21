import { useMemo, useState } from "react";
import { currentYear, selectedYear } from "..";
import allWrapped from "../allWrapped";
import { ALL_YEARS } from "../scope";
import { AggregateTable } from "./AllYears";
import { buildHistory, Cell, report, round, Seasons } from "./allYearsData";
import { aggregateReports } from "./allYearsReports";
import LoadStatus from "./PlayerStats/LoadStatus";
import type { PlayerStatsRecord } from "./PlayerStats/refreshSnapshot";
import { usePlayerStats } from "./PlayerStats/usePlayerStats";
import "./AllTimeRecords.css";

const nflViews = { season: "Single season", week: "Single week", career: "Career" };
type NFLView = keyof typeof nflViews;
const leagueViews = ["Manager highs", "Manager lows", "Player weeks", "Player seasons"];

export function nflRecords(players: PlayerStatsRecord[], year: string, view: NFLView) {
  const rows: Cell[][] = [];
  const coverage = new Set<number>();
  for (const player of players) {
    const years = player.years.filter(s => year === ALL_YEARS || String(s.year) === year);
    if (!years.length) continue;
    const { name, position } = player;
    for (const season of years) {
      coverage.add(season.year);
      if (view === "season") {
        rows.push([name, season.year, season.total, position]);
      } else if (view === "week") {
        season.scores.forEach((points, index) => {
          if (points !== null) rows.push([name, season.year, points, position, index + 1]);
        });
      }
    }
    if (view === "career") {
      rows.push([name, years.length, round(years.reduce((sum, s) => sum + s.total, 0)),
        position, years.map(s => s.year).join(", ")]);
    }
  }
  rows.sort((a, b) => Number(b[2]) - Number(a[2]));
  const columns = ["Player", view === "career" ? "Seasons" : "Year", "Points", "Pos"];
  if (view === "week") columns.push("Week");
  if (view === "career") columns.push("Years");
  const years = [...coverage].sort((a, b) => a - b);
  return {
    years,
    table: report(
      { season: "NFL single-season points", week: "NFL single-week points", career: "NFL career points" }[view],
      columns, rows,
    ),
  };
}

function yearRange(years: number[]) {
  if (!years.length) return "";
  return years.length === 1 ? String(years[0]) : `${years[0]}–${years.at(-1)}`;
}

export default function AllTimeRecords() {
  const year = selectedYear;
  const season = allWrapped[year];
  const seasons = useMemo(() => year === ALL_YEARS ? allWrapped :
    { [year]: season }, [season, year]);
  return <RecordsView key={year} year={year} seasons={seasons} />;
}

export function RecordsView({ year, seasons }: { year: string; seasons: Seasons }) {
  const [view, setView] = useState<NFLView | number>("season");
  const stats = usePlayerStats();
  const nfl = useMemo(() => typeof view === "string"
    ? nflRecords(stats.data, year, view) : undefined, [stats.data, year, view]);
  const showLeague = typeof view === "number";
  const league = useMemo(() => showLeague
    ? aggregateReports(buildHistory(seasons), "AllTimeRecords") : [], [seasons, showLeague]);
  const leagueYears = Object.keys(seasons).map(Number).sort((a, b) => a - b);
  const table = typeof view === "number" ? league[view] : nfl?.table;
  const first = table?.rows[0];
  const inProgress = nfl?.years.includes(Number(currentYear)) &&
    (seasons[currentYear]?.latestScoringPeriod ?? 0) < 18;
  const failedYears = stats.failedYears.filter(y => year === ALL_YEARS || String(y) === year);

  return (
    <div className="records">
      <div role="group" aria-label="NFL history">
        <b>NFL history</b>
        {(Object.keys(nflViews) as NFLView[]).map(key =>
          (key !== "career" || year === ALL_YEARS) && (
            <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>
              {nflViews[key]}
            </button>
          )
        )}
      </div>
      <div role="group" aria-label="Our league">
        <b>Our league</b>
        {leagueViews.map((label, i) => (
          <button key={label} aria-pressed={view === i} onClick={() => setView(i)}>{label}</button>
        ))}
      </div>
      {nfl ? (
        <>
          <LoadStatus {...stats} failedYears={failedYears} />
          {nfl.years.length > 0 && (
            <p className="records-coverage">
              NFL history · {yearRange(nfl.years)}
              {year === ALL_YEARS && ` · ${nfl.years.length} seasons`}
              {inProgress && ` · ${currentYear} in progress`}
              <br />Regular season · Full PPR
            </p>
          )}
          {first && view === "season" && (
            <div className="records-leader">
              <div>
                <small>{stats.loading || failedYears.length ? "Highest loaded season" : "Single-season leader"}</small>
                <strong>{first[0]} · {first[1]}</strong>
              </div>
              <strong>{Number(first[2]).toFixed(2)} pts</strong>
            </div>
          )}
        </>
      ) : (
        <p className="records-coverage">
          Our league · {yearRange(leagueYears)} · Completed fantasy weeks only
        </p>
      )}
      {table && (!nfl || first || !stats.loading) && (
        <AggregateTable key={view} report={table} />
      )}
    </div>
  );
}
