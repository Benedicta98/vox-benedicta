package hu.voxbenedicta.repertoire.domain.model

/**
 * Immutable, compact array of small integer levels (0..9).
 *
 * Bar and transition states of a piece are stored as one digit per element, so a
 * 500-bar piece is a 500 character string in the database. This keeps loading,
 * rendering and aggregating very large repertoires cheap.
 */
class LevelArray private constructor(private val data: ByteArray) {

    val size: Int get() = data.size

    val indices: IntRange get() = 0 until size

    operator fun get(index: Int): Int = data[index].toInt()

    fun getOrZero(index: Int): Int = if (index in 0 until size) data[index].toInt() else 0

    fun encode(): String {
        val chars = CharArray(data.size) { ('0'.code + data[it]).toChar() }
        return String(chars)
    }

    /** Returns a copy with the given index → level assignments applied. */
    fun with(changes: Map<Int, Int>): LevelArray {
        if (changes.isEmpty()) return this
        val copy = data.copyOf()
        for ((index, level) in changes) {
            require(index in copy.indices) { "Index $index out of bounds for size $size" }
            copy[index] = level.coerceIn(0, 9).toByte()
        }
        return LevelArray(copy)
    }

    fun resized(newSize: Int): LevelArray {
        require(newSize >= 0) { "Size must not be negative" }
        if (newSize == size) return this
        return LevelArray(data.copyOf(newSize))
    }

    fun countAtLeast(level: Int): Int {
        var count = 0
        for (b in data) if (b >= level) count++
        return count
    }

    fun countExactly(level: Int): Int {
        var count = 0
        for (b in data) if (b.toInt() == level) count++
        return count
    }

    fun toIntArray(): IntArray = IntArray(size) { data[it].toInt() }

    override fun equals(other: Any?): Boolean = other is LevelArray && other.data.contentEquals(data)

    override fun hashCode(): Int = data.contentHashCode()

    override fun toString(): String = "LevelArray(${encode()})"

    companion object {
        val EMPTY = LevelArray(ByteArray(0))

        fun zeros(size: Int): LevelArray = LevelArray(ByteArray(size.coerceAtLeast(0)))

        fun of(vararg levels: Int): LevelArray =
            LevelArray(ByteArray(levels.size) { levels[it].coerceIn(0, 9).toByte() })

        /**
         * Decodes a digit string, tolerating corrupt input: unknown characters become 0,
         * values above [maxLevel] are clamped and the result is padded or truncated to [size].
         */
        fun decode(encoded: String?, size: Int, maxLevel: Int = 9): LevelArray {
            val target = size.coerceAtLeast(0)
            val bytes = ByteArray(target)
            if (encoded != null) {
                val n = minOf(encoded.length, target)
                for (i in 0 until n) {
                    val digit = encoded[i] - '0'
                    bytes[i] = if (digit in 0..9) digit.coerceAtMost(maxLevel).toByte() else 0
                }
            }
            return LevelArray(bytes)
        }
    }
}
