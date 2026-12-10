import Foundation

// Outils communs du localisateur : vecteurs 2D, angles, tirage aléatoire reproductible.
//
// Tout le dossier `Localisation/` est en Swift pur (Foundation seulement) : il se compile
// dans le module iOS et se teste sur le Mac (`tests-localisation/`, `swift test`).
// Les noms sont préfixés ou rangés dans des espaces de noms pour ne pas entrer en
// collision avec les fonctions globales du module (`angleNormalise`, `degres`…).

public typealias Vecteur2 = SIMD2<Double>
public typealias Vecteur3 = SIMD3<Double>

public enum Geo {
  /// Angle ramené dans ]-π, π].
  @inline(__always)
  public static func angle(_ a: Double) -> Double {
    var r = a.truncatingRemainder(dividingBy: 2 * .pi)
    if r > .pi { r -= 2 * .pi } else if r <= -.pi { r += 2 * .pi }
    return r
  }

  @inline(__always)
  public static func radians(_ degres: Double) -> Double { degres * .pi / 180 }

  @inline(__always)
  public static func degres(_ radians: Double) -> Double { radians * 180 / .pi }

  @inline(__always)
  public static func longueur(_ v: Vecteur2) -> Double { (v.x * v.x + v.y * v.y).squareRoot() }

  @inline(__always)
  public static func distance(_ a: Vecteur2, _ b: Vecteur2) -> Double { longueur(a - b) }

  /// Rotation d'angle `theta` (même sens que `Calage.versPlan` : x' = c·x − s·y, y' = s·x + c·y).
  @inline(__always)
  public static func tourner(_ v: Vecteur2, _ theta: Double) -> Vecteur2 {
    let c = cos(theta), s = sin(theta)
    return Vecteur2(c * v.x - s * v.y, s * v.x + c * v.y)
  }

  /// Projection horizontale d'un point ARKit : (x, z). Vu de dessus, (x, z) d'ARKit et
  /// (x, y) du plan ont la même orientation (voir `Calage.swift`).
  @inline(__always)
  public static func horizontal(_ p: Vecteur3) -> Vecteur2 { Vecteur2(p.x, p.z) }

  /// Lacet (cap dans le repère ARKit horizontal) d'une direction 3D : atan2(z, x).
  public static func lacet(_ direction: Vecteur3) -> Double? {
    let h = (direction.x * direction.x + direction.z * direction.z).squareRoot()
    guard h > 1e-6 else { return nil }
    return atan2(direction.z, direction.x)
  }

  /// Lacet de l'axe de visée d'une caméra ARKit (−Z de la transformation), à partir des
  /// trois composantes de la 3e colonne de `camera.transform`.
  public static func lacetCamera(colonne2 c: Vecteur3) -> Double? {
    lacet(-c)
  }

  /// Point dans un polygone (règle pair-impair).
  public static func dansPolygone(_ p: Vecteur2, _ poly: [Vecteur2]) -> Bool {
    var dedans = false
    var j = poly.count - 1
    for i in 0..<poly.count {
      let a = poly[i], b = poly[j]
      if (a.y > p.y) != (b.y > p.y), p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x {
        dedans.toggle()
      }
      j = i
    }
    return dedans
  }

  public static func aire(_ poly: [Vecteur2]) -> Double {
    var s = 0.0
    var j = poly.count - 1
    for i in 0..<poly.count {
      s += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y)
      j = i
    }
    return abs(s / 2)
  }

  /// Distance d'un point à un segment.
  public static func distanceSegment(_ p: Vecteur2, _ a: Vecteur2, _ b: Vecteur2) -> Double {
    let d = b - a
    let l2 = d.x * d.x + d.y * d.y
    let t = l2 == 0 ? 0 : max(0, min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / l2))
    return longueur(p - (a + t * d))
  }
}

/// Générateur pseudo-aléatoire reproductible (SplitMix64), avec tirage gaussien.
/// Une graine fixe rend les tests et les rejeux déterministes.
public struct Aleatoire {
  private var etat: UInt64
  private var gaussienneEnReserve: Double?

  public init(graine: UInt64) { etat = graine &+ 0x9E37_79B9_7F4A_7C15 }

  @inline(__always)
  public mutating func suivant() -> UInt64 {
    etat &+= 0x9E37_79B9_7F4A_7C15
    var z = etat
    z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
    z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
    return z ^ (z >> 31)
  }

  /// Uniforme dans [0, 1[.
  @inline(__always)
  public mutating func uniforme() -> Double {
    Double(suivant() >> 11) * (1.0 / 9_007_199_254_740_992.0)
  }

  public mutating func uniforme(_ a: Double, _ b: Double) -> Double { a + (b - a) * uniforme() }

  /// Gaussienne (Box-Muller).
  public mutating func gauss(_ moyenne: Double = 0, _ sigma: Double = 1) -> Double {
    if let g = gaussienneEnReserve {
      gaussienneEnReserve = nil
      return moyenne + sigma * g
    }
    var u = uniforme()
    if u < 1e-300 { u = 1e-300 }
    let v = uniforme()
    let r = (-2 * log(u)).squareRoot()
    gaussienneEnReserve = r * sin(2 * .pi * v)
    return moyenne + sigma * r * cos(2 * .pi * v)
  }
}
