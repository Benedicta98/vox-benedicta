package hu.voxbenedicta.repertoire.data

import androidx.test.ext.junit.runners.AndroidJUnit4
import hu.voxbenedicta.repertoire.data.db.toDomain
import hu.voxbenedicta.repertoire.data.db.toEntity
import hu.voxbenedicta.repertoire.domain.backup.BackupCodec
import hu.voxbenedicta.repertoire.domain.backup.BackupFile
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryAction
import hu.voxbenedicta.repertoire.domain.discovery.DiscoveryFeedback
import hu.voxbenedicta.repertoire.domain.discovery.Genre
import hu.voxbenedicta.repertoire.domain.discovery.Instrumentation
import hu.voxbenedicta.repertoire.domain.engage.Era
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

@RunWith(AndroidJUnit4::class)
@Config(sdk = [34])
class BackupV3Test {
    private val source = TestEnv("backup3-src")
    private val target = TestEnv("backup3-dst")

    @After
    fun tearDown() { source.close(); target.close() }

    @Test
    fun scoreLinksAndDiscoveryFeedbackRoundTrip() = runBlocking {
        val id = source.repertoire.savePiece(source.draft(30, "Choral No.3", "Franck").copy(sourceUrl = "https://imslp.org/wiki/3_Chorals_for_Organ_(Franck,_C%C3%A9sar)"))
        val fb = DiscoveryFeedback(0, "3 Chorals for Organ (Franck, César)", "Franck, César", Era.ROMANTIC, setOf(Genre.CHORALE_FANTASIA), Instrumentation.ORGAN, DiscoveryAction.LIKED, 42)
        source.db.discoveryDao().insert(fb.toEntity())
        val out = ByteArrayOutputStream()
        source.backups.exportJson(out)
        assertTrue(out.toString(Charsets.UTF_8.name()).contains("\"version\":${BackupFile.CURRENT_VERSION}"))

        target.backups.importJson(ByteArrayInputStream(out.toByteArray()))
        assertEquals(source.repertoire.getPiece(id)!!.sourceUrl, target.repertoire.getPiece(id)!!.sourceUrl)
        val restored = target.db.discoveryDao().getAll().map { it.toDomain()!!.copy(id = 0) }
        assertEquals(listOf(fb), restored)
    }

    @Test
    fun version2BackupsStillRestore() = runBlocking {
        val v2 = """{"format":"repertoire-tracker-backup","version":2,"exportedAt":1,"pieces":[
            {"id":3,"composer":"Bach","title":"Toccata","totalBars":4,"startEpochDay":20000,"bars":"0000","barMax":"0000","transitions":"000","transitionMax":"000"}]}"""
        val file = BackupCodec.decode(v2)
        assertTrue(file.discovery.isEmpty())
        target.backups.restore(file, restoreSettings = false)
        assertNull(target.repertoire.getPiece(3)!!.sourceUrl)
        assertEquals(0, target.db.discoveryDao().count())
    }
}
