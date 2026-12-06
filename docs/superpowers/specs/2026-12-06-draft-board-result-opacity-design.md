# Draft board result opacity

Approved with yesi on 2026-12-06.

Add an unchecked “Highlight hits and misses” checkbox above each season's DraftBoard. Its control is outside the clickable sorting region so pointer and keyboard use cannot reorder the board.

When enabled, compare the existing positional draft rank with the positional season-total rank displayed on cards. Same rank has 10% opacity. Larger positive and negative changes interpolate linearly toward 100%, normalizing hits and misses separately within each position for that season so each side's strongest result stays fully visible. Keep position colors and card geometry. Hover restores full opacity for reading. Turning the mode off restores every card to full opacity.

A zero-point drafted player without a finish rank is treated as bottom of the drafted positional group once that group has scored results, allowing early-round injury busts to stand out. Missing performance information and positions with no results remain fully visible instead of being classified as middling. Sorting does not affect the scale. Season changes recalculate the scale from that season's picks.

Using raw points would emphasize stars without measuring draft cost; a fixed rank-gap scale would compress smaller position groups. Reuse the existing draft-versus-finish ranks and normalize within positions as approved.

Implement the calculation in a focused helper, add an optional opacity callback to the shared grid, and keep the checkbox/state in DraftBoard. The shared grid defaults to full opacity for ReachesAndSteals. Verify extrema, unchanged ranks, intermediate changes, zero-point busts, missing/preseason data, sorting interactions, season updates, and hover behavior in the browser. Run focused DraftBoard/ReachesAndSteals tests and TypeScript checking.

Self-review: checkbox default, scaling, incomplete-data behavior, and interaction boundaries are specified; no unresolved decisions.
