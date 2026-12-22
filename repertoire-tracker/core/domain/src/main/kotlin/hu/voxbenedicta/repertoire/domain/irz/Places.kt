package hu.voxbenedicta.repertoire.domain.irz

/** A place found in a material (or a bar found from it); [exact] is false when interpolated. */
data class Place(val value: Long, val exact: Boolean)

/**
 * Keeps the *musical* place when switching between scores, recordings and levels. A material's
 * inner coordinate is a page (0-based), a millisecond or a measure (0-based).
 *
 * With no anchors, a score with as many measures as the work maps bar to bar; anything else is
 * spread evenly and marked as approximate. Every anchor the musician sets makes it better.
 *
 * @param length pages, milliseconds or measures of the material.
 */
class PlaceMap(private val workBars: Int, private val length: Long, anchors: List<Anchor>, private val stepped: Boolean = true) {
    private val sorted: List<Anchor> = anchors
        .filter { it.bar in 0 until workBars.coerceAtLeast(1) && it.value in 0..length }
        .distinctBy { it.bar }
        .sortedBy { it.bar }
        // Time only goes forward: an anchor that contradicts an earlier one is ignored.
        .fold(ArrayList<Anchor>()) { acc, a -> if (acc.isEmpty() || a.value >= acc.last().value) acc.add(a); acc }

    private val identity = sorted.isEmpty() && stepped && length == workBars.toLong()

    fun toMaterial(bar: Int): Place {
        val b = bar.coerceIn(0, (workBars - 1).coerceAtLeast(0))
        if (length <= 0) return Place(0, false)
        if (identity) return Place(b.toLong(), true)
        sorted.firstOrNull { it.bar == b }?.let { return Place(it.value.coerceAtMost(last), true) }
        val lo = sorted.lastOrNull { it.bar < b } ?: Anchor(0, 0, 0)
        val hi = sorted.firstOrNull { it.bar > b } ?: Anchor(0, workBars, length)
        if (hi.bar == lo.bar) return Place(lo.value.coerceAtMost(last), false)
        val v = lo.value + (hi.value - lo.value) * (b - lo.bar).toDouble() / (hi.bar - lo.bar)
        // A page between two anchors on the same page is certain.
        val certain = b == 0 && sorted.isEmpty() || stepped && sorted.isNotEmpty() && lo.value == hi.value
        return Place(v.toLong().coerceIn(0, last), certain)
    }

    fun toBar(value: Long): Place {
        val v = value.coerceIn(0, length)
        if (workBars <= 0 || length <= 0) return Place(0, false)
        if (identity) return Place(v.coerceAtMost(workBars - 1L), true)
        val lo = sorted.lastOrNull { it.value <= v } ?: Anchor(0, 0, 0)
        if (lo.value == v && sorted.any { it === lo }) {
            // The first bar that sits at this place.
            val first = sorted.first { it.value == v }
            return Place(first.bar.toLong(), true)
        }
        val hi = sorted.firstOrNull { it.value > v } ?: Anchor(0, workBars, length)
        if (hi.value == lo.value) return Place(lo.bar.toLong(), false)
        val b = lo.bar + (hi.bar - lo.bar) * (v - lo.value).toDouble() / (hi.value - lo.value)
        return Place(b.toLong().coerceIn(0, workBars - 1L), false)
    }

    private val last: Long get() = if (stepped) (length - 1).coerceAtLeast(0) else length

    companion object {
        fun of(material: Material, workBars: Int, anchors: List<Anchor>): PlaceMap =
            PlaceMap(workBars, material.length ?: 0, anchors.filter { it.materialId == material.id }, stepped = !material.format.timed)
    }
}
