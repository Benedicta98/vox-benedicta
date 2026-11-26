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

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        container.appScope.launch {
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
