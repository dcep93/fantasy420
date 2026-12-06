import type { DraftBoardColumn, DraftBoardEntry } from "./DraftBoardGrid";

export function getDraftResultOpacities(columns: DraftBoardColumn[]): Map<number, number> {
  const opacities = new Map<number, number>();
  const positions = new Map<string, DraftBoardEntry[]>();
  for (const entry of columns.flat()) {
    opacities.set(entry.pick.pickIndex, 1);
    const position = entry.player.position.toUpperCase();
    const group = positions.get(position) ?? [];
    group.push(entry);
    positions.set(position, group);
  }

  for (const entries of positions.values()) {
    // A preseason board has no results to distinguish hits from misses.
    if (!entries.some((entry) => entry.performance?.totalRank !== undefined)) continue;
    const deltas = entries.flatMap((entry) => {
      if (!entry.performance) return [];
      const finishRank = entry.performance.totalRank ??
        (entry.player.total === 0 ? entries.length - 1 : undefined);
      if (finishRank === undefined) return [];
      return [{ pickIndex: entry.pick.pickIndex, delta: entry.performance.draftRank - finishRank }];
    });
    const biggestHit = Math.max(0, ...deltas.map(({ delta }) => delta));
    const biggestMiss = Math.max(0, ...deltas.map(({ delta }) => -delta));
    for (const { pickIndex, delta } of deltas) {
      const extreme = delta > 0 ? biggestHit : biggestMiss;
      opacities.set(pickIndex, 0.1 + 0.9 * Math.abs(delta) / (extreme || 1));
    }
  }
  return opacities;
}
