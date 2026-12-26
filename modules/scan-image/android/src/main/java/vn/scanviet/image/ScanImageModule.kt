package vn.scanviet.image

import android.app.Activity
import android.graphics.*
import android.graphics.pdf.PdfDocument
import android.media.ExifInterface
import android.net.Uri
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.PackageInfo
import android.os.Build
import android.provider.OpenableColumns
import android.provider.Settings
import androidx.core.content.FileProvider
import java.security.MessageDigest
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import kotlin.math.*

class ScanImageModule : Module() {
  private val reqPickFiles = 9417
  private var pickPromise: Promise? = null

  private fun file(uri: String) = File(if(uri.startsWith("file:")) Uri.parse(uri).path!! else uri)

  private fun describeContentUri(context: Context, uri: Uri): Map<String, Any> {
    var name = ""
    var size = 0L
    runCatching {
      context.contentResolver.query(
        uri,
        arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
        null,
        null,
        null
      )?.use { cursor ->
        if (cursor.moveToFirst()) {
          val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (nameIdx >= 0 && !cursor.isNull(nameIdx)) name = cursor.getString(nameIdx) ?: ""
          val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
          if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) size = cursor.getLong(sizeIdx)
        }
      }
    }
    if (name.isBlank()) {
      name = uri.lastPathSegment?.substringAfterLast('/')?.substringAfterLast(':') ?: "tep-gui"
    }
    val mime = runCatching { context.contentResolver.getType(uri) }.getOrNull() ?: ""
    return mapOf("uri" to uri.toString(), "name" to name, "size" to size, "mime" to mime)
  }

  private fun uploadSource(
    host: String,
    port: Int,
    token: String,
    source: String,
    fileName: String,
    mime: String
  ): Map<String, Any> {
    if (!source.startsWith("content:")) {
      return LanConnect.upload(host, port, token, file(source), fileName, mime)
    }
    val context = appContext.reactContext ?: error("Ứng dụng chưa sẵn sàng")
    val uri = Uri.parse(source)
    val dir = File(context.cacheDir, "lan-send-tmp").apply { mkdirs() }
    val tmp = File(dir, "send-${UUID.randomUUID()}.bin")
    val maxBytes = 250L * 1024L * 1024L
    try {
      val input = context.contentResolver.openInputStream(uri)
        ?: error("Không đọc được tệp đã chọn từ thiết bị.")
      var total = 0L
      val buf = ByteArray(65536)
      input.use { src ->
        FileOutputStream(tmp).use { out ->
          while (true) {
            val n = src.read(buf)
            if (n <= 0) break
            total += n
            require(total <= maxBytes) { "Tệp vượt quá giới hạn 250 MB." }
            out.write(buf, 0, n)
          }
        }
      }
      require(total > 0L) { "Tệp rỗng hoặc không đọc được dữ liệu." }
      return LanConnect.upload(host, port, token, tmp, fileName, mime)
    } finally {
      runCatching { tmp.delete() }
    }
  }

  private fun decode(uri: String, limit: Int): Bitmap {
    val path = file(uri).absolutePath
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    require(bounds.outWidth > 0 && bounds.outHeight > 0) { "Ảnh không hợp lệ" }
    var sample = 1
    val longest=max(bounds.outWidth,bounds.outHeight)
    val budget=minOf(22000000L,Runtime.getRuntime().maxMemory()/16)
    while(longest/(sample*2)>=limit || bounds.outWidth.toLong()*bounds.outHeight/sample/sample>budget) sample *= 2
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

  private fun grayPreview(source:String):Map<String,Any> {
    val raw=decode(source,192)
    var small=raw
    try {
      val ratio=min(1.0,192.0/max(raw.width,raw.height))
      small=Bitmap.createScaledBitmap(raw,max(1,(raw.width*ratio).roundToInt()),max(1,(raw.height*ratio).roundToInt()),true)
      val w=small.width; val h=small.height
      val pixels=IntArray(w*h)
      small.getPixels(pixels,0,w,0,0,w,h)
      val gray=pixels.map { p -> (((p shr 16) and 255)*299+((p shr 8) and 255)*587+(p and 255)*114)/1000 }
      return mapOf("width" to w,"height" to h,"gray" to gray)
    } finally {
      if(small!==raw)small.recycle()
      raw.recycle()
    }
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
      val filter=o.optString("filter","original")
      val brightness=o.optDouble("brightness",0.0)
      val contrast=o.optDouble("contrast",0.0)
      val normalize=o.optBoolean("shadow",false)
      val strength=o.optDouble("sharpness",0.0).coerceIn(0.0,1.0)
      canvas.drawBitmap(src,transform,paint)
      src.recycle()
      val enhanced=Enhance.apply(out,filter,brightness,contrast,strength,normalize)
      if(!enhanced) {
        // Fallback khi thiết bị không khởi tạo được OpenCV native
        val cm=ColorMatrix()
        if (filter=="gray" || filter=="bw") cm.setSaturation(0f)
        val base=when(filter){"color"->1.08;"clear"->1.18;"bw"->1.65;else->1.0}
        val gain=(base*(1+contrast)).coerceIn(0.3,3.0).toFloat()
        val shift=(128*(1-gain)+255*brightness+if(filter=="clear") 18 else 0).toFloat()
        cm.postConcat(ColorMatrix(floatArrayOf(gain,0f,0f,0f,shift,0f,gain,0f,0f,shift,0f,0f,gain,0f,shift,0f,0f,0f,1f,0f)))
        val fallbackBmp=Bitmap.createBitmap(iw,ih,Bitmap.Config.ARGB_8888)
        val fbCanvas=Canvas(fallbackBmp)
        val fbPaint=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply{colorFilter=ColorMatrixColorFilter(cm)}
        fbCanvas.drawBitmap(out,0f,0f,fbPaint)
        out.recycle()
        out=fallbackBmp; result=out
        val bg=if(normalize){
          val tiny=Bitmap.createScaledBitmap(out,90,120,true)
          val map=IntArray(90*120)
          for(y in 0 until 120)for(x in 0 until 90){
            var peak=0
            for(j in max(0,y-2)..min(119,y+2))for(i in max(0,x-2)..min(89,x+2)){
              val p=tiny.getPixel(i,j)
              peak=max(peak,(Color.red(p)*299+Color.green(p)*587+Color.blue(p)*114)/1000)
            }
            map[y*90+x]=peak
          }
          if(tiny!==out)tiny.recycle()
          map
        }else null
        if(filter=="bw" || strength>0 || normalize) {
          val row=IntArray(iw); val prev=IntArray(iw); val next=IntArray(iw); val dest=IntArray(iw)
          out.getPixels(row,0,iw,0,0,iw,1); row.copyInto(prev)
          for(y in 0 until ih){
            out.getPixels(next,0,iw,0,min(y+1,ih-1),iw,1)
            for(x in 0 until iw){
              val c=row[x]
              val light=if(bg==null)1.0 else {
                val xx=(x*89.0/iw).coerceIn(0.0,88.9999);val yy=(y*119.0/ih).coerceIn(0.0,118.9999)
                val ix=xx.toInt();val iy=yy.toInt();val idx=iy*90+ix
                val dx=xx-ix;val dy=yy-iy
                val level=(bg[idx]*(1-dx)+bg[idx+1]*dx)*(1-dy)+(bg[idx+90]*(1-dx)+bg[idx+91]*dx)*dy
                (248.0/max(1.0,level)).coerceIn(1.0,1.65)
              }
              fun chan(shiftBits:Int):Int {
                val v=(c shr shiftBits) and 255
                val l=(row[max(0,x-1)] shr shiftBits) and 255
                val r=(row[min(iw-1,x+1)] shr shiftBits) and 255
                val a=(prev[x] shr shiftBits) and 255; val b=(next[x] shr shiftBits) and 255
                var u=(v+strength*1.85*(v-(l+r+a+b)/4.0)).roundToInt().coerceIn(0,255)
                if(normalize) u=(u*light).roundToInt().coerceIn(0,255)
                return u
              }
              val r=chan(16); val g=chan(8); val b=chan(0)
              dest[x]=if(filter=="bw") { if((r*299+g*587+b*114)/1000>=170) Color.WHITE else Color.BLACK } else Color.rgb(r,g,b)
            }
            out.setPixels(dest,0,iw,0,y,iw,1); row.copyInto(prev); next.copyInto(row)
          }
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

  @Suppress("DEPRECATION")
  private fun versionCode(info:PackageInfo):Long =
    if(Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()

  @Suppress("DEPRECATION")
  private fun certificates(info:PackageInfo):Set<String> {
    val signatures = if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners else info.signatures
    return signatures?.map { bytesHex(MessageDigest.getInstance("SHA-256").digest(it.toByteArray())) }?.toSet() ?: emptySet()
  }
  private fun bytesHex(bytes:ByteArray):String = bytes.joinToString("") { "%02x".format(it.toInt() and 255) }

  @Suppress("DEPRECATION")
  private fun installUpdate(source:String,expectedDigest:String):String {
    val context=appContext.reactContext ?: error("Ứng dụng chưa sẵn sàng")
    val apk=file(source).canonicalFile
    val root=File(context.cacheDir,"scan-updates").canonicalFile
    require(apk.parentFile==root && apk.isFile && apk.length()>0) { "Tệp cập nhật không hợp lệ." }
    require(expectedDigest.matches(Regex("[a-fA-F0-9]{64}"))) { "Thiếu mã kiểm tra tệp cập nhật." }
    val digest=MessageDigest.getInstance("SHA-256")
    apk.inputStream().use { input -> val buffer=ByteArray(65536); while(true){ val count=input.read(buffer); if(count<0)break; digest.update(buffer,0,count) } }
    require(bytesHex(digest.digest()).equals(expectedDigest,true)) { "Tệp cập nhật bị lỗi hoặc không đúng mã kiểm tra." }
    val pm=context.packageManager
    val flags=if(Build.VERSION.SDK_INT>=28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    val installed=pm.getPackageInfo(context.packageName,flags)
    val incoming=pm.getPackageArchiveInfo(apk.absolutePath,flags) ?: error("Không đọc được gói APK.")
    require(incoming.packageName==context.packageName) { "APK không thuộc CAMSCAN." }
    require(versionCode(incoming)>versionCode(installed)) { "Phiên bản APK không mới hơn phiên bản đang cài." }
    val sig=certificates(installed)
    require(sig.isNotEmpty() && sig==certificates(incoming)) { "Chữ ký APK khác với bản đang cài; không thể cập nhật an toàn." }
    if(Build.VERSION.SDK_INT>=26 && !pm.canRequestPackageInstalls()){
      val settings=Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+context.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(settings)
      return "permission"
    }
    val uri=FileProvider.getUriForFile(context,context.packageName+".scanupdate",apk)
    val intent=Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    context.startActivity(intent)
    return "installer"
  }

  override fun definition() = ModuleDefinition {
    Name("ScanImage")
    AsyncFunction("viewPdf") { source:String ->
      val activity=appContext.currentActivity ?: error("Ứng dụng chưa sẵn sàng")
      val intent=Intent(activity,ReaderActivity::class.java)
      if(source.isNotEmpty())intent.putExtra("pdf",Uri.fromFile(file(source)).toString())
      activity.startActivity(intent)
      Unit
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)
    // Sample only the camera preview texture, never the screen or its overlays.
    AsyncFunction("sampleCamera") { tag:Int, promise:expo.modules.kotlin.Promise ->
      val react=appContext.reactContext as? com.facebook.react.bridge.ReactContext
        ?: error("Camera chưa sẵn sàng")
      val root=com.facebook.react.uimanager.UIManagerHelper.getUIManagerForReactTag(react,tag)?.resolveView(tag)
      fun texture(v:android.view.View?):android.view.View? {
        if(v is android.view.SurfaceView && v.holder.surface.isValid)return v
        if(v is android.view.TextureView && v.isAvailable)return v
        if(v is android.view.ViewGroup)for(i in 0 until v.childCount)texture(v.getChildAt(i))?.let{return it}
        return null
      }
      val view=texture(root) ?: error("Camera không hỗ trợ xem trước")
      val scale=128.0/max(view.width,view.height).coerceAtLeast(1)
      val w=max(1,(view.width*scale).roundToInt())
      val h=max(1,(view.height*scale).roundToInt())
      fun deliver(bitmap:Bitmap){
      try {
        val pixels=IntArray(w*h)
        bitmap.getPixels(pixels,0,w,0,0,w,h)
        promise.resolve(mapOf("width" to w,"height" to h,"gray" to pixels.map { p -> (((p shr 16) and 255)*299+((p shr 8) and 255)*587+(p and 255)*114)/1000 }))
      } finally { bitmap.recycle() }
      }
      if(view is android.view.SurfaceView){
        val dest=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888)
        android.view.PixelCopy.request(view,dest,{ status ->
          if(status==android.view.PixelCopy.SUCCESS)deliver(dest) else {dest.recycle();promise.reject("CAMERA_FRAME","Không đọc được khung hình",null)}
        },android.os.Handler(android.os.Looper.getMainLooper()))
      }else deliver((view as android.view.TextureView).getBitmap(w,h) ?: error("Chưa có ảnh"))
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)
    AsyncFunction("installUpdate") { source:String,digest:String -> installUpdate(source,digest) }
    AsyncFunction("copyToUri") { source:String,target:String ->
      val context=appContext.reactContext ?: error("Không có ngữ cảnh ứng dụng")
      val output=context.contentResolver.openOutputStream(Uri.parse(target),"w") ?: error("Không ghi được tệp")
      output.use { out -> file(source).inputStream().use { it.copyTo(out) } }
      Unit
    }
    AsyncFunction("paperEdges") { source:String ->
      val raw=decode(source,850)
      val scale=640.0/max(raw.width,raw.height)
      val thumb=Bitmap.createScaledBitmap(raw,max(1,(raw.width*scale).roundToInt()),max(1,(raw.height*scale).roundToInt()),true)
      try { Paper.detect(thumb) } finally { if(thumb!==raw)thumb.recycle();raw.recycle() }
    }
    AsyncFunction("grayPreview") { source:String -> grayPreview(source) }
    AsyncFunction("render") { source:String, target:String, options:String -> render(source,target,options) }
    AsyncFunction("pdf") { sources:List<String>,target:String,paper:String ->
      require(sources.isNotEmpty())
      jpegPdf(sources.map{file(it)},file(target),paper)
      Unit
    }
    OnActivityResult { _, payload ->
      if (payload.requestCode != reqPickFiles) return@OnActivityResult
      val pending = pickPromise ?: return@OnActivityResult
      pickPromise = null
      val data = payload.data
      if (payload.resultCode != Activity.RESULT_OK || data == null) {
        pending.resolve(emptyList<Map<String, Any>>())
        return@OnActivityResult
      }
      val context = appContext.reactContext
      if (context == null) {
        pending.reject("PICK_FILES", "Ứng dụng chưa sẵn sàng", null)
        return@OnActivityResult
      }
      val uris = mutableListOf<Uri>()
      val clip = data.clipData
      if (clip != null) {
        for (i in 0 until clip.itemCount) {
          clip.getItemAt(i)?.uri?.let { uris.add(it) }
        }
      } else {
        data.data?.let { uris.add(it) }
      }
      pending.resolve(uris.map { describeContentUri(context, it) })
    }
    AsyncFunction("pickFiles") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("PICK_FILES", "Ứng dụng chưa sẵn sàng", null)
        return@AsyncFunction
      }
      pickPromise?.resolve(emptyList<Map<String, Any>>())
      pickPromise = promise
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "*/*"
        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      try {
        @Suppress("DEPRECATION")
        activity.startActivityForResult(intent, reqPickFiles)
      } catch (e: Exception) {
        pickPromise = null
        promise.reject("PICK_FILES", "Không mở được trình chọn tệp trên thiết bị.", e)
      }
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)
    AsyncFunction("lanRequest") { host:String, port:Int, method:String, path:String, token:String, jsonBody:String ->
      LanConnect.request(host,port,method,path,token,jsonBody)
    }
    AsyncFunction("lanUpload") { host:String, port:Int, token:String, source:String, fileName:String, mime:String ->
      uploadSource(host,port,token,source,fileName,mime)
    }
    AsyncFunction("lanDownload") { host:String, port:Int, token:String, path:String, target:String, expectedSha256:String ->
      LanConnect.download(host,port,token,path,file(target),expectedSha256)
    }
  }
}
