#!/usr/bin/env python3
"""Checks that the data sources Scoreline parses still return what the app expects.

Usage:
  python3 scripts/api_probe.py            check ESPN, BBC and YouTube against the fields the app reads
  python3 scripts/api_probe.py --backups  check the alternative sources in docs/data-sources.json
  python3 scripts/api_probe.py --backups --write  also record results and regenerate docs/DATA_SOURCES.md

Exit code 1 means a required field or endpoint is gone. Warnings are fields that can be legitimately
empty (off-season, no live games) and only need a look if they persist.
"""
import json
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://site.api.espn.com/apis/site/v2/sports"
V2 = "https://site.api.espn.com/apis/v2/sports"
UA = {"User-Agent": "Mozilla/5.0 (Linux; Android 15) Scoreline-api-probe", "Accept": "application/json, */*"}

results = []  # (level, check, detail)


def fetch(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception as e:
        return 0, str(e).encode()


def fetch_json(url):
    status, body = fetch(url)
    if status != 200:
        return status, None
    try:
        return status, json.loads(body)
    except ValueError:
        return status, None


def values(obj, path):
    """Values at a dotted path; `[]` fans out over a list, `[0]` indexes it."""
    cur = [obj]
    for part in re.findall(r"[^.\[\]]+|\[\d*\]", path):
        nxt = []
        for o in cur:
            if part == "[]":
                if isinstance(o, list):
                    nxt.extend(o)
            elif part.startswith("["):
                i = int(part[1:-1])
                if isinstance(o, list) and len(o) > i:
                    nxt.append(o[i])
            elif isinstance(o, dict) and part in o:
                nxt.append(o[part])
        cur = nxt
    return [v for v in cur if v not in (None, "", [], {})]


def record(level, check, detail=""):
    results.append((level, check, detail))


def check(name, url, required=(), optional=(), data=None):
    if data is None:
        status, data = fetch_json(url)
        if data is None:
            record("FAIL", name, f"HTTP {status} {url}")
            return None
    missing = [p for p in required if not values(data, p)]
    soft = [p for p in optional if not values(data, p)]
    if missing:
        record("FAIL", name, "missing " + ", ".join(missing))
    elif soft:
        record("WARN", name, "empty " + ", ".join(soft))
    else:
        record("OK", name)
    return data


EVENT = [
    "events[].id",
    "events[].competitions[].date",
    "events[].competitions[].status.type.state",
    "events[].competitions[].status.type.shortDetail",
    "events[].competitions[].status.type.name",
    "events[].competitions[].competitors[].homeAway",
    "events[].competitions[].competitors[].team.id",
    "events[].competitions[].competitors[].team.displayName",
    "events[].competitions[].competitors[].team.abbreviation",
]

# One representative league per sport; teams are stable, well-known ids.
TEAM_LEAGUES = [
    ("soccer", "eng.1", "359"),
    ("basketball", "nba", "13"),
    ("football", "nfl", "12"),
    ("hockey", "nhl", "21"),
    ("baseball", "mlb", "19"),
]
DEPTH = {"nba", "nfl", "nhl", "mlb"}


def ymd(d):
    return d.strftime("%Y%m%d")


def team_league(sport, league, team):
    tag = f"{sport}/{league}"
    today = date.today()
    # Scoreboard: today and the next few days so off-days still show the event shape.
    board = None
    for off in range(0, 8):
        s, d = fetch_json(f"{SITE}/{sport}/{league}/scoreboard?dates={ymd(today + timedelta(days=off))}&limit=400")
        if d is None:
            record("FAIL", f"{tag} scoreboard", f"HTTP {s}")
            break
        if d.get("events"):
            board = d
            break
    if board is not None:
        check(f"{tag} scoreboard", "", EVENT + ["leagues[0].name"], ["events[].competitions[].competitors[].score", "leagues[0].logos[0].href"], data=board)
    elif not any(r[1] == f"{tag} scoreboard" for r in results):
        record("WARN", f"{tag} scoreboard", "no games in the next 8 days (off-season?)")

    check(f"{tag} teams", f"{SITE}/{sport}/{league}/teams?limit=500",
          ["sports[0].leagues[0].teams[].team.id", "sports[0].leagues[0].teams[].team.displayName",
           "sports[0].leagues[0].teams[].team.abbreviation", "sports[0].leagues[0].teams[].team.logos[0].href"])
    check(f"{tag} team", f"{SITE}/{sport}/{league}/teams/{team}",
          ["team.id", "team.displayName", "team.color"], ["team.record.items[0].summary", "team.standingSummary"])

    _, past = fetch_json(f"{SITE}/{sport}/{league}/teams/{team}/schedule")
    _, nxt = fetch_json(f"{SITE}/{sport}/{league}/teams/{team}/schedule?fixture=true")
    if past is None:
        record("FAIL", f"{tag} schedule", "no response")
    else:
        check(f"{tag} schedule", "", ["events[].id", "events[].competitions[].competitors[].team.id"], data=past)
        if nxt is None or not nxt.get("events"):
            record("WARN", f"{tag} schedule?fixture", "no upcoming fixtures")

    done = [e for e in (past or {}).get("events", [])
            if values(e, "competitions[0].status.type.state") == ["post"]]
    if done:
        ev = max(done, key=lambda e: e.get("date", ""))
        lg = (ev.get("league") or {}).get("slug") or league
        req = ["header.competitions[0].competitors[].team.id", "boxscore"]
        opt = ["winprobability"] if sport in ("basketball", "football") else []
        if sport == "soccer":
            req += ["rosters[].roster[].athlete.id", "rosters[].roster[].starter"]
            opt += ["rosters[].formation", "rosters[].roster[].formationPlace", "keyEvents[].type.text"]
        if sport == "basketball":
            req += ["boxscore.players[].statistics[].athletes[].athlete.id"]
        if sport in ("football", "baseball"):
            opt += ["scoringPlays[].text"]
        if sport == "hockey":
            # NHL summaries have no scoringPlays; the app filters plays[] instead.
            opt += ["plays[].scoringPlay"]
        check(f"{tag} summary", f"{SITE}/{sport}/{lg}/summary?event={ev['id']}", req, opt)
    else:
        record("WARN", f"{tag} summary", "no completed game in the team schedule to test with")

    check(f"{tag} standings", f"{V2}/{sport}/{league}/standings",
          ["children[].standings.entries[].team.id", "children[].standings.entries[].stats[].name"])
    news = check(f"{tag} news", f"{SITE}/{sport}/{league}/news?limit=40",
                 ["articles[].headline", "articles[].links.web.href", "articles[].published"], ["articles[].images[].url"])
    story = next((u for u in values(news or {}, "articles[].links.api.self.href") if "/sports/news/" in u), None)
    if story:
        check(f"{tag} article", story, ["headlines[0].headline", "headlines[0].story"])
    else:
        record("FAIL", f"{tag} article", "no links.api.self.href to a story in the news feed")

    roster = check(f"{tag} roster", f"{SITE}/{sport}/{league}/teams/{team}/roster", ["athletes"])
    if roster:
        flat = values(roster, "athletes[].items[]") or values(roster, "athletes[]")
        check(f"{tag} roster players", "", ["[].id", "[].displayName", "[].position.abbreviation"], ["[].headshot.href"], data=flat)

    if league in DEPTH:
        check(f"{tag} injuries", f"{SITE}/{sport}/{league}/injuries?team={team}", [], ["injuries[].status", "injuries[].athlete.links[].href"])
        check(f"{tag} depthcharts", f"{SITE}/{sport}/{league}/teams/{team}/depthcharts", ["depthchart[].positions"])
        check(f"{tag} transactions", f"{SITE}/{sport}/{league}/transactions?limit=60",
              ["transactions[].description", "transactions[].date", "transactions[].team.id"])


def special_leagues():
    today = date.today()
    for sport, league, req in [
        ("racing", "f1", ["events[].competitions[].type.abbreviation", "events[].competitions[].status.type.state"]),
        ("mma", "ufc", ["events[].competitions[].competitors[].athlete.displayName", "events[].status.type.state"]),
    ]:
        s, d = fetch_json(f"{SITE}/{sport}/{league}/scoreboard?dates={ymd(today)}&limit=400")
        if d is None:
            record("FAIL", f"{sport}/{league} scoreboard", f"HTTP {s}")
        elif not d.get("events"):
            record("WARN", f"{sport}/{league} scoreboard", "no events today (off-season?)")
        else:
            check(f"{sport}/{league} scoreboard", "", req, data=d)
    # The UFC results notification reads winners, round and clock from the last month's finished cards.
    s, d = fetch_json(f"{SITE}/mma/ufc/scoreboard?dates={ymd(today - timedelta(days=30))}-{ymd(today)}&limit=400")
    done = {"events": [e for e in (d or {}).get("events", []) if e.get("status", {}).get("type", {}).get("state") == "post"]}
    if d is None:
        record("FAIL", "mma/ufc results", f"HTTP {s}")
    elif not done["events"]:
        record("WARN", "mma/ufc results", "no finished card in the last 30 days")
    else:
        check("mma/ufc results", "", [
            "events[].competitions[].competitors[].winner",
            "events[].competitions[].status.period",
            "events[].competitions[].status.displayClock",
            "events[].competitions[].format.regulation.periods",
        ], data=done)


def catalog():
    src = (ROOT / "src/data/catalog.ts").read_text()
    pairs = sorted(set(re.findall(r"sport: '([a-z]+)', slug: '([a-z0-9._-]+)'", src)))
    bad = []
    for sport, slug in pairs:
        s, d = fetch_json(f"{SITE}/{sport}/{slug}/scoreboard")
        if d is None or "events" not in d:
            bad.append(f"{sport}/{slug} (HTTP {s})")
    record("FAIL" if bad else "OK", f"catalog: {len(pairs)} leagues answer", ", ".join(bad))


def rss():
    for name, url in [
        ("bbc gossip rss", "https://feeds.bbci.co.uk/sport/football/gossip/rss.xml"),
        ("bbc football rss", "https://feeds.bbci.co.uk/sport/football/rss.xml"),
    ]:
        s, body = fetch(url)
        try:
            items = ET.fromstring(body).findall("./channel/item")
        except ET.ParseError:
            items = []
        ok = items and all(i.findtext(t) for i in items[:5] for t in ("title", "link", "pubDate"))
        record("OK" if ok else "FAIL", name, "" if ok else f"HTTP {s}, {len(items)} items")


HIGHLIGHTS_KT = ROOT / "modules/live-tracker/android/src/main/java/io/github/s_syasir/scoreline/tracker/Highlights.kt"
ATOM = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}


def yt_initial_data(html):
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if m:
        return json.loads(m.group(1))
    m = re.search(r"var ytInitialData = '(.*?)';</script>", html, re.S)
    if m:
        # mobile pages ship it as a JS string with \xNN escapes
        return json.loads(re.sub(r"\\x([0-9a-fA-F]{2})", lambda x: chr(int(x.group(1), 16)), m.group(1)).replace("\\\\", "\\"))
    return None


def yt_videos(node, out):
    if isinstance(node, dict):
        for k, v in node.items():
            if k in ("videoRenderer", "compactVideoRenderer", "videoWithContextRenderer") and isinstance(v, dict):
                out.append(v)
            else:
                yt_videos(v, out)
    elif isinstance(node, list):
        for v in node:
            yt_videos(v, out)
    return out


def youtube():
    channels = re.findall(r'"(\w+/[\w.]+)" to Channel\("([\w-]+)", "([^"]+)"\)', HIGHLIGHTS_KT.read_text())
    if not channels:
        record("FAIL", "youtube channels", "CHANNELS map not found in Highlights.kt")
        return
    for league, cid, name in channels:
        # YouTube's feed server throws the odd 503; the app just retries on its next poll.
        for attempt in range(3):
            s, body = fetch(f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}")
            if s == 200:
                break
            time.sleep(5)
        try:
            entries = ET.fromstring(body).findall("a:entry", ATOM)
        except ET.ParseError:
            entries = []
        ok = entries and all(e.findtext("yt:videoId", None, ATOM) and e.findtext("a:title", None, ATOM) and e.findtext("a:published", None, ATOM) for e in entries[:5])
        record("OK" if ok else "FAIL", f"youtube feed {league} ({name})", "" if ok else f"HTTP {s}, {len(entries)} entries")
    league, cid, name = next(c for c in channels if c[0] == "basketball/nba")
    s, body = fetch(f"https://www.youtube.com/channel/{cid}/search?query=highlights")
    html = body.decode("utf-8", "replace")
    try:
        data = yt_initial_data(html)
    except ValueError:
        data = None
    if data is None:
        # a consent or bot-check page from a datacenter IP isn't a parser problem
        record("WARN", "youtube channel search", f"HTTP {s}, no ytInitialData")
        return
    vids = yt_videos(data, [])
    ok = vids and all(v.get("videoId") and v.get("publishedTimeText") for v in vids[:5])
    with_len = sum(1 for v in vids if v.get("lengthText"))
    record("OK" if ok else "FAIL", "youtube channel search", f"{len(vids)} videos, {with_len} with length" if ok else f"{len(vids)} videos parsed")


def backups(write):
    path = ROOT / "docs/data-sources.json"
    doc = json.loads(path.read_text())
    today = date.today()
    subs = {"today": today.isoformat(), "ymd": ymd(today), "year": str(today.year)}
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    for src in doc["backups"]:
        url = src["url"].format(**subs)
        if src.get("key"):
            record("SKIP", src["name"], "needs an API key")
            src["status"] = "needs key"
            continue
        if src.get("format") == "rss":
            s, body = fetch(url)
            try:
                n = len(ET.fromstring(body).findall("./channel/item"))
            except ET.ParseError:
                n = 0
            ok, detail = n > 0, f"HTTP {s}, {n} items"
        else:
            s, d = fetch_json(url)
            ok = d is not None and all(values(d, p) for p in src.get("expect", []))
            detail = f"HTTP {s}" if d is None else ("" if ok else "missing " + ", ".join(p for p in src["expect"] if not values(d, p)))
        record("OK" if ok else "FAIL", src["name"], detail)
        src["status"] = "works" if ok else f"broken ({detail})"
        src["checked"] = now
    if write:
        path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
        render(doc)


def render(doc):
    lines = [
        "# Data sources",
        "",
        "Generated from `docs/data-sources.json` by `python3 scripts/api_probe.py --backups --write`. Edit the JSON, not this file.",
        "",
        doc["intro"],
        "",
        "## In use",
        "",
        "| Source | Used for |",
        "| --- | --- |",
    ]
    lines += [f"| `{p['url']}` | {p['covers']} |" for p in doc["primary"]]
    lines += ["", "## Backups", "", "| Name | Covers | Key | Status | Checked | Notes |", "| --- | --- | --- | --- | --- | --- |"]
    for b in doc["backups"]:
        lines.append(f"| [{b['name']}]({b['docs']}) | {b['covers']} | {'yes' if b.get('key') else 'no'} | {b.get('status', '?')} | {b.get('checked', '')} | {b['notes']} |")
    if doc.get("rejected"):
        lines += ["", "## Tried and rejected", "", "| Name | Why |", "| --- | --- |"]
        lines += [f"| {r['name']} | {r['reason']} |" for r in doc["rejected"]]
    lines += ["", "Test URLs for each backup are in the JSON file."]
    (ROOT / "docs/DATA_SOURCES.md").write_text("\n".join(lines) + "\n")


def main():
    if "--backups" in sys.argv:
        backups("--write" in sys.argv)
    else:
        for sport, league, team in TEAM_LEAGUES:
            team_league(sport, league, team)
        special_leagues()
        catalog()
        rss()
        youtube()
    width = max(len(r[1]) for r in results)
    for level, name, detail in results:
        print(f"{level:4}  {name.ljust(width)}  {detail}")
    fails = sum(r[0] == "FAIL" for r in results)
    print(f"\n{sum(r[0] == 'OK' for r in results)} ok, {sum(r[0] == 'WARN' for r in results)} warn, {fails} fail")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
