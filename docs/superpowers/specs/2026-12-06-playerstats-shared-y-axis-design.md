# PlayerStats shared y-axis

Approved with `yesi` on 2026-12-06.

Each player must use the same y-axis range across every available season. Compute the bounds from all finite weekly scores for that player, include zero and negative scores, and round outward to whole points. Use [0, 1] for empty or all-zero histories. Pass these explicit bounds to every season chart. Recalculate when loaded player history changes.

A per-player range preserves detail while making seasons comparable. A global range across all players would compress lower-scoring players; independent seasonal ranges do not satisfy the request.

Keep score data, ownership markers, tooltips, chart sizing, and season order unchanged. Verify that multiple seasons receive the same range, cached history contributes to that range, and the chart passes it to Recharts. Run the focused PlayerStats suite and TypeScript checking. Commit and push only task-owned files on main.

Self-review: scope, bounds, missing scores, zero scores, and loading updates are specified; no unresolved decisions.
