package ph.minetrack.mobile;

import java.net.URLEncoder;
import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import javax.net.ssl.SSLParameters;
import org.java_websocket.client.WebSocketClient;
import org.java_websocket.drafts.Draft_6455;
import org.java_websocket.handshake.ServerHandshake;

final class LiveSocket extends WebSocketClient {
    interface Receiver { void deliver(LiveSocket sender, String kind, String data); }
    private final Receiver receiver;
    private static URI endpoint(String host, String key) {
        try {
            return URI.create("wss://ws.eulerstream.com/?uniqueId=" + URLEncoder.encode(host, "UTF-8")
                + "&apiKey=" + URLEncoder.encode(key, "UTF-8")
                + "&features.schemaVersion=v2&features.bundleEvents=true&features.rawMessages=false");
        } catch (UnsupportedEncodingException e) { throw new IllegalStateException(); }
    }
    LiveSocket(String host, String key, Receiver receiver) {
        // Use the standard empty subprotocol offered by the library for plain WebSocket connections.
        super(endpoint(host,key), new Draft_6455(Collections.emptyList(), 8 * 1024 * 1024), null, 15000);
        this.receiver = receiver;
        setConnectionLostTimeout(40);
    }
    @Override protected void onSetSSLParameters(SSLParameters parameters) {
        parameters.setEndpointIdentificationAlgorithm("HTTPS");
    }
    @Override public void onOpen(ServerHandshake handshake) { receiver.deliver(this, "open", ""); }
    @Override public void onMessage(ByteBuffer bytes) { onMessage(StandardCharsets.UTF_8.decode(bytes).toString()); }
    @Override public void onMessage(String body) {
        if (body.length() > 8 * 1024 * 1024) { close(1009); return; }
        // No URL, credentials, server close reason, or exception details enter the UI or logs.
        receiver.deliver(this, "frame", body);
    }
    @Override public void onClose(int code, String reason, boolean remote) {
        receiver.deliver(this, "closed", Integer.toString(code));
    }
    @Override public void onError(Exception ignored) { receiver.deliver(this, "error", ""); }
}
