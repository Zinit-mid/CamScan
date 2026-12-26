package vn.scanviet.image

import android.app.Activity
import android.content.Intent
import android.graphics.*
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.*
import android.view.*
import android.widget.*
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.*

class ReaderActivity: Activity() {
 private val worker=Executors.newSingleThreadExecutor()
 private lateinit var picture:ImageView
 private lateinit var banner:TextView
 private lateinit var prev:Button
 private lateinit var next:Button
 private var renderer:PdfRenderer?=null
 private var page=0
 private var count=0
 private var zoom=1f
 private var dx=0f
 private var dy=0f
 private var lastX=0f
 private var lastY=0f
 private var busy=false
 private var bitmap:Bitmap?=null
 private fun update(){
  val b=bitmap?:return
  val w=picture.width.toFloat();val h=picture.height.toFloat()
  val s=min(w/b.width,h/b.height)*zoom
  val ax=max(0f,(b.width*s-w)/2);val ay=max(0f,(b.height*s-h)/2)
  dx=dx.coerceIn(-ax,ax);dy=dy.coerceIn(-ay,ay)
  picture.imageMatrix=Matrix().apply{setScale(s,s);postTranslate((w-b.width*s)/2+dx,(h-b.height*s)/2+dy)}
 }
 override fun onCreate(state:Bundle?){
  super.onCreate(state)
  val box=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setBackgroundColor(Color.rgb(13,36,57))}
  box.setOnApplyWindowInsetsListener{v,i->v.setPadding(i.systemWindowInsetLeft,i.systemWindowInsetTop,i.systemWindowInsetRight,i.systemWindowInsetBottom);i}
  val top=LinearLayout(this)
  fun button(row:LinearLayout,label:String,action:()->Unit):Button{
   val b=Button(this).apply{text=label;isAllCaps=false;setOnClickListener{action()}}
   row.addView(b,LinearLayout.LayoutParams(0,-2,1f));return b
  }
  button(top,"Đóng"){finish()}
  banner=TextView(this).apply{setTextColor(Color.WHITE);gravity=Gravity.CENTER;textSize=17f;text="Đang mở…"}
  top.addView(banner,LinearLayout.LayoutParams(0,-1,2f))
  box.addView(top)
  picture=ImageView(this).apply{scaleType=ImageView.ScaleType.MATRIX;setBackgroundColor(Color.DKGRAY)}
  box.addView(picture,LinearLayout.LayoutParams(-1,0,1f))
  val row=LinearLayout(this)
  prev=button(row,"Trước"){show(page-1)}
  button(row,"−"){zoom=max(1f,zoom/1.5f);update()}
  button(row,"+"){zoom=min(6f,zoom*1.5f);update()}
  next=button(row,"Sau"){show(page+1)}
  box.addView(row);setContentView(box)
  val scale=ScaleGestureDetector(this,object:ScaleGestureDetector.SimpleOnScaleGestureListener(){
   override fun onScale(d:ScaleGestureDetector):Boolean{zoom=(zoom*d.scaleFactor).coerceIn(1f,6f);update();return true}
  })
  var activePointerId=MotionEvent.INVALID_POINTER_ID
  picture.setOnTouchListener{_,e->
   scale.onTouchEvent(e)
   when(e.actionMasked){
    MotionEvent.ACTION_DOWN->{
     activePointerId=e.getPointerId(0)
     lastX=e.x;lastY=e.y
    }
    MotionEvent.ACTION_POINTER_DOWN->{
     activePointerId=MotionEvent.INVALID_POINTER_ID
    }
    MotionEvent.ACTION_MOVE->{
     if(!scale.isInProgress && e.pointerCount==1){
      val idx=e.findPointerIndex(activePointerId)
      if(idx>=0){
       val x=e.getX(idx);val y=e.getY(idx)
       dx+=x-lastX;dy+=y-lastY
       lastX=x;lastY=y
       update()
      }
     }
    }
    MotionEvent.ACTION_POINTER_UP->{
     val upIndex=e.actionIndex
     val remaining=if(upIndex==0) 1 else 0
     if(remaining<e.pointerCount){
      activePointerId=e.getPointerId(remaining)
      lastX=e.getX(remaining);lastY=e.getY(remaining)
     }
    }
    MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL->{
     activePointerId=MotionEvent.INVALID_POINTER_ID
    }
   }
   true
  }
  picture.addOnLayoutChangeListener{_,_,_,_,_,_,_,_,_->update()}
  page=state?.getInt("page")?:0
  val uri=state?.getString("uri")?:intent.getStringExtra("pdf")
  if(uri!=null)openPdf(Uri.parse(uri))
  else if(state==null)startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply{type="application/pdf";addCategory(Intent.CATEGORY_OPENABLE)},12)
 }
 private var current:String?=null
 override fun onSaveInstanceState(out:Bundle){super.onSaveInstanceState(out);out.putString("uri",current);out.putInt("page",page)}
 override fun onActivityResult(request:Int,result:Int,data:Intent?){
  super.onActivityResult(request,result,data)
  if(request==12){val uri=data?.data;if(result!=RESULT_OK||uri==null)finish() else openPdf(uri)}
 }
 private fun errorMsg(){runOnUiThread{if(!isDestroyed){banner.text="Không đọc được PDF";Toast.makeText(this,"Kiểm tra tệp, mật khẩu hoặc quyền đọc.",Toast.LENGTH_LONG).show()}}}
 private fun openPdf(uri:Uri){
  current=uri.toString()
  worker.execute{
   try{
    val fd=contentResolver.openFileDescriptor(uri,"r")?:error("PDF")
    val pdf=try{PdfRenderer(fd)}catch(e:Exception){fd.close();throw e}
    val prevRenderer=renderer
    renderer=pdf
    runCatching{prevRenderer?.close()}
    val total=pdf.pageCount;require(total>0)
    runOnUiThread{if(!isDestroyed){count=total;show(page.coerceIn(0,count-1))}}
   }catch(e:Exception){errorMsg()}
  }
 }
 private fun show(index:Int){
  if(busy||index !in 0 until count)return
  busy=true;banner.text="Đang mở trang "+(index+1)
  worker.execute{
   try{
    val b=renderer!!.openPage(index).use{p->
     val s=min(3200.0/max(p.width,p.height),sqrt(6000000.0/p.width/p.height))
     val image=Bitmap.createBitmap(max(1,(p.width*s).toInt()),max(1,(p.height*s).toInt()),Bitmap.Config.ARGB_8888)
     image.eraseColor(Color.WHITE);p.render(image,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);image
    }
    runOnUiThread{
     if(!isDestroyed){
      val old=bitmap
      page=index;bitmap=b;picture.setImageBitmap(b);zoom=1f;dx=0f;dy=0f;update()
      if(old!=null && old!==b && !old.isRecycled) old.recycle()
      prev.isEnabled=index>0;next.isEnabled=index+1<count;banner.text="Trang "+(index+1)+" / "+count;busy=false
     }else b.recycle()
    }
   }catch(e:Exception){runOnUiThread{busy=false};errorMsg()}
  }
 }
 override fun onDestroy(){
  super.onDestroy()
  picture.setImageDrawable(null)
  bitmap?.let{if(!it.isRecycled)it.recycle()}
  bitmap=null
  worker.execute{runCatching{renderer?.close()};renderer=null}
  worker.shutdown()
 }
}
