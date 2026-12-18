package io.github.s_syasir.scoreline.tracker

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.text.format.DateFormat
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.Calendar
import java.util.Date

object Briefing {
  private const val CH = "briefing"
  private const val NOTIF_ID = 0x5C0EE
  private const val CODE = 0x5C0E1

  fun schedule(ctx: Context) {
    val am = ctx.getSystemService(AlarmManager::class.java) ?: return
    val pi = pending(ctx)
    am.cancel(pi)
    val cfg = Tracker.config(ctx) ?: return
    val at = nextFire(cfg.briefSlots, System.currentTimeMillis()) ?: return
    try {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()) {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      }
    } catch (e: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }
    Tracker.prefs(ctx).edit().putLong("nextBriefing", at).apply()
  }

  fun nextFire(slots: List<BriefSlot>, now: Long): Long? {
    var best: Long? = null
    for (slot in slots) {
      for (d in 0..7) {
        val c = Calendar.getInstance().apply {
          timeInMillis = now
          add(Calendar.DAY_OF_MONTH, d)
          set(Calendar.HOUR_OF_DAY, slot.h)
          set(Calendar.MINUTE, slot.m)
          set(Calendar.SECOND, 0)
          set(Calendar.MILLISECOND, 0)
        }
        // Calendar counts Sunday as 1; the JS side sends getDay() numbers where Sunday is 0.
        if (c.timeInMillis <= now + 30_000 || (c.get(Calendar.DAY_OF_WEEK) - 1) !in slot.days) continue
        if (best == null || c.timeInMillis < best) best = c.timeInMillis
        break
      }
    }
    return best
  }

  private fun pending(ctx: Context): PendingIntent {
    val i = Intent(ctx, BriefingReceiver::class.java).setAction(BriefingReceiver.ACTION)
    return PendingIntent.getBroadcast(ctx, CODE, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(
      NotificationChannel(CH, "Daily briefing", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "What's on today for everything you follow"
      },
    )
  }

  private fun sameDay(a: Long, b: Calendar): Boolean {
    val c = Calendar.getInstance().apply { timeInMillis = a }
    return c.get(Calendar.YEAR) == b.get(Calendar.YEAR) && c.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)
  }

  private fun matchup(s: Snap) = when {
    s.title.isNotEmpty() -> s.title
    s.sport == "soccer" -> "${s.home} vs ${s.away}"
    else -> "${s.away} @ ${s.home}"
  }

  private fun score(s: Snap) = when {
    s.title.isNotEmpty() -> s.title
    s.sport == "soccer" -> "${s.home} ${s.hs}-${s.aws} ${s.away}"
    else -> "${s.away} ${s.aws}-${s.hs} ${s.home}"
  }

  fun run(ctx: Context) {
    val cfg = Tracker.config(ctx) ?: return
    if (cfg.briefLeagues.isEmpty()) return
    val followed = cfg.teams.groupBy { it.sport }.mapValues { e -> e.value.map { it.id }.toSet() }
    val today = Calendar.getInstance()
    val seen = HashSet<String>()
    data class Row(val s: Snap, val league: String, val mine: Boolean)
    val rows = ArrayList<Row>()
    for (bl in cfg.briefLeagues) {
      val snaps = try {
        Tracker.snapsFor(LeagueCfg(bl.sport, bl.league, bl.name, false))
      } catch (e: Exception) {
        Log.w(Tracker.TAG, "briefing ${bl.league} failed", e)
        continue
      }
      for (s in snaps) {
        if (s.date == 0L || !sameDay(s.date, today) || !seen.add("${s.sport}/${s.id}")) continue
        val mine = s.ids.any { followed[s.sport]?.contains(it) == true }
        if (bl.teamsOnly && !mine) continue
        rows += Row(s, bl.name, mine)
      }
    }
    if (rows.isEmpty()) return
    val tf = DateFormat.getTimeFormat(ctx)
    val live = rows.filter { it.s.state == "in" }
    val next = rows.filter { it.s.state == "pre" }.sortedWith(compareBy({ !it.mine }, { it.s.date }))
    val done = rows.filter { it.s.state == "post" && it.mine }
    val lines = ArrayList<String>()
    for (r in live) lines += "LIVE  ${score(r.s)}  ${r.s.short}"
    for (r in next) lines += "${tf.format(Date(r.s.date))}  ${matchup(r.s)}  · ${r.league}"
    for (r in done) lines += "FT  ${score(r.s)}"
    if (lines.isEmpty()) return
    val upcoming = live.size + next.size
    val title = when {
      upcoming == 0 -> "Today's results"
      else -> "Today: $upcoming ${if (upcoming == 1) "game" else "games"} you follow"
    }
    val first = (live.firstOrNull() ?: next.firstOrNull { it.mine } ?: next.firstOrNull())?.let {
      if (it.s.state == "in") "Live now: ${score(it.s)}" else "${tf.format(Date(it.s.date))}  ${matchup(it.s)}"
    } ?: lines.first()
    val style = NotificationCompat.InboxStyle().setBigContentTitle(title)
    lines.take(7).forEach { style.addLine(it) }
    if (lines.size > 7) style.setSummaryText("+${lines.size - 7} more")
    ensureChannel(ctx)
    val open = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    } ?: Intent()
    val n = NotificationCompat.Builder(ctx, CH)
      .setSmallIcon(Tracker.smallIcon(ctx))
      .setContentTitle(title)
      .setContentText(first)
      .setStyle(style)
      .setColor(0xFFB8F34A.toInt())
      .setCategory(NotificationCompat.CATEGORY_EVENT)
      .setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(ctx, NOTIF_ID, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
      .build()
    try {
      NotificationManagerCompat.from(ctx).notify(NOTIF_ID, n)
    } catch (e: SecurityException) {
      Log.w(Tracker.TAG, "no notification permission", e)
    }
  }
}

class BriefingReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    when (intent.action) {
      ACTION -> {
        val pending = goAsync()
        Thread {
          try {
            Briefing.run(ctx)
            // A briefing wake-up is also a chance to refresh kick-off alarms when background work is being deferred.
            val cfg = Tracker.config(ctx)
            if (cfg != null && cfg.enabled && cfg.leagues.isNotEmpty()) Tracker.scheduleKickoffs(ctx, Tracker.poll(ctx).upcoming)
          } catch (e: Exception) {
            Log.w(Tracker.TAG, "briefing failed", e)
          } finally {
            Briefing.schedule(ctx)
            pending.finish()
          }
        }.start()
      }
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
        Briefing.schedule(ctx)
        val cfg = Tracker.config(ctx)
        if (cfg != null && cfg.enabled && cfg.leagues.isNotEmpty()) PollWorker.runNow(ctx)
      }
    }
  }

  companion object {
    const val ACTION = "io.github.s_syasir.scoreline.BRIEFING"
  }
}
