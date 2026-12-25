package juego.alud;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Display;
import android.view.Gravity;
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
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.Locale;

/** Alud en una app: una vista web a pantalla completa que saca el juego del propio paquete. No toca la red. */
public final class Alud extends Activity {
    /** Dirección que Android reserva para lo que va dentro de una app: nunca sale a internet. */
    private static final String SITIO = "appassets.androidplatform.net", ORIGEN = "https://" + SITIO + "/";
    private WebView web;
    private boolean delante; // la app está a la vista
    private int caidas; private long desde; // veces seguidas que el motor web se ha caído nada más abrirlo

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Window v = getWindow();
        v.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) { // la imagen llega hasta la muesca de la cámara; los botones ya la esquivan
            WindowManager.LayoutParams p = v.getAttributes();
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30 ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            v.setAttributes(p);
        }
        ritmo(); setVolumeControlStream(AudioManager.STREAM_MUSIC);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::atras);
        abre();
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void abre() {
        desde = SystemClock.elapsedRealtime();
        try { web = viejo() ? null : new WebView(this); } catch (RuntimeException e) { web = null; } // el móvil no tiene con qué dibujar páginas, o se está actualizando ahora mismo
        if (web == null) { avisa(R.string.sin_motor); return; }
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); // la letra del juego ya tiene su tamaño
        s.setUseWideViewPort(true); s.setSupportZoom(false);
        web.setBackgroundColor(getColor(R.color.noche)); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false); web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false); web.setOnLongClickListener(x -> true); // dejar el dedo quieto no es seleccionar texto
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest q) { return sirve(q.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest q) { return !SITIO.equals(q.getUrl().getHost()); }
            @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail d) { // el sistema lo cierra si se queda sin memoria: se vuelve a la portada, pero ni a escondidas ni en bucle
                if (w != web) return true;
                caidas = SystemClock.elapsedRealtime() - desde < 90000 ? caidas + 1 : 1; cierra();
                if (caidas > 2) avisa(R.string.se_cae); else if (delante) abre(); // en los demás casos, se prueba otra vez al volver a la app (onResume)
                return true;
            }
        });
        web.addJavascriptInterface(new Puente(), "AludApp");
        setContentView(web); web.requestFocus(); oculta();
        web.loadUrl(ORIGEN + "index.html");
    }
    private void avisa(int texto) {
        TextView t = new TextView(this); t.setText(texto); t.setGravity(Gravity.CENTER); t.setTextColor(0xFFFFFFFF); t.setTextSize(18); t.setPadding(80, 40, 80, 40); setContentView(t);
    }
    /** El motor web de Google se actualiza solo desde Play; los de antes de la versión 105 no saben colocar la interfaz del juego. */
    private static boolean viejo() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        if (p == null || p.versionName == null || !p.packageName.matches("com\\.(google\\.)?android\\.(webview|chrome).*")) return false;
        try { return Integer.parseInt(p.versionName.split("\\.")[0]) < 105; } catch (NumberFormatException e) { return false; }
    }
    private void cierra() { WebView w = web; web = null; if (w == null) return; setContentView(new View(this)); w.destroy(); }

    // ----- Los ficheros del juego, del paquete a la vista
    private WebResourceResponse sirve(Uri u) {
        String r = u.getPath();
        if (SITIO.equals(u.getHost()) && r != null) try {
            InputStream e = getAssets().open("juego" + (r.equals("/") ? "/index.html" : r)); String t = tipo(r);
            return new WebResourceResponse(t, t.startsWith("text/") || t.endsWith("json") || t.endsWith("xml") ? "utf-8" : null, 200, "OK", Collections.<String, String>emptyMap(), e);
        } catch (IOException e) { /* no está */ }
        return new WebResourceResponse("text/plain", "utf-8", 404, "No esta", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
    private static String tipo(String r) {
        switch (r.substring(r.lastIndexOf('.') + 1)) {
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "svg": return "image/svg+xml";
            case "woff2": return "font/woff2";
            case "txt": return "text/plain";
            default: return "text/html";
        }
    }

    // ----- Lo que el juego le pide al móvil (window.AludApp)
    private final class Puente {
        private final SharedPreferences caja = getSharedPreferences("partida", Context.MODE_PRIVATE);
        private final ClipboardManager papel = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        /** Copia de la partida guardada por el sistema: no depende de que la vista web haya tenido tiempo de escribirla. */
        @JavascriptInterface public String lee() { return caja.getString("partida", ""); }
        @JavascriptInterface public void guarda(String p) { if (p != null && p.length() < 400000) caja.edit().putString("partida", p).apply(); }
        @JavascriptInterface public boolean copia(String t) { try { papel.setPrimaryClip(ClipData.newPlainText("Partida de Alud", t)); return true; } catch (RuntimeException e) { return false; } }
        /** ¿Se pueden guardar fotos sin pedir permisos? Desde Android 10. */
        @JavascriptInterface public boolean fotos() { return Build.VERSION.SDK_INT >= 29; }
        /** Guarda en la galería, en el álbum Alud, un JPEG en base64. */
        @JavascriptInterface public boolean foto(String datos) {
            if (Build.VERSION.SDK_INT < 29) return false;
            ContentValues v = new ContentValues(); Uri u = null;
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, "Alud " + new SimpleDateFormat("yyyy-MM-dd HH.mm.ss", Locale.ROOT).format(new Date()) + ".jpg");
            v.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg"); v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Alud");
            try {
                byte[] b = Base64.decode(datos, Base64.DEFAULT); u = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(b); } return true;
            } catch (IOException | RuntimeException e) { if (u != null) getContentResolver().delete(u, null, null); return false; }
        }
        /** Lo que haya copiado en el portapapeles, para traerse la partida del navegador. */
        @JavascriptInterface public String pega() {
            try { ClipData c = papel.getPrimaryClip(); CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).coerceToText(Alud.this); return t == null || t.length() > 400000 ? "" : t.toString(); } catch (RuntimeException e) { return ""; }
        }
    }

    // ----- Pantalla completa, atrás y vida de la ventana
    /** En pantallas de 90 o 120 Hz se piden 60, que es el ritmo del juego: cada imagen dura lo mismo y el móvil se calienta menos. */
    @SuppressWarnings("deprecation")
    private void ritmo() {
        Display d = getWindowManager().getDefaultDisplay(); Display.Mode a = d.getMode(); int id = 0;
        for (Display.Mode m : d.getSupportedModes()) if (m.getPhysicalWidth() == a.getPhysicalWidth() && m.getPhysicalHeight() == a.getPhysicalHeight() && Math.abs(m.getRefreshRate() - 60) < 1.5f) id = m.getModeId();
        if (id == 0) return;
        WindowManager.LayoutParams p = getWindow().getAttributes(); p.preferredDisplayModeId = id; getWindow().setAttributes(p);
    }
    @SuppressWarnings("deprecation")
    private void oculta() {
        Window v = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            v.setDecorFitsSystemWindows(false); WindowInsetsController c = v.getInsetsController();
            if (c != null) { c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsets.Type.systemBars()); }
        } else v.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    /** El juego decide qué es «atrás»: pausa, cierra la pantalla que haya abierta o, en la portada, nada, y entonces se sale. */
    private void atras() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("!!(window.ALUD && ALUD.atras && ALUD.atras())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { atras(); }
    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) oculta(); }
    @Override protected void onPause() { super.onPause(); delante = false; if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); delante = true; if (web != null) web.onResume(); else abre(); oculta(); }
    @Override protected void onDestroy() { cierra(); super.onDestroy(); }
}
