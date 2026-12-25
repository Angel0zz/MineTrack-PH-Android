package ph.minetrack.mobile;
/** Adapted from eraldonio/funprint, MIT; see licenses/funprint-MIT.txt. */
final class MxwProtocol {
 static byte[] frame(int command, byte[] payload){
  byte[] out=new byte[payload.length+8];out[0]=34;out[1]=33;out[2]=(byte)command;
  out[4]=(byte)payload.length;out[5]=(byte)(payload.length>>8);
  System.arraycopy(payload,0,out,6,payload.length);
  int crc=0;
  for(byte b:payload){crc^=b&255;for(int i=0;i<8;i++)crc=((crc<<1)^((crc&128)!=0?7:0))&255;}
  out[out.length-2]=(byte)crc;out[out.length-1]=(byte)255;return out;
 }
 static byte[] row(int[] pixels,int offset){
  byte[] row=new byte[48];
  for(int x=0;x<384;x++){int c=pixels[offset+x];int gray=(((c>>16)&255)*299+((c>>8)&255)*587+(c&255)*114)/1000;if(gray<128)row[x/8]|=1<<(x%8);}
  return row;
 }
}