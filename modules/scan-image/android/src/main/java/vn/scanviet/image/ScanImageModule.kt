package vn.scanviet.image

import android.graphics.*
import android.graphics.pdf.PdfDocument
import android.media.ExifInterface
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File
import kotlin.math.*

class ScanImageModule : Module() {
  private fun file(uri: String) = File(if(uri.startsWith("file:")) Uri.parse(uri).path!! else uri)

  private fun decode(uri: String, limit: Int): Bitmap {
    val path = file(uri).absolutePath
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    require(bounds.outWidth > 0 && bounds.outHeight > 0) { "Ảnh không hợp lệ" }
    var sample = 1
    while(max(bounds.outWidth,bounds.outHeight)/sample > limit*1.5) sample *= 2
    val raw = BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize=sample; inPreferredConfig=Bitmap.Config.ARGB_8888 })
      ?: error("Không đọc được ảnh")
    val orientation = runCatching { ExifInterface(path).getAttributeInt(ExifInterface.TAG_ORIENTATION,1) }.getOrDefault(1)
    val m = Matrix()
    when(orientation) {
      2 -> m.setScale(-1f,1f)
      3 -> m.setRotate(180f)
      4 -> m.setScale(1f,-1f)
      5 -> { m.setRotate(90f); m.postScale(-1f,1f) }
      6 -> m.setRotate(90f)
      7 -> { m.setRotate(-90f); m.postScale(-1f,1f) }
      8 -> m.setRotate(-90f)
    }
    if(m.isIdentity) return raw
    return Bitmap.createBitmap(raw,0,0,raw.width,raw.height,m,true).also { if(it!==raw) raw.recycle() }
  }

  private fun render(source:String,target:String,opts:String): Map<String,Int> {
    val o=JSONObject(opts)
    val limit=o.optInt("maxSide",2400).coerceIn(200,4200)
    var src=decode(source,limit)
    var result:Bitmap?=null
    try {
      val p=o.getJSONArray("corners")
      require(p.length()==8)
      val q=FloatArray(8){ i -> p.getDouble(i).coerceIn(0.0,1.0).toFloat()*if(i%2==0) src.width else src.height }
      fun dist(a:Int,b:Int)=hypot((q[a]-q[b]).toDouble(),(q[a+1]-q[b+1]).toDouble())
      val w=max(dist(0,2),dist(6,4)); val h=max(dist(0,6),dist(2,4))
      require(w>10 && h>10) { "Vùng cắt quá nhỏ" }
      val scale=min(1.0,limit/max(w,h))
      val iw=(w*scale).roundToInt().coerceAtLeast(1); val ih=(h*scale).roundToInt().coerceAtLeast(1)
      val transform=Matrix()
      require(transform.setPolyToPoly(q,0,floatArrayOf(0f,0f,iw.toFloat(),0f,iw.toFloat(),ih.toFloat(),0f,ih.toFloat()),0,4)) { "Không thể chỉnh phối cảnh" }
      var out=Bitmap.createBitmap(iw,ih,Bitmap.Config.ARGB_8888)
      result=out
      val canvas=Canvas(out); canvas.drawColor(Color.WHITE)
      val paint=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
      val cm=ColorMatrix()
      val filter=o.optString("filter","original")
      if (filter=="gray" || filter=="bw") cm.setSaturation(0f)
      val base=when(filter){"color"->1.08;"clear"->1.18;"bw"->1.65;else->1.0}
      val gain=(base*(1+o.optDouble("contrast",0.0))).coerceIn(0.3,3.0).toFloat()
      val shift=(128*(1-gain)+255*o.optDouble("brightness",0.0)+if(filter=="clear") 18 else 0).toFloat()
      cm.postConcat(ColorMatrix(floatArrayOf(gain,0f,0f,0f,shift,0f,gain,0f,0f,shift,0f,0f,gain,0f,shift,0f,0f,0f,1f,0f)))
      paint.colorFilter=ColorMatrixColorFilter(cm)
      canvas.drawBitmap(src,transform,paint)
      src.recycle()
      // Local luminance threshold, and optional mild unsharp mask, one row at a time.
      val strength=o.optDouble("sharpness",0.0).coerceIn(0.0,0.6)
      if(filter=="bw" || strength>0 || o.optBoolean("shadow",false)) {
        val row=IntArray(iw); val prev=IntArray(iw); val next=IntArray(iw); val dest=IntArray(iw)
        out.getPixels(row,0,iw,0,0,iw,1); row.copyInto(prev)
        for(y in 0 until ih){
          out.getPixels(next,0,iw,0,min(y+1,ih-1),iw,1)
          for(x in 0 until iw){
            val c=row[x]
            fun chan(shiftBits:Int):Int {
              val v=(c shr shiftBits) and 255
              val l=(row[max(0,x-1)] shr shiftBits) and 255
              val r=(row[min(iw-1,x+1)] shr shiftBits) and 255
              val a=(prev[x] shr shiftBits) and 255; val b=(next[x] shr shiftBits) and 255
              var u=(v+strength*(v-(l+r+a+b)/4.0)).roundToInt().coerceIn(0,255)
              if(o.optBoolean("shadow",false)) u=(255.0*(u/255.0).pow(0.72)).roundToInt().coerceIn(0,255)
              return u
            }
            val r=chan(16); val g=chan(8); val b=chan(0)
            dest[x]=if(filter=="bw") { if((r*299+g*587+b*114)/1000>=170) Color.WHITE else Color.BLACK } else Color.rgb(r,g,b)
          }
          out.setPixels(dest,0,iw,0,y,iw,1); row.copyInto(prev); next.copyInto(row)
        }
      }
      val rotation=((o.optInt("rotation",0)%360)+360)%360
      if(rotation!=0){
        val rotated=Bitmap.createBitmap(out,0,0,out.width,out.height,Matrix().apply {setRotate(rotation.toFloat())},true)
        if(rotated!==out) out.recycle()
        out=rotated; result=out
      }
      val f=file(target); f.parentFile?.mkdirs()
      f.outputStream().use { require(out.compress(if(o.optString("format")=="png") Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG,o.optInt("quality",92).coerceIn(1,100),it)) }
      return mapOf("width" to out.width,"height" to out.height)
    } finally { if(!src.isRecycled) src.recycle(); result?.let { if(!it.isRecycled) it.recycle() } }
  }

  override fun definition() = ModuleDefinition {
    Name("ScanImage")
    AsyncFunction("copyToUri") { source:String,target:String ->
      val context=appContext.reactContext ?: error("Không có ngữ cảnh ứng dụng")
      val output=context.contentResolver.openOutputStream(Uri.parse(target),"w") ?: error("Không ghi được tệp")
      output.use { out -> file(source).inputStream().use { it.copyTo(out) } }
      Unit
    }
    AsyncFunction("render") { source:String, target:String, options:String -> render(source,target,options) }
    AsyncFunction("pdf") { sources:List<String>,target:String,paper:String ->
      require(sources.isNotEmpty())
      val pdf=PdfDocument()
      try {
        sources.forEachIndexed { index, uri ->
          val b=decode(uri,3500)
          try {
            val size=when(paper){"A4"->Pair(595,842);"A5"->Pair(420,595);else->if(b.width>=b.height) Pair(842,(842.0*b.height/b.width).roundToInt().coerceAtLeast(1)) else Pair((842.0*b.width/b.height).roundToInt().coerceAtLeast(1),842)}
            val p=pdf.startPage(PdfDocument.PageInfo.Builder(size.first,size.second,index+1).create())
            p.canvas.drawColor(Color.WHITE)
            val margin=if(paper=="original") 0f else 10f
            val s=min((size.first-2*margin)/b.width,(size.second-2*margin)/b.height)
            val w=b.width*s; val h=b.height*s; val x=(size.first-w)/2; val y=(size.second-h)/2
            p.canvas.drawBitmap(b,null,RectF(x,y,x+w,y+h),Paint(Paint.FILTER_BITMAP_FLAG))
            pdf.finishPage(p)
          } finally { b.recycle() }
        }
        file(target).outputStream().use { pdf.writeTo(it) }
      } finally { pdf.close() }
      Unit
    }
  }
}
