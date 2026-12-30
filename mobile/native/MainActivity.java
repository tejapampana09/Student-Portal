package in.srmaportal.student;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(PortalPlugin.class);
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(false);
    }
}
