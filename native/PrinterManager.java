package ph.minetrack.mobile;
import android.Manifest;
import android.app.*;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.os.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

final class PrinterManager {
 interface Reporter{void report(String text);}
 final Activity activity; final Reporter reporter;
 final Handler ui=new Handler(Looper.getMainLooper());
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 final AtomicBoolean busy=new AtomicBoolean();
 final Map<String,BluetoothDevice> devices=new LinkedHashMap<>();
 final List<String> details=new ArrayList<>();
 BluetoothGatt gatt; BluetoothGattCharacteristic ctrl,data;
 volatile CountDownLatch latch; volatile boolean success,connected;
 volatile int mtu=23;
 BluetoothLeScanner scanner;
 ScanCallback scan;
 TextView status;
 Spinner choice;
 List<String> ids=new ArrayList<>();
 static final UUID CTRL=UUID.fromString("0000ae01-0000-1000-8000-00805f9b34fb"),DATA=UUID.fromString("0000ae03-0000-1000-8000-00805f9b34fb");
 PrinterManager(Activity a,Reporter r){activity=a;reporter=r;}
 String target(){return activity.getSharedPreferences("printer",0).getString("target","system");}
 boolean ble(){return !"system".equals(target());}
 boolean allowed(){
  if(Build.VERSION.SDK_INT>=31)return activity.checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)==PackageManager.PERMISSION_GRANTED&&activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED;
  return activity.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
 }
 void info(String text){ui.post(()->{if(status!=null)status.setText(text);reporter.report(text);});}
 void task(Runnable action){
  if(!busy.compareAndSet(false,true)){info("Printer operation running. No job queued.");return;}
  worker.execute(()->{try{action.run();}catch(Exception e){disconnect();info("Printer failed. Check Bluetooth, permissions and partial output before reconnecting.");}finally{busy.set(false);}});
 }
 void settings(Runnable test,Runnable system){
  LinearLayout body=new LinearLayout(activity);body.setOrientation(1);body.setPadding(24,8,24,8);
  status=new TextView(activity);status.setText("System print uses Android print services. BLE supports MXW01 only. Classic Bluetooth/SPP and other mini protocols are unsupported. MXW01 uses 384 dots; no cutter or physical completion telemetry.");
  body.addView(status);
  choice=new Spinner(activity);body.addView(choice);refresh();
  add(body,"Request Bluetooth permission",()->{
   if(!allowed())activity.requestPermissions(Build.VERSION.SDK_INT>=31?new String[]{Manifest.permission.BLUETOOTH_SCAN,Manifest.permission.BLUETOOTH_CONNECT}:new String[]{Manifest.permission.ACCESS_FINE_LOCATION},81);
   else info("Bluetooth permissions granted.");
  });
  add(body,"Discover BLE printers",this::discover);
  add(body,"Select / Connect / Reconnect",()->{
   if(busy.get()){info("Wait for the current operation.");return;}
   int i=choice.getSelectedItemPosition();if(i<0||i>=ids.size())return;
   String id=ids.get(i);
   if("system".equals(id)){disconnect();activity.getSharedPreferences("printer",0).edit().putString("target",id).apply();info("Android print service selected. Choose the printer in the print dialog.");return;}
   task(()->connect(id));
  });
  add(body,"Test print",()->new AlertDialog.Builder(activity).setMessage("Print one sample ticket?").setPositiveButton("Print",(d,i)->{if(ble())printText("MineTrack PH\nCLAIM TICKET TEST\nItem 0023\nPHP 149.50");else system.run();}).setNegativeButton("Cancel",null).show());
  add(body,"Feed 60 lines (MXW01)",()->{if(!ble()){info("Feed is unavailable through Android print services.");return;}new AlertDialog.Builder(activity).setMessage("Feed 60 raster lines?").setPositiveButton("Feed",(d,i)->task(()->send(Bitmap.createBitmap(384,60,Bitmap.Config.ARGB_8888),true))).setNegativeButton("Cancel",null).show();});
  add(body,"Status / GATT details",()->info((connected?"BLE connected":"BLE disconnected")+"\n"+String.join("\n",details)));
  add(body,"Disconnect",()->{if(busy.get()){info("Wait for the print to finish.");return;}disconnect();info("Disconnected. Reconnect before BLE printing.");});
  ScrollView scroll=new ScrollView(activity);scroll.addView(body);
  new AlertDialog.Builder(activity).setTitle("Printer Settings").setView(scroll).setPositiveButton("Close",null).show();
 }
 void add(LinearLayout body,String name,Runnable action){Button b=new Button(activity);b.setText(name);b.setOnClickListener(v->action.run());body.addView(b);}
 void refresh(){
  ids=new ArrayList<>();ids.add("system");ids.addAll(devices.keySet());List<String> names=new ArrayList<>();names.add("Android print service / PDF");
  for(String id:devices.keySet())names.add(devices.get(id).getName()+" · "+id);
  choice.setAdapter(new ArrayAdapter<String>(activity,android.R.layout.simple_spinner_dropdown_item,names));
  int selected=ids.indexOf(target());if(selected>=0)choice.setSelection(selected);
 }
 void discover(){
  if(!allowed()){info("Grant Bluetooth permission, then discover again. Android 9–11 may also require Location enabled.");return;}
  if(!busy.compareAndSet(false,true)){info("Printer operation running.");return;}
  try{
   BluetoothManager manager=(BluetoothManager)activity.getSystemService(Context.BLUETOOTH_SERVICE);
   BluetoothAdapter adapter=manager.getAdapter();
   if(adapter==null||!adapter.isEnabled())throw new IllegalStateException();
   scanner=adapter.getBluetoothLeScanner();devices.clear();
   scan=new ScanCallback(){
    @Override public void onScanResult(int type,ScanResult result){devices.put(result.getDevice().getAddress(),result.getDevice());}
    @Override public void onScanFailed(int code){info("BLE discovery failed ("+code+"). Check adapter and permissions.");}
   };
   scanner.startScan(scan);info("Discovering BLE for six seconds…");
   ui.postDelayed(()->{try{scanner.stopScan(scan);refresh();info(devices.size()+" BLE devices found. Confirm your physical printer model before connecting.");}catch(Exception e){info("Discovery unavailable.");}finally{scan=null;busy.set(false);}},6000);
  }catch(Exception e){busy.set(false);info("Bluetooth unavailable. Enable it and check permissions.");}
 }
 void signal(boolean ok){success=ok;CountDownLatch l=latch;if(l!=null)l.countDown();}
 void waitFor()throws Exception{if(!latch.await(20,TimeUnit.SECONDS)||!success)throw new IllegalStateException();}
 void prepare(){latch=new CountDownLatch(1);success=false;}
 final BluetoothGattCallback callback=new BluetoothGattCallback(){
  @Override public void onConnectionStateChange(BluetoothGatt g,int code,int state){
   if(g!=gatt)return;connected=code==0&&state==BluetoothProfile.STATE_CONNECTED;
   signal(connected);if(!connected)info("BLE disconnected. Check partial output; reconnect manually.");
  }
  @Override public void onMtuChanged(BluetoothGatt g,int value,int code){if(g!=gatt)return;mtu=value;signal(code==0);}
  @Override public void onServicesDiscovered(BluetoothGatt g,int code){if(g==gatt)signal(code==0);}
 };
 void connect(String id){
  try{
   if(!allowed())throw new IllegalStateException();
   disconnect();BluetoothDevice device=devices.get(id);if(device==null)throw new IllegalStateException();
   prepare();gatt=device.connectGatt(activity,false,callback,BluetoothDevice.TRANSPORT_LE);waitFor();
   prepare();if(!gatt.requestMtu(185))throw new IllegalStateException();waitFor();
   prepare();if(!gatt.discoverServices())throw new IllegalStateException();waitFor();
   details.clear();ctrl=null;data=null;
   for(BluetoothGattService service:gatt.getServices()){
    for(BluetoothGattCharacteristic c:service.getCharacteristics())details.add(service.getUuid()+" / "+c.getUuid()+" properties "+c.getProperties());
    String s=service.getUuid().toString();
    if(s.equals("0000ae30-0000-1000-8000-00805f9b34fb")||s.equals("0000af30-0000-1000-8000-00805f9b34fb")){
     ctrl=service.getCharacteristic(CTRL);data=service.getCharacteristic(DATA);
    }
   }
   if(ctrl==null||data==null||mtu<27||(ctrl.getProperties()&4)==0||(data.getProperties()&4)==0){disconnect();info("Inspection only: unsupported protocol, GATT properties or MTU.\n"+String.join("\n",details));return;}
   activity.getSharedPreferences("printer",0).edit().putString("target",id).apply();
   info("MXW01 connected · Fixed 384-dot raster and blank feed. Physical output unverified.");
  }catch(Exception e){disconnect();info("Connection failed. Grant permissions, close other printer apps and discover/reconnect.");}
 }
 void write(BluetoothGattCharacteristic c,byte[] value)throws Exception{
  if(!connected||gatt==null)throw new IllegalStateException();
  if(Build.VERSION.SDK_INT>=33){if(gatt.writeCharacteristic(c,value,BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE)!=BluetoothStatusCodes.SUCCESS)throw new IllegalStateException();}
  else{c.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE);c.setValue(value);if(!gatt.writeCharacteristic(c))throw new IllegalStateException();}
  Thread.sleep(6);
 }
 void send(Bitmap bitmap,boolean blank){
  try{
   if(!connected||ctrl==null||data==null)throw new IllegalStateException();
   if(blank)bitmap.eraseColor(Color.WHITE);
   int h=bitmap.getHeight();int[] pixels=new int[384*h];bitmap.getPixels(pixels,0,384,0,0,384,h);
   write(ctrl,MxwProtocol.frame(0xB1,new byte[]{0}));Thread.sleep(50);
   write(ctrl,MxwProtocol.frame(0xA9,new byte[]{(byte)h,(byte)(h>>8),48,0}));Thread.sleep(50);
   for(int y=0;y<h;y++){byte[] row=MxwProtocol.row(pixels,y*384);write(data,Arrays.copyOfRange(row,0,24));write(data,Arrays.copyOfRange(row,24,48));Thread.sleep(12);}
   write(ctrl,MxwProtocol.frame(0xAD,new byte[]{0}));Thread.sleep(Math.max(2500,h*14));
   info("BLE bytes sent. Confirm physical output. No automatic retry.");
  }catch(Exception e){disconnect();info("Print failed or partial. Check paper before reconnecting. Sale remains saved.");}
  finally{bitmap.recycle();}
 }
 void printText(String text){
  if(text==null||text.length()>4000){info("Ticket too long.");return;}
  task(()->{
   Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.BLACK);p.setTextSize(22);p.setTypeface(Typeface.MONOSPACE);
   List<String> lines=new ArrayList<>();for(String para:text.split("\n",-1)){String line="";for(int i=0;i<para.length();i++){String ch=para.substring(i,i+1);if(p.measureText(line+ch)>360){lines.add(line);line="";}line+=ch;}lines.add(line);}
   while(lines.size()>1&&lines.get(lines.size()-1).trim().isEmpty())lines.remove(lines.size()-1);
   int h=lines.size()*30+12;if(h>3000){info("Ticket too long. Shorten it.");return;}
   Bitmap image=Bitmap.createBitmap(384,h,Bitmap.Config.ARGB_8888);Canvas c=new Canvas(image);c.drawColor(Color.WHITE);int y=24;for(String line:lines){c.drawText(line,12,y,p);y+=30;}send(image,false);
  });
 }
 void disconnect(){connected=false;ctrl=null;data=null;BluetoothGatt old=gatt;gatt=null;if(old!=null){try{old.disconnect();old.close();}catch(Exception ignored){}}}
 void close(){if(scan!=null&&scanner!=null)try{scanner.stopScan(scan);}catch(Exception ignored){}disconnect();worker.shutdownNow();}
}