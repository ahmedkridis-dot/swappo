package ae.swappo.app;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Without google-services.json, PushNotifications.register() crashes the
        // app (no default FirebaseApp). js/push-notifications.js asks first.
        final boolean firebase = getResources().getIdentifier("google_app_id", "string", getPackageName()) != 0;
        getBridge().getWebView().addJavascriptInterface(new NativeInfo(firebase), "SwappoAndroid");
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
