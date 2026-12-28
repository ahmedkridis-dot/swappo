package ae.swappo.app;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Without google-services.json, PushNotifications.register() crashes the
        // app (no default FirebaseApp). js/push-notifications.js asks first.
        final boolean firebase = getResources().getIdentifier("google_app_id", "string", getPackageName()) != 0;
        getBridge().getWebView().addJavascriptInterface(new NativeInfo(firebase), "SwappoAndroid");

        // Android may end the process that draws the page (low memory, or a crash in it).
        // Unless we answer true, the whole app is closed: open it again instead.
        getBridge().addWebViewListener(
            new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    recreate();
                    return true;
                }
            }
        );
    }

    public static class NativeInfo {

        private final boolean push;

        NativeInfo(boolean push) {
            this.push = push;
        }

        @JavascriptInterface
        public boolean hasPush() {
            return push;
        }
    }
}
