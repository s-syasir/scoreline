# Data sources

Generated from `docs/data-sources.json` by `python3 scripts/api_probe.py --backups --write`. Edit the JSON, not this file.

Scoreline reads ESPN's public site API (unofficial, keyless) and BBC Sport RSS. If one of those changes or disappears, these are the alternatives that have been tested. `scripts/api_probe.py` checks the sources in use; `--backups` re-tests the list below. Prefer a keyless source the app can call directly from the phone; a key that would have to ship inside the APK isn't usable.

## In use

| Source | Used for |
| --- | --- |
| `site.api.espn.com/apis/site/v2/sports/{sport}/{league}/…` | Scoreboards, match summaries, teams, schedules, rosters, injuries, depth charts, news, transactions (app and Kotlin tracker) |
| `site.api.espn.com/apis/v2/sports/{sport}/{league}/standings` | League tables |
| `feeds.bbci.co.uk/sport/football/gossip/rss.xml` | Transfer gossip |
| `feeds.bbci.co.uk/sport/football/rss.xml` | Football news |

## Backups

| Name | Covers | Key | Status | Checked | Notes |
| --- | --- | --- | --- | --- | --- |
| [ESPN site API, web host](https://site.web.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard) | Everything the app uses, same paths and JSON | no | works | 2026-12-18 | First fallback: swap the hostname in `SITE`/`V2` (src/api) and Tracker.kt. Same backend, so it shares ESPN's fate if the API itself is retired. |
| [ESPN core API](https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba) | Events, competitors, scores, athletes, standings in depth | no | works | 2026-12-18 | Normalised and stable but every object is a `$ref` link, so one screen needs many requests. Fallback if the site API's shape breaks. |
| [ESPN CDN scoreboard](https://cdn.espn.com/core/nba/scoreboard?xhr=1) | Scoreboard + news per league | no | works | 2026-12-18 | Feeds espn.com pages; `content.sbData` has the same event shape as the site API scoreboard. Paths use ESPN's web slugs (nba, soccer). |
| [NHL web API](https://github.com/Zmalski/NHL-API-Reference) | NHL scores, game centre, box scores, standings, rosters, schedules | no | works | 2026-12-18 | Official and keyless (follow redirects). Live: /v1/score/now, /v1/gamecenter/{id}/boxscore, /v1/roster/{team}/current. Team ids are abbreviations, not ESPN ids. |
| [MLB StatsAPI](https://github.com/toddrob99/MLB-StatsAPI/wiki/Endpoints) | MLB schedule, live game feed, box scores, standings, rosters, transactions incl. IL moves | no | works | 2026-12-18 | Official and keyless. Live: /api/v1.1/game/{gamePk}/feed/live. IL placements in /api/v1/transactions can stand in for injuries. Copyright notice limits use to personal, non-commercial. |
| [Jolpica F1](https://github.com/jolpica/jolpica-f1) | F1 schedule, results, qualifying, driver and constructor standings | no | works | 2026-12-18 | Keyless successor to Ergast, same URL scheme. Results land after sessions end, not live. |
| [OpenF1](https://openf1.org) | F1 sessions, positions, laps, timing | no | works | 2026-12-18 | Keyless for historical data. Check current terms for live-session access before relying on it during races. |
| [OpenLigaDB](https://api.openligadb.de/index.html) | Bundesliga 1 and 2, DFB-Pokal and other German competitions, live scores, tables | no | works | 2026-12-18 | Community-run, keyless, updated live. Germany only. |
| [TheSportsDB](https://www.thesportsdb.com/documentation) | Schedules, results, teams, badges, tables for most leagues and sports | no | works | 2026-12-18 | `123` is the public free key. Teams carry `idESPN`, so follows map across. Live scores and lineups are paid (v2), so it covers fixtures/results/tables only. |
| [ESPN RSS](https://www.espn.com/espn/news/story?page=rssinfo) | News headlines per sport | no | works | 2026-12-18 | Feeds per sport (nba, nfl, nhl, mlb, soccer). Fallback for the news endpoint; no team filtering. |
| [Sky Sports transfer news RSS](https://www.skysports.com/rss) | Football transfer news | no | works | 2026-12-18 | Fallback for BBC gossip in the transfers feed. |
| [BBC Sport RSS (all sports)](https://www.bbc.co.uk/sport/0/16924927) | General sports news | no | works | 2026-12-18 | Per-sport feeds follow the same pattern as the football one. |
| [football-data.org](https://www.football-data.org/documentation/quickstart) | Top 12 football competitions: fixtures, results, tables, squads | yes | needs key |  | Free tier needs a personal key and allows 10 requests/minute, so it only works as a bring-your-own-key option in settings. |
| [Guardian Open Platform](https://open-platform.theguardian.com) | Football news and transfer stories | yes | needs key |  | Free developer key; same limitation as above. The public RSS feeds refuse non-browser clients. |

## Tried and rejected

| Name | Why |
| --- | --- |
| NBA CDN (cdn.nba.com) | Refuses non-browser clients (403 from the CDN). |
| FotMob API | Behind a Cloudflare Turnstile challenge. |
| Sofascore API | Refuses non-browser clients (403). |
| The Guardian RSS | Refuses non-browser clients (403); the keyed API works. |

Test URLs for each backup are in the JSON file.
