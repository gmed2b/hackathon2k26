import Foundation
import simd

/// Passage du monde ARKit au plan du navire, et sa confiance.
///
/// Le plan est en mètres, x vers l'avant, y vers la droite (tribord) vu de dessus. Le monde
/// ARKit, vu de dessus, a la même orientation en prenant (x, z) : on passe de l'un à l'autre
/// par une rotation autour de la verticale (theta) et une translation (tx, ty). L'altitude du
/// plan vaut la hauteur ARKit plus tz.
///
/// La confiance est tenue comme deux variances (position, cap) : elles grandissent quand on
/// marche (dérive de l'odométrie) et diminuent à chaque recalage (QR code, murs, estimation
/// du module web), à la manière d'un filtre de Kalman réduit à deux nombres.
struct Calage {
  var theta: Double
  var tx: Double
  var ty: Double
  var tz: Double
  /// Variance de la position (m²) et du cap (rad²).
  var varPosition: Double
  var varCap: Double

  func versPlan(_ p: simd_float3) -> (x: Double, y: Double, altitude: Double) {
    let c = cos(theta), s = sin(theta)
    let x = Double(p.x), z = Double(p.z)
    return (c * x - s * z + tx, s * x + c * z + ty, Double(p.y) + tz)
  }

  /// Cap du plan (rad) d'une direction horizontale du monde ARKit.
  func capPlan(_ direction: simd_float3) -> Double {
    angleNormalise(atan2(Double(direction.z), Double(direction.x)) + theta)
  }

  /// Change le cap en gardant fixe le point du plan sous la caméra (pas de saut sous les pieds).
  mutating func tourner(de dtheta: Double, autour p: simd_float3) {
    let q = versPlan(p)
    theta = angleNormalise(theta + dtheta)
    let c = cos(theta), s = sin(theta)
    tx = q.x - (c * Double(p.x) - s * Double(p.z))
    ty = q.y - (s * Double(p.x) + c * Double(p.z))
  }

  /// Place la caméra (ou un point vu) à une position donnée du plan.
  mutating func placer(_ p: simd_float3, en x: Double, _ y: Double) {
    let c = cos(theta), s = sin(theta)
    tx = x - (c * Double(p.x) - s * Double(p.z))
    ty = y - (s * Double(p.x) + c * Double(p.z))
  }

  /// Interpolation douce vers un autre calage (affichage sans à-coups).
  func vers(_ cible: Calage, k: Double) -> Calage {
    var r = self
    r.theta = angleNormalise(theta + k * angleNormalise(cible.theta - theta))
    r.tx += k * (cible.tx - tx)
    r.ty += k * (cible.ty - ty)
    r.tz += k * (cible.tz - tz)
    r.varPosition = cible.varPosition
    r.varCap = cible.varCap
    return r
  }

  /// Transformation à donner à l'entité « plan » de la scène : ses coordonnées locales sont
  /// celles du plan rangées en (x, altitude, y).
  var transformationScene: (rotation: simd_quatf, translation: simd_float3) {
    let c = cos(theta), s = sin(theta)
    let t = simd_float3(Float(-tx * c - ty * s), Float(-tz), Float(tx * s - ty * c))
    return (simd_quatf(angle: Float(theta), axis: [0, 1, 0]), t)
  }
}

/// Fusion scalaire (filtre de Kalman à une dimension) : gain d'une mesure de variance `r`.
func gainKalman(_ variance: Double, _ r: Double) -> Double {
  variance / max(1e-9, variance + r)
}

func degres(_ d: Double) -> Double { d * .pi / 180 }
