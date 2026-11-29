import type { SeasonData } from "./spiciestMatchupsData";

const DATA_CACHE = "data_v6";

export async function fetchSeasonData(year: number): Promise<SeasonData> {
  const url = `https://dcep93.github.io/nflquery/data_v6/${year}.json`;
  // Current-season data grows weekly; only reuse complete historical seasons.
  const cache = typeof caches !== "undefined" ? await caches.open(DATA_CACHE).catch(() => null) : null;
  if (year < new Date().getFullYear()) {
    const cached = await cache?.match(url).catch(() => undefined);
    if (cached) return cached.json();
  }
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${year}`);
  await cache?.put(url, response.clone()).catch(() => undefined);
  return response.json();
}

