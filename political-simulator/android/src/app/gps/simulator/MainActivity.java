package app.gps.simulator;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.util.HashMap;

/**
 * A Global Political Simulator 2.0 csomagolója. A játék egyetlen HTML-fájl (assets/index.html), amelyet a WebView közvetlenül a csomagból tölt be
 * (file:///android_asset/index.html); a böngészős tárolók (a mentések és a beállítások) az alkalmazás saját adatai között maradnak meg.
 * Minden más címet az alkalmazás elutasít; hálózati engedélye nincs is.
 */
public class MainActivity extends Activity {
    private static final String ROOT = "file:///android_asset/";
    private static final String HOME = ROOT + "index.html";
    private static final int PICK = 41;

    private WebView web;
    private ValueCallback<Uri[]> picker;
    private long backAt;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(7, 9, 13));
        web.setLayoutParams(new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setAllowContentAccess(false);
        s.setAllowFileAccess(false); // a csomag saját fájljai (android_asset) ettől függetlenül elérhetők; az eszköz más fájljai nem
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    /** Csak a csomag saját fájljai tölthetők be; minden más kérést és navigációt elutasít. */
    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme();
            if ("data".equals(scheme) || "blob".equals(scheme) || "about".equals(scheme)) return null;
            if ("file".equals(scheme) && u.toString().startsWith(ROOT) && !u.toString().contains("..")) return null;
            return refuse(403, "Forbidden");
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !request.getUrl().toString().startsWith(ROOT); // külső címre az alkalmazás nem navigál
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) Toast.makeText(MainActivity.this, R.string.load_error, Toast.LENGTH_LONG).show();
        }
    }

    /** JavaScript-párbeszédablakok (megerősítés), teljes képernyő és fájlválasztás a mentések behozatalához. */
    private final class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picker != null) picker.onReceiveValue(null);
            picker = callback;
            try {
                startActivityForResult(params.createIntent(), PICK);
                return true;
            } catch (RuntimeException e) {
                picker = null;
                return false;
            }
        }
    }

    private static WebResourceResponse refuse(int code, String reason) {
        return new WebResourceResponse("text/plain", "utf-8", code, reason, new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK || picker == null) return;
        picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picker = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    /** A Vissza gomb nem zárja be azonnal a futó játszmát: kétszer kell megnyomni. */
    @Override
    public void onBackPressed() {
        long now = System.currentTimeMillis();
        if (now - backAt < 2500) {
            moveTaskToBack(true);
            return;
        }
        backAt = now;
        Toast.makeText(this, R.string.exit_hint, Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
