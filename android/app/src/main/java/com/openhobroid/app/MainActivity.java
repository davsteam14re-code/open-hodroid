package com.openhodroid.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;

/**
 * open HoDroid - painel no celular.
 * Abre o painel web servido pelo open HoDroid (no celular ou em outro aparelho da casa).
 */
public class MainActivity extends Activity {
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient());
        SharedPreferences prefs = getSharedPreferences("ohd", MODE_PRIVATE);
        String url = prefs.getString("server_url", null);
        if (url == null) {
            askUrl(prefs);
        } else {
            web.loadUrl(url);
        }
    }

    private void askUrl(final SharedPreferences prefs) {
        final EditText input = new EditText(this);
        input.setText("http://10.0.0.180:8780");
        new AlertDialog.Builder(this)
                .setTitle("Endereço do servidor")
                .setMessage("IP do aparelho que roda o open HoDroid")
                .setView(input)
                .setCancelable(false)
                .setPositiveButton("Abrir", (d, w) -> {
                    String u = input.getText().toString().trim();
                    prefs.edit().putString("server_url", u).apply();
                    web.loadUrl(u);
                })
                .show();
    }
}
