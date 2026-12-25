package ph.minetrack.mobile;
/** Local-only 48-hour trial. No server, activation or payment integration. */
final class TrialPolicy {
 static final long DURATION=48L*60*60*1000;
 static long effective(long now,long last){return Math.max(now,last);}
 static boolean expired(long start,long last,long now,boolean locked){
  return locked||start<=0||effective(now,last)-start>=DURATION;
 }
}