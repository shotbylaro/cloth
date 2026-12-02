// Vyřízne oblečení z fotek přes macOS Vision a uloží <jméno>-foto.png bez metadat (EXIF s GPS se zahodí).
// To je skutečná fotka kusu bez pozadí jen pro šatnu. Všude jinde je kresba z tools/kresba.mjs.
// Na každý řádek vypíše JSON { "soubor", "hex" } s průměrnou barvou kusu (podklad pro barvu v kartě).
// Použití: swift tools/vyrez.swift OBLECENI data/img
// Fotky *-cedulka.* přeskočí: ty slouží jen k vyčtení pracích symbolů a do repa nejdou.
import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

let args = CommandLine.arguments
guard args.count == 3 else {
  print("Použití: swift tools/vyrez.swift <složka-s-fotkami> <výstupní-složka>")
  exit(1)
}
let vstup = URL(fileURLWithPath: args[1])
let vystup = URL(fileURLWithPath: args[2])
try FileManager.default.createDirectory(at: vystup, withIntermediateDirectories: true)

let ctx = CIContext()
let pripony: Set = ["jpg", "jpeg", "png", "heic", "webp"]
let fotky = try FileManager.default.contentsOfDirectory(at: vstup, includingPropertiesForKeys: nil)
  .filter { pripony.contains($0.pathExtension.lowercased()) && !$0.deletingPathExtension().lastPathComponent.hasSuffix("-cedulka") }
  .sorted { $0.path < $1.path }

// Na fotce bývá i taška, postel nebo stůl. Kus leží uprostřed, takže bereme instance ze středové poloviny fotky.
// Jinobarevné rukávy Vision někdy dá jako zvláštní instanci, proto i menší instance, když mají aspoň 15 % té největší.
func instanceUprostred(_ maska: CVPixelBuffer) -> IndexSet {
  CVPixelBufferLockBaseAddress(maska, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(maska, .readOnly) }
  let w = CVPixelBufferGetWidth(maska), h = CVPixelBufferGetHeight(maska), radek = CVPixelBufferGetBytesPerRow(maska)
  let p = CVPixelBufferGetBaseAddress(maska)!.assumingMemoryBound(to: UInt8.self)
  var pocty = [Int: Int]()
  for y in stride(from: h / 4, to: 3 * h / 4, by: 2) {
    for x in stride(from: w / 4, to: 3 * w / 4, by: 2) {
      let l = Int(p[y * radek + x])
      if l > 0 { pocty[l, default: 0] += 1 }
    }
  }
  let nejvic = pocty.values.max() ?? 0
  let vybrane = IndexSet(pocty.filter { Double($0.value) >= 0.15 * Double(nejvic) }.keys)
  return vybrane.isEmpty ? IndexSet(integer: 1) : vybrane
}

func uloz(_ obr: CIImage, _ url: URL) throws {
  guard let cg = ctx.createCGImage(obr, from: obr.extent.integral),
        let cil = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { throw NSError(domain: "nejde uložit", code: 3) }
  CGImageDestinationAddImage(cil, cg, nil) // nil = žádná metadata
  guard CGImageDestinationFinalize(cil) else { throw NSError(domain: "nejde uložit", code: 4) }
}

func zmensi(_ obr: CIImage, _ max: CGFloat) -> CIImage {
  let m = min(1, max / Swift.max(obr.extent.width, obr.extent.height))
  return obr.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: m, kCIInputAspectRatioKey: 1])
}

var chyby = 0
for url in fotky {
  let jmeno = url.deletingPathExtension().lastPathComponent
  do {
    guard let obr = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else { throw NSError(domain: "nejde načíst", code: 1) }
    let pozadavek = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(ciImage: obr)
    try handler.perform([pozadavek])
    guard let vysledek = pozadavek.results?.first else { throw NSError(domain: "nenašel jsem žádný kus", code: 2) }
    let kus = instanceUprostred(vysledek.instanceMask)
    if kus.count > 1 { FileHandle.standardError.write("· \(jmeno): \(kus.count) části\n".data(using: .utf8)!) }
    let maska = try vysledek.generateMaskedImage(ofInstances: kus, from: handler, croppedToInstancesExtent: true)
    var vyrez = CIImage(cvPixelBuffer: maska)
    vyrez = vyrez.transformed(by: CGAffineTransform(translationX: -vyrez.extent.minX, y: -vyrez.extent.minY))
    let foto = zmensi(vyrez, 900)
    try uloz(foto, vystup.appendingPathComponent("\(jmeno)-foto.png"))

    // průměrná barva jen z pixelů kusu (rgb je premultiplikované alfou)
    let maly = zmensi(vyrez, 500)
    var px = [Float](repeating: 0, count: 4)
    let prumer = maly.applyingFilter("CIAreaAverage", parameters: [kCIInputExtentKey: CIVector(cgRect: maly.extent)])
    ctx.render(prumer, toBitmap: &px, rowBytes: 16, bounds: CGRect(x: 0, y: 0, width: 1, height: 1), format: .RGBAf, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))
    let a = max(px[3], 0.001)
    let hex = String(format: "#%02x%02x%02x", Int(min(1, px[0] / a) * 255), Int(min(1, px[1] / a) * 255), Int(min(1, px[2] / a) * 255))
    print("{\"soubor\":\"\(jmeno)\",\"hex\":\"\(hex)\"}")
  } catch {
    FileHandle.standardError.write("✗ \(jmeno): \((error as NSError).domain)\n".data(using: .utf8)!)
    chyby += 1
  }
}
exit(chyby == 0 ? 0 : 1)
