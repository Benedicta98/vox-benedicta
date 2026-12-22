package hu.voxbenedicta.irz.http

import hu.voxbenedicta.irz.Config
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.defaultForFilePath
import io.ktor.server.http.content.LocalPathContent
import io.ktor.server.request.path
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondText
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import java.nio.file.Files

/** Nothing but the app's own files may run; pictures and sound may come from memory as well. */
private const val CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; " +
    "connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

/** The built web app. Every address that is not a file is a page of the app itself. */
fun Route.webApp(config: Config) {
    val root = config.webDir?.toAbsolutePath()?.normalize()
    get("/{path...}") {
        val index = root?.resolve("index.html")
        if (index == null || !Files.exists(index)) { call.respondText("IRZ: the web app is not built yet (see docs).", status = HttpStatusCode.NotFound); return@get }
        val asked = root.resolve(call.request.path().trimStart('/')).normalize()
        val file = asked.takeIf { it.startsWith(root) && Files.isRegularFile(it) }
        if (file == null && call.request.path().substringAfterLast('/').contains('.')) { call.respond(HttpStatusCode.NotFound); return@get }
        call.response.header("Content-Security-Policy", CSP)
        // Built files carry a hash in their name and never change; everything else is asked for again.
        call.response.header(HttpHeaders.CacheControl, if (file != null && root.relativize(file).startsWith("assets")) "public, max-age=31536000, immutable" else "no-cache")
        val f = file ?: index
        val type = when (f.fileName.toString().substringAfterLast('.')) {
            "webmanifest" -> ContentType("application", "manifest+json")
            "mjs", "js" -> ContentType.Text.JavaScript
            "woff2" -> ContentType("font", "woff2")
            "wasm" -> ContentType("application", "wasm")
            "html" -> ContentType.Text.Html.withParameter("charset", "utf-8")
            else -> ContentType.defaultForFilePath(f.toString())
        }
        call.respond(LocalPathContent(f, type))
    }
}
