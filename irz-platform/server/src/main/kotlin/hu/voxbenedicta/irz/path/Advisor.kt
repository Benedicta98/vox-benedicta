package hu.voxbenedicta.irz.path

import hu.voxbenedicta.irz.files.Materials
import hu.voxbenedicta.irz.learn.Learning
import hu.voxbenedicta.irz.learn.WorldData
import hu.voxbenedicta.irz.notFound
import hu.voxbenedicta.irz.people.Actor
import hu.voxbenedicta.repertoire.domain.irz.Dimension

/** Gathers what is known about one work and one learner, and asks [PathAdvisor]. */
object Advisor {
    fun of(me: Actor, workId: Long, learning: Learning, materials: Materials): Advice {
        // Read before the transaction: a long score is parsed from disk.
        val traits = materials.mainScore(me, workId)?.second?.let { Traits.of(it) }
        return learning.of(me, Learning.Table.WORK, workId) {
            val w = WorldData.of(tx, me, learnerId)
            val row = w.workRows.firstOrNull { it.piece.id == workId } ?: notFound()
            val who = WorldData.learner(tx, learnerId)
            val goals = w.goals.filter { it.status == "OPEN" }
            PathAdvisor.advise(
                AdviceInput(
                    totalBars = row.piece.totalBars, traits = traits, difficulty = row.dto.difficulty, standing = who.standing, weeklyMinutes = who.weeklyMinutes,
                    feels = w.activities.filter { it.workId == workId }.mapNotNull { it.feel },
                    teacherStage = w.teacherStage(workId, Dimension.TECHNIQUE),
                    goalPerspectives = goals.filter { it.workId == null || it.workId == workId }.mapNotNull { it.perspective }.toSet(),
                    dueInDays = goals.filter { it.workId == workId && it.targetDay != null }.minOfOrNull { (it.targetDay!! - w.today.toEpochDay()).toInt() },
                    existingLevels = w.levels.count { it.workId == workId },
                ),
            )
        }
    }
}
