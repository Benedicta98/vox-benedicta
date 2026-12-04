package hu.voxbenedicta.lifequest

import android.app.Application
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.ProcessLifecycleOwner
import hu.voxbenedicta.lifequest.notify.Reminders
import kotlinx.coroutines.launch

class LifeQuestApp : Application() {
    lateinit var container: AppContainer
        private set

    /** The first-start work (default skills, reminders); tests wait for it to finish. */
    lateinit var startup: kotlinx.coroutines.Job
        private set

    override fun onCreate() {
        super.onCreate()
        // A fault that happens only on one phone can still be found: see CrashLog.
        hu.voxbenedicta.lifequest.util.CrashLog.install(this, BuildConfig.VERSION_NAME)
        container = AppContainer(this)
        startup = container.appScope.launch {
            container.repo.seedDefaultsIfEmpty(container.defaultNames)
            Reminders.reschedule(this@LifeQuestApp, container)
        }
        ProcessLifecycleOwner.get().lifecycle.addObserver(object : DefaultLifecycleObserver {
            override fun onStop(owner: LifecycleOwner) {
                container.appScope.launch { runCatching { container.backups.autoBackupIfDue() } }
            }
        })
    }
}
