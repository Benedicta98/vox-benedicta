package hu.voxbenedicta.repertoire.v5

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.RepertoireApp
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.ui.components.CrashReportDialog
import hu.voxbenedicta.repertoire.ui.theme.RepertoireTheme
import hu.voxbenedicta.repertoire.util.CrashLog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.File

/** A crash on one phone leaves a readable record, shown once at the next start. */
@RunWith(AndroidJUnit4::class)
@Config(sdk = [34], qualifiers = "hu-w360dp-h800dp-xxhdpi")
class CrashLogTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val app: RepertoireApp get() = ApplicationProvider.getApplicationContext()

    @Test
    fun theRecordSaysWhatHappenedAndNothingElse() {
        val error = IllegalStateException("outer", IllegalArgumentException("ending radius must be > 0"))
        val r = CrashLog.report("main", error, "5.0.1", now = 0L, device = "Android 15 (API 35) · Maker Phone")
        assertTrue(r.startsWith("Repertoire Tracker 5.0.1\nAndroid 15 (API 35) · Maker Phone\nThread: main · 1970-01-01T00:00:00Z"))
        assertTrue("the cause is kept", r.contains("Caused by: java.lang.IllegalArgumentException: ending radius must be > 0"))
        assertTrue("with the code's own lines", r.contains("CrashLogTest"))
        val deep = (1..2000).fold(RuntimeException("bottom") as Throwable) { t, i -> RuntimeException("level $i", t) }
        assertTrue("never larger than a message can carry", CrashLog.report("main", deep, "5.0.1").length <= 16_000)
    }

    @Test
    fun theNextStartShowsTheRecordOnceAndClosingForgetsIt() {
        CrashLog.clear(app)
        assertNull(CrashLog.read(app))
        File(app.filesDir, "last_crash.txt").writeText(CrashLog.report("main", RuntimeException("boom"), "5.0.1"))
        rule.setContent { RepertoireTheme(AppSettings()) { CrashReportDialog() } }
        rule.onNodeWithTag("crash_report").assertExists()
        rule.onNodeWithTag("crash_copy").performClick()
        val clip = (app.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager).primaryClip
        assertTrue(clip!!.getItemAt(0).text.contains("RuntimeException: boom"))
        rule.onNodeWithTag("crash_close").performClick()
        rule.waitForIdle()
        rule.onNodeWithTag("crash_report").assertDoesNotExist()
        assertEquals(null, CrashLog.read(app))
    }
}
