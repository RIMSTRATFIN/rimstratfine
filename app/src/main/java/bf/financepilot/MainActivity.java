package bf.financepilot;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/**
 * FINANCE PILOT — une seule vue web :
 *  - le simulateur hors ligne, embarqué (assets/www) ;
 *  - l'espace professionnel, chargé depuis le serveur choisi dans l'application.
 * Les liens vers un autre site (sources réglementaires, exports) s'ouvrent dans le navigateur.
 */
public class MainActivity extends Activity {

    private static final String ACCUEIL = "file:///android_asset/www/index.html";
    private WebView vue;
    private String hoteServeur;

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        vue = new WebView(this);
        setContentView(vue);

        WebSettings r = vue.getSettings();
        r.setJavaScriptEnabled(true);
        r.setDomStorageEnabled(true);
        r.setDatabaseEnabled(true);
        r.setAllowFileAccess(true);
        r.setAllowContentAccess(false);
        r.setSupportMultipleWindows(false);
        r.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        r.setUserAgentString(r.getUserAgentString() + " FinancePilotAndroid/3.1.0");

        vue.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return dirige(v, req.getUrl());
            }

            @Override
            public void onPageStarted(WebView v, String url, Bitmap icone) {
                Uri u = Uri.parse(url);
                if (("http".equals(u.getScheme()) || "https".equals(u.getScheme())) && hoteServeur == null) {
                    hoteServeur = u.getHost();
                }
            }
        });
        vue.setDownloadListener((url, ua, contenu, type, taille) -> ouvrirAilleurs(Uri.parse(url)));

        if (etat != null) {
            hoteServeur = etat.getString("hote");
            vue.restoreState(etat);
        } else {
            vue.loadUrl(ACCUEIL);
        }
    }

    /** true = la vue web ne charge pas l'adresse (elle part vers une autre application). */
    private boolean dirige(WebView v, Uri u) {
        String schema = u.getScheme() == null ? "" : u.getScheme();
        if ("file".equals(schema)) {
            hoteServeur = null;
            return false;
        }
        if ("http".equals(schema) || "https".equals(schema)) {
            String courante = v.getUrl();
            boolean depuisAccueil = courante == null || courante.startsWith("file:");
            if (depuisAccueil) {
                hoteServeur = u.getHost();   // l'espace professionnel choisi dans l'application
                return false;
            }
            if (hoteServeur != null && hoteServeur.equals(u.getHost())) {
                return false;
            }
        }
        ouvrirAilleurs(u);
        return true;
    }

    private void ouvrirAilleurs(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Aucune application pour ouvrir ce lien", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle etat) {
        super.onSaveInstanceState(etat);
        etat.putString("hote", hoteServeur);
        vue.saveState(etat);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (vue.canGoBack()) {
            vue.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        vue.destroy();
        super.onDestroy();
    }
}
