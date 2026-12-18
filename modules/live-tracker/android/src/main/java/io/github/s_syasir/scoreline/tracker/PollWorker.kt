package io.github.s_syasir.scoreline.tracker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.TimeUnit

class PollWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
  override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
    Briefing.schedule(applicationContext)
    if (LiveService.running) return@withContext Result.success()
    val r = try {
      Tracker.poll(applicationContext)
    } catch (e: Exception) {
      return@withContext Result.retry()
    }
    Tracker.scheduleKickoffs(applicationContext, r.upcoming)
    val soon = r.upcoming.firstOrNull()?.let { it.date - System.currentTimeMillis() < 10 * 60_000L } ?: false
    if (r.live.isNotEmpty() || soon) LiveService.start(applicationContext)
    Result.success()
  }

  companion object {
    private const val PERIODIC = "scoreline-poll"
    private const val ONCE = "scoreline-poll-now"
    private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun schedule(ctx: Context) {
      val req = PeriodicWorkRequestBuilder<PollWorker>(15, TimeUnit.MINUTES).setConstraints(net).build()
      WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun runNow(ctx: Context) {
      val req = OneTimeWorkRequestBuilder<PollWorker>().setConstraints(net).build()
      WorkManager.getInstance(ctx).enqueueUniqueWork(ONCE, ExistingWorkPolicy.REPLACE, req)
    }

    fun cancel(ctx: Context) {
      WorkManager.getInstance(ctx).cancelUniqueWork(PERIODIC)
      WorkManager.getInstance(ctx).cancelUniqueWork(ONCE)
    }
  }
}

class KickoffReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    if (intent.action != ACTION) return
    // Exact alarms are one of the few places Android still lets an app start a foreground service from the background.
    if (!LiveService.start(ctx)) PollWorker.runNow(ctx)
  }

  companion object {
    const val ACTION = "io.github.s_syasir.scoreline.KICKOFF"
  }
}
