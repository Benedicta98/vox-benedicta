package hu.voxbenedicta.irz.people

import org.bouncycastle.crypto.generators.Argon2BytesGenerator
import org.bouncycastle.crypto.params.Argon2Parameters
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.Semaphore

private val random = SecureRandom()

/** Argon2id. The parameters travel with the hash, so they can be raised later. */
object Passwords {
    const val MIN = 10
    const val MAX = 200
    private const val MEMORY_KB = 19 * 1024
    private const val ROUNDS = 2
    // Hashing is meant to be expensive; a flood of sign-ins must not eat all the memory.
    private val slots = Semaphore(4)
    private val b64 = Base64.getEncoder().withoutPadding()

    private fun derive(password: String, salt: ByteArray, memory: Int, rounds: Int): ByteArray {
        val out = ByteArray(32)
        slots.acquire()
        try {
            Argon2BytesGenerator().apply {
                init(Argon2Parameters.Builder(Argon2Parameters.ARGON2_id).withSalt(salt).withMemoryAsKB(memory).withIterations(rounds).withParallelism(1).build())
                generateBytes(password.toCharArray(), out)
            }
        } finally {
            slots.release()
        }
        return out
    }

    fun hash(password: String): String {
        val salt = ByteArray(16).also { random.nextBytes(it) }
        return "\$argon2id\$v=19\$m=$MEMORY_KB,t=$ROUNDS,p=1\$${b64.encodeToString(salt)}\$${b64.encodeToString(derive(password, salt, MEMORY_KB, ROUNDS))}"
    }

    fun verify(password: String, stored: String): Boolean {
        val m = Regex("^\\\$argon2id\\\$v=19\\\$m=(\\d+),t=(\\d+),p=1\\\$([^$]+)\\\$([^$]+)$").find(stored) ?: return false
        val (memory, rounds, salt, hash) = m.destructured
        val d = Base64.getDecoder()
        return MessageDigest.isEqual(derive(password, d.decode(salt), memory.toInt(), rounds.toInt()), d.decode(hash))
    }

    /** Spends the same time when there is no such account, so that the answer tells nothing. */
    private val decoy = "\$argon2id\$v=19\$m=$MEMORY_KB,t=$ROUNDS,p=1\$${b64.encodeToString(ByteArray(16))}\$${b64.encodeToString(ByteArray(32))}"
    fun pretend(password: String) { verify(password, decoy) }

    /** Length is what counts; the few hundred most guessed words are refused, and so is one's own name. */
    fun problem(password: String, vararg personal: String): String? {
        val p = password.lowercase()
        return when {
            password.length < MIN -> "password_short"
            password.length > MAX -> "password_long"
            p.toSet().size < 5 -> "password_simple"
            COMMON.any { p.trim { c -> c.isDigit() || !c.isLetter() } == it } -> "password_simple"
            personal.any { it.length >= 4 && p.replace(it.lowercase(), "").length < 5 } -> "password_personal"
            else -> null
        }
    }

    private val COMMON = setOf("password", "jelszo", "jelszó", "jelszavam", "qwertz", "qwertzuiop", "qwerty", "qwertyuiop", "asdfghjkl", "letmein", "welcome", "iloveyou", "szeretlek", "administrator", "zongora", "orgona", "zenetanulas", "zenetanulás", "123456789a", "abcdefghij")
}

/** 256 random bits for the holder; the database only ever keeps the hash. */
object Tokens {
    fun fresh(): String = Base64.getUrlEncoder().withoutPadding().encodeToString(ByteArray(32).also { random.nextBytes(it) })
    fun hash(token: String): ByteArray = MessageDigest.getInstance("SHA-256").digest(token.toByteArray())
    fun code(): String = (1..12).map { "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[random.nextInt(31)] }.chunked(4).joinToString("-") { it.joinToString("") }
    fun same(a: String, b: String): Boolean = MessageDigest.isEqual(hash(a), hash(b))
}
