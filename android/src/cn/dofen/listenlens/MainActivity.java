package cn.dofen.listenlens;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String HOST = "listenlens.invalid";
    private static final String ENTRY = "https://" + HOST + "/index.html";
    private static final int PICK_HISTORY = 12;
    private ValueCallback<Uri[]> selectedFiles;
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        int paper = Color.rgb(247, 246, 242);
        getWindow().setStatusBarColor(paper);
        getWindow().setNavigationBarColor(paper);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

        web = new WebView(this);
        web.setBackgroundColor(paper);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(paper);
        frame.addView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame() && localFrame(request.getUrl())) return false;
                return !isAppUrl(request.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!request.isForMainFrame() && (localFrame(url) || "data".equals(url.getScheme())
                        || "blob".equals(url.getScheme()))) return null;
                return bundledResource(url);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                finishSelection(null);
                selectedFiles = callback;
                // 不同文件提供方对 ZIP 与 JSON 的 MIME 标注差异较大。由导入器检查文件内容。
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                        params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(intent, PICK_HISTORY);
                } catch (ActivityNotFoundException unavailable) {
                    finishSelection(null);
                    Toast.makeText(MainActivity.this, R.string.file_picker_unavailable, Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });
        web.loadUrl(ENTRY);
    }

    private static boolean isAppUrl(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority());
    }

    private static boolean localFrame(Uri uri) {
        return "about:blank".equals(uri.toString()) || "about:srcdoc".equals(uri.toString());
    }

    private WebResourceResponse bundledResource(Uri uri) {
        if (isAppUrl(uri)) {
            List<String> parts = uri.getPathSegments();
            StringBuilder asset = new StringBuilder();
            for (String part : parts) {
                if (part.isEmpty() || part.equals(".") || part.equals("..") ||
                        part.indexOf('/') >= 0 || part.indexOf('\\') >= 0 || part.indexOf(0) >= 0) {
                    return missingResource();
                }
                if (asset.length() > 0) asset.append('/');
                asset.append(part);
            }
            String path = asset.length() == 0 ? "index.html" : asset.toString();
            try {
                InputStream data = getAssets().open(path);
                String mime = mimeFor(path);
                return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                        200, "OK", Collections.singletonMap("X-Content-Type-Options", "nosniff"), data);
            } catch (IOException missing) {
                return missingResource();
            }
        }
        return missingResource();
    }

    private static WebResourceResponse missingResource() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeFor(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "text/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        return "application/octet-stream";
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_HISTORY) return;
        ArrayList<Uri> files = new ArrayList<>();
        if (resultCode == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    addDocument(files, clip.getItemAt(i).getUri());
                }
            } else {
                addDocument(files, data.getData());
            }
        }
        finishSelection(files.isEmpty() ? null : files.toArray(new Uri[0]));
    }

    private static void addDocument(ArrayList<Uri> files, Uri uri) {
        if (uri != null && "content".equals(uri.getScheme()) && !files.contains(uri)) files.add(uri);
    }

    private void finishSelection(Uri[] files) {
        if (selectedFiles != null) {
            selectedFiles.onReceiveValue(files);
            selectedFiles = null;
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.dispatchEvent(new Event('listenlensback', {cancelable:true}))", result -> {
            if ("false".equals(result) || isFinishing() || isDestroyed()) return;
            if (web.canGoBack()) web.goBack();
            else finish();
        });
    }

    @Override
    protected void onDestroy() {
        finishSelection(null);
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
