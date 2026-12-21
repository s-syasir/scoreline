package io.github.s_syasir.scoreline.tracker

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

object Mute {
  // Separate from Tracker's lock so a mute tap never waits behind a network poll.
  private val lock = Any()

  fun key(sport: String, id: String) = "$sport/$id"

  fun all(ctx: Context): JSONObject = synchronized(lock) {
    try {
      JSONObject(Tracker.prefs(ctx).getString("muted", "{}") ?: "{}")
    } catch (e: Exception) {
      JSONObject()
    }
  }

  fun isMuted(all: JSONObject, s: Snap) = all.has(key(s.sport, s.id))

  fun label(s: Snap) = when {
    s.title.isNotEmpty() -> s.title
    s.sport == "soccer" -> "${s.home} vs ${s.away}"
    else -> "${s.away} at ${s.home}"
  }

  fun mute(ctx: Context, sport: String, league: String, id: String, label: String, date: Long) = edit(ctx) {
    it.put(key(sport, id), JSONObject().put("sport", sport).put("league", league).put("id", id).put("label", label).put("date", date))
  }

  fun unmute(ctx: Context, key: String) = edit(ctx) { it.remove(key) }

  fun prune(ctx: Context, before: Long) = edit(ctx) { m ->
    for (k in m.keys().asSequence().toList()) {
      val d = m.optJSONObject(k)?.optLong("date", 0L) ?: 0L
      if (d in 1 until before) m.remove(k)
    }
  }

  private fun edit(ctx: Context, f: (JSONObject) -> Unit) = synchronized(lock) {
    val sp = Tracker.prefs(ctx)
    val m = try {
      JSONObject(sp.getString("muted", "{}") ?: "{}")
    } catch (e: Exception) {
      JSONObject()
    }
    f(m)
    sp.edit().putString("muted", m.toString()).commit()
  }

  fun action(ctx: Context, s: Snap): PendingIntent = action(ctx, s.sport, s.league, s.id, label(s), s.date, s.id.hashCode())

  fun action(ctx: Context, sport: String, league: String, id: String, label: String, date: Long, nid: Int): PendingIntent {
    val i = Intent(ctx, MuteReceiver::class.java)
      .setAction(MuteReceiver.ACTION)
      .putExtra("sport", sport)
      .putExtra("league", league)
      .putExtra("id", id)
      .putExtra("label", label)
      .putExtra("date", date)
      .putExtra("nid", nid)
    return PendingIntent.getBroadcast(ctx, key(sport, id).hashCode() xor nid, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }
}

class MuteReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    if (intent.action != ACTION) return
    val sport = intent.getStringExtra("sport") ?: return
    val id = intent.getStringExtra("id") ?: return
    Mute.mute(ctx, sport, intent.getStringExtra("league") ?: "", id, intent.getStringExtra("label") ?: "", intent.getLongExtra("date", 0L))
    NotificationManagerCompat.from(ctx).cancel(intent.getIntExtra("nid", id.hashCode()))
    // Restarting the running service re-polls at once, so the pinned score drops the muted game.
    if (LiveService.running) LiveService.start(ctx)
  }

  companion object {
    const val ACTION = "io.github.s_syasir.scoreline.MUTE"
  }
}
