package hu.voxbenedicta.repertoire.data

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import hu.voxbenedicta.repertoire.data.backup.BackupManager
import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.irz.IrzRepository
import hu.voxbenedicta.repertoire.data.irz.MaterialStore
import hu.voxbenedicta.repertoire.data.media.CoverImageStore
import hu.voxbenedicta.repertoire.data.repo.ActivityRepository
import hu.voxbenedicta.repertoire.data.repo.PieceDraft
import hu.voxbenedicta.repertoire.data.repo.RepertoireRepository
import hu.voxbenedicta.repertoire.data.session.PracticeSessionManager
import hu.voxbenedicta.repertoire.data.settings.SettingsRepository
import hu.voxbenedicta.repertoire.data.util.FakeTimeSource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import java.io.File

class TestEnv(name: String = "settings-test") {
    val context: Context = ApplicationProvider.getApplicationContext()
    val time = FakeTimeSource()
    val db = AppDatabase.inMemory(context)
    val prefs = context.getSharedPreferences(name, Context.MODE_PRIVATE).also { it.edit().clear().commit() }
    val settings = SettingsRepository(prefs)
    val repertoire = RepertoireRepository(db, settings, time)
    val activity = ActivityRepository(db, time)
    val engage = hu.voxbenedicta.repertoire.data.repo.EngagementRepository(db, settings, time)
    val scope = CoroutineScope(SupervisorJob())
    val sessions = PracticeSessionManager(db, settings, time, scope)
    val covers = CoverImageStore(context)
    val backupDir = File(context.filesDir, "test-backups-$name").apply { deleteRecursively() }
    val restPauseRepo = hu.voxbenedicta.repertoire.data.restpause.RestPauseRepository(db, settings, time)
    val restPause = hu.voxbenedicta.repertoire.data.restpause.RestPauseEngine(db, settings, time, scope, restPauseRepo)
    val backups = BackupManager(db, repertoire, settings, covers, time, backupDir, "test", afterRestore = { restPause.reload() }, materials = MaterialStore(context))
    val materials = MaterialStore(context)
    val irz = IrzRepository(db, settings, time, engage, materials)

    fun draft(bars: Int, title: String = "Toccata", composer: String = "Bach") =
        PieceDraft(composer = composer, title = title, totalBars = bars, startEpochDay = time.today().toEpochDay())

    fun close() {
        scope.cancel()
        db.close()
    }
}
