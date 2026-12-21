import { useState } from "react";
import { selectedWrapped } from "..";
import { gooseEggs, Outcome } from "./gooseEggData";
import "./GooseEggs.css";

export default function GooseEggs() {
  const teams = gooseEggs(selectedWrapped());
  const [filter, setFilter] = useState<Outcome | "All">("All");
  const eggs = teams.flatMap(t => t.eggs);
  const options = ["All", "Win", "Loss", "Tie"] as const;
  const labels = { All: "All", Win: "Wins", Loss: "Losses", Tie: "Ties" };

  return (
    <section className="goose-eggs">
      <p>Starters with 0 or fewer points. Playoff results combine both weeks.</p>
      <div className="egg-filters" role="group" aria-label="Filter by matchup result">
        {options.map(option => {
          const count = option === "All" ? eggs.length :
            eggs.filter(e => e.matchup.result?.outcome === option).length;
          if (!count && option !== "All" && filter !== option) return null;
          return (
            <button key={option} aria-pressed={filter === option} onClick={() => setFilter(option)}>
              {labels[option]} <b>{count}</b>
            </button>
          );
        })}
        {eggs.some(e => e.matchup.live) && <small>Live results can change.</small>}
      </div>
      {!eggs.length && <p>No goose eggs this season.</p>}
      {eggs.length > 0 && <div className="egg-teams">
        {teams.map(({ team, eggs }) => {
          const shown = eggs.filter(e => filter === "All" || e.matchup.result?.outcome === filter);
          if (!shown.length && filter !== "All") return null;
          return (
            <article key={team.id}>
              <h2>{team.name} <small>{shown.length}</small></h2>
              {!shown.length && <small>No goose eggs</small>}
              {shown.map(({ player, week, score, matchup }) => {
                const { result, live, opponent, period } = matchup;
                return (
                  <div className="egg-row" key={week + "/" + player.id}>
                    <div>
                      <strong>{player.name}</strong>
                      <small>Week {week} · {score} {Math.abs(score) === 1 ? "pt" : "pts"}</small>
                      {opponent && <small>vs {opponent}</small>}
                    </div>
                    <div className="egg-result">
                      {result ? (
                        <>
                          <strong data-outcome={result.outcome}>
                            {result.outcome}{result.margin > 0 && ` by ${result.margin.toFixed(2)}`}
                          </strong>
                          <small>{result.score}</small>
                        </>
                      ) : <strong>{live ? "In progress" : "Unavailable"}</strong>}
                      {(live || period) && (
                        <small>{live && <b>Live</b>}{live && period && " · "}{period}</small>
                      )}
                    </div>
                  </div>
                );
              })}
            </article>
          );
        })}
      </div>}
    </section>
  );
}
