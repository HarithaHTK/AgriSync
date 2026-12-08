// Draws the Android and iOS app icons and launch images from the portal's icon.
// macOS only. Run in apps/mobile:  swift tool/make_icons.swift
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let sourcePath = "../portal/src/app/icon.png"

guard
  let input = CGImageSourceCreateWithURL(URL(fileURLWithPath: sourcePath) as CFURL, nil),
  let logo = CGImageSourceCreateImageAtIndex(input, 0, nil)
else { fatalError("Can't read \(sourcePath)") }

enum Backdrop { case none, white, roundedWhite }

/// A square `size` pixels wide with the logo centred, `fill` of it wide.
func draw(_ path: String, size: Int, fill: CGFloat, backdrop: Backdrop) {
  // The App Store refuses icons with an alpha channel.
  let alpha: CGImageAlphaInfo = backdrop == .white ? .noneSkipLast : .premultipliedLast
  let context = CGContext(
    data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: alpha.rawValue)!
  context.interpolationQuality = .high

  let side = CGFloat(size)
  let canvas = CGRect(x: 0, y: 0, width: side, height: side)
  context.setFillColor(CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1))
  switch backdrop {
  case .none: break
  case .white: context.fill(canvas)
  case .roundedWhite:
    let inset = canvas.insetBy(dx: side / 24, dy: side / 24)
    context.addPath(CGPath(roundedRect: inset, cornerWidth: side / 6, cornerHeight: side / 6, transform: nil))
    context.fillPath()
  }

  let width = side * fill
  let height = width * CGFloat(logo.height) / CGFloat(logo.width)
  context.draw(logo, in: CGRect(x: (side - width) / 2, y: (side - height) / 2, width: width, height: height))

  let url = URL(fileURLWithPath: path)
  try! FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
  let output = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(output, context.makeImage()!, nil)
  guard CGImageDestinationFinalize(output) else { fatalError("Can't write \(path)") }
}

// Android. An adaptive icon is 108dp, of which launchers may crop all but the middle 66dp circle.
let res = "android/app/src/main/res"
for (density, scale) in [("mdpi", 1.0), ("hdpi", 1.5), ("xhdpi", 2.0), ("xxhdpi", 3.0), ("xxxhdpi", 4.0)] {
  draw("\(res)/mipmap-\(density)/ic_launcher.png", size: Int(48 * scale), fill: 0.78, backdrop: .roundedWhite)
  draw("\(res)/mipmap-\(density)/ic_launcher_foreground.png", size: Int(108 * scale), fill: 60.0 / 108, backdrop: .none)
  draw("\(res)/mipmap-\(density)/launch_image.png", size: Int(120 * scale), fill: 1, backdrop: .none)
}

// iOS: the sizes are the ones named in the asset catalogue.
let icons = "ios/Runner/Assets.xcassets/AppIcon.appiconset"
for name in try! FileManager.default.contentsOfDirectory(atPath: icons) where name.hasSuffix(".png") {
  // "Icon-App-83.5x83.5@2x.png" is 167 pixels.
  let parts = name.dropFirst("Icon-App-".count).dropLast(".png".count).split(separator: "@")
  let points = Double(parts[0].split(separator: "x")[0])!
  let scale = Double(parts[1].dropLast())!
  draw("\(icons)/\(name)", size: Int(points * scale), fill: 0.84, backdrop: .white)
}
for (suffix, scale) in [("", 1), ("@2x", 2), ("@3x", 3)] {
  draw("ios/Runner/Assets.xcassets/LaunchImage.imageset/LaunchImage\(suffix).png", size: 120 * scale, fill: 1, backdrop: .none)
}
print("Icons written.")
