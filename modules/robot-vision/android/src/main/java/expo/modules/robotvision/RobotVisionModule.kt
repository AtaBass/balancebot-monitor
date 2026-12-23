package expo.modules.robotvision

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedRef

class RobotVisionModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RobotVision")
    AsyncFunction("sampleRGB") { photo: SharedRef<Bitmap>, width: Int, height: Int ->
      val output = resize(photo.ref, width, height)
      val colors = IntArray(width * height)
      output.getPixels(colors, 0, width, 0, 0, width, height)
      output.recycle()
      colors.map { it and 0xFFFFFF }
    }
    AsyncFunction("jpegFrame") { photo: SharedRef<Bitmap>, width: Int, height: Int ->
      val output = resize(photo.ref, width, height)
      try {
        val stream = java.io.ByteArrayOutputStream()
        check(output.compress(Bitmap.CompressFormat.JPEG, 72, stream))
        android.util.Base64.encodeToString(stream.toByteArray(), android.util.Base64.NO_WRAP)
      } finally {
        output.recycle()
      }
    }
  }

  private fun resize(input: Bitmap, width: Int, height: Int): Bitmap {
      require(width in 1..256 && height in 1..256)
      val scale = maxOf(width.toFloat() / input.width, height.toFloat() / input.height)
      val dx = (width - input.width * scale) / 2
      val dy = (height - input.height * scale) / 2
      val output = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
      Canvas(output).drawBitmap(input, null, RectF(dx, dy, width - dx, height - dy), Paint(Paint.FILTER_BITMAP_FLAG))
      return output
  }
}
