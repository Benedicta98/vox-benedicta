package hu.voxbenedicta.repertoire

import android.app.Application
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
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
        container.appScope.launch { runCatching { hu.voxbenedicta.repertoire.notify.Invitations.reschedule(this@RepertoireApp, container) } }
        ProcessLifecycleOwner.get().lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onStop(owner: LifecycleOwner) {
                // Automatic local snapshot whenever the app goes to the background (max. every 12 h).
                container.appScope.launch { runCatching { container.backups.autoBackupIfDue() } }
            }
        })
    }
}
