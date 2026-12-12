package com.aiway.app;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** AiWay: a thin native shell around the AiWay web app. */
public class MainActivity extends Activity {
    static final String HOME = "https://ai-agent-sooty-chi.vercel.app/";
    static final String HOST = "ai-agent-sooty-chi.vercel.app";
    static final int REQ_FILES = 11, REQ_MIC = 12, REQ_STORAGE = 13;

    WebView web;
    ProgressBar bar;
    View offline;
    ValueCallback<Uri[]> fileCb;
    PermissionRequest pendingPerm;
    String pendingShare;
    final Handler ui = new Handler(Looper.getMainLooper());
    // a save waiting for the storage permission (Android 9 and older)
    String[] pendingSave;
    // Secret handed only to the main frame of our own site; sandboxed iframes get the bridge object too
    // (WebView injects it into every frame) but cannot read this value, so their calls are refused.
    final String TOKEN = newToken();
    static final String VERSION = "1.1";

    static String newToken() {
        byte[] b = new byte[24];
        new java.security.SecureRandom().nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    void injectToken(WebView v, String url) {
        Uri u = Uri.parse(url == null ? "" : url);
        if (!"https".equals(u.getScheme()) || !HOST.equalsIgnoreCase(u.getHost())) return;
        v.evaluateJavascript("window.__AIWAY_TOK='" + TOKEN + "'", null);
    }

    boolean ok(String tok) {
        return tok != null && java.security.MessageDigest.isEqual(tok.getBytes(), TOKEN.getBytes());
    }

    boolean isNight() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        int bg = isNight() ? Color.rgb(20, 20, 20) : Color.WHITE;
        Window w = getWindow();
        w.setStatusBarColor(bg);
        w.setNavigationBarColor(bg);
        if (!isNight()) w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(bg);
        web = new WebView(this);
        web.setBackgroundColor(bg);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));

        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        bar.setIndeterminate(false);
        FrameLayout.LayoutParams bl = new FrameLayout.LayoutParams(-1, dp(3), Gravity.TOP);
        root.addView(bar, bl);
        bar.setVisibility(View.GONE);

        offline = buildOffline(bg);
        offline.setVisibility(View.GONE);
        root.addView(offline, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        setupWeb();
        handleIntent(getIntent());
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
    }

    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    View buildOffline(int bg) {
        android.widget.LinearLayout box = new android.widget.LinearLayout(this);
        box.setOrientation(android.widget.LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(bg);
        box.setPadding(dp(32), dp(32), dp(32), dp(32));
        int fg = isNight() ? Color.rgb(235, 235, 235) : Color.rgb(20, 20, 20);
        android.widget.TextView t = new android.widget.TextView(this);
        t.setText("مفيش اتصال بالإنترنت");
        t.setTextSize(20);
        t.setTextColor(fg);
        t.setGravity(Gravity.CENTER);
        android.widget.TextView s = new android.widget.TextView(this);
        s.setText("اتأكد من الشبكة وجرّب تاني");
        s.setTextSize(15);
        s.setTextColor(Color.GRAY);
        s.setGravity(Gravity.CENTER);
        s.setPadding(0, dp(8), 0, dp(24));
        android.widget.Button b = new android.widget.Button(this);
        b.setText("إعادة المحاولة");
        b.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { offline.setVisibility(View.GONE); web.reload(); }
        });
        box.addView(t);
        box.addView(s);
        box.addView(b, new android.widget.LinearLayout.LayoutParams(-2, -2));
        return box;
    }

    void setupWeb() {
        WebSettings st = web.getSettings();
        st.setJavaScriptEnabled(true);
        st.setDomStorageEnabled(true);
        st.setDatabaseEnabled(true);
        st.setMediaPlaybackRequiresUserGesture(false);
        st.setAllowFileAccess(false);
        st.setAllowContentAccess(true);
        st.setLoadWithOverviewMode(true);
        st.setUseWideViewPort(true);
        st.setSupportZoom(false);
        st.setSupportMultipleWindows(false);
        st.setJavaScriptCanOpenWindowsAutomatically(true);
        st.setCacheMode(WebSettings.LOAD_DEFAULT);
        st.setUserAgentString(st.getUserAgentString() + " AiWayApp/1.0");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "AiWayNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return route(url);
            }

            @Override
            public void onPageStarted(WebView v, String url, Bitmap fav) {
                bar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageCommitVisible(WebView v, String url) {
                injectToken(v, url);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                injectToken(v, url);
                bar.setVisibility(View.GONE);
                CookieManager.getInstance().flush();
                if (pendingShare != null) deliverShare();
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) offline.setVisibility(View.VISIBLE);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView v, int p) {
                bar.setProgress(p);
                if (p >= 100) bar.setVisibility(View.GONE);
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                String[] acc = params.getAcceptTypes();
                if (acc != null && acc.length > 0 && acc[0] != null && acc[0].length() > 0 && acc[0].contains("/")) {
                    i.setType(acc.length == 1 ? acc[0] : "*/*");
                    if (acc.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, acc);
                }
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "اختار ملف"), REQ_FILES);
                } catch (ActivityNotFoundException e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest req) {
                ui.post(new Runnable() {
                    public void run() {
                        boolean audio = false;
                        for (String r : req.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) audio = true;
                        if (!audio) { req.deny(); return; }
                        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                            req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                        } else {
                            pendingPerm = req;
                            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                        }
                    }
                });
            }
        });

        web.setDownloadListener(new DownloadListener() {
            public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
                if (url.startsWith("blob:")) {
                    // Fallback: the page bridge (js/app.js) normally handles blob downloads itself.
                    String js = "(async()=>{try{const b=await (await fetch('" + url.replace("'", "\\'") + "')).blob();"
                            + "const r=new FileReader();r.onload=()=>AiWayNative.save(window.__AIWAY_TOK,'download',b.type||'application/octet-stream',String(r.result).split(',')[1],false);"
                            + "r.readAsDataURL(b)}catch(e){AiWayNative.toast(window.__AIWAY_TOK,'تعذر تنزيل الملف')}})()";
                    web.evaluateJavascript(js, null);
                    return;
                }
                if (url.startsWith("data:")) {
                    int c = url.indexOf(',');
                    String meta = url.substring(5, Math.max(5, c));
                    String m = meta.split(";")[0];
                    if (meta.contains("base64")) saveFile("download", m, url.substring(c + 1), false);
                    return;
                }
                try {
                    DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                    String name = URLUtil.guessFileName(url, cd, mime);
                    r.setMimeType(mime);
                    r.addRequestHeader("User-Agent", ua);
                    String ck = CookieManager.getInstance().getCookie(url);
                    if (ck != null) r.addRequestHeader("Cookie", ck);
                    r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                    ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
                    toast("بدأ تنزيل " + name);
                } catch (Exception e) {
                    openExternal(url);
                }
            }
        });
    }

    boolean route(String url) {
        Uri u = Uri.parse(url);
        String scheme = u.getScheme() == null ? "" : u.getScheme();
        if (("https".equals(scheme) || "http".equals(scheme)) && HOST.equalsIgnoreCase(u.getHost())) return false;
        if ("blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)) return false;
        if ("intent".equals(scheme)) {
            try {
                Intent i = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                startActivity(i);
            } catch (Exception e) {
                String fb = null;
                try { fb = Intent.parseUri(url, Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url"); } catch (Exception ignored) {}
                if (fb != null) openExternal(fb);
            }
            return true;
        }
        openExternal(url);
        return true;
    }

    void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) {
            toast("مفيش تطبيق يفتح الرابط ده");
        }
    }

    void toast(final String s) {
        ui.post(new Runnable() { public void run() { Toast.makeText(MainActivity.this, s, Toast.LENGTH_SHORT).show(); } });
    }

    static String cleanName(String n) {
        if (n == null || n.trim().isEmpty()) n = "download";
        n = n.replaceAll("[\\\\/:*?\"<>|\\u0000-\\u001f]", "_").trim();
        if (n.length() > 120) n = n.substring(n.length() - 120);
        return n;
    }

    static String extFor(String mime) {
        if (mime == null) return "";
        String e = android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(mime.split(";")[0].trim());
        return e == null ? "" : "." + e;
    }

    /** Writes base64 bytes into Downloads/AiWay and optionally opens the file. */
    void saveFile(String name, String mime, String b64, boolean open) {
        name = cleanName(name);
        if (mime == null || mime.isEmpty()) mime = "application/octet-stream";
        mime = mime.split(";")[0].trim().toLowerCase(java.util.Locale.ROOT);
        String lower = name.toLowerCase(java.util.Locale.ROOT);
        if (mime.equals("application/vnd.android.package-archive") || lower.matches(".*\\.(apk|apks|xapk|aab|dex|jar)$")) {
            toast("الملف ده نوعه ممنوع لأسباب أمان");
            return;
        }
        // Only hand types that are safe to view to another app; everything else is just saved.
        if (open && !mime.matches("image/.*|audio/.*|video/.*|text/plain|text/csv|application/pdf|application/json|"
                + "application/vnd\\.openxmlformats-officedocument\\..*|application/msword|application/vnd\\.ms-.*")) open = false;
        if (!name.contains(".")) name += extFor(mime);
        if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            pendingSave = new String[]{name, mime, b64, open ? "1" : ""};
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORAGE);
            return;
        }
        try {
            byte[] data = Base64.decode(b64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver cr = getContentResolver();
                ContentValues cv = new ContentValues();
                cv.put("_display_name", name);
                cv.put("mime_type", mime);
                cv.put("relative_path", Environment.DIRECTORY_DOWNLOADS + "/AiWay");
                cv.put("is_pending", 1);
                Uri uri = cr.insert(Uri.parse("content://media/external/downloads"), cv);
                if (uri == null) throw new Exception("insert failed");
                OutputStream os = cr.openOutputStream(uri);
                os.write(data);
                os.close();
                ContentValues done = new ContentValues();
                done.put("is_pending", 0);
                cr.update(uri, done, null, null);
                afterSave(uri, mime, name, open);
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "AiWay");
                dir.mkdirs();
                File f = new File(dir, name);
                String base = name, ext = "";
                int dot = name.lastIndexOf('.');
                if (dot > 0) { base = name.substring(0, dot); ext = name.substring(dot); }
                for (int i = 1; f.exists(); i++) f = new File(dir, base + " (" + i + ")" + ext);
                FileOutputStream fo = new FileOutputStream(f);
                fo.write(data);
                fo.close();
                final String fm = mime, fn = f.getName();
                final boolean fo2 = open;
                MediaScannerConnection.scanFile(this, new String[]{f.getAbsolutePath()}, new String[]{mime},
                        new MediaScannerConnection.OnScanCompletedListener() {
                            public void onScanCompleted(String p, Uri uri) { afterSave(uri, fm, fn, fo2); }
                        });
            }
        } catch (Exception e) {
            toast("تعذر حفظ الملف: " + e.getMessage());
        }
    }

    void afterSave(final Uri uri, final String mime, final String name, final boolean open) {
        ui.post(new Runnable() {
            public void run() {
                if (open && uri != null) {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, mime);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { startActivity(i); return; } catch (ActivityNotFoundException ignored) {}
                }
                Toast.makeText(MainActivity.this, "اتحفظ في التنزيلات/AiWay: " + name, Toast.LENGTH_LONG).show();
            }
        });
    }

    /** Methods the page calls through window.AiWayNative. */
    class Bridge {
        @JavascriptInterface
        public void save(final String tok, final String name, final String mime, final String b64, final boolean open) {
            if (!ok(tok)) return;
            ui.post(new Runnable() { public void run() { saveFile(name, mime, b64, open); } });
        }

        @JavascriptInterface
        public void toast(String tok, String s) { if (ok(tok)) MainActivity.this.toast(s); }

        @JavascriptInterface
        public void share(final String tok, final String text) {
            if (!ok(tok)) return;
            ui.post(new Runnable() {
                public void run() {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_TEXT, text);
                    try { startActivity(Intent.createChooser(i, "مشاركة")); } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public String version() { return VERSION; }
    }

    void handleIntent(Intent i) {
        if (i != null && Intent.ACTION_SEND.equals(i.getAction()) && "text/plain".equals(i.getType())) {
            pendingShare = i.getStringExtra(Intent.EXTRA_TEXT);
        }
    }

    void deliverShare() {
        String t = pendingShare;
        pendingShare = null;
        String js = "(function(t){var i=document.getElementById('in');if(!i)return;i.value=t;i.dispatchEvent(new Event('input',{bubbles:true}));i.focus()})("
                + org.json.JSONObject.quote(t) + ")";
        web.evaluateJavascript(js, null);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        handleIntent(i);
        if (pendingShare != null) deliverShare();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILES) {
            if (fileCb == null) return;
            Uri[] out = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    out = new Uri[n];
                    for (int k = 0; k < n; k++) out[k] = data.getClipData().getItemAt(k).getUri();
                } else if (data.getData() != null) {
                    out = new Uri[]{data.getData()};
                }
            }
            fileCb.onReceiveValue(out);
            fileCb = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
        if (req == REQ_MIC && pendingPerm != null) {
            if (ok) pendingPerm.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pendingPerm.deny();
            pendingPerm = null;
        } else if (req == REQ_STORAGE && pendingSave != null) {
            String[] p = pendingSave;
            pendingSave = null;
            if (ok) saveFile(p[0], p[1], p[2], "1".equals(p[3]));
            else toast("محتاج إذن التخزين عشان أحفظ الملف");
        }
    }

    @Override
    public void onBackPressed() {
        if (offline.getVisibility() == View.VISIBLE) { super.onBackPressed(); return; }
        // Let the page close its own overlays first (Escape), then fall back to history.
        web.evaluateJavascript("window.AiWayBack?AiWayBack():'none'",
                new ValueCallback<String>() {
                    public void onReceiveValue(String r) {
                        if (r != null && r.contains("closed")) return;
                        if (web.canGoBack()) web.goBack();
                        else moveTaskToBack(true);
                    }
                });
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onPause() { web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }

    @Override
    protected void onDestroy() {
        if (web != null) { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); }
        super.onDestroy();
    }
}
