package hu.voxbenedicta.repertoire

import android.app.Application
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

class RepertoireApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        // A fault that happens only on one phone can still be found: see CrashLog.
        hu.voxbenedicta.repertoire.util.CrashLog.install(this, BuildConfig.VERSION_NAME)
        container = AppContainer(this)
        container.appScope.launch { container.sessions.restore() }
        // Rest-Pause: the open cycle comes back paused; signals sound and vibrate even with the screen off.
        container.appScope.launch { runCatching { container.restPause.restore() } }
        container.appScope.launch {
            container.restPause.signals.collect { signal ->
                val prefs = container.settings.current
                hu.voxbenedicta.repertoire.restpause.RestPauseSignals.play(
                    this@RepertoireApp, signal, prefs.restPause.sound, prefs.restPause.vibration, prefs.soundVolume.coerceAtLeast(0.6f),
                )
            }
        }
        container.appScope.launch {
            container.restPause.live
                .map { it?.sitting?.sessionId }
                .distinctUntilChanged()
                .collect { if (it != null) hu.voxbenedicta.repertoire.restpause.RestPauseService.sync(this@RepertoireApp, container.restPause.live.value) }
        }
        container.appScope.launch { runCatching { hu.voxbenedicta.repertoire.notify.Invitations.reschedule(this@RepertoireApp, container) } }
        ProcessLifecycleOwner.get().lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onStop(owner: LifecycleOwner) {
                // Automatic local snapshot whenever the app goes to the background (max. every 12 h).
                container.appScope.launch { runCatching { container.backups.autoBackupIfDue() } }
            }
        })
    }
}
