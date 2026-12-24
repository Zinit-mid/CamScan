package vn.scanviet.image
import android.graphics.Bitmap
import org.opencv.core.*
import org.opencv.imgproc.Imgproc
import org.opencv.android.OpenCVLoader
import kotlin.math.*

internal object Paper {
 private val ready by lazy { OpenCVLoader.initLocal() }
 fun detect(b:Bitmap):List<Double> {
  if(!ready)return emptyList()
  val w=b.width;val h=b.height
  val pixels=IntArray(w*h);b.getPixels(pixels,0,w,0,0,w,h)
  val mask=ByteArray(w*h){i->
   val p=pixels[i];val r=(p shr 16) and 255;val g=(p shr 8) and 255;val blue=p and 255
   val lo=minOf(r,g,blue)
   if(lo>83 && maxOf(r,g,blue)-lo<31)1 else 0
  }
  val m=Mat(h,w,CvType.CV_8U);val kernel=Imgproc.getStructuringElement(Imgproc.MORPH_RECT,Size(7.0,7.0))
  try{m.put(0,0,mask);Imgproc.morphologyEx(m,m,Imgproc.MORPH_CLOSE,kernel);m.get(0,0,mask)}
  finally{m.release();kernel.release()}
  // Fit each outer edge independently. Do not use printed table borders.
  fun edge(vertical:Boolean,reverse:Boolean):Pair<Double,Double>?{
   val l=if(vertical)h else w;val n=if(vertical)w else h
   val pts=mutableListOf<Pair<Double,Double>>()
   for(j in l/7 until 6*l/7 step 2){
    var count=0
    for(i in 0 until n){
     val x=if(reverse)n-1-i else i
     val idx=if(vertical)j*w+x else x*w+j
     val stride=(if(vertical)1 else w)*(if(reverse)-1 else 1)
     count+=mask[idx].toInt()
     if(i>=9)count-=mask[idx-9*stride].toInt()
     if(i>=8 && count>=8){
      val z=i-8
      if(z>2 && z<n*.35)pts.add(j.toDouble() to (if(reverse)n-1-z else z).toDouble())
      break
     }
    }
   }
   if(pts.size<l*.085)return null
   var best=emptyList<Pair<Double,Double>>()
   for(k in -40..40){
    val slope=k/100.0
    val values=pts.map{it.second-it.first*slope}.sorted()
    val center=(values[values.size/2]+values[(values.size-1)/2])/2
    val group=pts.filter{abs(it.second-it.first*slope-center)<5}
    if(group.size>best.size)best=group
   }
   if(best.size<l*.085||best.last().first-best.first().first<l*.21)return null
   val x=best.map{it.first}.average();val y=best.map{it.second}.average()
   val a=best.sumOf{(it.first-x)*(it.second-y)}/best.sumOf{(it.first-x).pow(2)}
   return a to y-a*x
  }
  val left=edge(true,false)?:return emptyList()
  val right=edge(true,true)?:return emptyList()
  val top=edge(false,false)?:return emptyList()
  val bottom=edge(false,true)?:return emptyList()
  fun intersect(v:Pair<Double,Double>,u:Pair<Double,Double>):List<Double>{
   val x=(v.first*u.second+v.second)/(1-v.first*u.first)
   return listOf(x/w,(u.first*x+u.second)/h)
  }
  val q=intersect(left,top)+intersect(right,top)+intersect(right,bottom)+intersect(left,bottom)
  if(q.any{it !in 0.0..1.0})return emptyList()
  return q
 }
}
