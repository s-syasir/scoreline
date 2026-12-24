package io.github.s_syasir.scoreline.tracker

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import org.json.JSONObject
import expo.modules.kotlin.modules.ModuleDefinition

class LiveTrackerModule : Module() {
  private val ctx: Context
    get() = appContext.reactContext ?: throw IllegalStateException("no context")

  override fun definition() = ModuleDefinition {
    Name("LiveTracker")

    AsyncFunction("setConfig") { json: String ->
      val c = ctx
      Tracker.prefs(c).edit().putString("config", json).apply()
      val cfg = Config.parse(json)
      Briefing.schedule(c)
      if (cfg == null || !cfg.enabled || (cfg.leagues.isEmpty() && cfg.hlLeagues.isEmpty())) {
        PollWorker.cancel(c)
        Tracker.cancelKickoffs(c)
        LiveService.stop(c)
      } else {
        Tracker.ensureChannels(c)
        PollWorker.schedule(c)
        PollWorker.runNow(c)
      }
    }

    AsyncFunction("syncNow") {
      val c = ctx
      val cfg = Tracker.config(c)
      if (cfg != null && cfg.enabled && (cfg.leagues.isNotEmpty() || cfg.hlLeagues.isNotEmpty())) {
        Thread {
          try {
            val r = Tracker.poll(c)
            Tracker.scheduleKickoffs(c, r.upcoming)
            val soon = r.upcoming.firstOrNull()?.let { it.date - System.currentTimeMillis() < 10 * 60_000L } ?: false
            if ((r.live.isNotEmpty() || soon) && !LiveService.running) LiveService.start(c)
          } catch (_: Exception) {
          }
        }.start()
      }
    }

    AsyncFunction("getStatus") {
      val c = ctx
      val pm = c.getSystemService(Context.POWER_SERVICE) as PowerManager
      val am = c.getSystemService(AlarmManager::class.java)
      val sp = Tracker.prefs(c)
      mapOf(
        "batteryUnrestricted" to pm.isIgnoringBatteryOptimizations(c.packageName),
        "exactAlarms" to (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()),
        "notificationsEnabled" to NotificationManagerCompat.from(c).areNotificationsEnabled(),
        "serviceRunning" to LiveService.running,
        "lastPoll" to sp.getLong("lastPoll", 0L).toDouble(),
        "lastError" to (sp.getString("lastError", "") ?: ""),
        "liveCount" to sp.getInt("liveCount", 0),
        "nextBriefing" to sp.getLong("nextBriefing", 0L).toDouble(),
      )
    }

    Function("openBatterySettings") {
      val c = ctx
      val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${c.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        c.startActivity(i)
      } catch (e: Exception) {
        c.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    Function("openExactAlarmSettings") {
      val c = ctx
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        c.startActivity(
          Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${c.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
      }
    }

    AsyncFunction("getMuted") {
      Mute.prune(ctx)
      val m = Mute.all(ctx)
      m.keys().asSequence().toList().mapNotNull { k ->
        val o = m.optJSONObject(k) ?: return@mapNotNull null
        mapOf(
          "key" to k,
          "sport" to o.optString("sport"),
          "league" to o.optString("league"),
          "id" to o.optString("id"),
          "label" to o.optString("label"),
          "date" to o.optLong("date", 0L).toDouble(),
        )
      }.sortedBy { it["date"] as Double }
    }

    AsyncFunction("unmute") { key: String ->
      Mute.unmute(ctx, key)
      if (LiveService.running) LiveService.start(ctx)
    }

    AsyncFunction("mute") { sport: String, league: String, id: String, label: String, date: Double ->
      Mute.mute(ctx, sport, league, id, label, date.toLong())
      NotificationManagerCompat.from(ctx).cancel(id.hashCode())
      if (LiveService.running) LiveService.start(ctx)
    }

    Function("highlightLeagues") {
      Highlights.CHANNELS.keys.toList()
    }

    AsyncFunction("getHighlights") { key: String ->
      Highlights.get(ctx, key)?.toString() ?: ""
    }

    AsyncFunction("findHighlights") { json: String, promise: Promise ->
      val c = ctx
      Thread {
        try {
          promise.resolve(Highlights.find(c, HlGame.from(JSONObject(json))).toString())
        } catch (e: Exception) {
          promise.reject("ERR_HIGHLIGHTS", e.message ?: "search failed", e)
        }
      }.start()
    }

    AsyncFunction("testBriefing") {
      val c = ctx
      Thread {
        try {
          Briefing.run(c)
        } catch (e: Exception) {
          android.util.Log.w(Tracker.TAG, "briefing preview failed", e)
        }
      }.start()
    }

    AsyncFunction("testNotification") {
      val c = ctx
      Thread {
        // Attaching a real followed game lets the test show a working Mute button.
        val s = try {
          Tracker.poll(c).let { it.live.firstOrNull() ?: it.upcoming.firstOrNull() }
        } catch (e: Exception) {
          null
        }
        if (s != null) {
          Tracker.notify(c, s, "Test alert · ${Mute.label(s)}", "Alerts for this match look like this. Tap Mute to silence it.")
        } else {
          Tracker.notify(c, null, "GOAL! Scoreline · Test FC 1–0 Example United", "This is what alerts look like · 67'")
        }
      }.start()
    }
  }
}
