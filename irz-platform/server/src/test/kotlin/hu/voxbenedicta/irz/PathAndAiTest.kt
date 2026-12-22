package hu.voxbenedicta.irz

import hu.voxbenedicta.irz.ai.AiException
import hu.voxbenedicta.irz.ai.AiGateway
import hu.voxbenedicta.irz.ai.AiOutcome
import hu.voxbenedicta.irz.ai.AiProvider
import hu.voxbenedicta.irz.ai.AiReply
import hu.voxbenedicta.irz.ai.AiRequest
import hu.voxbenedicta.irz.ai.DraftAsk
import hu.voxbenedicta.irz.ai.ThreadDrafts
import hu.voxbenedicta.irz.http.IdDto
import hu.voxbenedicta.irz.learn.WorkIn
import hu.voxbenedicta.irz.path.AdviceInput
import hu.voxbenedicta.irz.path.PathAdvisor
import hu.voxbenedicta.irz.path.Traits
import hu.voxbenedicta.repertoire.domain.irz.score.MusicXmlParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PathAndAiTest {
    private fun input(difficulty: Int, play: Int, minutes: Int = 200) = AdviceInput(totalBars = 64, difficulty = difficulty, standing = listOf(play, 1, 1, 2), weeklyMinutes = minutes)

    @Test fun thereIsNoFixedNumberOfLevels() {
        assertEquals(0, PathAdvisor.advise(input(3, 5)).levels.size)
        val counts = (1..10).map { PathAdvisor.advise(input(it, 2)).levels.size }
        assertEquals(counts.sorted(), counts); assertTrue("$counts", counts.toSet().size >= 5)
        // The same work, two people: two paths.
        assertTrue(PathAdvisor.advise(input(8, 3)).levels.size > PathAdvisor.advise(input(8, 7)).levels.size)
        assertTrue(PathAdvisor.advise(input(8, 3, minutes = 60)).levels.size < PathAdvisor.advise(input(8, 3)).levels.size)
    }

    @Test fun feelingsTeachersAndGoalsChangeThePath() {
        val plain = PathAdvisor.advise(input(6, 4))
        val hard = PathAdvisor.advise(input(6, 4).copy(feels = listOf(1, 1, 2, 1)))
        val easy = PathAdvisor.advise(input(6, 4).copy(feels = listOf(4, 4, 3, 4)))
        assertEquals(listOf(null, "EASIER", "FURTHER"), listOf(plain.adjust, hard.adjust, easy.adjust))
        assertTrue(hard.bars < plain.bars && hard.levels.size >= plain.levels.size && easy.levels.size <= plain.levels.size)
        assertTrue(PathAdvisor.advise(input(6, 4).copy(teacherStage = 4)).levels.size < plain.levels.size)
        // Whoever wants to improvise meets the harmony even where the fingers need no help.
        assertEquals(listOf("HARMONY"), PathAdvisor.advise(input(3, 5).copy(goalPerspectives = setOf("IMPROVISE"))).levels.map { it.kind })
        // One tired evening decides nothing.
        assertEquals(null, PathAdvisor.advise(input(6, 4).copy(feels = listOf(1))).adjust)
    }

    @Test fun theScoreItselfTellsHowDemandingItIs() {
        fun of(xml: String) = Traits.of(MusicXmlParser.parse(xml.toByteArray()))!!
        val chords = of(DemoScores.menuet(DemoScores.Kind.CHORDS)); val outer = of(DemoScores.menuet(DemoScores.Kind.TUNE_BASS)); val full = of(DemoScores.menuet(DemoScores.Kind.FULL))
        assertTrue("${chords.complexity} ${outer.complexity} ${full.complexity}", chords.complexity < outer.complexity && outer.complexity < full.complexity)
        assertTrue(full.complexity < 6)
    }

    private class Fake(val answers: MutableList<() -> String>) : AiProvider {
        override val name = "fake"; override val model = "none"
        val asked = ArrayList<AiRequest>()
        override fun complete(request: AiRequest): AiReply { asked += request; return AiReply(answers.removeAt(0)(), 1000, 500) }
    }
    private val good = """Íme: {"title":"A felugró hatod","idea":"Egy gesztus","steps":[
        {"perspective":"LISTEN","kind":"SING_VOICE","title":"Énekeld","body":"Énekeld el.","from":1,"to":2,"minutes":5},{"perspective":"PLAY","kind":"NINCS_ILYEN","title":"Játszd","body":"Lassan.","from":99,"minutes":900},
        {"perspective":"IMPROVISE","title":"Forgasd","body":"Más útvonal.","minutes":10},{"perspective":"TÁNC","title":"?","body":"?"}]}"""

    private fun drafting(ai: AiConfig, vararg answers: () -> String, block: suspend Stage.(Fake, ThreadDrafts, hu.voxbenedicta.irz.people.Actor, Long) -> Unit) = platform {
        val fake = Fake(answers.toMutableList())
        val w = teacher.post("/api/world/me/works", WorkIn("Bach", "Invenció", totalBars = 22)).body<IdDto>().id
        block(fake, ThreadDrafts(s.learning, AiGateway(s.db, ai, fake)), s.accounts.signIn("tanar@pelda.hu", Stage.PASSWORD, "t", "t").first, w)
    }

    @Test fun anAnswerIsCheckedBeforeAnyoneSeesIt() = drafting(AiConfig(inputPrice = 5.0, outputPrice = 25.0), { good }) { fake, drafts, me, w ->
        val d = drafts.draft(me, w, DraftAsk(0, 3, idea = "hatod"))
        assertEquals("AI" to "A felugró hatod", d.origin to d.title)
        assertEquals(listOf("LISTEN", "PLAY", "IMPROVISE"), d.steps.map { it.perspective })
        assertEquals(listOf<Any?>(null, null, 60), d.steps[1].let { listOf(it.kind, it.startBar, it.minutes) })
        val sent = fake.asked.single().let { it.system + it.user }
        assertFalse(sent, listOf("Minta", "Anna", "pelda.hu").any { it in sent }); assertTrue("Bach: Invenció, 22 bars" in sent)
        assertEquals(17_500L, s.db.system { long("select sum(cost_micros) from ai_usage") })
    }

    @Test fun whenTheModelFailsTheRulesGoOn() = drafting(AiConfig(), { "Sajnos nem tudok segíteni." }, { """{"title":"Csak ennyi"}""" }, { throw AiException(AiOutcome.REFUSED, "no") }) { fake, drafts, me, w ->
        val d = drafts.draft(me, w, DraftAsk())
        assertEquals("SUGGESTED", d.origin); assertTrue(d.steps.map { it.perspective }.toSet().size >= 3)
        assertEquals(2, fake.asked.size)
        assertEquals("SUGGESTED", drafts.draft(me, w, DraftAsk()).origin)
        assertEquals(3, fake.asked.size)
        assertEquals(listOf("INVALID", "INVALID", "REFUSED"), s.db.system { list("select outcome from ai_usage order by id") { it.str("outcome") } })
    }

    @Test fun limitsHoldPerPersonAndPerMonth() {
        drafting(AiConfig(dailyPerUser = 1), { good }, { good }) { fake, drafts, me, w ->
            repeat(3) { drafts.draft(me, w, DraftAsk()) }
            assertEquals(1, fake.asked.size)
        }
        drafting(AiConfig(monthlyBudgetMicros = 1000, inputPrice = 5.0), { good }, { good }) { fake, drafts, me, w ->
            repeat(3) { drafts.draft(me, w, DraftAsk()) }
            assertEquals(1, fake.asked.size)
        }
    }

    @Test fun aLearnerUsesAiOnlyWhenEntitled() = drafting(AiConfig(), { good }) { fake, _, _, _ ->
        val g = AiGateway(s.db, AiConfig(), fake)
        val anna = s.accounts.signIn("anna@pelda.hu", Stage.PASSWORD, "t", "t").first
        assertFalse(g.allowed(anna)); assertEquals(null, g.ask(anna, "x", AiRequest("", "")) { it })
        s.db.system { run("insert into entitlements (user_id, feature, until) values (?, 'AI', now() + interval '1 day')", anna.id) }
        assertTrue(g.allowed(anna)); assertEquals(good, g.ask(anna, "x", AiRequest("", "")) { it })
    }
}
