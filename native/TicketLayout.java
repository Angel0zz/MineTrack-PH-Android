package ph.minetrack.mobile;
/** Android media dimensions are thousandths of an inch; CSS dimensions use 96 dpi. */
final class TicketLayout {
 static int heightMils(double cssHeight){
  if(!Double.isFinite(cssHeight)||cssHeight<=0||cssHeight>100000)throw new IllegalArgumentException();
  return Math.max(394,(int)Math.ceil(cssHeight*1000/96)+32);
 }
}