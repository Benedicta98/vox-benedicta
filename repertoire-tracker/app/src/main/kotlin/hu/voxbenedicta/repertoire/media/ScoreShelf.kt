package hu.voxbenedicta.repertoire.media

import android.util.LruCache
import hu.voxbenedicta.repertoire.data.irz.MaterialProbe
import hu.voxbenedicta.repertoire.data.irz.MaterialStore
import hu.voxbenedicta.repertoire.domain.irz.Material
import hu.voxbenedicta.repertoire.domain.irz.MaterialFormat
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlFile
import hu.voxbenedicta.repertoire.domain.irz.score.Score
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Score files read once and kept while they are likely to be needed again (switching levels). */
class ScoreShelf(private val store: MaterialStore) {
    private val scores = LruCache<String, Score>(6)
    private val lock = Mutex()

    /** Throws ScoreFormatException with a readable reason. */
    suspend fun score(m: Material): Score {
        val name = m.fileName ?: throw hu.voxbenedicta.repertoire.domain.irz.score.ScoreFormatException("No file")
        scores.get(name)?.let { return it }
        return lock.withLock {
            scores.get(name) ?: withContext(Dispatchers.Default) { MaterialProbe.score(store.file(name), m.format) }.also { scores.put(name, it) }
        }
    }

    /** The MusicXML text for engraving; null for MIDI, which has notes but no notation. */
    suspend fun xml(m: Material): String? {
        val name = m.fileName ?: return null
        if (m.format == MaterialFormat.MIDI) return null
        return withContext(Dispatchers.IO) { MusicXmlFile.text(store.file(name).readBytes()) }
    }
}
