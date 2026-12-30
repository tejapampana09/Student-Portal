package in.srmaportal.student;

import android.app.Dialog;
import android.graphics.Color;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.view.Gravity;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.*;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.security.KeyStore;
import java.util.concurrent.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Only trusted local UI sees this plugin. SRM gets a separate WebView with no bridge. */
@CapacitorPlugin(name = "Portal")
public class PortalPlugin extends Plugin {
    private static final String HOST = "student.srmap.edu.in";
    private static final String ROOT = "https://" + HOST + "/srmapstudentcorner/";
    private static final String ALIAS = "student.portal.cache.v1";
    private final ExecutorService workers = Executors.newFixedThreadPool(4);
    private Dialog active;

    @PluginMethod public void open(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (active != null) { call.reject("Already open"); return; }
            boolean login = call.getBoolean("login", true);
            Dialog dialog = new Dialog(getActivity(), android.R.style.Theme_Material_Light_NoActionBar);
            active = dialog;
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
            LinearLayout layout = new LinearLayout(getActivity());
            layout.setOrientation(LinearLayout.VERTICAL);
            layout.setBackgroundColor(Color.WHITE);
            layout.setFitsSystemWindows(true);
            layout.setOnApplyWindowInsetsListener((v,insets) -> {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
                return insets;
            });
            LinearLayout bar = new LinearLayout(getActivity());
            bar.setGravity(Gravity.CENTER_VERTICAL);
            Button close = new Button(getActivity(), null, android.R.attr.borderlessButtonStyle);
            close.setText("Close");
            close.setOnClickListener(v -> dialog.cancel());
            bar.addView(close);
            TextView info = new TextView(getActivity());
            info.setGravity(Gravity.CENTER);
            info.setTextSize(12);
            info.setTextColor(Color.rgb(24,60,120));
            info.setText(login ? "student.srmap.edu.in\nSign in, then tap Done" : HOST);
            bar.addView(info, new LinearLayout.LayoutParams(0,-2,1));
            Button done = new Button(getActivity(), null, android.R.attr.borderlessButtonStyle);
            done.setText("Done");
            bar.addView(done);
            layout.addView(bar);
            WebView page = new WebView(getActivity());
            page.getSettings().setJavaScriptEnabled(true);
            page.getSettings().setDomStorageEnabled(true);
            page.getSettings().setAllowFileAccess(false);
            page.getSettings().setAllowContentAccess(false);
            page.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            page.getSettings().setUseWideViewPort(true);
            page.getSettings().setLoadWithOverviewMode(true);
            page.getSettings().setBuiltInZoomControls(true);
            page.getSettings().setDisplayZoomControls(false);
            CookieManager.getInstance().setAcceptThirdPartyCookies(page, false);
            final boolean[] accepted = {false};
            done.setOnClickListener(v -> { accepted[0] = true; dialog.dismiss(); });
            page.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) {
                    Uri uri = r.getUrl();
                    return !"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())
                        || (uri.getPort() != -1 && uri.getPort() != 443);
                }
                @Override public void onPageFinished(WebView view, String url) {
                    if (login && url.startsWith(ROOT + "HRDSystem") && dialog.isShowing()) done.performClick();
                }
            });
            layout.addView(page,new LinearLayout.LayoutParams(-1,0,1));
            dialog.setContentView(layout);
            dialog.setOnDismissListener(d -> {
                active = null;
                page.stopLoading();
                layout.removeView(page);
                page.destroy();
                call.resolve(new JSObject().put("done",accepted[0]));
            });
            dialog.show();
            page.loadUrl(ROOT + (login ? "StudentLoginPage" : "HRDSystem"));
        });
    }

    @PluginMethod public void report(PluginCall call) {
        String id = call.getString("id", "");
        String semester = call.getString("semester", "");
        if (!id.matches("1|2|3|4|5|6|10|22|23|33") || (id.equals("23") && !semester.matches("[0-9]{1,6}"))) {
            call.reject("Invalid report"); return;
        }
        String url = ROOT + "students/" + (id.equals("33") ? "transaction/studentattendance.jsp" : "report/studentreportresources.jsp");
        String body = "ids=" + id + (id.equals("23") ? "&filter=" + semester : "");
        workers.execute(() -> {
            HttpsURLConnection connection = null;
            try {
                String cookies = CookieManager.getInstance().getCookie(url);
                if (cookies == null || cookies.isEmpty()) { call.reject("Please sign in", "AUTH"); return; }
                connection = (HttpsURLConnection)new URL(url).openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(18000);
                connection.setUseCaches(false);
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Cookie", cookies);
                connection.setRequestProperty("Referer", ROOT + "HRDSystem");
                connection.setRequestProperty("Content-Type","application/x-www-form-urlencoded");
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) { out.write(body.getBytes(UTF_8)); }
                int status = connection.getResponseCode();
                if ((status>=300 && status<400) || status==401 || status==403) { call.reject("Please sign in","AUTH"); return; }
                if (status != 200) { call.reject("SRM is unavailable","OFFLINE"); return; }
                try (InputStream in = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192];
                    int count;
                    while ((count = in.read(buffer)) != -1) {
                        if (bytes.size() + count > 4000000) throw new IOException("Too large");
                        bytes.write(buffer,0,count);
                    }
                    call.resolve(new JSObject().put("html",new String(bytes.toByteArray(),UTF_8)));
                }
            } catch (Exception e) { call.reject("Unable to reach SRM","OFFLINE"); }
            finally { if (connection != null) connection.disconnect(); }
        });
    }

    private AtomicFile snapshot() { return new AtomicFile(new File(getContext().getNoBackupFilesDir(), "academics.bin")); }
    private SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey)ks.getKey(ALIAS,null);
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }
    @PluginMethod public synchronized void save(PluginCall call) {
        AtomicFile f = snapshot();
        FileOutputStream out = null;
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key());
            byte[] payload = c.doFinal(call.getString("value","").getBytes(UTF_8));
            out = f.startWrite();
            out.write(c.getIV());
            out.write(payload);
            f.finishWrite(out);
            call.resolve();
        } catch (Exception e) { if (out != null) f.failWrite(out); call.reject("Could not save records"); }
    }
    @PluginMethod public synchronized void restore(PluginCall call) {
        try {
            AtomicFile f = snapshot();
            if (!f.getBaseFile().exists()) { call.resolve(); return; }
            byte[] bytes = f.readFully();
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,bytes,0,12));
            call.resolve(new JSObject().put("value",new String(c.doFinal(bytes,12,bytes.length-12), UTF_8)));
        } catch (Exception e) { call.reject("Cannot read local records"); }
    }
    @PluginMethod public synchronized void clear(PluginCall call) {
        snapshot().delete();
        getActivity().runOnUiThread(() -> {
            android.webkit.WebStorage.getInstance().deleteAllData();
            CookieManager.getInstance().removeAllCookies(removed -> {
                CookieManager.getInstance().flush();
                getBridge().getWebView().clearCache(true);
                call.resolve();
            });
        });
    }
    @Override protected void handleOnDestroy() {
        workers.shutdownNow();
        if (active != null) active.dismiss();
    }
}
