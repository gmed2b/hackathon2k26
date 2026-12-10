import ARKit
import Foundation
import Vision
import simd

/// Pose d'un QR code vu par la caméra, pour un QR de 1 m de côté.
///
/// Les quatre coins lus par Vision et les paramètres internes de la caméra (ARKit) donnent
/// une homographie, d'où l'on tire la position du centre du QR et la normale du panneau.
/// Toutes les longueurs sont proportionnelles au côté réel : il suffit de les multiplier par
/// la taille imprimée (champ `taille` du repère dans le plan). Les angles n'en dépendent pas.
struct PoseQr {
  /// Centre du QR dans le monde ARKit, pour un côté de 1 m (à multiplier par la taille,
  /// à partir de la position de la caméra : centre = camera + taille × decalageUnitaire).
  let decalageUnitaire: simd_float3
  /// Normale du panneau dans le monde ARKit, tournée vers la caméra (unitaire).
  let normale: simd_float3
  /// Position et axes de la caméra au moment de l'image (monde ARKit).
  let camera: simd_float4x4
  /// Côté apparent du QR dans l'image (pixels) : sert à écarter les lectures trop lointaines.
  let coteApparent: Float
  /// Instant de l'image (s depuis le démarrage du téléphone, horloge d'ARKit).
  var tempsImage: TimeInterval? = nil

  var positionCamera: simd_float3 {
    simd_float3(camera.columns.3.x, camera.columns.3.y, camera.columns.3.z)
  }

  /// Centre du QR dans le monde ARKit, pour un côté réel donné (m).
  func centre(taille: Float) -> simd_float3 {
    positionCamera + taille * decalageUnitaire
  }

  /// Le panneau est-il vertical (collé au mur) ? Sinon on ne s'en sert pas pour le cap.
  var surUnMur: Bool {
    abs(normale.y) < 0.5
  }

  /// Position de la caméra vue depuis le panneau, pour un côté de 1 m :
  /// - devant : distance devant le panneau (le long de sa normale) ;
  /// - lateral : décalage vers la droite d'une personne qui regarde le panneau ;
  /// - hauteur : hauteur du centre du QR au-dessus de la caméra ;
  /// - angle : cap de la caméra moins le cap « face au panneau » (rad, positif vers la droite).
  /// Même sens de rotation que le plan (x vers l'avant, y vers la droite vu de dessus).
  func relative() -> (devant: Double, lateral: Double, hauteur: Double, angle: Double)? {
    guard surUnMur else { return nil }
    let nh = simd_normalize(simd_float2(normale.x, normale.z))
    let d = -decalageUnitaire // de centre vers caméra
    let droite = simd_float2(nh.y, -nh.x)
    let dh = simd_float2(d.x, d.z)
    let axe = -simd_float3(camera.columns.2.x, camera.columns.2.y, camera.columns.2.z)
    guard hypot(axe.x, axe.z) > 0.3 else { return nil }
    let capCamera = atan2(Double(axe.z), Double(axe.x))
    let capFace = atan2(Double(nh.y), Double(nh.x)) + .pi
    return (
      Double(simd_dot(dh, nh)),
      Double(simd_dot(dh, droite)),
      Double(-d.y),
      angleNormalise(capCamera - capFace)
    )
  }
}

enum CalculPoseQr {
  /// Calcule la pose d'un QR code détecté par Vision sur l'image brute de la caméra
  /// (orientation `.up`, c'est-à-dire dans le repère des pixels de `capturedImage`).
  static func calculer(_ obs: VNBarcodeObservation, frame: ARFrame) -> PoseQr? {
    let w = Double(frame.camera.imageResolution.width)
    let h = Double(frame.camera.imageResolution.height)
    // Vision : coordonnées normalisées, origine en bas à gauche. Pixels : origine en haut à gauche.
    let coins = [obs.topLeft, obs.topRight, obs.bottomRight, obs.bottomLeft].map {
      simd_double2(Double($0.x) * w, (1 - Double($0.y)) * h)
    }
    // Côtés du quadrilatère : un QR trop petit ou trop déformé donne une pose instable
    var cotes: [Double] = []
    for i in 0..<4 { cotes.append(simd_distance(coins[i], coins[(i + 1) % 4])) }
    guard let mini = cotes.min(), let maxi = cotes.max(), mini > 40, maxi / mini < 3 else { return nil }

    // Carré de 1 m, centré, axes X à droite et Y en haut, normale Z vers le lecteur
    let modele: [simd_double2] = [
      simd_double2(-0.5, 0.5),
      simd_double2(0.5, 0.5),
      simd_double2(0.5, -0.5),
      simd_double2(-0.5, -0.5),
    ]
    guard let hm = homographie(de: modele, vers: coins) else { return nil }

    let k = frame.camera.intrinsics
    let kd = simd_double3x3(
      simd_double3(Double(k.columns.0.x), Double(k.columns.0.y), Double(k.columns.0.z)),
      simd_double3(Double(k.columns.1.x), Double(k.columns.1.y), Double(k.columns.1.z)),
      simd_double3(Double(k.columns.2.x), Double(k.columns.2.y), Double(k.columns.2.z))
    )
    let m = kd.inverse * hm
    var m1 = m.columns.0
    var m2 = m.columns.1
    var m3 = m.columns.2
    let lambda = 2 / (simd_length(m1) + simd_length(m2))
    m1 *= lambda
    m2 *= lambda
    m3 *= lambda
    // Le QR est devant la caméra (z > 0 dans le repère « vision » : x à droite, y en bas, z devant)
    if m3.z < 0 {
      m1 = -m1
      m2 = -m2
      m3 = -m3
    }
    var normaleVision = simd_normalize(simd_cross(m1, m2))
    if simd_dot(normaleVision, -m3) < 0 { normaleVision = -normaleVision }

    // Repère vision → repère caméra ARKit (x à droite, y en haut, z vers l'arrière)
    let versAR = simd_double3(1, -1, -1)
    let centreCam = m3 * versAR
    let normaleCam = normaleVision * versAR
    let t = frame.camera.transform
    let rotation = simd_float3x3(
      simd_float3(t.columns.0.x, t.columns.0.y, t.columns.0.z),
      simd_float3(t.columns.1.x, t.columns.1.y, t.columns.1.z),
      simd_float3(t.columns.2.x, t.columns.2.y, t.columns.2.z)
    )
    let decalage = rotation * simd_float3(centreCam)
    let normale = simd_normalize(rotation * simd_float3(normaleCam))
    return PoseQr(decalageUnitaire: decalage, normale: normale, camera: t, coteApparent: Float(cotes.reduce(0, +) / 4),
                  tempsImage: frame.timestamp)
  }

  /// Homographie H (à un facteur près, h33 = 1) telle que H·(X, Y, 1) ∝ (u, v, 1), par la méthode
  /// directe (DLT) sur quatre correspondances : système linéaire 8 × 8 résolu par Gauss.
  static func homographie(de a: [simd_double2], vers b: [simd_double2]) -> simd_double3x3? {
    var mat = [[Double]](repeating: [Double](repeating: 0, count: 9), count: 8)
    for i in 0..<4 {
      let (x, y, u, v) = (a[i].x, a[i].y, b[i].x, b[i].y)
      mat[2 * i] = [x, y, 1, 0, 0, 0, -u * x, -u * y, u]
      mat[2 * i + 1] = [0, 0, 0, x, y, 1, -v * x, -v * y, v]
    }
    for col in 0..<8 {
      var pivot = col
      for r in col..<8 where abs(mat[r][col]) > abs(mat[pivot][col]) { pivot = r }
      guard abs(mat[pivot][col]) > 1e-12 else { return nil }
      mat.swapAt(col, pivot)
      for r in 0..<8 where r != col {
        let f = mat[r][col] / mat[col][col]
        if f == 0 { continue }
        for c in col..<9 { mat[r][c] -= f * mat[col][c] }
      }
    }
    var hv = [Double](repeating: 0, count: 8)
    for i in 0..<8 { hv[i] = mat[i][8] / mat[i][i] }
    // simd : matrices rangées par colonnes
    return simd_double3x3(
      simd_double3(hv[0], hv[3], hv[6]),
      simd_double3(hv[1], hv[4], hv[7]),
      simd_double3(hv[2], hv[5], 1)
    )
  }
}
