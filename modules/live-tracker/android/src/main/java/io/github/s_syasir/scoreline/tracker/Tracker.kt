package io.github.s_syasir.scoreline.tracker

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

data class LeagueCfg(val sport: String, val league: String, val name: String, val all: Boolean)
data class TeamCfg(val sport: String, val id: String, val notify: Boolean)
data class Prefs(
  val kickoff: Boolean,
  val goals: Boolean,
  val redCards: Boolean,
  val halftime: Boolean,
  val final: Boolean,
  val ongoing: Boolean,
)

data class BriefSlot(val h: Int, val m: Int, val days: Set<Int>)
data class BriefLeague(val sport: String, val league: String, val name: String, val teamsOnly: Boolean)

data class Config(
  val enabled: Boolean,
  val prefs: Prefs,
  val leagues: List<LeagueCfg>,
  val teams: List<TeamCfg>,
  val briefSlots: List<BriefSlot> = emptyList(),
  val briefLeagues: List<BriefLeague> = emptyList(),
  val hlLeagues: List<LeagueCfg> = emptyList(),
) {
  companion object {
    fun parse(s: String?): Config? {
      if (s.isNullOrBlank()) return null
      return try {
        val o = JSONObject(s)
        val p = o.optJSONObject("prefs") ?: JSONObject()
        val prefs = Prefs(
          p.optBoolean("kickoff", true), p.optBoolean("goals", true), p.optBoolean("redCards", true),
          p.optBoolean("halftime", false), p.optBoolean("final", true), p.optBoolean("ongoing", true),
        )
        val br = o.optJSONObject("briefing") ?: JSONObject()
        val bs = br.optJSONArray("slots") ?: JSONArray()
        val bl = br.optJSONArray("leagues") ?: JSONArray()
        val lg = o.optJSONArray("leagues") ?: JSONArray()
        val tm = o.optJSONArray("teams") ?: JSONArray()
        val hl = o.optJSONArray("highlights") ?: JSONArray()
        Config(
          o.optBoolean("enabled", true),
          prefs,
          (0 until lg.length()).map { lg.getJSONObject(it) }.map {
            LeagueCfg(it.getString("sport"), it.getString("league"), it.optString("name"), it.optBoolean("all"))
          },
          (0 until tm.length()).map { tm.getJSONObject(it) }.map {
            TeamCfg(it.getString("sport"), it.getString("id"), it.optBoolean("notify", true))
          },
          (0 until bs.length()).map { bs.getJSONObject(it) }.map { j ->
            val d = j.optJSONArray("days") ?: JSONArray()
            BriefSlot(j.optInt("h"), j.optInt("m"), (0 until d.length()).map { d.getInt(it) }.toSet())
          },
          (0 until bl.length()).map { bl.getJSONObject(it) }.map {
            BriefLeague(it.getString("sport"), it.getString("league"), it.optString("name"), it.optBoolean("teamsOnly"))
          },
          (0 until hl.length()).map { hl.getJSONObject(it) }.map {
            LeagueCfg(it.getString("sport"), it.getString("league"), it.optString("name"), it.optBoolean("all"))
          },
        )
      } catch (e: Exception) {
        Log.w(Tracker.TAG, "bad config", e)
        null
      }
    }
  }
}

data class Snap(
  val id: String,
  val sport: String,
  val league: String,
  val state: String,
  val status: String,
  val short: String,
  val period: Int,
  val home: String,
  val away: String,
  val homeAbbr: String,
  val awayAbbr: String,
  val hs: Int,
  val aws: Int,
  val hr: Int,
  val ar: Int,
  val date: Long,
  val title: String,
  val lastScorer: String,
  val ids: Set<String>,
  val homeNames: List<String> = emptyList(),
  val awayNames: List<String> = emptyList(),
) {
  fun toJson(): JSONObject = JSONObject()
    .put("state", state).put("status", status).put("period", period)
    .put("hs", hs).put("as", aws).put("hr", hr).put("ar", ar).put("date", date)
}

data class PollResult(val live: List<Snap>, val upcoming: List<Snap>)

object Tracker {
  const val TAG = "ScorelineTracker"
  const val CH_EVENTS = "live_events"
  const val CH_TRACKING = "live_tracking"
  private const val PREFS = "scoreline_tracker"
  private const val SITE = "https://site.api.espn.com/apis/site/v2/sports"

  private val SCORE_ALERT_SPORTS = setOf("soccer", "hockey", "football", "baseball")

  fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun config(ctx: Context): Config? = Config.parse(prefs(ctx).getString("config", null))

  fun ensureChannels(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java)
    nm.createNotificationChannel(
      NotificationChannel(CH_EVENTS, "Match alerts", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Goals, kick-offs, red cards and final scores"
        enableVibration(true)
      },
    )
    nm.createNotificationChannel(
      NotificationChannel(CH_TRACKING, "Live tracking", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Ongoing scores while a followed match is live"
        setShowBadge(false)
      },
    )
  }

  private fun http(url: String): JSONObject {
    val c = URL(url).openConnection() as HttpURLConnection
    c.connectTimeout = 10_000
    c.readTimeout = 15_000
    c.setRequestProperty("Accept", "application/json")
    try {
      if (c.responseCode != 200) throw RuntimeException("HTTP ${c.responseCode}")
      return JSONObject(c.inputStream.bufferedReader().use { it.readText() })
    } finally {
      c.disconnect()
    }
  }

  private val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
  private fun parseDate(s: String): Long = try {
    iso.parse(s.take(16))?.time ?: 0L
  } catch (e: Exception) {
    0L
  }

  private fun ymd(c: Calendar) = String.format(Locale.US, "%04d%02d%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))

  fun snapsFor(lc: LeagueCfg): List<Snap> {
    val tomorrow = Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, 1) }
    // ESPN rejects date ranges; the default board covers today and live games, tomorrow catches upcoming kick-offs.
    val boards = listOf("", "dates=${ymd(tomorrow)}&").mapNotNull { q ->
      try {
        http("$SITE/${lc.sport}/${lc.league}/scoreboard?${q}limit=400")
      } catch (e: Exception) {
        if (q.isEmpty()) throw e else null
      }
    }
    val events = JSONArray()
    val ids = HashSet<String>()
    for (b in boards) {
      val evs = b.optJSONArray("events") ?: continue
      for (i in 0 until evs.length()) if (ids.add(evs.getJSONObject(i).optString("id"))) events.put(evs.getJSONObject(i))
    }
    val out = ArrayList<Snap>()
    for (i in 0 until events.length()) {
      val ev = events.getJSONObject(i)
      val comps = ev.optJSONArray("competitions") ?: continue
      if (comps.length() == 0) continue
      // Races and fight cards have many competitions; the event-level status covers them.
      val multi = comps.length() > 1 || lc.sport == "racing" || lc.sport == "mma"
      val comp = if (multi) comps.getJSONObject(comps.length() - 1) else comps.getJSONObject(0)
      val st = (if (multi) ev.optJSONObject("status") else comp.optJSONObject("status")) ?: ev.optJSONObject("status") ?: continue
      val type = st.optJSONObject("type") ?: JSONObject()
      val cs = comp.optJSONArray("competitors") ?: JSONArray()
      var home: JSONObject? = null
      var away: JSONObject? = null
      for (j in 0 until cs.length()) {
        val c = cs.getJSONObject(j)
        if (c.optString("homeAway") == "away") away = c else if (home == null) home = c
      }
      if (away == null && cs.length() > 1) away = cs.getJSONObject(1)
      fun team(c: JSONObject?) = c?.optJSONObject("team") ?: c?.optJSONObject("athlete") ?: JSONObject()
      fun score(c: JSONObject?): Int {
        val s = c?.opt("score") ?: return 0
        return when (s) {
          is JSONObject -> s.optDouble("value", 0.0).toInt()
          else -> s.toString().toDoubleOrNull()?.toInt() ?: 0
        }
      }
      val hid = team(home).optString("id", home?.optString("id") ?: "")
      val aid = team(away).optString("id", away?.optString("id") ?: "")
      var hr = 0
      var ar = 0
      var scorer = ""
      val details = comp.optJSONArray("details")
      if (details != null) {
        for (k in 0 until details.length()) {
          val d = details.getJSONObject(k)
          val tid = d.optJSONObject("team")?.optString("id") ?: ""
          if (d.optBoolean("redCard")) if (tid == hid) hr++ else if (tid == aid) ar++
          if (d.optBoolean("scoringPlay")) {
            val who = d.optJSONArray("athletesInvolved")?.optJSONObject(0)?.optString("displayName") ?: ""
            val min = d.optJSONObject("clock")?.optString("displayValue") ?: ""
            val tag = when {
              d.optBoolean("ownGoal") -> " (OG)"
              d.optBoolean("penaltyKick") -> " (pen)"
              else -> ""
            }
            scorer = "$who $min$tag".trim()
          }
        }
      }
      out += Snap(
        id = ev.optString("id"),
        sport = lc.sport,
        league = lc.league,
        state = type.optString("state", "pre"),
        status = type.optString("name"),
        short = type.optString("shortDetail"),
        period = st.optInt("period"),
        home = team(home).optString("shortDisplayName", team(home).optString("displayName", team(home).optString("shortName"))),
        away = team(away).optString("shortDisplayName", team(away).optString("displayName", team(away).optString("shortName"))),
        homeAbbr = team(home).optString("abbreviation", "").ifEmpty { team(home).optString("shortName", "") },
        awayAbbr = team(away).optString("abbreviation", "").ifEmpty { team(away).optString("shortName", "") },
        hs = if (multi) 0 else score(home),
        aws = if (multi) 0 else score(away),
        hr = hr,
        ar = ar,
        date = parseDate(if (multi) ev.optString("date") else comp.optString("date", ev.optString("date"))),
        title = if (multi) ev.optString("name") else "",
        lastScorer = scorer,
        ids = setOf(hid, aid),
        homeNames = names(team(home), lc.sport),
        awayNames = names(team(away), lc.sport),
      )
    }
    return out
  }

  // Every form a broadcaster might put in a video title; soccer nicknames ("Red Devils") never appear there.
  private fun names(t: JSONObject, sport: String): List<String> =
    listOfNotNull(
      t.optString("displayName"), t.optString("shortDisplayName"), t.optString("name"),
      t.optString("nickname").takeIf { sport != "soccer" },
    ).filter { it.isNotBlank() }.distinct()

  private fun hlLabel(s: Snap) = if (s.title.isNotEmpty()) s.title else scoreLine(s)

  private fun relevant(cfg: Config, lc: LeagueCfg, s: Snap): Boolean {
    if (lc.all) return true
    return cfg.teams.any { it.notify && it.sport == s.sport && s.ids.contains(it.id) }
  }

  private fun followsTeam(cfg: Config, s: Snap) = cfg.teams.any { it.sport == s.sport && s.ids.contains(it.id) }

  @Synchronized
  fun poll(ctx: Context, fromService: Boolean = false): PollResult {
    val cfg = config(ctx) ?: return PollResult(emptyList(), emptyList())
    if (!cfg.enabled) return PollResult(emptyList(), emptyList())
    ensureChannels(ctx)
    val sp = prefs(ctx)
    val stateJson = try {
      JSONObject(sp.getString("state", "{}") ?: "{}")
    } catch (e: Exception) {
      JSONObject()
    }
    val live = ArrayList<Snap>()
    val upcoming = ArrayList<Snap>()
    val seen = HashSet<String>()
    val muted = Mute.all(ctx)
    var err = ""
    val finished = ArrayList<HlGame>()
    val alertKeys = cfg.leagues.map { "${it.sport}/${it.league}" }.toSet()
    // Leagues where only followed teams (no bell) need highlights are polled too, but never alert.
    val extra = cfg.hlLeagues.filter { "${it.sport}/${it.league}" !in alertKeys && Highlights.channelFor(it.sport, it.league) != null }
    for (lc in cfg.leagues + extra) {
      val alerts = "${lc.sport}/${lc.league}" in alertKeys
      val snaps = try {
        snapsFor(lc)
      } catch (e: Exception) {
        err = "${lc.league}: ${e.message}"
        Log.w(TAG, "poll ${lc.league} failed", e)
        continue
      }
      for (s in snaps) {
        val key = "${s.sport}/${s.league}/${s.id}"
        if (!seen.add("${s.sport}/${s.id}")) continue
        val bell = alerts && relevant(cfg, lc, s)
        if (s.state == "post" && (bell || followsTeam(cfg, s) || (!alerts && lc.all))) {
          finished += HlGame(s.sport, s.league, s.id, s.date, s.homeNames, s.awayNames, s.title, hlLabel(s))
        }
        if (!bell) continue
        val prev = stateJson.optJSONObject(key)
        val quiet = Mute.isMuted(muted, s)
        // Muted games still update their state, so unmuting doesn't replay what was missed.
        if (prev != null && !quiet) diffAndNotify(ctx, cfg.prefs, prev, s)
        stateJson.put(key, s.toJson())
        if (quiet) continue
        when (s.state) {
          "in" -> live += s
          "pre" -> if (s.date > 0 && s.date - System.currentTimeMillis() < 24 * 3600_000L) upcoming += s
        }
      }
    }
    val cutoff = System.currentTimeMillis() - 3 * 86400_000L
    val keys = stateJson.keys().asSequence().toList()
    for (k in keys) if (stateJson.optJSONObject(k)?.optLong("date", 0L)?.let { it in 1 until cutoff } == true) stateJson.remove(k)
    Mute.prune(ctx, cutoff)
    try {
      Highlights.process(ctx, finished, muted, throttle = fromService)
    } catch (e: Exception) {
      Log.w(TAG, "highlights failed", e)
    }
    sp.edit()
      .putString("state", stateJson.toString())
      .putLong("lastPoll", System.currentTimeMillis())
      .putString("lastError", err)
      .putInt("liveCount", live.size)
      .apply()
    return PollResult(live, upcoming.sortedBy { it.date })
  }

  private fun scoreLine(s: Snap) = when {
    s.title.isNotEmpty() -> s.title
    s.sport == "soccer" -> "${s.home} ${s.hs} – ${s.aws} ${s.away}"
    else -> "${s.away} ${s.aws} – ${s.hs} ${s.home}"
  }

  private fun diffAndNotify(ctx: Context, p: Prefs, prev: JSONObject, s: Snap) {
    val pState = prev.optString("state")
    val pStatus = prev.optString("status")
    val phs = prev.optInt("hs")
    val pas = prev.optInt("as")
    val pPeriod = prev.optInt("period")
    val events = ArrayList<Pair<String, String>>()

    if (pState == "pre" && s.state == "in" && p.kickoff) {
      events += (if (s.title.isNotEmpty()) "Underway: ${s.title}" else "Kick-off: ${s.home} vs ${s.away}") to s.short
    }
    val scored = s.hs + s.aws > phs + pas
    if (scored && s.state != "pre" && p.goals && s.sport in SCORE_ALERT_SPORTS) {
      val who = if (s.hs > phs) s.home else s.away
      val word = when (s.sport) {
        "soccer", "hockey" -> "GOAL"
        "baseball" -> "RUN"
        else -> "SCORE"
      }
      val body = listOf(s.lastScorer.takeIf { s.sport == "soccer" && it.isNotEmpty() }, s.short).filterNotNull().joinToString(" · ")
      events += "$word! $who · ${scoreLine(s)}" to body
    }
    if (s.hs + s.aws < phs + pas && s.state == "in" && p.goals) {
      events += "Score corrected · ${scoreLine(s)}" to s.short
    }
    if ((s.hr > prev.optInt("hr") || s.ar > prev.optInt("ar")) && p.redCards) {
      val who = if (s.hr > prev.optInt("hr")) s.home else s.away
      events += "Red card · $who" to "${scoreLine(s)} · ${s.short}"
    }
    if (p.halftime && s.state == "in") {
      if (s.status.contains("HALFTIME") && !pStatus.contains("HALFTIME")) {
        events += "Half-time · ${scoreLine(s)}" to ""
      } else if (s.sport == "basketball" && s.period > pPeriod && pPeriod > 0) {
        events += "End of Q$pPeriod · ${scoreLine(s)}" to s.short
      }
    }
    if (pState == "in" && s.state == "post" && p.final) {
      events += "${if (s.sport == "soccer") "Full time" else "Final"} · ${scoreLine(s)}" to s.short
    }
    if (pState == "pre" && s.state == "post" && p.final && s.title.isEmpty()) {
      events += "Final · ${scoreLine(s)}" to s.short
    }
    for ((title, body) in events) notify(ctx, s, title, body)
  }

  fun openIntent(ctx: Context, s: Snap?): PendingIntent {
    val i = if (s != null) {
      Intent(Intent.ACTION_VIEW, Uri.parse("scoreline://match/${s.sport}/${s.league}/${s.id}"))
    } else {
      ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: Intent()
    }
    i.setPackage(ctx.packageName)
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val code = s?.id?.hashCode() ?: 0
    return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun smallIcon(ctx: Context): Int {
    val id = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName)
    return if (id != 0) id else ctx.applicationInfo.icon
  }

  fun notify(ctx: Context, s: Snap?, title: String, body: String) {
    ensureChannels(ctx)
    val n = NotificationCompat.Builder(ctx, CH_EVENTS)
      .setSmallIcon(smallIcon(ctx))
      .setContentTitle(title)
      .setContentText(body.ifEmpty { null })
      .setColor(0xFFB8F34A.toInt())
      .setCategory(NotificationCompat.CATEGORY_EVENT)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(openIntent(ctx, s))
      .setGroup("scoreline_${s?.id ?: "test"}")
      .apply { if (s != null) addAction(0, "Mute this match", Mute.action(ctx, s)) }
      .build()
    try {
      NotificationManagerCompat.from(ctx).notify((s?.id ?: "test").hashCode(), n)
    } catch (e: SecurityException) {
      Log.w(TAG, "no notification permission", e)
    }
  }

  fun ongoingText(live: List<Snap>): String = live.joinToString("  ·  ") {
    when {
      it.title.isNotEmpty() -> "${it.title} ${it.short}"
      it.sport == "soccer" -> "${it.homeAbbr} ${it.hs}-${it.aws} ${it.awayAbbr} ${it.short}"
      else -> "${it.awayAbbr} ${it.aws}-${it.hs} ${it.homeAbbr} ${it.short}"
    }
  }

  fun scheduleKickoffs(ctx: Context, upcoming: List<Snap>) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    val sp = prefs(ctx)
    val old = sp.getStringSet("alarms", emptySet()) ?: emptySet()
    for (code in old) am.cancel(kickoffPi(ctx, code.toInt()))
    val now = System.currentTimeMillis()
    val codes = HashSet<String>()
    for (s in upcoming.take(20)) {
      val at = s.date - 90_000L
      if (at <= now) continue
      val code = "${s.sport}/${s.id}".hashCode()
      codes += code.toString()
      val pi = kickoffPi(ctx, code)
      try {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) {
          am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        } else {
          am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        }
      } catch (e: SecurityException) {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      }
    }
    sp.edit().putStringSet("alarms", codes).apply()
  }

  private fun kickoffPi(ctx: Context, code: Int): PendingIntent {
    val i = Intent(ctx, KickoffReceiver::class.java).setAction(KickoffReceiver.ACTION)
    return PendingIntent.getBroadcast(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun cancelKickoffs(ctx: Context) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    val sp = prefs(ctx)
    for (code in sp.getStringSet("alarms", emptySet()) ?: emptySet()) am.cancel(kickoffPi(ctx, code.toInt()))
    sp.edit().remove("alarms").apply()
  }
}
