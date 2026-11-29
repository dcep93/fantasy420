import { useEffect, useState } from "react";
import { selectedWrapped, selectedYear } from "..";
import allWrapped from "../allWrapped";
import { ALL_YEARS } from "../scope";
import { NIGHT_COLORS } from "../../theme";
import { loadSinglePlaySeasons, savedRosterWeeks, selectSinglePlays, SINGLE_PLAY_PAGE_SIZE, SinglePlayResult } from "./singlePlayData";

export default function SinglePlay() {
  const year = selectedYear;
  const wrapped = year === ALL_YEARS ? null : selectedWrapped();
  const [week, setWeek] = useState("all");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{
    source: typeof wrapped; year: string; data?: SinglePlayResult; error?: string;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setWeek("all");
    setPage(1);
    const seasons = year === ALL_YEARS ? allWrapped : wrapped ? { [year]: wrapped } : {};
    loadSinglePlaySeasons(seasons).then(data => {
      if (!cancelled) setResult({ source: wrapped, year, data });
    }).catch(error => {
      if (!cancelled) setResult({ source: wrapped, year, error: String(error?.message ?? error) });
    });
    return () => { cancelled = true; };
  }, [year, wrapped]);
  const loading = !result || result.year !== year || result.source !== wrapped;
  const data = loading ? undefined : result.data;
  const seasons = year === ALL_YEARS ? allWrapped : wrapped ? { [year]: wrapped } : {};
  const weeks = savedRosterWeeks(seasons);
  const selection = selectSinglePlays(data?.plays ?? [], week === "all" ? null : Number(week), page);
  return <div style={{ padding: "0.5rem 1rem 1.5rem", maxWidth: 1400, boxSizing: "border-box" }}>
    <h2>Started QB + WR plays</h2>
    <p style={{ maxWidth: "85ch", lineHeight: 1.6 }}>
      The biggest completed QB → WR passes for fantasy teams that started both players that week.
      Full PPR: QB earns 0.04 points per passing yard and 4 per passing TD; WR earns 1 per catch,
      0.1 per receiving yard and 6 per receiving TD, minus 2 for a lost fumble.
      Combined offensive-player points only.
    </p>
    <label>Week <select value={week} onChange={event => { setWeek(event.target.value); setPage(1); }}>
      <option value="all">All weeks</option>
      {weeks.map(value => <option key={value} value={value}>Week {value}</option>)}
    </select></label>
    <details style={{ margin: "16px 0", lineHeight: 1.6 }}>
      <summary>Scoring scope and data coverage</summary>
      <p>Uses saved weekly starting lineups, including playoff weeks, and available NFLQuery plays.
        Standard completed passes only: no projections, conversion points, or D/ST impact.
        Final replay rulings apply. Nullified plays, ambiguous player identities, laterals,
        multiple fumbles and unresolved penalty scoring are excluded. Every qualifying completion is available through pagination.
        Missing lineups or NFL plays can leave gaps in these rankings.</p>
      {data?.coverage.map(coverage => <p key={coverage.year}>
        {coverage.year}: {coverage.gamesWithPlays} of {coverage.loadedGames} loaded NFL games have plays in saved lineup weeks.
        {" "}Saved weeks: {coverage.savedWeeks.join(", ") || "none"}.
        {" "}Weeks with plays: {coverage.weeksWithPlays.join(", ") || "none"}.
      </p>)}
    </details>
    {loading ? <p role="status">Loading SinglePlay…</p> : result.error ? <p role="alert">Couldn’t load SinglePlay: {result.error}</p> : <>
      {Boolean(data?.excluded.length) && <p role="alert">Unavailable years: {data!.excluded.join(", ")}. Rankings use successfully loaded seasons only.</p>}
      <p role="status">{data?.coverage.reduce((sum, coverage) => sum + coverage.gamesWithPlays, 0)} NFL games with plays across saved lineup weeks.
        {" "}{selection.total ? `Showing ${(selection.page - 1) * SINGLE_PLAY_PAGE_SIZE + 1}–${Math.min(selection.page * SINGLE_PLAY_PAGE_SIZE, selection.total)} of ${selection.total} qualifying plays.` : "No qualifying plays for this selection."}</p>
      {selection.total > 0 && <>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead><tr>{["Rank", "Season / week", "Fantasy team", "QB → WR", "Yards", "QB pts", "WR pts", "Combined", "Play details"].map(label =>
              <th key={label} style={{ padding: "10px 8px", borderBottom: `2px solid ${NIGHT_COLORS.border}`, whiteSpace: "nowrap" }}>{label}</th>)}</tr></thead>
            <tbody>{selection.plays.map(play => <tr key={play.id} style={{ borderBottom: `1px solid ${NIGHT_COLORS.border}` }}>
              <td style={{ padding: 8 }}>#{play.rank}</td>
              <td style={{ padding: 8, whiteSpace: "nowrap" }}>{play.year} · W{play.week}</td>
              <td style={{ padding: 8 }}>{play.teamName}</td>
              <td style={{ padding: 8 }}>{play.qbName} → {play.wrName}</td>
              <td style={{ padding: 8 }}>{play.yards}{play.touchdown && " TD"}{play.lostFumble && " · lost fumble"}</td>
              <td style={{ padding: 8 }}>{play.qbPoints.toFixed(2)}</td>
              <td style={{ padding: 8 }}>{play.wrPoints.toFixed(2)}</td>
              <td style={{ padding: 8, fontWeight: 700 }}>{play.points.toFixed(2)}</td>
              <td style={{ padding: 8, minWidth: 180 }}><details><summary>View play</summary>
                <p>{play.matchup} · {play.clock}</p>
                <p style={{ minWidth: 250, maxWidth: "60ch", lineHeight: 1.5 }}>{play.text}</p>
                {play.gameId && <a href={`https://www.espn.com/nfl/game/_/gameId/${encodeURIComponent(play.gameId)}`} target="_blank" rel="noreferrer">NFL game</a>}
              </details></td>
            </tr>)}</tbody>
          </table>
        </div>
        <nav aria-label="SinglePlay pages" style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 16 }}>
          <button disabled={selection.page === 1} onClick={() => setPage(selection.page - 1)}>Previous</button>
          <span>Page {selection.page} of {selection.pageCount}</span>
          <button disabled={selection.page === selection.pageCount} onClick={() => setPage(selection.page + 1)}>Next</button>
        </nav>
      </>}
    </>}
  </div>;
}
