package io.github.s_syasir.scoreline.tracker

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import android.app.PendingIntent
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.Normalizer
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import kotlin.math.abs

data class HlGame(
  val sport: String,
  val league: String,
  val id: String,
  val date: Long,
  val home: List<String>,
  val away: List<String>,
  val title: String,
  val label: String,
) {
  fun key() = "$sport/$id"

  fun toJson(): JSONObject = JSONObject()
    .put("sport", sport).put("league", league).put("id", id).put("date", date)
    .put("home", JSONArray(home)).put("away", JSONArray(away)).put("title", title).put("label", label)

  companion object {
    fun from(o: JSONObject): HlGame {
      fun list(a: JSONArray?) = if (a == null) emptyList() else (0 until a.length()).map { a.optString(it) }.filter { it.isNotBlank() }
      return HlGame(
        o.optString("sport"), o.optString("league"), o.optString("id"), o.optLong("date"),
        list(o.optJSONArray("home")), list(o.optJSONArray("away")), o.optString("title"), o.optString("label"),
      )
    }
  }
}

data class Video(val id: String, val title: String, val published: Long, val tol: Long, val duration: String) {
  fun toJson(kind: String, channel: String): JSONObject = JSONObject()
    .put("id", id).put("title", title).put("published", published).put("duration", duration).put("kind", kind).put("channel", channel)
}

object Highlights {
  private const val TAG = "ScorelineHighlights"
  private const val PREFS = "scoreline_highlights"
  private const val HOUR = 3600_000L
  private const val WINDOW = 12 * HOUR
  private val lock = Any()

  data class Channel(val id: String, val name: String)

  // US broadcasters' official channels; each posts a full-game highlights video with both teams in the title.
  val CHANNELS = mapOf(
    "soccer/eng.1" to Channel("UCqZQlzSHbVJrwrn5XvzrzcA", "NBC Sports"),
    "soccer/uefa.champions" to Channel("UCET00YnetHT7tOpu12v8jxg", "CBS Sports Golazo"),
    "soccer/usa.1" to Channel("UCSZbXT5TLLW_i-5W8FZpFsg", "MLS"),
    "soccer/fifa.world" to Channel("UCooTLkxcpnTNx6vfOovfBFA", "FOX Soccer"),
    "basketball/nba" to Channel("UCWJ2lWNubArHWmf3FIHbfcQ", "NBA"),
    "basketball/wnba" to Channel("UCO9a_ryN_l7DIDS-VIt-zmw", "WNBA"),
    "football/nfl" to Channel("UCDVYQ4Zhbm3S2dlz7P1GBDg", "NFL"),
    "hockey/nhl" to Channel("UCqFMzb-4AUf6WAIbl132QKA", "NHL"),
    "baseball/mlb" to Channel("UCoLrcjPV5PbUrUyXq5mjc_A", "MLB"),
    "mma/ufc" to Channel("UCvgfXK4nTYKudb0rFR6noLA", "UFC"),
  )

  fun channelFor(sport: String, league: String) = CHANNELS["$sport/$league"]

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun load(ctx: Context): JSONObject = try {
    JSONObject(prefs(ctx).getString("games", "{}") ?: "{}")
  } catch (e: Exception) {
    JSONObject()
  }

  private fun save(ctx: Context, games: JSONObject) {
    prefs(ctx).edit().putString("games", games.toString()).apply()
  }

  fun get(ctx: Context, key: String): JSONObject? = synchronized(lock) { load(ctx).optJSONObject(key) }

  // ---- network ----

  private fun fetch(url: String): String {
    val c = URL(url).openConnection() as HttpURLConnection
    c.connectTimeout = 10_000
    c.readTimeout = 20_000
    c.setRequestProperty("Accept-Language", "en-US")
    try {
      if (c.responseCode != 200) throw RuntimeException("HTTP ${c.responseCode}")
      return c.inputStream.bufferedReader().use { it.readText() }
    } finally {
      c.disconnect()
    }
  }

  private val atom = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }

  private fun xml(s: String) = s.replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'")
    .replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")

  // The public uploads feed: cheap, exact timestamps, but only the latest 15 videos.
  fun feed(ch: Channel): List<Video> {
    val body = fetch("https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}")
    return Regex("<entry>(.*?)</entry>", RegexOption.DOT_MATCHES_ALL).findAll(body).mapNotNull { m ->
      val e = m.groupValues[1]
      val id = Regex("<yt:videoId>([^<]+)").find(e)?.groupValues?.get(1) ?: return@mapNotNull null
      val title = Regex("<title>([^<]*)").find(e)?.groupValues?.get(1)?.let(::xml) ?: return@mapNotNull null
      val pub = Regex("<published>([^<]+)").find(e)?.groupValues?.get(1)?.take(19)
      val t = try {
        atom.parse(pub ?: "")?.time ?: 0L
      } catch (_: Exception) {
        0L
      }
      Video(id, title, t, 0L, "")
    }.toList()
  }

  // The channel's own search page reaches older uploads. Plain clients get the mobile site, which embeds the data as an escaped JS string.
  fun search(ch: Channel, query: String): List<Video> {
    val html = fetch("https://www.youtube.com/channel/${ch.id}/search?query=${URLEncoder.encode(query, "UTF-8")}")
    val raw = Regex("var ytInitialData = (\\{.*?\\});</script>", RegexOption.DOT_MATCHES_ALL).find(html)?.groupValues?.get(1)
      ?: Regex("var ytInitialData = '(.*?)';</script>", RegexOption.DOT_MATCHES_ALL).find(html)?.groupValues?.get(1)?.let(::unescapeJs)
      ?: return emptyList()
    val out = ArrayList<Video>()
    val now = System.currentTimeMillis()
    fun text(o: JSONObject?): String {
      if (o == null) return ""
      o.optString("simpleText").takeIf { it.isNotEmpty() }?.let { return it }
      val runs = o.optJSONArray("runs") ?: return ""
      return (0 until runs.length()).joinToString("") { runs.optJSONObject(it)?.optString("text") ?: "" }
    }
    fun walk(x: Any?) {
      when (x) {
        is JSONObject -> {
          for (k in x.keys()) {
            val v = x.opt(k)
            if ((k == "videoRenderer" || k == "compactVideoRenderer" || k == "videoWithContextRenderer") && v is JSONObject) {
              val id = v.optString("videoId")
              val title = text(v.optJSONObject("title")).ifEmpty { text(v.optJSONObject("headline")) }
              val (pub, tol) = relative(text(v.optJSONObject("publishedTimeText")), now)
              if (id.isNotEmpty() && title.isNotEmpty() && pub > 0) out += Video(id, title, pub, tol, text(v.optJSONObject("lengthText")))
            } else {
              walk(v)
            }
          }
        }
        is JSONArray -> for (i in 0 until x.length()) walk(x.opt(i))
      }
    }
    walk(JSONObject(raw))
    return out.distinctBy { it.id }
  }

  private fun unescapeJs(s: String): String {
    val sb = StringBuilder(s.length)
    var i = 0
    while (i < s.length) {
      val c = s[i]
      if (c == '\\' && i + 1 < s.length) {
        when (val n = s[i + 1]) {
          'x' -> if (i + 3 < s.length) {
            sb.append(s.substring(i + 2, i + 4).toInt(16).toChar())
            i += 4
            continue
          }
          'u' -> if (i + 5 < s.length) {
            sb.append(s.substring(i + 2, i + 6).toInt(16).toChar())
            i += 6
            continue
          }
          'n' -> sb.append('\n')
          't' -> sb.append('\t')
          else -> sb.append(n)
        }
        i += 2
        continue
      }
      sb.append(c)
      i++
    }
    return sb.toString()
  }

  private val UNITS = listOf(
    "seconds?|secs?" to 1_000L, "minutes?|mins?" to 60_000L, "hours?|hrs?" to HOUR, "days?" to 24 * HOUR,
    "weeks?|wks?" to 7 * 24 * HOUR, "months?|mo" to 30 * 24 * HOUR, "years?|yrs?" to 365 * 24 * HOUR,
    "s" to 1_000L, "m" to 60_000L, "h" to HOUR, "d" to 24 * HOUR, "w" to 7 * 24 * HOUR, "y" to 365 * 24 * HOUR,
  )

  // "3 hours ago" / "3h ago" become a midpoint plus a tolerance as wide as the unit.
  private fun relative(s: String, now: Long): Pair<Long, Long> {
    val m = Regex("(\\d+)\\s*([a-z]+)\\s+ago", RegexOption.IGNORE_CASE).find(s) ?: return 0L to 0L
    val n = m.groupValues[1].toLong()
    val u = m.groupValues[2].lowercase()
    val unit = UNITS.firstOrNull { Regex("^(${it.first})$").matches(u) }?.second ?: return 0L to 0L
    return (now - n * unit - unit / 2) to maxOf(unit / 2 + 10 * 60_000L, 30 * 60_000L)
  }

  // ---- matching ----

  private val DROP = setOf("fc", "sc", "cf", "afc", "cd", "the")

  private fun norm(s: String): String {
    val base = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase(Locale.US)
    val words = base.replace(Regex("[^a-z0-9]+"), " ").trim().split(' ').filter { it.isNotEmpty() && it !in DROP }
    return " ${words.joinToString(" ")} "
  }

  private fun has(title: String, names: List<String>) = names.any { n ->
    val k = norm(n)
    k.length > 4 && title.contains(k)
  }

  private val EXCLUDE = Regex(
    "\\b(preview|previews|reaction|reacts|takeaways|press conference|presser|classic|every goal|season highlights|top \\d+|mic.?d up|podcast|best of|analysis|predictions?)\\b",
  )
  private val CLIP_EXCLUDE = Regex("\\b(reflects|says|interview|lineups?|half.?time|full.?time|post.?match|pre.?match|build.?up|fall to|after)\\b")

  private val MONTHS = listOf("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")
  private val et = TimeZone.getTimeZone("America/New_York")

  private fun dayIndex(y: Int, m: Int, d: Int): Long {
    val c = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
    c.clear()
    c.set(y, m, d)
    return c.timeInMillis / (24 * HOUR)
  }

  // Titles carry US dates like "December 19, 2026", "Dec 18, 2026", "12/20/2026" or "(September 18)".
  private fun titleDayDiff(title: String, gameDate: Long): Long? {
    val g = Calendar.getInstance(et).apply { timeInMillis = gameDate }
    val gy = g.get(Calendar.YEAR)
    val gDay = dayIndex(gy, g.get(Calendar.MONTH), g.get(Calendar.DAY_OF_MONTH))
    fun best(m: Int, d: Int, y: Int?): Long? {
      if (m !in 0..11 || d !in 1..31) return null
      val years = if (y != null) listOf(y) else listOf(gy - 1, gy, gy + 1)
      return years.minOf { abs(dayIndex(it, m, d) - gDay) }
    }
    val t = title.lowercase(Locale.US)
    Regex("\\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?").find(t)?.let {
      return best(MONTHS.indexOf(it.groupValues[1]), it.groupValues[2].toInt(), it.groupValues[3].toIntOrNull())
    }
    Regex("\\b(\\d{1,2})/(\\d{1,2})/(\\d{2}|\\d{4})\\b").find(t)?.let {
      val y = it.groupValues[3].toInt().let { v -> if (v < 100) 2000 + v else v }
      return best(it.groupValues[1].toInt() - 1, it.groupValues[2].toInt(), y)
    }
    return null
  }

  private fun within(v: Video, from: Long, to: Long) = v.published + v.tol >= from && v.published - v.tol <= to

  private fun clipWindow(sport: String) = when (sport) {
    "soccer" -> (2.5 * HOUR).toLong()
    else -> 0L
  }

  data class Found(val full: List<Video>, val clips: List<Video>)

  fun match(g: HlGame, vids: List<Video>): Found {
    val full = ArrayList<Video>()
    val clips = ArrayList<Video>()
    val fighters = if (g.sport == "mma") fightKeys(g.title) else emptyList()
    for (v in vids) {
      val t = norm(v.title)
      if (EXCLUDE.containsMatchIn(t)) continue
      if (!within(v, g.date - 2 * HOUR, g.date + 7 * 24 * HOUR)) continue
      val isHl = t.contains(" highlight")
      if (g.sport == "mma") {
        val hit = fighters.isNotEmpty() && (fighters.any { it.startsWith(" ufc ") && t.contains(it) } || fighters.count { !it.startsWith(" ufc ") && t.contains(it) } >= 2)
        if (hit && (isHl || Regex("\\b(knockout|finish|submission)").containsMatchIn(t)) && within(v, g.date - 2 * HOUR, g.date + 4 * 24 * HOUR)) full += v
        continue
      }
      if (!has(t, g.home) || !has(t, g.away)) continue
      val dd = titleDayDiff(v.title, g.date)
      if (isHl) {
        if (dd != null && dd > 1) continue
        if (dd == null && !within(v, g.date - HOUR, g.date + 4 * 24 * HOUR)) continue
        full += v
      } else {
        val w = clipWindow(g.sport)
        if (w > 0 && v.tol <= 2 * HOUR && !CLIP_EXCLUDE.containsMatchIn(t) && within(v, g.date, g.date + w)) clips += v
      }
    }
    return Found(full, clips)
  }

  // "UFC 335: Oliveira vs. Lopes" → event number plus the main event's surnames.
  private fun fightKeys(title: String): List<String> {
    val out = ArrayList<String>()
    Regex("ufc\\s+(\\d+)", RegexOption.IGNORE_CASE).find(title)?.let { out += " ufc ${it.groupValues[1]} " }
    val main = title.substringAfter(":", "")
    if (main.isNotBlank()) {
      main.split(Regex("\\s+vs\\.?\\s+", RegexOption.IGNORE_CASE)).map { norm(it).trim().split(' ').lastOrNull() ?: "" }
        .filter { it.length > 2 }.forEach { out += " $it " }
    }
    return out
  }

  private fun ordered(arr: JSONArray): JSONArray {
    val items = (0 until arr.length()).map { arr.getJSONObject(it) }
    val sorted = items.sortedWith(
      compareBy<JSONObject>({ if (it.optString("kind") == "full") 0 else 1 })
        .thenBy { if (it.optString("title").contains("extended", true)) 1 else 0 }
        .thenBy { it.optLong("published") },
    )
    return JSONArray(sorted)
  }

  private fun merge(entry: JSONObject, f: Found, channel: String): Boolean {
    val vids = entry.optJSONArray("videos") ?: JSONArray()
    val byId = (0 until vids.length()).map { vids.getJSONObject(it) }.associateBy { it.optString("id") }.toMutableMap()
    fun add(v: Video, kind: String) {
      val old = byId[v.id]
      if (old == null) v.toJson(kind, channel).also { vids.put(it); byId[v.id] = it }
      // RSS copies have no length, the search copy does
      else if (old.optString("duration").isEmpty() && v.duration.isNotEmpty()) old.put("duration", v.duration)
    }
    f.full.forEach { add(it, "full") }
    f.clips.forEach { add(it, "clip") }
    entry.put("videos", ordered(vids))
    return f.full.isNotEmpty() || (0 until vids.length()).any { vids.getJSONObject(it).optString("kind") == "full" }
  }

  private fun query(g: HlGame) = if (g.sport == "mma") {
    g.title.substringBefore(":").ifBlank { g.title }
  } else {
    "${g.home.firstOrNull() ?: ""} ${g.away.firstOrNull() ?: ""} highlights"
  }

  // Games first seen hours after the final whistle shouldn't wait another 40 min to search.
  private fun typicalLength(sport: String) = when (sport) {
    "soccer" -> 2 * HOUR
    "football" -> 3 * HOUR + HOUR / 2
    "baseball" -> 3 * HOUR
    "mma" -> 5 * HOUR
    else -> 2 * HOUR + HOUR / 2
  }

  private fun isoUtc(t: Long) = SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", Locale.US)
    .apply { timeZone = TimeZone.getTimeZone("UTC") }.format(t)

  // ---- entry points ----

  // Background: called after each tracker poll with followed games that have finished.
  fun process(ctx: Context, finished: List<HlGame>, muted: JSONObject, throttle: Boolean) {
    val now = System.currentTimeMillis()
    val sp = prefs(ctx)
    if (throttle && now - sp.getLong("lastRun", 0L) < 10 * 60_000L) return
    synchronized(lock) {
      val games = load(ctx)
      for (g in finished) {
        if (channelFor(g.sport, g.league) == null || games.has(g.key())) continue
        if (now - g.date > 18 * HOUR) continue
        games.put(g.key(), JSONObject().put("game", g.toJson()).put("status", "pending").put("ended", now).put("videos", JSONArray()))
      }
      val feeds = HashMap<String, List<Video>?>()
      for (k in games.keys().asSequence().toList()) {
        val e = games.optJSONObject(k) ?: continue
        if (e.optString("status") != "pending") continue
        val g = HlGame.from(e.optJSONObject("game") ?: continue)
        val ch = channelFor(g.sport, g.league) ?: continue
        val age = now - minOf(e.optLong("ended", now), g.date + typicalLength(g.sport))
        if (age > WINDOW) {
          e.put("status", "none")
          continue
        }
        val vids = feeds.getOrPut(ch.id) {
          try {
            feed(ch)
          } catch (ex: Exception) {
            Log.w(TAG, "feed ${ch.name} failed", ex)
            null
          }
        } ?: emptyList()
        var found = merge(e, match(g, vids), ch.name)
        val searches = e.optInt("searches")
        if (!found && age >= 40 * 60_000L && searches < 4 && now - e.optLong("lastSearch", 0L) >= 2 * HOUR) {
          try {
            found = merge(e, match(g, search(ch, query(g))), ch.name)
          } catch (ex: Exception) {
            Log.w(TAG, "search ${ch.name} failed", ex)
          }
          e.put("searches", searches + 1).put("lastSearch", now)
        }
        e.put("checked", now)
        if (found) {
          e.put("status", "found")
          if (!muted.has(g.key())) notify(ctx, g, e)
        }
      }
      for (k in games.keys().asSequence().toList()) {
        val d = games.optJSONObject(k)?.optJSONObject("game")?.optLong("date", 0L) ?: 0L
        if (d in 1 until now - 10 * 24 * HOUR) games.remove(k)
      }
      save(ctx, games)
      sp.edit().putLong("lastRun", now).apply()
    }
  }

  // In-app button: always runs both the feed and a search, whatever the background state.
  fun find(ctx: Context, g: HlGame): JSONObject {
    val ch = channelFor(g.sport, g.league) ?: return JSONObject().put("status", "unsupported")
    val vids = ArrayList<Video>()
    var err: String? = null
    try {
      vids += search(ch, query(g))
    } catch (ex: Exception) {
      err = ex.message
    }
    try {
      vids += feed(ch)
    } catch (ex: Exception) {
      if (err != null) err = "$err; ${ex.message}"
    }
    val f = match(g, vids.distinctBy { it.id })
    val now = System.currentTimeMillis()
    return synchronized(lock) {
      val games = load(ctx)
      val e = games.optJSONObject(g.key()) ?: JSONObject().put("game", g.toJson()).put("ended", now).put("videos", JSONArray())
      val found = merge(e, f, ch.name)
      val recent = now - g.date < 18 * HOUR
      e.put("status", if (found) "found" else if (recent) "pending" else "none").put("checked", now)
      if (found) e.put("notified", true)
      games.put(g.key(), e)
      save(ctx, games)
      JSONObject(e.toString()).apply { if (err != null && vids.isEmpty()) put("error", err) }
    }
  }

  private fun notify(ctx: Context, g: HlGame, e: JSONObject) {
    if (e.optBoolean("notified")) return
    e.put("notified", true)
    val first = e.optJSONArray("videos")?.optJSONObject(0)?.optString("title") ?: ""
    val nid = "hl/${g.key()}".hashCode()
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("scoreline://match/${g.sport}/${g.league}/${g.id}?tab=highlights&d=${isoUtc(g.date)}"))
      .setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val pi = PendingIntent.getActivity(ctx, nid, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    Tracker.ensureChannels(ctx)
    val n = NotificationCompat.Builder(ctx, Tracker.CH_HIGHLIGHTS)
      .setSilent(Tracker.isQuiet(ctx))
      .setSmallIcon(Tracker.smallIcon(ctx))
      .setContentTitle("Highlights · ${g.label}")
      .setContentText(first.ifEmpty { null })
      .setColor(0xFFB8F34A.toInt())
      .setCategory(NotificationCompat.CATEGORY_EVENT)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(pi)
      .addAction(0, "Mute this match", Mute.action(ctx, g.sport, g.league, g.id, g.label, g.date, nid))
      .build()
    try {
      NotificationManagerCompat.from(ctx).notify(nid, n)
    } catch (ex: SecurityException) {
      Log.w(TAG, "no notification permission", ex)
    }
  }
}
