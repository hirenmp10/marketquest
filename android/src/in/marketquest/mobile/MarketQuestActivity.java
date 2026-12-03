package in.marketquest.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/** The browser owns HTTPS, accounts, redirects and installed PWA behavior. */
public final class MarketQuestActivity extends Activity {
    private static final Uri SITE = Uri.parse("https://marketquest-two.vercel.app");

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int gap = (int) (20 * getResources().getDisplayMetrics().density);
        layout.setPadding(gap, gap, gap, gap);
        TextView message = new TextView(this);
        message.setText("MarketQuest opens in your browser. To install the web app, use your browser’s Add to Home screen option.");
        Button open = new Button(this);
        open.setText("Open MarketQuest");
        open.setOnClickListener(view -> launch());
        layout.addView(message);
        layout.addView(open);
        setContentView(layout);
        if (state == null) launch();
    }

    private void launch() {
        Intent intent = new Intent(Intent.ACTION_VIEW, SITE);
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        intent.putExtras(extras);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, "Install an HTTPS-capable browser first.", Toast.LENGTH_LONG).show();
        }
    }
}
