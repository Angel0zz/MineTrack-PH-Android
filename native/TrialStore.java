package ph.minetrack.mobile;
import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONObject;
import org.json.JSONArray;
import java.util.HashMap;
final class TrialStore {
 private final SharedPreferences prefs;
 TrialStore(Context c){prefs=c.getSharedPreferences("trial_clock",Context.MODE_PRIVATE);check();}
 synchronized boolean check(){
  long now=System.currentTimeMillis();
  if(!prefs.contains("start")){
   if(!prefs.edit().putLong("start",now).putLong("last",now).commit())return true;
  }
  long start=prefs.getLong("start",0),last=prefs.getLong("last",0);
  boolean locked=TrialPolicy.expired(start,last,now,prefs.getBoolean("locked",false));
  if(!prefs.edit().putLong("last",TrialPolicy.effective(now,last)).putBoolean("locked",locked).commit())return true;
  return locked;
 }
 synchronized String status(){
  try{return new JSONObject().put("expired",check()).put("endsAt",prefs.getLong("start",0)+TrialPolicy.DURATION).toString();}
  catch(Exception e){return "{\"expired\":true,\"endsAt\":0}";}
 }
 boolean allowCommit(String delta,String existing)throws Exception{
  if(!check())return true;
  JSONObject change=new JSONObject(delta);
  // Restoring an existing backup remains available for access to historical records.
  if(change.optBoolean("replace"))return true;
  JSONArray pins=change.optJSONArray("pins");if(pins==null)return true;
  HashMap<String,JSONObject> old=new HashMap<>();
  JSONArray rows=new JSONObject(existing).getJSONArray("pins");
  for(int i=0;i<rows.length();i++){JSONObject p=rows.getJSONObject(i);old.put(p.getString("id"),p);}
  for(int i=0;i<pins.length();i++){
   JSONObject p=pins.getJSONObject(i),previous=old.get(p.getString("id"));
   if(previous==null || (previous.isNull("sale")&&!p.isNull("sale")))return false;
  }
  return true;
 }
}