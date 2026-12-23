import ExpoModulesCore
import UIKit

public final class RobotVisionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RobotVision")
    AsyncFunction("jpegFrame") { (photo: SharedRef<UIImage>, width: Int, height: Int) throws -> String in
      guard (1...256).contains(width), (1...256).contains(height) else { throw CocoaError(.coderInvalidValue) }
      let input = photo.ref
      let w = CGFloat(width), h = CGFloat(height)
      let k = max(w / input.size.width, h / input.size.height)
      let size = CGSize(width: input.size.width * k, height: input.size.height * k)
      let format = UIGraphicsImageRendererFormat()
      format.scale = 1
      let image = UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: format).image { _ in
        input.draw(in: CGRect(x: (w - size.width) / 2, y: (h - size.height) / 2, width: size.width, height: size.height))
      }
      guard let data = image.jpegData(compressionQuality: 0.72) else { throw CocoaError(.coderInvalidValue) }
      return data.base64EncodedString()
    }
    AsyncFunction("sampleRGB") { (photo: SharedRef<UIImage>, width: Int, height: Int) throws -> [Int] in
      guard (1...256).contains(width), (1...256).contains(height) else {
        throw CocoaError(.coderInvalidValue)
      }
      let input = photo.ref
      let w = CGFloat(width), h = CGFloat(height)
      let factor = max(w / input.size.width, h / input.size.height)
      let dx = (w - input.size.width * factor) / 2
      let dy = (h - input.size.height * factor) / 2
      var pixels = [UInt8](repeating: 0, count: width * height * 4)
      try pixels.withUnsafeMutableBytes { buffer in
        guard let ctx = CGContext(data: buffer.baseAddress, width: width, height: height,
          bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(),
          bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.noneSkipLast.rawValue) else { throw CocoaError(.coderInvalidValue) }
        ctx.translateBy(x: 0, y: h)
        ctx.scaleBy(x: 1, y: -1)
        UIGraphicsPushContext(ctx)
        defer { UIGraphicsPopContext() }
        input.draw(in: CGRect(x: dx, y: dy, width: w - 2 * dx, height: h - 2 * dy))
      }
      return stride(from: 0, to: pixels.count, by: 4).map { i in
        let red = Int(pixels[i]) << 16
        let green = Int(pixels[i + 1]) << 8
        return red | green | Int(pixels[i + 2])
      }
    }
  }
}
