package in.marketquest.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import java.net.URI;

/** The browser owns HTTPS, account cookies, OAuth redirects and the installed PWA. */
public final class MarketQuestActivity extends Activity {
    private static final String STORE = "marketquest";
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        int gap = (int)(20 * getResources().getDisplayMetrics().density);
        form.setPadding(gap, gap, gap, gap);
        TextView label = new TextView(this);
        label.setText("Enter the permanent MarketQuest HTTPS address supplied by your workspace owner.");
        EditText field = new EditText(this);
        field.setInputType(17);
        field.setSingleLine(true);
        field.setHint("https://");
        String saved = getSharedPreferences(STORE, MODE_PRIVATE).getString("origin", "");
        field.setText(saved);
        Button open = new Button(this);
        open.setText("Open MarketQuest");
        open.setOnClickListener(v -> {
            try {
                URI uri = new URI(field.getText().toString().trim());
                if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null ||
                    uri.getPort() != -1 || uri.getQuery() != null || uri.getFragment() != null ||
                    (!uri.getPath().isEmpty() && !uri.getPath().equals("/"))) throw new IllegalArgumentException();
                String origin = "https://" + uri.getHost();
                if (launch(origin)) getSharedPreferences(STORE, MODE_PRIVATE).edit().putString("origin",origin).apply();
            } catch (Exception invalid) { field.setError("Use the HTTPS origin without a path, port or login details."); }
        });
        form.addView(label); form.addView(field); form.addView(open); setContentView(form);
        if (state == null && !saved.isEmpty()) launch(saved);
    }
    private boolean launch(String origin) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(origin));
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        intent.putExtras(extras);
        try { startActivity(intent); return true; }
        catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Install an HTTPS-capable browser first.", Toast.LENGTH_LONG).show();
            return false;
        }
    }
}
