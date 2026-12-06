# PlayerStats kicking scores

Approved with yesi on 2026-12-06 after the missing-kicking diagnosis.

## Behavior

Include kicking box-score appearances in every available NFLQuery season. Add made extra points (1), made field goals (3 below 40 yards, 4 at 40–49, 5 at 50–59, 6 at 60+), and missed field goals (-1). Missed extra points have no penalty, matching saved league scores. Continue adding existing offensive scoring, including Aubrey's six rushing yards in 2025 week 15. Infer K for regular kickers without overriding established offensive-position inference for emergency kickers.

Use the box score's made/attempted counts and longest made field goal. Where multiple scoring bands are possible, resolve distances from successful field-goal play text by player identity (full or abbreviated name), not drive ownership. Exclude nullified plays and reconcile counts/longest against the box score; duplicated summary/detailed feeds must not double-count. Infer missing distances only when the box score determines the resulting points uniquely. If reliable scoring is unavailable, mark the entire weekly score missing and expose those week numbers; never show an offensive-only partial score as the full game total.

Increment the compact-score cache version so previously cached histories without kicking points are rebuilt automatically. Keep current-year refresh, missing-week gaps, postseason exclusion, shared per-player y-axis, and ownership intact.

## Alternatives and validation

Reusing only league snapshots cannot cover the full historical dataset. A flat field-goal value would disagree with league scoring. Compute from source stats and evidenced distances instead.

Add regression coverage for distance boundaries, misses, zero and missing games, emergency kickers, abbreviated/full names, duplicate/nullified plays, incomplete old records, cache migration, and Aubrey's restored multi-year charts. Compare all Aubrey weekly scores in 2023–2025 to saved league snapshots. Run focused PlayerStats tests, TypeScript checking, and a production build outside the unrelated existing dist directory.

Self-review: scoring and incomplete-source handling are explicit; changes stay in PlayerStats; no unresolved decisions.
