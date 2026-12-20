import { useState } from "react";
import { selectedWrapped, selectedYear } from "..";
import allWrapped from "../allWrapped";
import { ALL_YEARS } from "../scope";
import { formatWeeks, injuryLuck } from "./injuryLuck";
import "./Injuries.css";

export default function Injuries() {
  const seasons = selectedYear === ALL_YEARS ? allWrapped : { [selectedYear]: selectedWrapped() };
  return <InjuryReport report={injuryLuck(seasons)} />;
}

export function InjuryReport({ report }: { report: ReturnType<typeof injuryLuck> }) {
  const { ranking, losses, pooled, coverage } = report;
  const [manager, setManager] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(30);
  const selected = ranking.find(row => row.id === manager);
  const shown = losses.filter(row =>
    (!selected || row.manager === selected.id) &&
    [row.player, row.team, row.reason, row.year].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );
  const extent = Math.max(0.01, ...ranking.map(row => Math.abs(row.luck)));
  const last = coverage.at(-1);
  return (
    <div className="injury-luck">
      <div className="injury-intro">
        <p>
          <strong>Negative luck means more injury impact than the league average.</strong>{" "}
          Earlier picks and longer absences cost more.
          {pooled && " Luck is shown per 17 fantasy weeks."}
        </p>
        {last && <span>{last.year} through Week {last.through}</span>}
      </div>
      {coverage.filter(c => c.behind).map(c => (
        <p key={c.year} role="status">Waiting for NFL injury data after Week {c.through} of {c.year}. Later weeks are excluded.</p>
      ))}
      <details>
        <summary>How injury luck works</summary>
        <p>
          A missed game by pick #1 costs 1 point. Weight drops smoothly with every pick,
          halving every four rounds. Undrafted players count as the pick after the draft.
          Each absence costs <b>games missed<sup>1.2</sup> × draft weight</b>. At pick #1, four games
          in a row cost 5.28 points, while four separate scratches cost 4.
        </p>
        <p>
          We count full games missed for reported injuries, illness or injured reserve.
          Byes, suspensions, preseason reserve stashes and games with snaps are excluded.
          The manager from the last game played keeps the whole loss, even after a drop.
          Week 1 scratches use the opening roster. Snap share shows offensive snaps in the prior game.
        </p>
        <p>
          Luck equals the league’s average impact minus your impact.
          {pooled && " We compare each season separately, sum the differences and scale to 17 weeks. Manager changes start a new record. Games and impact are career totals."}
          {" "}Sources include <a href="https://github.com/nflverse/nflverse-data/releases/tag/injuries">nflverse injury reports</a>,{" "}
          <a href="https://github.com/nflverse/nflverse-data/releases/tag/weekly_rosters">weekly rosters</a> and{" "}
          <a href="https://github.com/nflverse/nflverse-data/releases/tag/snap_counts">Pro Football Reference snap counts via nflverse</a>.
          Unreported injuries can be missed.
        </p>
      </details>
      {!ranking.length ? <p>No completed weeks with injury data yet.</p> :
        <div className="injury-grid">
          <section>
            <h2>Unluckiest first</h2>
            <div className="injury-rank injury-labels">
              <span>Manager</span><span>Missed</span><span>Impact</span><span>Luck</span>
            </div>
            {ranking.map(row => (
              <button type="button" key={row.id} className="injury-rank"
                aria-pressed={selected?.id === row.id}
                onClick={() => {
                  setManager(selected?.id === row.id ? "" : row.id);
                  setLimit(30);
                }}>
                <span>
                  <b>{row.name}</b>
                  {pooled && <small>{row.years.join(", ")}</small>}
                  <span className="injury-scale" aria-hidden="true">
                    <span style={{
                      width: `${50 * Math.abs(row.luck) / extent}%`,
                      [row.luck < 0 ? "right" : "left"]: "50%",
                      background: row.luck < 0 ? "var(--night-loss)" : "var(--night-win)",
                    }} />
                  </span>
                </span>
                <span>{row.missed}</span>
                <span>{row.lost.toFixed(2)}</span>
                <b style={{ color: row.luck < 0 ? "var(--night-loss)" : "var(--night-win)" }}>
                  {row.luck > 0 ? "+" : ""}{row.luck.toFixed(2)}
                </b>
              </button>
            ))}
            <p>Select a manager to filter the absences.</p>
          </section>
          <section>
            <div className="injury-search">
              <h2>Absences ({shown.length})</h2>
              <input type="search" aria-label="Search absences" placeholder="Player, team, injury…"
                value={search} onChange={e => { setSearch(e.target.value); setLimit(30); }} />
            </div>
            {selected && <button className="injury-clear" type="button" onClick={() => setManager("")}>
              {selected.name} ×
            </button>}
            {!shown.length && <p>No matching absences.</p>}
            {shown.slice(0, limit).map(row => (
              <article key={`${row.year}-${row.playerId}-${row.weeks[0]}`}>
                <div>
                  <b>{row.player}</b> <span>{row.pick ? `#${row.pick}` : "Undrafted"} · {row.reason}</span>
                  <small>{pooled && `${row.year} · `}{row.team}</small>
                  <small>{row.previous ? `Last played W${row.previous}` : "Season opener"}
                    {row.snapPct !== undefined && ` · ${row.snapPct}% snaps`}</small>
                </div>
                <div>
                  <b>{row.lost.toFixed(2)} impact</b>
                  <small>{row.weeks.length} {row.weeks.length === 1 ? "game" : "games"} missed</small>
                  <small>{formatWeeks(row.weeks)}</small>
                </div>
              </article>
            ))}
            {shown.length > limit && <button className="injury-clear" onClick={() => setLimit(limit + 30)}>Show more</button>}
          </section>
        </div>}
    </div>
  );
}
