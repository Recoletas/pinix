package dev.pinax.mobile;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLException;

// Only the two writer protocols. No arbitrary headers, cookies or redirects.
@CapacitorPlugin(name = "PinixModelConnection")
public final class PinixModelConnection extends Plugin {
    private final ExecutorService workers = Executors.newCachedThreadPool();
    private final ConcurrentHashMap<String, HttpsURLConnection> calls = new ConcurrentHashMap<>();

    @PluginMethod(returnType = PluginMethod.RETURN_CALLBACK)
    public void request(PluginCall call) {
        String id = call.getString("id");
        String key = call.getString("key");
        String body = call.getString("body");
        try {
            URL url = new URL(call.getString("url", ""));
            if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null ||
                id == null || key == null || key.contains("\n") || key.contains("\r")) {
                call.reject("INVALID");
                return;
            }
            HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(45000);
            connection.setRequestProperty("Accept", "application/json, text/event-stream");
            if (call.getBoolean("messages", false)) {
                connection.setRequestProperty("x-api-key", key);
                connection.setRequestProperty("anthropic-version", "2023-06-01");
            } else {
                connection.setRequestProperty("Authorization", "Bearer " + key);
            }
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Content-Type", "application/json");
            }
            calls.put(id, connection);
            call.setKeepAlive(true);
            workers.execute(() -> read(id, connection, body, call));
        } catch (IOException | IllegalArgumentException e) {
            call.reject("INVALID");
        }
    }

    private void read(String id, HttpsURLConnection connection, String body, PluginCall call) {
        JSObject result = new JSObject();
        try {
            if (body != null) {
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(bytes);
                }
            }
            int status = connection.getResponseCode();
            result.put("status", status);
            if (status >= 200 && status < 300) {
                boolean stream = String.valueOf(connection.getContentType()).contains("text/event-stream");
                try (InputStreamReader reader = new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8)) {
                    char[] chunk = new char[4096];
                    int count;
                    while (calls.containsKey(id) && (count = reader.read(chunk)) != -1) {
                        JSObject data = new JSObject();
                        data.put("stream", stream);
                        data.put("part", new String(chunk, 0, count));
                        call.resolve(data);
                    }
                }
            }
        } catch (SSLException e) {
            result.put("failure", "TLS");
        } catch (java.net.SocketTimeoutException e) {
            result.put("failure", "TIMEOUT");
        } catch (IOException e) {
            result.put("failure", "NETWORK");
        } finally {
            calls.remove(id);
            connection.disconnect();
            call.setKeepAlive(false);
            call.resolve(result);
        }
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        HttpsURLConnection connection = calls.remove(call.getString("id", ""));
        if (connection != null) workers.execute(connection::disconnect);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        for (HttpsURLConnection connection : calls.values()) workers.execute(connection::disconnect);
        calls.clear();
        workers.shutdown();
    }
}
