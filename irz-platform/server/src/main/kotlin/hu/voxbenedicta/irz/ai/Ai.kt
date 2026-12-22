package hu.voxbenedicta.irz.ai

import com.anthropic.client.AnthropicClient
import com.anthropic.client.okhttp.AnthropicOkHttpClient
import com.anthropic.errors.AnthropicException
import com.anthropic.errors.AnthropicServiceException
import com.anthropic.errors.RateLimitException
import com.anthropic.models.messages.MessageCreateParams
import com.anthropic.models.messages.StopReason
import hu.voxbenedicta.irz.AiConfig
import hu.voxbenedicta.irz.Db
import hu.voxbenedicta.irz.people.Actor
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.slf4j.LoggerFactory
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

class AiRequest(val system: String, val user: String, val maxTokens: Int = 8000)
class AiReply(val text: String, val inputTokens: Int, val outputTokens: Int)

enum class AiOutcome { OK, INVALID, REFUSED, BUSY, FAILED }
class AiException(val outcome: AiOutcome, message: String, cause: Throwable? = null, val inputTokens: Int = 0, val outputTokens: Int = 0) : Exception(message, cause)

/**
 * All the platform knows about a language model: words in, words out. Which company or machine
 * answers is a matter of configuration; the teaching logic never sees the difference.
 */
interface AiProvider {
    val name: String
    val model: String
    fun complete(request: AiRequest): AiReply
}

/** Claude, through Anthropic's own library. */
class ClaudeProvider(private val config: AiConfig) : AiProvider {
    override val name = "claude"
    override val model = config.model
    private val client: AnthropicClient = AnthropicOkHttpClient.builder().apiKey(config.key).timeout(TIMEOUT).maxRetries(2)
        .apply { if (config.url.isNotEmpty()) baseUrl(config.url) }.build()

    override fun complete(request: AiRequest): AiReply {
        val params = MessageCreateParams.builder().model(model).maxTokens(request.maxTokens.toLong()).system(request.system).addUserMessage(request.user).build()
        val m = try {
            client.messages().create(params)
        } catch (e: RateLimitException) {
            throw AiException(AiOutcome.BUSY, "rate limited", e)
        } catch (e: AnthropicServiceException) {
            throw AiException(if (e.statusCode() >= 500) AiOutcome.BUSY else AiOutcome.FAILED, "status ${e.statusCode()}", e)
        } catch (e: AnthropicException) {
            throw AiException(AiOutcome.FAILED, e.javaClass.simpleName, e)
        }
        val used = m.usage().inputTokens().toInt() to m.usage().outputTokens().toInt()
        val stop = m.stopReason().orElse(null)
        if (stop == StopReason.REFUSAL) throw AiException(AiOutcome.REFUSED, "refused", inputTokens = used.first, outputTokens = used.second)
        if (stop == StopReason.MAX_TOKENS) throw AiException(AiOutcome.INVALID, "cut off", inputTokens = used.first, outputTokens = used.second)
        return AiReply(m.content().mapNotNull { it.text().orElse(null)?.text() }.joinToString(""), used.first, used.second)
    }
}

/** Any service or own machine that speaks the widespread chat-completions form. */
class ChatCompletionsProvider(private val config: AiConfig) : AiProvider {
    override val name = "chat"
    override val model = config.model
    private val http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build()

    override fun complete(request: AiRequest): AiReply {
        val body = buildJsonObject {
            put("model", model)
            put("max_tokens", request.maxTokens)
            put("messages", buildJsonArray {
                add(buildJsonObject { put("role", "system"); put("content", request.system) })
                add(buildJsonObject { put("role", "user"); put("content", request.user) })
            })
        }
        val call = HttpRequest.newBuilder(URI(config.url.trimEnd('/') + "/chat/completions")).timeout(TIMEOUT).header("Content-Type", "application/json")
            .apply { if (config.key.isNotEmpty()) header("Authorization", "Bearer ${config.key}") }.POST(HttpRequest.BodyPublishers.ofString(body.toString())).build()
        val answer = try { http.send(call, HttpResponse.BodyHandlers.ofString()) } catch (e: java.io.IOException) { throw AiException(AiOutcome.FAILED, "no connection", e) }
        if (answer.statusCode() == 429 || answer.statusCode() >= 500) throw AiException(AiOutcome.BUSY, "status ${answer.statusCode()}")
        if (answer.statusCode() != 200) throw AiException(AiOutcome.FAILED, "status ${answer.statusCode()}")
        return try {
            val o = Json.parseToJsonElement(answer.body()).jsonObject
            val usage = o["usage"] as? JsonObject
            AiReply(o.getValue("choices").jsonArray[0].jsonObject.getValue("message").jsonObject.getValue("content").jsonPrimitive.contentOrNull.orEmpty(),
                usage?.get("prompt_tokens")?.jsonPrimitive?.intOrNull ?: 0, usage?.get("completion_tokens")?.jsonPrimitive?.intOrNull ?: 0)
        } catch (e: RuntimeException) { throw AiException(AiOutcome.INVALID, "unreadable answer", e) }
    }
}

private val TIMEOUT: Duration = Duration.ofSeconds(120)

@Serializable data class AiState(val on: Boolean, val left: Int, val monthMicros: Long, val monthLimitMicros: Long)

/**
 * The gate in front of every model. It decides whether a call may happen at all (switched on, the
 * person entitled, the day's and the month's limits not used up), writes down what it cost, and
 * accepts an answer only after the caller's own check. No answer is ever a reason to fail: callers
 * get null and go on with the built-in rules.
 */
class AiGateway(private val db: Db, private val config: AiConfig, val provider: AiProvider? = of(config)) {
    private val log = LoggerFactory.getLogger("ai")

    fun allowed(me: Actor): Boolean = provider != null && (me.teaches || db.asUser(me.id) { exists("select 1 from entitlements where user_id = ? and feature = 'AI' and (until is null or until > now())", me.id) })

    fun state(me: Actor): AiState {
        if (!allowed(me)) return AiState(false, 0, 0, 0)
        val (today, month) = used(me.id)
        return AiState(true, (config.dailyPerUser - today).coerceAtLeast(0), if (me.admin) month else 0, if (me.admin) config.monthlyBudgetMicros else 0)
    }

    private fun used(userId: Long): Pair<Int, Long> = db.system {
        maybe(
            "select count(*) filter (where user_id = ? and at > now() - interval '24 hours') as today, coalesce(sum(cost_micros) filter (where at >= date_trunc('month', now())), 0) as month from ai_usage where at > now() - interval '32 days'", userId,
        ) { it.int("today") to it.long("month") }!!
    }

    /** @param accept turns the raw answer into something usable, or null when it is not. */
    fun <T : Any> ask(me: Actor, task: String, request: AiRequest, accept: (String) -> T?): T? {
        val p = provider ?: return null
        if (!allowed(me)) return null
        val (today, month) = used(me.id)
        if (today >= config.dailyPerUser || month >= config.monthlyBudgetMicros) return null
        // One second chance when the answer does not hold what was asked for.
        repeat(2) {
            try {
                val r = p.complete(request)
                val good = runCatching { accept(r.text) }.getOrNull()
                note(me, task, p, r.inputTokens, r.outputTokens, if (good != null) AiOutcome.OK else AiOutcome.INVALID)
                if (good != null) return good
            } catch (e: AiException) {
                note(me, task, p, e.inputTokens, e.outputTokens, e.outcome)
                log.warn("{} via {}: {} ({})", task, p.name, e.outcome, e.message)
                if (e.outcome != AiOutcome.INVALID) return null
            }
        }
        return null
    }

    private fun note(me: Actor, task: String, p: AiProvider, input: Int, output: Int, outcome: AiOutcome) {
        val cost = (input * config.inputPrice + output * config.outputPrice).toLong()
        db.system { run("insert into ai_usage (user_id, task, provider, model, input_tokens, output_tokens, cost_micros, outcome) values (?, ?, ?, ?, ?, ?, ?, ?)", me.id, task, p.name, p.model, input, output, cost, outcome) }
    }

    companion object {
        fun of(c: AiConfig): AiProvider? = when {
            c.model.isEmpty() -> null
            c.provider == "claude" && c.key.isNotEmpty() -> ClaudeProvider(c)
            c.provider == "chat" && c.url.isNotEmpty() -> ChatCompletionsProvider(c)
            else -> null
        }
    }
}
