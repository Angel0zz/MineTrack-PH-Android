package ph.minetrack.mobile;

import org.java_websocket.drafts.Draft;
import org.java_websocket.drafts.Draft_6455;
import org.java_websocket.enums.HandshakeState;
import org.java_websocket.handshake.HandshakeImpl1Client;
import org.java_websocket.handshake.HandshakeImpl1Server;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import javax.net.ssl.SSLParameters;

// Exercise the exact client configuration in memory. Never contact Euler.
public class SocketCheck {
    public static void main(String[] args) throws Exception {
        ArrayList<String> events = new ArrayList<>();
        LiveSocket client = new LiveSocket("testhost", "fake&value+test", (sender,kind,data)->events.add(kind+"="+data));
        if (!client.getURI().getHost().equals("ws.eulerstream.com") ||
                !"wss".equals(client.getURI().getScheme()) ||
                !client.getURI().getRawQuery().contains("fake%26value%2Btest")) throw new AssertionError("Destination");
        SSLParameters params = new SSLParameters();
        client.onSetSSLParameters(params);
        if (!"HTTPS".equals(params.getEndpointIdentificationAlgorithm())) throw new AssertionError("TLS");
        Draft outgoing = client.getDraft();
        Draft server = new Draft_6455();
        HandshakeImpl1Client req = new HandshakeImpl1Client();
        req.setResourceDescriptor("/");
        req.put("Host","ws.eulerstream.com");
        outgoing.postProcessHandshakeRequestAsClient(req);
        if (server.acceptHandshakeAsServer(req) != HandshakeState.MATCHED) throw new AssertionError("Request");
        HandshakeImpl1Server response = new HandshakeImpl1Server();
        response.setHttpStatus((short)101);
        server.postProcessHandshakeResponseAsServer(req,response);
        if (outgoing.acceptHandshakeAsClient(req,response) != HandshakeState.MATCHED) throw new AssertionError("Response");
        client.onOpen(response);
        client.onMessage(ByteBuffer.wrap("test ✓".getBytes(StandardCharsets.UTF_8)));
        client.onError(new Exception("hidden"));
        client.onClose(4404,"hidden",true);
        if (!events.equals(Arrays.asList("open=", "frame=test ✓", "error=", "closed=4404"))) throw new AssertionError("Events");
        System.out.println("PASS offline WebSocket handshake, URL encoding, TLS configuration, UTF-8 and sanitized status");
    }
}
