package hu.voxbenedicta.repertoire.feature.work

import android.annotation.SuppressLint
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView

/** What the engraved page may tell the app. Runs on a WebView thread: everything is handed to the main one. */
class ScoreHost {
    private val main = Handler(Looper.getMainLooper())
    @Volatile var source: String = ""
    var loaded: (Int) -> Unit = {}
    var failed: (String) -> Unit = {}
    var tapped: (Int) -> Unit = {}
    var visible: (Int) -> Unit = {}

    @JavascriptInterface fun xml(): String = source
    @JavascriptInterface fun onLoaded(bars: Int) { main.post { loaded(bars) } }
    @JavascriptInterface fun onError(message: String) { main.post { failed(message) } }
    @JavascriptInterface fun onTap(bar: Int) { main.post { tapped(bar) } }
    @JavascriptInterface fun onVisible(bar: Int) { main.post { visible(bar) } }
}

/**
 * Engraved notation (OpenSheetMusicDisplay, bundled with the app). The page is a sealed box: it
 * comes from the app's own assets, cannot reach the network or files, and only receives the score.
 */
@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
private class ScoreWebView(context: Context, val host: ScoreHost, onGone: () -> Unit) : WebView(context) {
    var ready = false
    private var waiting: String? = null

    init {
        settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
        }
        isHorizontalScrollBarEnabled = false
        addJavascriptInterface(host, "Host")
        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
            override fun onPageFinished(view: WebView, url: String?) { ready = true; waiting?.let { js(it) }; waiting = null }
            // A huge score can exhaust the renderer: the app stays alive and shows the notes another way.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { onGone(); return true }
        }
        loadUrl("file:///android_asset/score/index.html")
    }

    fun js(code: String) { if (ready) evaluateJavascript(code, null) else waiting = code }
}

/**
 * @param measure the current place (0-based measure of this score).
 * @param range highlighted measures, or null.
 */
@Composable
fun ScoreView(
    xml: String, measure: Int, range: IntRange?, zoom: Float, dark: Boolean,
    onTap: (Int) -> Unit, onVisible: (Int) -> Unit, onLoaded: (Int) -> Unit, onError: (String) -> Unit, modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val tap by rememberUpdatedState(onTap)
    val see by rememberUpdatedState(onVisible)
    val done by rememberUpdatedState(onLoaded)
    val fail by rememberUpdatedState(onError)
    var loaded by remember(xml, dark) { mutableStateOf(false) }
    val view = remember {
        val host = ScoreHost()
        runCatching { ScoreWebView(context, host) { fail("") } }.getOrNull()
    }
    if (view == null) {
        // No WebView on this device (it can be disabled in the system settings).
        LaunchedEffect(Unit) { fail("") }
        return
    }
    DisposableEffect(view) {
        view.host.tapped = { tap(it) }
        view.host.visible = { see(it) }
        view.host.failed = { fail(it) }
        onDispose { runCatching { view.removeJavascriptInterface("Host"); view.destroy() } }
    }
    LaunchedEffect(xml, dark) {
        view.setBackgroundColor(if (dark) 0xFF0B0F1A.toInt() else 0xFFFBF6EA.toInt())
        view.host.source = xml
        view.host.loaded = { loaded = true; done(it) }
        view.js("Score.load($measure,$zoom,$dark,${range?.first ?: -1},${range?.last ?: -1})")
    }
    LaunchedEffect(zoom) { if (loaded) view.js("Score.zoom($zoom)") }
    LaunchedEffect(measure, loaded) { if (loaded) view.js("Score.go($measure,true)") }
    LaunchedEffect(range, loaded) { if (loaded) view.js("Score.range(${range?.first ?: -1},${range?.last ?: -1})") }
    AndroidView({ view }, modifier)
}
