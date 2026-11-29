package com.chembank12.chemistry;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    public static final String EXTRA_ROUTE = "chembank_route";
    private volatile String pendingRoute = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        captureRouteFromIntent(getIntent());
        registerNativeBridge();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureRouteFromIntent(intent);
        dispatchPendingRouteToWeb();
    }

    private void captureRouteFromIntent(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra(EXTRA_ROUTE);
        if (route != null && !route.isEmpty()) {
            pendingRoute = route;
        }
    }

    private void registerNativeBridge() {
        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                WebView webView = this.bridge.getWebView();
                webView.addJavascriptInterface(new ChemBankBridge(), "ChemBankNative");
            }
        } catch (Exception ignored) {
        }
    }

    private void dispatchPendingRouteToWeb() {
        final String route = pendingRoute;
        if (route == null || route.isEmpty()) return;
        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                final WebView webView = this.bridge.getWebView();
                final String quoted = JSONObject.quote(route);
                webView.post(() -> webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('chembank-navigate', { detail: " + quoted + " }));",
                    null
                ));
                pendingRoute = null;
            }
        } catch (Exception ignored) {
        }
    }

    final class ChemBankBridge {
        @JavascriptInterface
        public void syncProgress(int done, int flagged, int total) {
            SharedPreferences prefs = getSharedPreferences(
                ChemBankWidgetProvider.PREFS_NAME,
                MODE_PRIVATE
            );
            prefs.edit()
                .putInt(ChemBankWidgetProvider.KEY_DONE_COUNT, Math.max(0, done))
                .putInt(ChemBankWidgetProvider.KEY_FLAGGED_COUNT, Math.max(0, flagged))
                .apply();
            ChemBankWidgetProvider.refreshAllWidgets(getApplicationContext());
        }

        @JavascriptInterface
        public String consumePendingRoute() {
            String r = pendingRoute;
            pendingRoute = null;
            return r == null ? "" : r;
        }
    }
}
