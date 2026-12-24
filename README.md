# Scoreline

Live scores, match centre, squads and injuries, news and match alerts for the sports, competitions and teams you follow. Android, React Native (Expo). No account, no tracking, no Google Play Services.

<p><img src="fastlane/metadata/android/en-US/images/phoneScreenshots/1.png" width="200" alt="Matches"> <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/2.png" width="200" alt="Match highlights"> <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/8.png" width="200" alt="Live match centre"> <img src="fastlane/metadata/android/en-US/images/phoneScreenshots/3.png" width="200" alt="Football starting XI"></p>

More screenshots are in [`fastlane/metadata/android/en-US/images/phoneScreenshots`](fastlane/metadata/android/en-US/images/phoneScreenshots).

## Features

- **Three tabs**: Matches, News and Settings. What you follow lives at the top of Settings, with the full sport, competition and team picker one tap away. Following a team covers all its competitions, cups included.
- **Matches**: day strip, live and "my teams" filters, a hero carousel for your teams, league cards with live minute, red cards and followed-team markers. The home team is listed first in every sport, as in the Premier League, so "Knicks, Spurs" means the Spurs are at the Knicks. Long-press any game to mute or unmute it. Refreshes every 20 seconds while anything is live.
- **Match centre**, sport-aware:
  - Football: key moments timeline, stat comparison, lineups on a pitch (formation, goals, cards, subs), table.
  - NBA, NFL, NHL, MLB: line score, win probability, scoring plays, top performers, full box score, standings.
  - F1: every session with full classification. UFC: the whole card.
- **Team pages**: fixtures, results, squad, news, table.
  - Squad shows depth chart starters (NBA on a court, MLB on a diamond, NFL units, NHL lines) with injury status, details and expected return.
  - Football clubs get the usual starting XI computed from their last six lineups. ESPN publishes no football injury data, so regulars missing from the latest matchday squad are flagged instead.
- **News**: stories for what you follow, plus a transfers and trades feed. ESPN stories open in a built-in reader with photos and links between stories, no ads or cookie banners. ESPN videos are marked as such and open on the website.
- **Highlights**: once a game of a team you follow (bell or not) or a UFC event (with the UFC bell on) has finished, the app watches the league's official YouTube channel and notifies you when the highlights are up. The match page gets a Highlights tab with the full highlights and, for football, goal clips. Videos open as plain YouTube links, so Android hands them to whatever app you've set for them (NewPipe, PipePipe, a URL checker, the YouTube app). For older games, the tab's "Search again" button looks them up on demand.
- **Alerts** come in two levels:
  - Teams with the bell on get play-by-play: kick-off, goals and scores, red cards, half-time and periods, full time, and a pinned live-scores notification while they play.
  - Competitions with the bell on get results only: one notification per competition per matchday that fills in each final score as it comes in. UFC and F1 send one results notification per event (each bout's winner and method, or the podium).
  - Every alert type has its own Android notification category, so each can get its own sound or be silenced in system settings.
  - Quiet hours (11 PM to 8 AM by default) post alerts silently overnight; they wait in the shade.
  - Mute a single match from its notification, the top of its match page, or a long-press in the Matches list. Muted matches are listed on the Matches tab to unmute.
- **Daily briefings**: one notification at times you choose listing today's games for everything you follow.
- **Backup**: automatic backup of your follows and settings to a folder you choose, with restore.

## Install

Download the APK from [Releases](https://github.com/s-syasir/scoreline/releases). Android 7.0 or newer.

Releases are signed with this certificate (SHA-256), which you can check with [AppVerifier](https://github.com/soupslurpr/AppVerifier):

```
22:D3:E3:FE:B0:81:1C:C2:C0:AF:32:D6:B3:7B:DC:00:53:4E:81:3D:BC:26:EC:62:E9:74:7E:4E:D8:80:44:07
```

### Permissions

| Permission | Why |
| --- | --- |
| Internet, network state | Fetch scores and news |
| Notifications | Match alerts, league results, highlights, briefings and the pinned live score |
| Exact alarms | Start tracking 90 seconds before a followed kick-off, and fire briefings on time |
| Foreground service | Poll live games while they're on, shown as the pinned live-score notification |
| Run at startup | Re-arm kick-off and briefing alarms after a reboot |
| Wake lock, vibrate | Finish a poll while the screen is off, and buzz on alerts |
| Ignore battery optimizations | Optional. Only asked when you tap Fix next to "Unrestricted battery" in Settings |

No location, contacts, storage, camera or microphone access. Backups go through Android's file picker, which only grants access to the folder you choose.

## How it works

Scoreline has no backend, no account and no API key. The phone talks straight to public sports data feeds, and everything you follow is stored on the phone.

```
 ESPN public JSON ──┐                        ┌─> screens (React Native)
 BBC Sport RSS ─────┤
 YouTube channels ──┼─> fetch on the phone ──┤
                    │                        └─> Kotlin tracker ─> alerts, pinned score
 your follows (MMKV on device) ─> decides what gets fetched
```

### The ESPN API

ESPN's own website and apps load their scores from JSON endpoints on `site.api.espn.com`. They aren't documented or officially supported, but they are public: no sign-up, no key and no login. The same endpoint shape works for every sport and league, so one client covers football, the US leagues, F1 and UFC:

```
https://site.api.espn.com/apis/site/v2/sports/{sport}/{league}/{resource}
e.g. .../soccer/eng.1/scoreboard?dates=20261218
     .../basketball/nba/teams/13/roster
```

What each part of the app reads:

| Screen | ESPN resource |
| --- | --- |
| Matches tab, alerts, briefings | `scoreboard?dates=YYYYMMDD` |
| Match centre (timeline, lineups, box score, win probability) | `summary?event={id}` |
| Follow picker | `teams` |
| Team header | `teams/{id}` |
| Fixtures and results | `teams/{id}/schedule` and `teams/{id}/schedule?fixture=true` (upcoming) |
| Squad | `teams/{id}/roster`, `teams/{id}/depthcharts`, `injuries?team={id}` |
| Tables | `apis/v2/sports/{sport}/{league}/standings` |
| News | `news`, and `transactions` for trades and signings |
| Article reader | `content.core.api.espn.com/v1/sports/news/{id}` (full story text) |

Team logos and player headshots come from ESPN's image CDN (`a.espncdn.com`) and are cached on disk. Transfer gossip and extra football news come from BBC Sport's RSS feeds.

The supported competitions are a fixed list in `src/data/catalog.ts` (sport, ESPN league slug, and which cups belong to each league). Adding a league is usually one line there, as long as ESPN covers it.

### What gets fetched, and how often

Requests depend only on what you follow. Following a league fetches its scoreboard. Following a team fetches its league and that league's cups, then keeps only that team's games.

| Data | Refresh |
| --- | --- |
| Today's scoreboards | every 20 s while a game is live, otherwise every 90 s |
| Other days | on open, cached for 5 min |
| Live match centre | every 20 s |
| Squad, tables, news | cached for 10 to 30 min |
| Team lists | cached for a day |

Refreshing pauses while the app is in the background. From then on the Kotlin tracker below takes over, polling only for games you follow.

### Worked out on the phone

ESPN doesn't publish everything the app shows, so some of it is computed locally:

- **Football starting XI**: the most common lineup across the team's last six matches, with formation.
- **Football absences**: ESPN has no football injury feed, so regulars missing from the latest matchday squad are flagged.
- **Depth charts**: ESPN's position lists are laid out on a court, diamond, NFL units or NHL lines, with injury status merged in.
- **Alerts**: score and status changes are found by comparing each poll with the last one.

### Highlights from YouTube

Each league maps to one official channel (see `CHANNELS` in [`Highlights.kt`](modules/live-tracker/android/src/main/java/io/github/s_syasir/scoreline/tracker/Highlights.kt)):

| League | Channel |
| --- | --- |
| Premier League | NBC Sports |
| Champions League | CBS Sports Golazo |
| MLS | MLS |
| World Cup | FOX Soccer |
| NBA, WNBA, NFL, NHL, MLB, UFC | the league's own channel |

Two keyless sources are used, both plain web pages any browser can load:

- The channel's public RSS feed (`youtube.com/feeds/videos.xml?channel_id=...`). It's cheap and exact but only lists the latest 15 uploads, which on a busy channel is a few hours.
- The channel's search page, for anything that has already scrolled out of the feed.

A video matches when its title says "highlights" and names both teams (or, for UFC, the event number), and the date in the title or the upload time fits the game. Previews, press conferences, reactions and classic re-airs are skipped. Football clips naming both teams and posted during the match become the "Goals and moments" list.

In the background the tracker checks the feed after every poll once a followed game has finished, and searches the channel at most four times, two hours apart. It gives up 12 hours after the game. Each game notifies once, and the Mute button works the same as on score alerts.

### Storage

Follows, settings and the muted list never leave the phone:

- The app keeps follows and settings in MMKV.
- It copies the follow tree into Android SharedPreferences so the native tracker can read it without starting the JS engine.
- Mutes and found highlights live in the tracker's SharedPreferences. Highlights are dropped ten days after the game.
- Backups are plain JSON in a folder you pick through Android's file picker (suggested: `Download/Scoreline`).

### Alerts without push services

There is no server to send push notifications, so a small Kotlin module (`modules/live-tracker`) does the work on the phone:

1. A WorkManager job polls every 15 minutes and sets an exact alarm 90 seconds before each kick-off of a team with the bell on.
2. The alarm starts a foreground service that polls the ESPN scoreboard every 30 seconds while one of those games is live, compares it with the last poll, and posts alerts. It stops itself once nothing is live.
   Competitions with the bell on don't start the service: their final scores are picked up by whichever poll runs next (the service's 30-second loop if one of your teams is playing, otherwise the 15-minute job) and added to that day's results notification.
3. Briefings are their own exact alarms, and each one also refreshes the kick-off alarms.
4. The Mute button on an alert or match page (or a long-press in the Matches list) writes the match to a muted list. Muted games keep updating quietly but post nothing, and they drop off the list once their game day is over (the day after, or six hours after kick-off for late games).

5. Quiet hours are checked when each notification is posted: inside the window it goes out silently.

Android only lets an app start a foreground service from the background in a few cases, and exact alarms are one of them. Setting battery usage to "Unrestricted" keeps the 15-minute check on time but isn't required.

### If ESPN changes

These feeds are free and keyless but **unofficial and not free software**. They can change or disappear without notice. Scoreline is not affiliated with ESPN, the BBC, YouTube, or any league or team. Logos belong to their owners.

`python3 scripts/api_probe.py` hits every endpoint and checks every field the app reads, across one league per sport, all catalog leagues and the RSS feeds. It exits non-zero if anything broke. A GitHub Action ([`.github/workflows/api-probe.yml`](.github/workflows/api-probe.yml)) runs it every Monday and opens an issue when something fails. Tested fallback sources (ESPN's other hosts, official NHL and MLB APIs, Jolpica F1, OpenLigaDB, TheSportsDB and more), with what each covers and when it was last checked, are in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

Network requests go only to ESPN, its image CDN, the BBC and YouTube. YouTube (Google) only sees requests for the feeds and search pages of the league channels above, after games you follow, plus thumbnails from `i.ytimg.com` when you open a Highlights tab. Playing a video is up to the app you open it in.

## Building

Requirements: Node 20+, JDK 17+, Android SDK.

```sh
npm install
bash scripts/build.sh release            # APK lands in apk/
bash scripts/build.sh debug --install    # debug build, installed with adb
```

`android/` is generated by `expo prebuild` and isn't committed.

Optional environment variables:

| Variable | Purpose |
| --- | --- |
| `SCORELINE_SIGNING_PROPERTIES` | Path to a `.properties` file with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. Release builds are signed with that key. Without it they use the debug key. |
| `SCORELINE_MIRROR` | Build in a copy of the repo at this path, for checkouts on filesystems that can't execute binaries. |
| `ARCHS` | ABIs to build, default `arm64-v8a,x86_64`. |

Passing `-PscorelineUnsigned` to Gradle produces an unsigned release APK instead, which is what F-Droid builds.

For live JS reloading, install a debug build, run `npx expo start`, then `adb reverse tcp:8081 tcp:8081`.

Release steps are in [docs/RELEASING.md](docs/RELEASING.md).

## License

[GPL-3.0-or-later](LICENSE).
