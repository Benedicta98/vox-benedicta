package hu.voxbenedicta.repertoire.v5

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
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
import hu.voxbenedicta.repertoire.util.Tombstone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowActivityManager.ApplicationExitInfoBuilder
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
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
        exit(ApplicationExitInfo.REASON_CRASH, at = 5_000L)
        rule.mainClock.autoAdvance = false
        rule.setContent { RepertoireTheme(AppSettings()) { CrashReportDialog() } }
        rule.mainClock.advanceTimeBy(500)
        rule.onNodeWithTag("crash_report").assertExists()
        rule.onNodeWithTag("crash_copy").performClick()
        rule.mainClock.advanceTimeBy(100)
        val clip = (app.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager).primaryClip
        val copied = clip!!.getItemAt(0).text.toString()
        assertTrue(copied.contains("RuntimeException: boom"))
        assertTrue("with Android's own record of the same stop", copied.contains("Android's record") && copied.contains("crash (Java/Kotlin)"))
        rule.onNodeWithTag("crash_close").performClick()
        rule.mainClock.advanceTimeBy(500)
        rule.onNodeWithTag("crash_report").assertDoesNotExist()
        assertEquals(null, CrashLog.read(app))
        assertNull("neither part comes back", CrashLog.pending(app, "5.0.1"))
    }

    @Test
    fun aNativeCrashTheAppCouldNotWriteIsReadFromAndroidsRecordOnce() {
        exit(ApplicationExitInfo.REASON_USER_REQUESTED, at = 1_000L)
        exit(ApplicationExitInfo.REASON_SIGNALED, at = 2_000L, importance = ActivityManager.RunningAppProcessInfo.IMPORTANCE_CACHED)
        exit(ApplicationExitInfo.REASON_CRASH_NATIVE, at = 3_000L, trace = tombstone())
        val p = CrashLog.pending(app, "5.0.1")!!
        val text = p.text
        assertTrue(text, text.startsWith("Repertoire Tracker 5.0.1\nAndroid "))
        assertTrue(text, text.contains("crash (native)"))
        assertTrue(text, text.contains("signal 11 (SIGSEGV), code 1 (SEGV_MAPERR)"))
        assertTrue("the crashing thread, not the first one", text.contains("Thread \"RenderThread\" (tid 4321):"))
        assertTrue(text, text.contains("/system/lib64/libhwui.so (SkPath::isFinite+12)"))
        assertTrue(text, text.contains("android::uirenderer::RenderThread::threadLoop+400"))
        assertTrue(text, text.contains("OpenGLRenderer: Device claims wide gamut support"))
        assertFalse("a swipe from Recents is not a crash", text.contains("reason 10") || text.contains("closed by signal"))
        CrashLog.dismiss(app, p)
        assertNull(CrashLog.pending(app, "5.0.1"))
        exit(ApplicationExitInfo.REASON_LOW_MEMORY, at = 4_000L, importance = ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND)
        assertTrue("closed for memory while on screen", CrashLog.pending(app, "5.0.1")!!.text.contains("closed for low memory"))
    }

    @Test
    fun aTombstoneOfAnotherLayoutStillGivesItsReadableText() {
        val odd = byteArrayOf(0x7f, 0x00, 0x13) + "Abort message: 'scudo: corrupted chunk header'".toByteArray() + byteArrayOf(0x00, 0x01) + "/system/lib64/libhwui.so".toByteArray()
        val text = Tombstone.describe(odd)
        assertTrue(text, text.contains("scudo: corrupted chunk header") && text.contains("libhwui.so"))
    }

    private fun exit(reason: Int, at: Long, importance: Int = ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND, trace: ByteArray? = null) {
        val am = app.getSystemService(ActivityManager::class.java)
        val b = ApplicationExitInfoBuilder.newBuilder()
            .setProcessName(app.packageName)
            .setReason(reason)
            .setTimestamp(at)
            .setImportance(importance)
            .setPss(180_000)
            .setRss(260_000)
            .setDescription(if (reason == ApplicationExitInfo.REASON_CRASH_NATIVE) "crash_native" else "crash")
        if (trace != null) b.setTraceInputStream(ByteArrayInputStream(trace))
        shadowOf(am).addApplicationExitInfo(b.build())
    }

    /** A small protobuf writer, enough to build a tombstone as Android writes it. */
    private class Pb {
        private val out = ByteArrayOutputStream()
        private fun varint(v: Long) {
            var x = v
            while (true) {
                if (x and 0x7fL.inv() == 0L) { out.write(x.toInt()); return }
                out.write(((x and 0x7f) or 0x80).toInt()); x = x ushr 7
            }
        }
        fun num(n: Int, v: Long) = apply { varint((n shl 3).toLong()); varint(v) }
        fun str(n: Int, s: String) = bytes(n, s.toByteArray())
        fun msg(n: Int, m: Pb) = bytes(n, m.build())
        private fun bytes(n: Int, b: ByteArray) = apply { varint(((n shl 3) or 2).toLong()); varint(b.size.toLong()); out.write(b) }
        fun build(): ByteArray = out.toByteArray()
    }

    private fun tombstone(): ByteArray {
        val frame0 = Pb().num(1, 0x4a1b2c).str(4, "SkPath::isFinite").num(5, 12).str(6, "/system/lib64/libhwui.so")
        val frame1 = Pb().num(1, 0x1234).str(4, "android::uirenderer::RenderThread::threadLoop").num(5, 400).str(6, "/system/lib64/libhwui.so")
        val render = Pb().num(1, 4321).str(2, "RenderThread").msg(4, frame0).msg(4, frame1)
        val main = Pb().num(1, 4000).str(2, "main").msg(4, Pb().num(1, 1).str(6, "/apex/com.android.runtime/lib64/bionic/libc.so"))
        val signal = Pb().num(1, 11).str(2, "SIGSEGV").num(3, 1).str(4, "SEGV_MAPERR").num(9, 0)
        val log = Pb().str(1, "main").msg(2, Pb().str(1, "12-03 18:00:00.000").str(5, "OpenGLRenderer").str(6, "Device claims wide gamut support"))
        return Pb().str(2, "samsung/dm3qxxx/dm3q:15").num(5, 4000).num(6, 4321).msg(10, signal)
            .msg(16, Pb().num(1, 4000).msg(2, main)).msg(16, Pb().num(1, 4321).msg(2, render)).msg(18, log).build()
    }
}
