export type KickingPlay = { type: string; text: string; clock?: string };
type MadeFieldGoal = { name: string; yards: number; detailed: boolean };

const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const fieldGoalPoints = (yards: number) => Math.min(6, Math.max(3, Math.floor(yards / 10)));

export function readMadeFieldGoals(plays: KickingPlay[]): MadeFieldGoal[] {
  const seen = new Set<string>();
  return plays.flatMap((play) => {
    if (play.type !== "FG" || /\b(?:no play|reversed|overturned|nullified)\b/i.test(play.text)) return [];
    const text = play.text.replace(/^\s*(?:\([^)]*\)\s*)+/, "")
      .replace(/^.*?\breported in as eligible\.\s*/i, "");
    const match = text.match(/^\s*(.+?)\s+(?:Made\s+)?(\d+)\s*(?:yard|yd)s?\s+field goal\b/i);
    if (!match || /\b(?:no good|blocked|missed)\b/i.test(play.text)) return [];
    const goal = { name: normalize(match[1]), yards: Number(match[2]), detailed: /\bis GOOD\b/i.test(play.text) };
    const key = `${play.clock}:${goal.name}:${goal.yards}:${goal.detailed}`;
    if (play.clock && seen.has(key)) return [];
    seen.add(key);
    return [goal];
  });
}

function madeAttempted(value: string | undefined): [number, number] | undefined {
  const match = value?.match(/^(\d+)\/(\d+)$/);
  if (!match || Number(match[1]) > Number(match[2])) return undefined;
  return [Number(match[1]), Number(match[2])];
}

// League scoring: 3/4/5/6 for made FGs, -1 for missed FGs, +1 for made XPs.
// Box-score LONG can settle single-FG games and games entirely below 40 yards.
// Otherwise require evidenced distances; do not invent bonuses from field position.
export function getKickingPoints(
  player: { name: string; stats: string[] },
  labels: string[],
  fieldGoals: MadeFieldGoal[],
): number | null {
  const stat = (label: string) => player.stats[labels.indexOf(label)];
  const fieldGoalCount = madeAttempted(stat("FG"));
  const extraPointCount = madeAttempted(stat("XP"));
  if (!fieldGoalCount || !extraPointCount) return null;
  const [made, attempted] = fieldGoalCount;
  const otherPoints = extraPointCount[0] - (attempted - made);
  if (made === 0) return otherPoints;
  const longest = Number(stat("LONG"));
  if (!Number.isFinite(longest) || longest <= 0) return null;
  if (made === 1 || longest < 40) return made * fieldGoalPoints(longest) + otherPoints;

  const parts = player.name.trim().split(/\s+/);
  const aliases = new Set([normalize(player.name), normalize(parts[0][0] + parts.slice(1).join(""))]);
  // ESPN's box score uses Parker Romo; its play-by-play uses John/J. Romo.
  if (player.name === "Parker Romo") aliases.add("jromo").add("johnparkerromo");
  const goals = fieldGoals.filter((goal) => aliases.has(goal.name));
  // Some older feeds contain both a scoring summary and a detailed play feed.
  const representations = [goals, goals.filter((goal) => goal.detailed), goals.filter((goal) => !goal.detailed)];
  for (const representation of representations) {
    if (representation.length === made && Math.max(...representation.map((goal) => goal.yards)) === longest) {
      return otherPoints + representation.reduce((sum, goal) => sum + fieldGoalPoints(goal.yards), 0);
    }
  }
  // If exactly one goal is absent and LONG has not appeared, its distance is known.
  if (goals.length === made - 1 && goals.every((goal) => goal.yards < longest)) {
    return otherPoints + fieldGoalPoints(longest) + goals.reduce((sum, goal) => sum + fieldGoalPoints(goal.yards), 0);
  }
  return null;
}
