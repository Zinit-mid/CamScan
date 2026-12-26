package vn.scanviet.image

import android.graphics.Bitmap
import org.opencv.android.OpenCVLoader
import org.opencv.android.Utils
import org.opencv.core.Core
import org.opencv.core.Mat
import org.opencv.core.Size
import org.opencv.imgproc.Imgproc
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Pipeline làm nét và nâng cao chất lượng ảnh tài liệu bằng OpenCV 4.10.0 (đã đóng gói sẵn).
 * Phù hợp cho cả ảnh chụp trực tiếp và ảnh nhập từ Thư viện / Zalo / Messenger bị mờ nhẹ,
 * nén JPEG hoặc nền giấy xám/tối góc.
 */
internal object Enhance {
  private val ready by lazy { OpenCVLoader.initLocal() }

  fun apply(
    bitmap: Bitmap,
    filter: String,
    brightness: Double,
    contrast: Double,
    sharpness: Double,
    shadow: Boolean
  ): Boolean {
    if (!ready) return false
    val w = bitmap.width
    val h = bitmap.height
    if (w < 8 || h < 8) return false

    val cleanSharp = sharpness.coerceIn(0.0, 1.0)
    val needsWork = filter != "original" || brightness != 0.0 || contrast != 0.0 || cleanSharp > 0.0 || shadow
    if (!needsWork) return true

    val mats = ArrayList<Mat>(16)
    fun track(m: Mat): Mat {
      mats.add(m)
      return m
    }

    try {
      val rgba = track(Mat())
      Utils.bitmapToMat(bitmap, rgba)
      var bgr = track(Mat())
      Imgproc.cvtColor(rgba, bgr, Imgproc.COLOR_RGBA2BGR)

      // 1. Khử nhiễu khối nén JPEG nhẹ giữ cạnh trước khi làm nét mạnh
      if (cleanSharp >= 0.35 || filter == "clear" || filter == "bw") {
        val denoised = track(Mat())
        Imgproc.bilateralFilter(bgr, denoised, 5, 22.0, 22.0)
        bgr = denoised
      }

      // 2. Tách nền chiếu sáng cục bộ (Background Division) + cân điểm trắng/đen kiểu Magic Color
      val doNormalize = shadow || filter == "clear" || filter == "bw"
      if (doNormalize) {
        val maxDim = max(w, h).toDouble()
        val thumbScale = min(1.0, 360.0 / maxDim)
        val sw = max(16, (w * thumbScale).roundToInt())
        val sh = max(16, (h * thumbScale).roundToInt())

        val small = track(Mat())
        Imgproc.resize(bgr, small, Size(sw.toDouble(), sh.toDouble()), 0.0, 0.0, Imgproc.INTER_AREA)

        val dilateK = (min(sw, sh) / 22).coerceIn(7, 21) or 1
        val kernel = track(Imgproc.getStructuringElement(Imgproc.MORPH_ELLIPSE, Size(dilateK.toDouble(), dilateK.toDouble())))
        val dilated = track(Mat())
        Imgproc.dilate(small, dilated, kernel)

        val blurK = (dilateK + 6) or 1
        val bgSmall = track(Mat())
        Imgproc.GaussianBlur(dilated, bgSmall, Size(blurK.toDouble(), blurK.toDouble()), 0.0)

        val bgFull = track(Mat())
        Imgproc.resize(bgSmall, bgFull, Size(w.toDouble(), h.toDouble()), 0.0, 0.0, Imgproc.INTER_LINEAR)

        val divided = track(Mat())
        Core.divide(bgr, bgFull, divided, 255.0)

        if (filter == "clear" || filter == "bw") {
          // Đẩy nền giấy về trắng sạch, giữ mực chữ đậm và màu con dấu/chữ ký
          val leveled = track(Mat())
          val alpha = if (filter == "clear") 1.12 else 1.15
          val beta = if (filter == "clear") -14.0 else -16.0
          Core.convertScaleAbs(divided, leveled, alpha, beta)
          bgr = leveled
        } else {
          // Với chế độ màu / ảnh gốc bật giảm bóng: pha 80% tách nền để giữ tự nhiên
          val blended = track(Mat())
          Core.addWeighted(divided, 0.80, bgr, 0.20, 0.0, blended)
          bgr = blended
        }
      }

      // 3. Tăng tương phản cục bộ CLAHE trên kênh sáng L (Lab) để kéo rõ chữ mờ/nét mảnh
      if (filter == "clear" || filter == "color" || cleanSharp >= 0.4) {
        val lab = track(Mat())
        Imgproc.cvtColor(bgr, lab, Imgproc.COLOR_BGR2Lab)
        val channels = ArrayList<Mat>(3)
        Core.split(lab, channels)
        for (ch in channels) mats.add(ch)

        val lOrig = channels[0]
        val lClahe = track(Mat())
        val clip = if (filter == "clear" || cleanSharp >= 0.7) 2.6 else 1.8
        val clahe = Imgproc.createCLAHE(clip, Size(8.0, 8.0))
        clahe.apply(lOrig, lClahe)

        val lMix = track(Mat())
        val weight = if (filter == "clear" || cleanSharp >= 0.7) 0.75 else 0.55
        Core.addWeighted(lClahe, weight, lOrig, 1.0 - weight, 0.0, lMix)
        channels[0] = lMix

        val labMerged = track(Mat())
        Core.merge(channels, labMerged)
        val enhancedBgr = track(Mat())
        Imgproc.cvtColor(labMerged, enhancedBgr, Imgproc.COLOR_Lab2BGR)
        bgr = enhancedBgr
      }

      // 4. Unsharp Mask đa bán kính theo độ phân giải ảnh (1200px xem trước == 3500px xuất PDF)
      if (cleanSharp > 0.0) {
        val resScale = max(1.0, max(w, h) / 1200.0)

        // Tầng 1: bán kính trung bình (kéo sắc viền chữ mờ/nén Zalo dày 3-10px)
        val sigmaMed = 2.0 * resScale
        val amountMed = cleanSharp * 1.45
        val blurMed = track(Mat())
        Imgproc.GaussianBlur(bgr, blurMed, Size(0.0, 0.0), sigmaMed)
        val sharp1 = track(Mat())
        Core.addWeighted(bgr, 1.0 + amountMed, blurMed, -amountMed, 0.0, sharp1)

        // Tầng 2: bán kính mảnh (làm sắc nét chữ nhỏ và dấu tiếng Việt)
        val sigmaFine = 0.9 * resScale
        val amountFine = cleanSharp * 0.65
        val blurFine = track(Mat())
        Imgproc.GaussianBlur(sharp1, blurFine, Size(0.0, 0.0), sigmaFine)
        val sharp2 = track(Mat())
        Core.addWeighted(sharp1, 1.0 + amountFine, blurFine, -amountFine, 0.0, sharp2)
        bgr = sharp2
      }

      // 5. Áp dụng độ sáng / tương phản người dùng chỉnh
      val baseContrast = when (filter) {
        "color" -> 1.06
        "clear" -> 1.10
        "bw" -> 1.15
        else -> 1.0
      }
      val gain = (baseContrast * (1.0 + contrast)).coerceIn(0.3, 3.0)
      val shift = 128.0 * (1.0 - gain) + 255.0 * brightness
      if (gain != 1.0 || shift != 0.0) {
        val adj = track(Mat())
        Core.convertScaleAbs(bgr, adj, gain, shift)
        bgr = adj
      }

      // 6. Chuyển màu đầu ra (Xám / Trắng đen ngưỡng thích nghi / Màu)
      val outRgba = track(Mat())
      when (filter) {
        "gray" -> {
          val gray = track(Mat())
          Imgproc.cvtColor(bgr, gray, Imgproc.COLOR_BGR2GRAY)
          Imgproc.cvtColor(gray, outRgba, Imgproc.COLOR_GRAY2RGBA)
        }
        "bw" -> {
          val gray = track(Mat())
          Imgproc.cvtColor(bgr, gray, Imgproc.COLOR_BGR2GRAY)
          val block = ((min(w, h) / 36).coerceIn(15, 61)) or 1
          val cVal = (12.0 - brightness * 20.0).coerceIn(4.0, 22.0)
          val bw = track(Mat())
          Imgproc.adaptiveThreshold(
            gray,
            bw,
            255.0,
            Imgproc.ADAPTIVE_THRESH_GAUSSIAN_C,
            Imgproc.THRESH_BINARY,
            block,
            cVal
          )
          Imgproc.cvtColor(bw, outRgba, Imgproc.COLOR_GRAY2RGBA)
        }
        else -> {
          Imgproc.cvtColor(bgr, outRgba, Imgproc.COLOR_BGR2RGBA)
        }
      }

      Utils.matToBitmap(outRgba, bitmap)
      return true
    } catch (_: Throwable) {
      return false
    } finally {
      for (m in mats) {
        runCatching { m.release() }
      }
    }
  }
}
