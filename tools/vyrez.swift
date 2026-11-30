// Vyřízne oblečení z fotek přes macOS Vision, zmenší a uloží PNG bez metadat (EXIF s GPS se zahodí).
// Použití: swift tools/vyrez.swift OBLECENI img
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

var chyby = 0
for url in fotky {
  let jmeno = url.deletingPathExtension().lastPathComponent
  do {
    guard let obr = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else { throw NSError(domain: "nejde načíst", code: 1) }
    let pozadavek = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(ciImage: obr)
    try handler.perform([pozadavek])
    guard let vysledek = pozadavek.results?.first else { throw NSError(domain: "nenašel jsem žádný kus", code: 2) }
    let maska = try vysledek.generateMaskedImage(ofInstances: vysledek.allInstances, from: handler, croppedToInstancesExtent: true)
    var vyrez = CIImage(cvPixelBuffer: maska)
    let meritko = min(1, 900 / max(vyrez.extent.width, vyrez.extent.height))
    vyrez = vyrez.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: meritko, kCIInputAspectRatioKey: 1])
    guard let cg = ctx.createCGImage(vyrez, from: vyrez.extent.integral),
          let cil = CGImageDestinationCreateWithURL(vystup.appendingPathComponent("\(jmeno).png") as CFURL, UTType.png.identifier as CFString, 1, nil)
    else { throw NSError(domain: "nejde uložit", code: 3) }
    CGImageDestinationAddImage(cil, cg, nil) // nil = žádná metadata
    guard CGImageDestinationFinalize(cil) else { throw NSError(domain: "nejde uložit", code: 4) }
    print("✓ \(jmeno).png \(cg.width)×\(cg.height)")
  } catch {
    print("✗ \(jmeno): \((error as NSError).domain)")
    chyby += 1
  }
}
exit(chyby == 0 ? 0 : 1)
