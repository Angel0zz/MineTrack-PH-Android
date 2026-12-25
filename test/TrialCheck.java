package ph.minetrack.mobile;
public class TrialCheck {
 public static void main(String[] args){
  long first=100000;
  if(TrialPolicy.expired(first,first,first+TrialPolicy.DURATION-1,false))throw new AssertionError("early");
  if(!TrialPolicy.expired(first,first,first+TrialPolicy.DURATION,false))throw new AssertionError("boundary");
  if(!TrialPolicy.expired(first,first,first,true))throw new AssertionError("sticky");
  if(!TrialPolicy.expired(first,first+TrialPolicy.DURATION,first,false))throw new AssertionError("rollback");
  if(TrialPolicy.effective(first-1000,first)!=first)throw new AssertionError("clock");
  System.out.println("PASS trial boundary, persisted expiration and backward-clock fixtures");
 }
}