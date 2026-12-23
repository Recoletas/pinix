package dev.pinax.mobile;

import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import androidx.annotation.RequiresApi;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PinixDocuments.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N_MR1 && !getPackageName().endsWith(".imeprobe")) {
            getBridge().execute(this::publishWritingShortcuts);
        }
    }

    @RequiresApi(Build.VERSION_CODES.N_MR1)
    private void publishWritingShortcuts() {
        ShortcutManager manager = getSystemService(ShortcutManager.class);
        List<ShortcutInfo> missing = new ArrayList<>();
        missing.add(shortcut("assistant", R.string.writing_assistant, R.drawable.shortcut_assistant, 0));
        missing.add(shortcut("draw", R.string.writing_draw, R.drawable.shortcut_draw, 1));
        for (ShortcutInfo existing : manager.getDynamicShortcuts()) {
            missing.removeIf(item -> item.getId().equals(existing.getId()));
        }
        if (!missing.isEmpty()) manager.addDynamicShortcuts(missing);
    }

    @RequiresApi(Build.VERSION_CODES.N_MR1)
    private ShortcutInfo shortcut(String tool, int title, int icon, int rank) {
        // Explicit targets reuse the existing editor task. No URL handler is exported.
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("pinix://writing/" + tool), this, MainActivity.class);
        return new ShortcutInfo.Builder(this, tool)
            .setShortLabel(getString(title))
            .setIcon(Icon.createWithResource(this, icon))
            .setRank(rank)
            .setIntent(open)
            .build();
    }
}
