package hu.voxbenedicta.irz

import io.ktor.http.HttpStatusCode
import kotlinx.serialization.Serializable

/** A refusal with a code the client turns into a sentence in the person's own language. */
class ApiError(val status: HttpStatusCode, val code: String, val detail: String = "") : RuntimeException(code)

@Serializable data class ErrorDto(val error: String, val detail: String = "")

/** What someone may not see does not exist for them. */
fun notFound(): Nothing = throw ApiError(HttpStatusCode.NotFound, "not_found")
fun forbidden(code: String = "forbidden"): Nothing = throw ApiError(HttpStatusCode.Forbidden, code)
fun invalid(code: String, detail: String = ""): Nothing = throw ApiError(HttpStatusCode.UnprocessableEntity, code, detail)

/** Text as people send it: trimmed, without control characters, never longer than the field allows. */
fun String.clean(max: Int): String = filter { it == '\n' || it == '\t' || !it.isISOControl() }.trim().take(max)
fun String.cleanLine(max: Int): String = replace('\n', ' ').clean(max)

inline fun <reified E : Enum<E>> parse(name: String?): E? = enumValues<E>().firstOrNull { it.name == name }
inline fun <reified E : Enum<E>> need(name: String?): E = parse<E>(name) ?: invalid("bad_value", name.orEmpty().take(40))
