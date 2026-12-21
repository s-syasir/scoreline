package io.github.s_syasir.scoreline.tracker

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

class LiveService : Service() {
  private lateinit var thread: HandlerThread
  private lateinit var handler: Handler
  private var idleRounds = 0

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    running = true
    Tracker.ensureChannels(this)
    thread = HandlerThread("scoreline-live").apply { start() }
    handler = Handler(thread.looper)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val n = build("Watching your matches", "Checking scores…")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIF_ID, n)
    }
    handler.removeCallbacksAndMessages(null)
    handler.post(loop)
    return START_NOT_STICKY
  }

  private val loop = object : Runnable {
    override fun run() {
      val r = try {
        Tracker.poll(this@LiveService, fromService = true)
      } catch (e: Exception) {
        Log.w(Tracker.TAG, "live poll failed", e)
        PollResult(emptyList(), emptyList())
      }
      val soon = r.upcoming.firstOrNull()?.let { it.date - System.currentTimeMillis() < 10 * 60_000L } ?: false
      if (r.live.isEmpty() && !soon) {
        idleRounds++
        // A couple of empty rounds absorb ESPN flipping a game to final a bit late.
        if (idleRounds >= 2) {
          Tracker.scheduleKickoffs(this@LiveService, r.upcoming)
          stopSelf()
          return
        }
      } else {
        idleRounds = 0
      }
      val cfg = Tracker.config(this@LiveService)
      if (cfg?.prefs?.ongoing != false) {
        val title = when {
          r.live.isNotEmpty() -> "${r.live.size} live"
          else -> "Starting soon"
        }
        val text = if (r.live.isNotEmpty()) Tracker.ongoingText(r.live) else r.upcoming.firstOrNull()?.let { "${it.home} vs ${it.away}" } ?: ""
        try {
          NotificationManagerCompat.from(this@LiveService).notify(NOTIF_ID, build(title, text, r.live.singleOrNull()))
        } catch (e: SecurityException) {
          Log.w(Tracker.TAG, "ongoing notify denied", e)
        }
      }
      handler.postDelayed(this, if (r.live.isNotEmpty()) 30_000L else 60_000L)
    }
  }

  private fun build(title: String, text: String, single: Snap? = null): Notification =
    NotificationCompat.Builder(this, Tracker.CH_TRACKING)
      .setSmallIcon(Tracker.smallIcon(this))
      .setContentTitle(title)
      .setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(text.replace("  ·  ", "\n")))
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setColor(0xFFB8F34A.toInt())
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setContentIntent(Tracker.openIntent(this, single))
      .apply { if (single != null) addAction(0, "Mute", Mute.action(this@LiveService, single)) }
      .build()

  override fun onDestroy() {
    running = false
    handler.removeCallbacksAndMessages(null)
    thread.quitSafely()
    super.onDestroy()
  }

  companion object {
    const val NOTIF_ID = 0x5C0AE
    @Volatile var running = false

    fun start(ctx: Context): Boolean = try {
      val i = Intent(ctx, LiveService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i) else ctx.startService(i)
      true
    } catch (e: Exception) {
      // Android 12+ refuses background FGS starts unless we're exempt; the worker keeps polling instead.
      Log.w(Tracker.TAG, "could not start live service", e)
      false
    }

    fun stop(ctx: Context) {
      ctx.stopService(Intent(ctx, LiveService::class.java))
    }
  }
}
