package vn.scanviet.image
import android.graphics.BitmapFactory
import java.io.File
import java.io.RandomAccessFile
import java.util.Locale
import kotlin.math.*

internal fun jpegPdf(images:List<File>,output:File,paper:String){
 require(images.isNotEmpty())
 RandomAccessFile(output,"rw").use { pdf ->
  pdf.setLength(0)
  val offsets=mutableListOf<Long>()
  fun write(s:String)=pdf.writeBytes(s)
  fun obj(id:Int){check(id==offsets.size+1);offsets.add(pdf.filePointer);write("$id 0 obj\n")}
  write("%PDF-1.4\n%âãÏÓ\n")
  obj(1);write("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
  obj(2);val kids=images.indices.joinToString(" "){(3+3*it).toString()+" 0 R"}
  write("<< /Type /Pages /Count ${images.size} /Kids [$kids] >>\nendobj\n")
  images.forEachIndexed { i,file ->
   val opts=BitmapFactory.Options().apply{inJustDecodeBounds=true}
   BitmapFactory.decodeFile(file.absolutePath,opts)
   val w=opts.outWidth;val h=opts.outHeight;require(w>0&&h>0&&opts.outMimeType=="image/jpeg")
   val long=if(paper=="A5")595 else 842
   val short=when(paper){"A5"->420;"A4"->595;else->max(1,(long.toDouble()*min(w,h)/max(w,h)).roundToInt())}
   val pw=if(w>h)long else short;val ph=if(w>h)short else long
   val scale=min(pw.toDouble()/w,ph.toDouble()/h)
   val cmd=String.format(Locale.US,"q %.4f 0 0 %.4f %.4f %.4f cm /I Do Q\n",w*scale,h*scale,(pw-w*scale)/2,(ph-h*scale)/2)
   val id=3+3*i
   obj(id);write("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 $pw $ph] /Resources << /XObject << /I ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>\nendobj\n")
   obj(id+1);write("<< /Length ${cmd.length} >>\nstream\n"+cmd+"endstream\nendobj\n")
   obj(id+2);write("<< /Type /XObject /Subtype /Image /Width $w /Height $h /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /DCTDecode /Length ${file.length()} >>\nstream\n")
   file.inputStream().use { src -> val buf=ByteArray(65536);while(true){val n=src.read(buf);if(n<0)break;pdf.write(buf,0,n)} }
   write("\nendstream\nendobj\n")
  }
  val start=pdf.filePointer
  write("xref\n0 ${offsets.size+1}\n0000000000 65535 f \n")
  offsets.forEach{write(String.format(Locale.US,"%010d 00000 n \n",it))}
  write("trailer\n<< /Size ${offsets.size+1} /Root 1 0 R >>\nstartxref\n$start\n%%EOF\n")
 }
}
