package ph.minetrack.mobile;
import java.util.Arrays;
public class PrinterCheck {
 public static void main(String[] args){
  if(TicketLayout.heightMils(192)!=2032||TicketLayout.heightMils(800)<=TicketLayout.heightMils(192))throw new AssertionError("content height");
  try{TicketLayout.heightMils(Double.NaN);throw new AssertionError("invalid");}catch(IllegalArgumentException expected){}
  byte[] init=MxwProtocol.frame(0xB1,new byte[]{0});
  if(!Arrays.equals(init,new byte[]{34,33,(byte)0xB1,0,1,0,0,0,(byte)255}))throw new AssertionError("frame");
  int[] pixels=new int[384];Arrays.fill(pixels,0xffffffff);pixels[0]=0xff000000;
  byte[] row=MxwProtocol.row(pixels,0);
  if(row[0]!=1||row[1]!=0)throw new AssertionError("bit order");
  System.out.println("PASS Android MXW01 frame and raster reference fixtures");
 }
}