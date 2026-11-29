# SinglePlay

Approved in chat with `yesi` on 2026-11-29.

## Behavior

Add Beta → SinglePlay. Rank completed QB-to-WR passes by the combined fantasy points earned by a single fantasy team that started both players that week. Use the existing global year selector (one season or all years) and a local week selector (one week or all weeks). Include saved playoff-week lineups without requiring an entry in the regular-season fantasy matchup schedule. Default to all weeks in the selected year.

Show ranked rows with season/week, fantasy team, passer, receiver, yards, separate QB/WR points, combined points, and expandable NFL game/clock/description details. Paginate to 50 rows, retaining access to every qualifying result. Filters apply before pagination. Show loading, empty, partial-load, and error states; don't show results from a prior year while another is loading.

## Data and scoring

Load NFLQuery data_v6 seasons corresponding to available Fantasy420 snapshots, reusing the existing season fetch/cache behavior. Historical years can be cached; current-year data is refreshed. Calculate in the browser rather than maintaining an independently refreshed leaderboard.

Match play roles against game box-score identities, then league player IDs and weekly starting arrays. Handle abbreviated names, suffixes, and established aliases; ambiguous identities are excluded. Use weekly participation rather than current NFL team assignments. No roster-zero fallback and no projection requirements.

Full PPR: QB gets 0.04 per passing yard and 4 per passing TD; WR gets 1 per catch, 0.1 per receiving yard, and 6 per receiving TD. Subtract 2 for an explicitly identified receiver lost fumble. Treat an appended extra point or two-point attempt as a separate play. Use the final ruling after a reversal, reject nullified plays, interceptions, and incomplete passes. Exclude lateral/multiple-fumble or unresolvable penalty descriptions rather than inventing scoring; disclose the standard-completion scope. Support NFLQuery's summary TD format and detailed pass format. Rank deterministically with ties sharing rank.

Coverage reflects saved weekly starters and available NFL plays. Report loaded game coverage and failed seasons. This is combined offensive-player scoring, not probability or D/ST impact.

## Verification

Test starter/bench/opposing-team distinctions, alias and ambiguous identities, detailed and summary formats, reviews/penalties/conversions/fumbles, all-year and week filtering, playoff weeks, partial failures, stale loads, and navigation integration. Run the existing relevant tests and production typecheck/build. Compare the computed historical leaders with saved snapshots, including Mahomes → Hill, 2021 Week 1, 21.50 points.

## Workflow

Preserve unrelated dist output. Commit task-owned source, tests, and spec on main and push. No deployment polling.
