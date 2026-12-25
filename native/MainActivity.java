package ph.minetrack.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.EditText;
import android.widget.FrameLayout;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://minetrack.invalid/";
    private WebView page, slip;
    private PrinterManager printers;
    private android.print.PrintJob printJob;
    private boolean preparingPrint;
    private TrialStore trial;
    private final android.os.Handler trialHandler=new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable expiryCheck=new Runnable(){
      @Override public void run(){
        if(dead)return;
        if(trial.check()){
          disconnect();
          event("trial","Trial expired. Contact the provider for the full version. Viewing and exporting records remain available.");
        }
        trialHandler.postDelayed(this,1000);
      }
    };
    private Vault vault;
    private Workspace store;
    private volatile LiveSocket socket;
    private volatile boolean dead;
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private String exportText;
    private boolean choosing;
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        trial=new TrialStore(this);
        vault = new Vault(this);
        printers = new PrinterManager(this,text->event("notice",text));
        try { store = new Workspace(this); }
        catch (Exception e) {
            new AlertDialog.Builder(this).setMessage("Cannot open local records. Check available storage.")
                .setPositiveButton("Close",(d,i)->finish()).setCancelable(false).show();
            return;
        }
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(17,32,58));
        page = new WebView(this);
        root.addView(page);
        setContentView(root);
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets system = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.ime() | android.view.WindowInsets.Type.displayCutout());
                view.setPadding(system.left,system.top,system.right,system.bottom);
                return insets;
            });
            root.requestApplyInsets();
        }
        WebSettings prefs = page.getSettings();
        prefs.setAllowFileAccess(false);
        prefs.setAllowContentAccess(false);
        prefs.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        prefs.setJavaScriptEnabled(true);
        prefs.setSaveFormData(false);
        page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage ignored) { return true; }
        });
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String url = r.getUrl().toString();
                for (String name : new String[]{"index.html","app.js","app.css"}) {
                    if (!url.equals(ORIGIN+name)) continue;
                    String type = name.endsWith("js") ? "application/javascript" : name.endsWith("css") ? "text/css" : "text/html";
                    try { return new WebResourceResponse(type,"UTF-8",getAssets().open(name)); }
                    catch (IOException ignored) { break; }
                }
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        page.addJavascriptInterface(new Bridge(),"Phone");
        page.loadUrl(ORIGIN+"index.html");
        trialHandler.postDelayed(expiryCheck,1000);
    }
    private void event(String kind, String data) {
        runOnUiThread(() -> {
            if (!dead) page.evaluateJavascript("window.fromPhone && window.fromPhone("+JSONObject.quote(kind)+","+JSONObject.quote(data)+")",null);
        });
    }
    private synchronized void disconnect() {
        LiveSocket current = socket;
        socket = null;
        if (current != null) current.close();
        runOnUiThread(()->{if(!dead) page.setKeepScreenOn(false);});
    }
    private void incoming(LiveSocket sender,String kind,String data) {
        runOnUiThread(()->{
            if (dead || sender!=socket) return;
            if(trial.check()){disconnect();event("trial","Trial expired.");return;}
            if ("closed".equals(kind)) disconnect();
            event(kind,data);
        });
    }
    private synchronized boolean connect(String host) {
        if (trial.check() || dead || socket!=null || !host.matches("[a-z0-9._]{1,24}")) return false;
        try {
            socket = new LiveSocket(host,vault.read(),this::incoming);
            socket.connect();
            runOnUiThread(()->{if(!dead && socket!=null)page.setKeepScreenOn(true);});
            return true;
        } catch (Exception e) { disconnect(); return false; }
    }
    private void keyDialog() {
        if (dead || socket!=null) return;
        EditText field = new EditText(this);
        field.setHint("Euler API key");
        field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Euler API key")
            .setMessage("Use your own key. MineTrack encrypts it on this device.")
            .setView(field).setNegativeButton("Cancel",null)
            .setPositiveButton("Save",(d,i)->{
                boolean result=false;
                try { result=socket==null && vault.save(field.getText().toString().trim()); }
                catch(Exception ignored) { }
                field.setText("");
                event("notice",result?"Key saved on this device.":"Could not save. Check your key and device security.");
            }).create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
    }
    private final class Bridge {
        @JavascriptInterface public String load() {
            try { return store.load(); } catch(Exception e){ return ""; }
        }
        @JavascriptInterface public boolean commit(String delta) {
            try { if(!trial.allowCommit(delta,store.load()))return false; store.write(delta); return true; } catch(Exception e){ return false; }
        }
        @JavascriptInterface public String trialStatus(){return trial.status();}
        @JavascriptInterface public boolean saved() { return vault.saved(); }
        @JavascriptInterface public void setup() { runOnUiThread(MainActivity.this::keyDialog); }
        @JavascriptInterface public boolean removeKey() { return socket==null && vault.remove(); }
        @JavascriptInterface public boolean start(String host) { return connect(host); }
        @JavascriptInterface public void stop() { disconnect(); }
        @JavascriptInterface public void document(String kind, String text) {
            runOnUiThread(()->choose(kind,text));
        }
        @JavascriptInterface public void printerSettings() {
            runOnUiThread(()->printers.settings(()->{},()->print("<html><body>MineTrack PH<br>CLAIM TICKET TEST<br>Item 0023<br>PHP 149.50</body></html>",58)));
        }
        @JavascriptInterface public void printTicket(String html,String text,int mm) {
            if(printers.ble())printers.printText(text);
            else runOnUiThread(()->print(html,mm==80?80:58));
        }
        @JavascriptInterface public void printSlip(String html,int mm) {
            runOnUiThread(()->print(html,mm==80?80:58));
        }
    }
    private void choose(String kind,String text) {
        if (dead || choosing) return;
        boolean restore = "restore".equals(kind);
        boolean csv = "csv".equals(kind);
        Intent intent = new Intent(restore?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(restore?"*/*":csv?"text/csv":"application/json");
        if (!restore) intent.putExtra(Intent.EXTRA_TITLE,"MineTrack-"+System.currentTimeMillis()+(csv?".csv":".json"));
        exportText = restore?null:text;
        choosing = true;
        try { startActivityForResult(intent,restore?22:21); }
        catch (Exception e) { choosing=false; exportText=null; event("notice","No document picker available."); }
    }
    @Override protected void onActivityResult(int request,int result,Intent response) {
        super.onActivityResult(request,result,response);
        if (request!=21 && request!=22) return;
        String text=exportText;
        exportText=null;
        choosing=false;
        Uri uri=response==null?null:response.getData();
        if (result!=RESULT_OK || uri==null || !"content".equals(uri.getScheme())) {
            event("notice","File selection cancelled."); return;
        }
        files.execute(()->{
            try {
                if(request==21) {
                    if(text==null) throw new IOException();
                    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                        out.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                    event("notice","File saved.");
                } else {
                    try(InputStream in=getContentResolver().openInputStream(uri);
                        ByteArrayOutputStream buf=new ByteArrayOutputStream()) {
                        byte[] chunk=new byte[16384];
                        for(int n;(n=in.read(chunk))!=-1;) {
                            if(buf.size()+n>16*1024*1024)throw new IOException();
                            buf.write(chunk,0,n);
                        }
                        event("restore",buf.toString("UTF-8"));
                    }
                }
            }catch(Exception ignored){event("notice","File unavailable. Check permissions, storage and the 16 MB restore limit.");}
        });
    }
    private void print(String html,int width) {
        if(dead) return;
        if(preparingPrint || (printJob!=null&&!printJob.isCompleted()&&!printJob.isCancelled()&&!printJob.isFailed())){
            event("notice","Print dialog or job already active. No duplicate sent.");return;
        }
        preparingPrint=true;
        if(slip!=null) slip.destroy();
        WebView view=slip=new WebView(this);
        view.getSettings().setJavaScriptEnabled(true);
        view.layout(0,0,Math.round(width*96/25.4f),100);
        view.getSettings().setBlockNetworkLoads(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView web,String url) {
                if(dead || web!=slip)return;
                web.evaluateJavascript("Math.ceil(document.body.getBoundingClientRect().height)",height->{
                try{
                    double cssHeight=Double.parseDouble(height);
                    int heightMils=TicketLayout.heightMils(cssHeight);
                    PrintManager manager=(PrintManager)getSystemService(PRINT_SERVICE);
                    PrintAttributes.MediaSize size=new PrintAttributes.MediaSize("slip"+width,width+" mm",Math.round(width*1000/25.4f),heightMils);
                    PrintAttributes attrs=new PrintAttributes.Builder().setMediaSize(size)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
                    printJob=manager.print("MineTrack slip",web.createPrintDocumentAdapter("MineTrack slip"),attrs);
                    if(printJob==null)
                        throw new IllegalStateException();
                }catch(Exception e){event("notice","Printing unavailable. The sale is saved.");}finally{preparingPrint=false;}
                });
            }
        });
        view.loadDataWithBaseURL(null,html,"text/html","UTF-8",null);
    }
    @Override public void onBackPressed() {
        if(page==null){finish();return;}
        page.evaluateJavascript("window.backPressed ? window.backPressed() : false",handled->{
            if (!"true".equals(handled))moveTaskToBack(true);
        });
    }
    @Override protected void onDestroy() {
        dead=true;
        trialHandler.removeCallbacks(expiryCheck);
        if(printers!=null)printers.close();
        disconnect();
        files.shutdownNow();
        if(page!=null){page.removeJavascriptInterface("Phone");page.destroy();}
        if(slip!=null)slip.destroy();
        if(store!=null)store.close();
        super.onDestroy();
    }
}