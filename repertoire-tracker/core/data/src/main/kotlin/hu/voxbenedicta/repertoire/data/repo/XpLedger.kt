package hu.voxbenedicta.repertoire.data.repo

import hu.voxbenedicta.repertoire.data.db.AppDatabase
import hu.voxbenedicta.repertoire.data.restpause.RestPauseLedger
import hu.voxbenedicta.repertoire.domain.xp.XpRules

/** All XP that does not come from the bar map: Rest-Pause practice and the 6.0 rewards. */
object XpLedger {
    suspend fun total(db: AppDatabase, rules: XpRules): Long =
        RestPauseLedger.total(db, rules) + db.irzDao().rewardUnits() * rules.musicianship
}
