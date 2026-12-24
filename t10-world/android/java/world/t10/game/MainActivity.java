package world.t10.game;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** The whole game runs from the files inside the app. This class shows it, and gives T10 ears and a voice. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int ASK_MIC = 7;
    private WebView web;
    private SpeechRecognizer ears;
    private TextToSpeech voice;
    private boolean voiceReady;
    /** the game's files, the same for every start of the screen */
    private static Store store;
    private static AssetFileDescriptor pack;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        WindowManager.LayoutParams p = w.getAttributes();
        if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        p.preferredDisplayModeId = steady();
        w.setAttributes(p);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        files();
        open();
        voice = new TextToSpeech(this, status -> {
            voiceReady = status == TextToSpeech.SUCCESS;
            if (voiceReady) man();
        });
    }

    /** T10 is a man: the first male voice this phone has, otherwise the normal one, lower */
    private void man() {
        voice.setLanguage(Locale.US); voice.setPitch(.72f); voice.setSpeechRate(1f);
        try {
            android.speech.tts.Voice best = null; int top = 0;
            for (android.speech.tts.Voice v : voice.getVoices()) {
                if (v.isNetworkConnectionRequired() || !v.getLocale().getLanguage().equals("en")) continue;
                String n = v.getName().toLowerCase(Locale.ROOT); int k = 0;
                if (n.matches(".*-(iol|iom|tpd|tpc)-.*")) k = 4; else if (n.contains("male") && !n.contains("female")) k = 3; else if (n.matches(".*-(rjs|gbb|gbd|aub|aud|end|ene)-.*")) k = 2;
                if (k > 0 && v.getLocale().getCountry().equals("US")) k += 2;
                if (k > top) { top = k; best = v; }
            }
            if (best != null) { voice.setVoice(best); voice.setPitch(.94f); }
        } catch (Exception e) { /* the normal voice stays */ }
    }

    /** screens with 90, 120 or 144 pictures a second are set to 60, so every picture is shown equally long and the phone stays cool */
    @SuppressWarnings("deprecation")
    private int steady() {
        Display d = getWindowManager().getDefaultDisplay();
        Display.Mode now = d.getMode();
        for (Display.Mode m : d.getSupportedModes())
            if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight() && Math.abs(m.getRefreshRate() - 60f) < 1.5f) return m.getModeId();
        return 0;
    }

    /** the small package inside the app: it is unpacked while the title is on the screen, once after every install */
    @SuppressWarnings("deprecation")
    private synchronized void files() {
        if (store != null && store.trouble() == null) return;
        try {
            if (pack == null) pack = getAssets().openFd("t10.pack");
            PackageInfo i = getPackageManager().getPackageInfo(getPackageName(), 0);
            store = new Store(new FileInputStream(pack.getFileDescriptor()).getChannel(), pack.getStartOffset(), getNoBackupFilesDir(), i.versionCode + "-" + i.lastUpdateTime);
            store.start();
        } catch (Exception e) { store = null; }
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "T10Native");
        web.setWebViewClient(new Files());
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
        fullscreen();
    }

    @SuppressWarnings("deprecation")
    private void fullscreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    /** Serves the game's own files; nothing else can be opened. */
    private class Files extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return answer("text/plain", 403, "Forbidden", null);
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            if (path.contains("..")) return answer("text/plain", 403, "Forbidden", null);
            try {
                boolean first = path.equals("/index.html") || path.startsWith("/assets/fonts/"); // the title is there at once
                Store s = store;
                InputStream in = first ? getAssets().open("www" + path) : s == null ? null : s.open(path);
                if (in == null) return answer("text/plain", 404, "Not Found", null);
                WebResourceResponse a = answer(first ? type(path) : s.type(path, type(path)), 200, "OK", null);
                a.setData(in);
                return a;
            } catch (IOException e) {
                return answer("text/plain", 404, "Not Found", null);
            }
        }

        private WebResourceResponse answer(String type, int code, String why, byte[] body) {
            Map<String, String> h = new HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", "no-cache");
            boolean text = type.startsWith("text/") || type.endsWith("json");
            return new WebResourceResponse(type, text ? "utf-8" : null, code, why, h, new ByteArrayInputStream(body == null ? new byte[0] : body));
        }

        private String type(String p) {
            String e = p.substring(p.lastIndexOf('.') + 1);
            switch (e) {
                case "html": return "text/html";
                case "js": return "text/javascript";
                case "css": return "text/css";
                case "json": return "application/json";
                case "webp": return "image/webp";
                case "png": return "image/png";
                case "jpg": return "image/jpeg";
                case "woff2": return "font/woff2";
                case "glb": return "model/gltf-binary";
                default: return "application/octet-stream";
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            web.destroy();
            open();
            return true;
        }
    }

    private void js(String code) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); }); }

    /** What the game can ask the phone for. */
    private class Bridge {
        /** true when the files could not be unpacked, nearly always because the phone is full. then it tries again */
        @JavascriptInterface
        public boolean full() { boolean t = store == null || store.trouble() != null; if (t) files(); return t; }

        @JavascriptInterface
        public void startListening() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, ASK_MIC);
                else listen();
            });
        }

        @JavascriptInterface
        public void stopListening() { runOnUiThread(() -> { if (ears != null) ears.stopListening(); }); }

        @JavascriptInterface
        public void speak(String text) { if (voiceReady && text != null) voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "t10"); }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] ok) {
        super.onRequestPermissionsResult(code, names, ok);
        if (code != ASK_MIC) return;
        if (ok.length > 0 && ok[0] == PackageManager.PERMISSION_GRANTED) listen();
        else js("window.onNativeSpeech&&onNativeSpeech('',true,null,'no-mic')");
    }

    private void listen() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { js("window.onNativeSpeech&&onNativeSpeech('',true,null,'no-speech-service')"); return; }
        if (ears != null) ears.destroy();
        ears = SpeechRecognizer.createSpeechRecognizer(this);
        ears.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle b) { }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float v) { }
            @Override public void onBufferReceived(byte[] b) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onPartialResults(Bundle b) { }
            @Override public void onEvent(int t, Bundle b) { }
            @Override public void onError(int e) {
                boolean service = e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS || e == SpeechRecognizer.ERROR_CLIENT || e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_SERVER;
                js("window.onNativeSpeech&&onNativeSpeech('',true,null," + (service ? "'error-" + e + "'" : "''") + ")");
            }
            @Override public void onResults(Bundle b) {
                ArrayList<String> all = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (all == null || all.isEmpty()) { js("window.onNativeSpeech&&onNativeSpeech('',true)"); return; }
                js("window.onNativeSpeech&&onNativeSpeech(" + JSONObject.quote(all.get(0)) + ",true," + new JSONArray(all) + ")");
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US");
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 4);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        ears.startListening(i);
    }

    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) fullscreen(); }

    @Override
    protected void onPause() {
        if (web != null) { web.evaluateJavascript("window.G&&G.save&&G.save.now()", null); web.onPause(); }
        super.onPause();
    }

    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); fullscreen(); }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { moveTaskToBack(true); }

    @Override
    protected void onDestroy() {
        if (ears != null) ears.destroy();
        if (voice != null) voice.shutdown();
        if (web != null) web.destroy();
        web = null;
        super.onDestroy();
    }
}
