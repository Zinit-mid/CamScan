import ExpoModulesCore
import UIKit
import CoreImage
import ImageIO

public class ScanImageModule: Module {
  private let ci = CIContext(options: [.cacheIntermediates: false])
  private func url(_ s: String) -> URL { s.hasPrefix("file:") ? URL(string: s)! : URL(fileURLWithPath:s) }
  private func fail(_ text:String) -> NSError { NSError(domain:"ScanImage",code:1,userInfo:[NSLocalizedDescriptionKey:text]) }
  private func load(_ source:String,_ limit:Int) throws -> CIImage {
    guard let src=CGImageSourceCreateWithURL(url(source) as CFURL,nil),
      let cg=CGImageSourceCreateThumbnailAtIndex(src,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:limit] as CFDictionary)
    else { throw fail("Không đọc được ảnh") }
    return CIImage(cgImage:cg)
  }
  private func render(_ source:String,_ target:String,_ options:String) throws -> [String:Int] {
    guard let o=try JSONSerialization.jsonObject(with:Data(options.utf8)) as? [String:Any],
          let q=o["corners"] as? [Double], q.count==8 else { throw fail("Thông số ảnh không hợp lệ") }
    let maxSide=max(200,min(4200,o["maxSide"] as? Int ?? 2400))
    var img=try load(source,maxSide)
    let w=img.extent.width, h=img.extent.height
    func point(_ i:Int)->CIVector { CIVector(x:CGFloat(q[i])*w,y:(1-CGFloat(q[i+1]))*h) }
    img=img.applyingFilter("CIPerspectiveCorrection",parameters:["inputTopLeft":point(0),"inputTopRight":point(2),"inputBottomRight":point(4),"inputBottomLeft":point(6)])
    guard !img.extent.isInfinite, img.extent.width>1, img.extent.height>1 else { throw fail("Vùng cắt không hợp lệ") }
    let filter=o["filter"] as? String ?? "original"
    let base:Double = filter=="color" ? 1.08 : filter=="clear" ? 1.18 : filter=="bw" ? 1.65 : 1
    img=img.applyingFilter("CIColorControls",parameters:[kCIInputSaturationKey:filter=="gray" || filter=="bw" ? 0:1,kCIInputContrastKey:max(0.3,base*(1+(o["contrast"] as? Double ?? 0))),kCIInputBrightnessKey:(o["brightness"] as? Double ?? 0)+(filter=="clear" ? 0.07:0)])
    if o["shadow"] as? Bool == true { img=img.applyingFilter("CIGammaAdjust",parameters:["inputPower":0.72]) }
    if let strength=o["sharpness"] as? Double,strength>0 {
      let radius=max(2.0,Double(max(img.extent.width,img.extent.height))/600.0)
      img=img.applyingFilter("CIUnsharpMask",parameters:[kCIInputRadiusKey:radius,kCIInputIntensityKey:min(1.0,strength)*1.2])
      img=img.applyingFilter("CISharpenLuminance",parameters:[kCIInputSharpnessKey:min(1.0,strength)*0.7])
    }
    if filter=="bw" {
      let kernel=CIColorKernel(source:"kernel vec4 threshold(__sample s) { float l=dot(s.rgb,vec3(0.299,0.587,0.114)); return vec4(vec3(step(0.667,l)),1.0); }")
      if let bw=kernel?.apply(extent:img.extent,arguments:[img]) { img=bw }
    }
    let rot=o["rotation"] as? Int ?? 0
    img=img.transformed(by:CGAffineTransform(rotationAngle:-CGFloat(rot) * .pi / 180))
    img=img.transformed(by:CGAffineTransform(translationX:-img.extent.minX,y:-img.extent.minY))
    let scale=min(1,CGFloat(maxSide)/max(img.extent.width,img.extent.height))
    img=img.transformed(by:CGAffineTransform(scaleX:scale,y:scale))
    guard let cg=ci.createCGImage(img,from:img.extent.integral) else { throw fail("Không xử lý được ảnh") }
    let result=UIImage(cgImage:cg)
    let quality=CGFloat(o["quality"] as? Int ?? 92)/100
    guard let data=((o["format"] as? String) == "png" ? result.pngData():result.jpegData(compressionQuality:quality)) else { throw fail("Không mã hóa được ảnh") }
    try data.write(to:url(target),options:.atomic)
    return ["width":cg.width,"height":cg.height]
  }
  public func definition() -> ModuleDefinition {
    Name("ScanImage")
    AsyncFunction("grayPreview") { (source:String) -> [String:Any] in
      let img=try self.load(source,192)
      guard let cg=self.ci.createCGImage(img,from:img.extent) else { throw self.fail("Không đọc được ảnh") }
      let w=cg.width,h=cg.height
      var pixels=[UInt8](repeating:0,count:w*h)
      let drawn=pixels.withUnsafeMutableBytes { bytes -> Bool in
        guard let ctx=CGContext(data:bytes.baseAddress,width:w,height:h,bitsPerComponent:8,bytesPerRow:w,space:CGColorSpaceCreateDeviceGray(),bitmapInfo:CGImageAlphaInfo.none.rawValue) else { return false }
        ctx.draw(cg,in:CGRect(x:0,y:0,width:w,height:h))
        return true
      }
      guard drawn else { throw self.fail("Không thể tạo bản xem trước") }
      return ["width":w,"height":h,"gray":pixels.map{Int($0)}]
    }
    AsyncFunction("render") { (source:String,target:String,options:String) -> [String:Int] in
      try self.render(source,target,options)
    }
    AsyncFunction("pdf") { (sources:[String],target:String,paper:String) in
      guard !sources.isEmpty else { throw self.fail("Tài liệu trống") }
      let renderer=UIGraphicsPDFRenderer(bounds:CGRect(x:0,y:0,width:595,height:842))
      var fault:Error?
      try renderer.writePDF(to:self.url(target)) { context in
        for source in sources {
          if fault != nil { break }
          autoreleasepool {
            do {
              let img=try self.load(source,3500)
              guard let cg=self.ci.createCGImage(img,from:img.extent) else { throw self.fail("Không đọc được trang PDF") }
              let w=CGFloat(cg.width),h=CGFloat(cg.height)
              let size:CGSize = paper=="A4" ? CGSize(width:595,height:842) : paper=="A5" ? CGSize(width:420,height:595) : CGSize(width:842*w/max(w,h),height:842*h/max(w,h))
              context.beginPage(withBounds:CGRect(origin:.zero,size:size),pageInfo:[:])
              let margin:CGFloat=paper=="original" ? 0:10
              let s=min((size.width-margin*2)/w,(size.height-margin*2)/h)
              UIImage(cgImage:cg).draw(in:CGRect(x:(size.width-w*s)/2,y:(size.height-h*s)/2,width:w*s,height:h*s))
            } catch { fault=error }
          }
        }
      }
      if let error=fault { try? FileManager.default.removeItem(at:self.url(target)); throw error }
    }
  }
}
