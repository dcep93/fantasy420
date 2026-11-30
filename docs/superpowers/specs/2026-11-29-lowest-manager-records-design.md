# Lowest manager weekly records

Approved in chat with `yesi` on 2026-11-29.

Add a separate “Lowest manager weekly scores” report immediately below “Manager weekly records” in AllTimeRecords. Use the same Year, Week, Manager, Points columns and the same completed-week manager rows, sorted numerically ascending by points. Copy before sorting so the existing high-score report remains descending. Preserve real zero and negative totals already admitted by completed-week history; do not introduce week-zero, future-week, or empty-lineup rows.

AllTimeRecords already routes both individual years and All years through aggregateReports, so the new report inherits the selected scope and existing filtering/show-more controls. No navigation, scoring, or other record-table changes are needed. Empty selections use the existing table's empty state.

Verify ascending numeric order, unchanged descending high records, year/week/name context, selected-year scope, completed-week exclusions, and rendered default order. Run the existing aggregate report tests and production typecheck/build. Commit task-owned changes on main and push; preserve unrelated dist output.
