package dev.pinax.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;

/** Save one staged export to the document chosen by the author. */
@CapacitorPlugin(name = "PinixDocuments")
public class PinixDocuments extends Plugin {
    @PluginMethod
    public void saveAs(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        startActivityForResult(call, intent, "destination");
    }

    @ActivityCallback
    private void destination(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            JSObject canceled = new JSObject();
            canceled.put("canceled", true);
            call.resolve(canceled);
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            call.reject("未取得可写的文档位置。");
            return;
        }
        // Only accept a cache ticket. No document contents in activity state or IPC path arguments.
        UUID ticket;
        try {
            ticket = UUID.fromString(call.getString("ticket", ""));
        } catch (IllegalArgumentException e) {
            call.reject("导出任务缺少文件编号。", e);
            return;
        }
        getBridge().execute(() -> {
            File file = new File(getContext().getCacheDir(), "exports/" + ticket);
            try (FileInputStream input = new FileInputStream(file);
                 OutputStream output = getContext().getContentResolver().openOutputStream(uri)) {
                if (output == null) throw new IOException("Cannot open document");
                byte[] buffer = new byte[65536];
                int length;
                while ((length = input.read(buffer)) != -1) output.write(buffer, 0, length);
            } catch (IOException | SecurityException e) {
                call.reject("文件未写完，请检查可用空间或换一个位置。", e);
                return;
            }
            call.resolve();
        });
    }
}
