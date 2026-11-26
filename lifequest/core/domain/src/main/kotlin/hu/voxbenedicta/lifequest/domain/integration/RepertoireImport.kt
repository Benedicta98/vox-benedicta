package hu.voxbenedicta.lifequest.domain.integration

import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json

/**
 * Credits musical progress documented in the Repertoire Tracker app.
 *
 * Each change batch of the Repertoire Tracker becomes one activity with the stable
 * external id `rt:<batchId>`. The id is unique in LifeQuest, so importing the same
 * backup again (or a newer one containing the old batches) never counts anything twice.
 * Only *first-time* achievements count (new learned / stable / stage-ready bars and new
 * stable transitions), mirroring Repertoire Tracker's own no-double-XP rule.
 */
object RepertoireImport {
    const val PREFIX = "rt:"

    @Serializable
    private data class RtFile(val format: String = "", val pieces: List<RtPiece> = emptyList(), val events: List<RtEvent> = emptyList())

    @Serializable
    private data class RtPiece(val id: Long, val composer: String = "", val title: String = "", val movement: String = "")

    @Serializable
    private data class RtEvent(
        @kotlinx.serialization.SerialName("p") val pieceId: Long,
        @kotlinx.serialization.SerialName("b") val batchId: String,
        @kotlinx.serialization.SerialName("t") val timestamp: Long,
        @kotlinx.serialization.SerialName("d") val epochDay: Long,
        @kotlinx.serialization.SerialName("k") val target: Int,
        @kotlinx.serialization.SerialName("pm") val prevMax: Int,
        @kotlinx.serialization.SerialName("nm") val newMax: Int,
    )

    data class MusicActivity(
        val externalId: String,
        val timestamp: Long,
        val epochDay: Long,
        val pieceTitle: String,
        val newLearned: Int,
        val newStable: Int,
        val newPerformance: Int,
        val newTransitions: Int,
    ) {
        fun xp(xpPerLearnedBar: Int, xpPerConsolidation: Int): Int =
            (newLearned * xpPerLearnedBar + (newStable + newPerformance) * xpPerConsolidation + newTransitions / 2).coerceAtLeast(1)
    }

    class NotARepertoireBackup : Exception("Not a Repertoire Tracker backup")

    private val json = Json { ignoreUnknownKeys = true }

    fun parse(text: String): List<MusicActivity> {
        val file = try {
            json.decodeFromString(RtFile.serializer(), text)
        } catch (e: SerializationException) {
            throw NotARepertoireBackup()
        } catch (e: IllegalArgumentException) {
            throw NotARepertoireBackup()
        }
        if (file.format != "repertoire-tracker-backup") throw NotARepertoireBackup()
        val pieces = file.pieces.associateBy { it.id }
        return file.events.groupBy { it.batchId }.mapNotNull { (batch, events) ->
            val bars = events.filter { it.target == 0 }
            fun first(level: Int) = bars.count { it.prevMax < level && it.newMax >= level }
            val learned = first(2)
            val stable = first(3)
            val perf = first(4)
            val transitions = events.count { it.target == 1 && it.prevMax < 2 && it.newMax >= 2 }
            if (learned + stable + perf + transitions == 0) return@mapNotNull null
            val e = events.first()
            val p = pieces[e.pieceId]
            val title = listOfNotNull(p?.composer?.takeIf { it.isNotBlank() }, p?.title).joinToString(": ").ifBlank { "Repertoire" }
            MusicActivity(PREFIX + batch, events.maxOf { it.timestamp }, e.epochDay, title, learned, stable, perf, transitions)
        }.sortedBy { it.timestamp }
    }
}
