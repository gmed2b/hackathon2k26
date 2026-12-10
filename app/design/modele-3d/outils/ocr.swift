import Foundation
import Vision
import AppKit
// usage: ocr image.png x y w h  -> JSON lines {t, x, y, w, h, c} en pixels de l'image complète
let a = CommandLine.arguments
let img = NSImage(contentsOfFile: a[1])!
var r = NSRect(x: 0, y: 0, width: img.size.width, height: img.size.height)
let cg0 = img.cgImage(forProposedRect: &r, context: nil, hints: nil)!
let ox = Int(a[2])!, oy = Int(a[3])!, w = Int(a[4])!, h = Int(a[5])!
let cg = cg0.cropping(to: CGRect(x: ox, y: oy, width: w, height: h))!
let req = VNRecognizeTextRequest()
req.recognitionLevel = .accurate
req.usesLanguageCorrection = false
req.minimumTextHeight = 0.003
let handler = VNImageRequestHandler(cgImage: cg, options: [:])
try! handler.perform([req])
for o in req.results ?? [] {
  guard let cand = o.topCandidates(1).first else { continue }
  let b = o.boundingBox
  let x = Double(ox) + b.minX * Double(w), y = Double(oy) + (1 - b.maxY) * Double(h)
  let s = cand.string.replacingOccurrences(of: "\"", with: "'")
  print("{\"t\":\"\(s)\",\"x\":\(Int(x)),\"y\":\(Int(y)),\"w\":\(Int(b.width*Double(w))),\"h\":\(Int(b.height*Double(h))),\"c\":\(cand.confidence)}")
}
