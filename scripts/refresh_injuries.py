"""Build the small NFL injury history used by Wrapped. Run with --all to rebuild.

Sources: https://github.com/nflverse/nflverse-data/releases (weekly_rosters,
injuries and snap_counts). Snap counts are from Pro Football Reference via nflverse.
No network access is needed by the browser or by local frontend builds.
"""
import argparse
import csv
import gzip
import io
import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

WRAPPED = Path(__file__).resolve().parents[1] / "app/fantasy420/src/fantasy420/app/Wrapped"
OUTPUT = WRAPPED / "tabs/injuryHistory.json"
BASE = "https://github.com/nflverse/nflverse-data/releases/download"


def read_rows(source, year, directory):
    name = f"{source}_{year}.csv"
    if directory:
        data = (directory / name).read_bytes()
    else:
        tag = {"roster_weekly": "weekly_rosters", "snap_counts_new": "snap_counts"}.get(source, source)
        compressed = source != "injuries" or year >= 2023
        url = f"{BASE}/{tag}/{name}" + (".gz" if compressed else "")
        with urlopen(url, timeout=20) as response:
            data = response.read()
        if compressed:
            data = gzip.decompress(data)
    return [r for r in csv.DictReader(io.StringIO(data.decode("utf-8-sig")))
            if r["game_type"] == "REG" and r["gsis_id"]]


def absence_reason(row, report):
    # Other RES codes include suspensions (R40), holdouts and retirement.
    if row["status"] == "RES" and row["status_description_abbr"] != "A01":
        return {"R01": "IR", "R48": "IR", "R49": "IR", "R59": "COVID-19",
                "R04": "PUP", "R05": "Non-football injury"}.get(row["status_description_abbr"])
    # Some game-day scratches and emergency QBs retain the active code.
    # The caller independently rules out anyone who took a snap.
    if row["status"] not in {"INA", "ACT", "RES"} or not report:
        return None
    if report["report_status"] not in {"Out", "Doubtful", "Questionable"}:
        return None
    for key in ("report_primary_injury", "report_secondary_injury"):
        reason = report[key].strip()
        if reason and not reason.lower().startswith(("not injury", "personal", "rest", "n/a")):
            return reason
    return None


def build_history(league, through, rosters, reports, snaps):
    # Game-week rosters omit byes. Use teams with recorded snaps to also
    # exclude canceled games and verify that a partial week isn't published.
    played = defaultdict(set)
    participation = {}
    for row in snaps:
        week = int(row["week"])
        played[week].add(row["team"])
        participation[row["gsis_id"], week] = round(float(row["offense_pct"] or 0) * 100)
    injuries = {(r["gsis_id"], int(r["week"])): r for r in reports}
    for week in range(1, through + 1):
        expected = sum(t["byeWeek"] != week for t in league["nflTeams"].values() if t["id"] != "0")
        if league["year"] == "2022" and week == 17:
            expected -= 2  # Bills–Bengals was canceled.
        if len(played[week]) != expected or not any(w == week for _, w in injuries):
            raise ValueError(f"Incomplete NFL data for {league['year']} week {week}")

    ids = {pid for team in league["ffTeams"].values() for r in team["rosters"].values()
           for pid in r["rostered"]}
    games = defaultdict(dict)
    for row in rosters:
        week = int(row["week"])
        if week <= through and row["espn_id"] in ids and row["team"] in played[week]:
            games[row["espn_id"]][week] = row
    events = []
    for pid, rows in sorted(games.items()):
        previous = None
        event = None
        for week, row in sorted(rows.items()):
            key = (row["gsis_id"], week)
            reason = absence_reason(row, injuries.get(key))
            if key in participation or not reason:
                previous = week if key in participation else None
                event = None
                continue
            if not event:
                # Skip preseason reserve stashes and players who were already
                # inactive. A Week 1 scratch on the active roster still counts.
                if previous is None and not (week == 1 and row["status"] == "INA"):
                    continue
                event = {"playerId": pid, "previous": previous, "reason": reason, "weeks": []}
                if previous and row["position"] != "K":
                    event["snapPct"] = participation[row["gsis_id"], previous]
                events.append(event)
            event["weeks"].append(week)
    if not events:
        raise ValueError("No injury records matched the league")
    return {"through": through, "events": events}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true", help="Rebuild all seasons, including completed ones")
    parser.add_argument("--directory", type=Path, help="Read uncompressed nflverse CSVs locally")
    args = parser.parse_args()
    history = json.loads(OUTPUT.read_text(encoding="utf8")) if OUTPUT.exists() else {}
    for path in sorted((WRAPPED / "dataJson").glob("*.json")):
        year = int(path.stem)
        league = json.loads(path.read_text(encoding="utf8"))
        last_roster = max(int(w) for t in league["ffTeams"].values() for w in t["rosters"])
        through = min(last_roster, league.get("latestScoringPeriod", last_roster))
        if not through or (not args.all and history.get(path.stem, {}).get("through", 0) >= through):
            continue
        with ThreadPoolExecutor(3) as pool:
            sources = ["roster_weekly", "injuries", "snap_counts_new"]
            tables = pool.map(lambda source: read_rows(source, year, args.directory), sources)
            history[path.stem] = build_history(league, through, *tables)
        print(year, through, len(history[path.stem]["events"]))
    # One line per absence keeps weekly diffs readable.
    seasons = []
    for year, data in sorted(history.items()):
        rows = ",\n".join("    " + json.dumps(event) for event in data["events"])
        seasons.append(f'  "{year}": {{"through": {data["through"]}, "events": [\n{rows}\n  ]}}')
    OUTPUT.write_text("{\n" + ",\n".join(seasons) + "\n}\n", encoding="utf8")


if __name__ == "__main__":
    main()
