import CoreMotion
import Foundation
import simd

/// Centrale inertielle (100 Hz), baromètre et podomètre du système.
///
/// - Cap : repère `xArbitraryCorrectedZVertical` (gyroscope + accéléromètre, sans magnétomètre :
///   l'acier d'un navire fausse la boussole). Orientation arbitraire, sens trigonométrique.
/// - Pas : pics de l'accélération verticale (repère terrestre), longueur par la formule de
///   Weinberg, étalonnée sur la foulée que CMPedometer apprend du GPS en extérieur.
/// - Étage : altitude relative de CMAltimeter (baromètre).
final class Mouvement {
  var pousser: (([String: Any]) -> Void)?
  /// Chaque pas détecté (file des capteurs) : temps (s depuis le démarrage du téléphone, même
  /// horloge qu'ARKit), longueur (m), cap de la marche dans le repère CoreMotion (rad).
  var surPas: ((Double, Double, Double) -> Void)?
  /// Chaque mesure du baromètre : temps (s), pression (hPa).
  var surPression: ((Double, Double) -> Void)?
  /// Les capteurs tournent-ils déjà ?
  var enCours: Bool { demarre }

  private let gestionnaire = CMMotionManager()
  private let altimetre = CMAltimeter()
  private let podometre = CMPedometer()
  private let file: OperationQueue = {
    let f = OperationQueue()
    f.maxConcurrentOperationCount = 1
    f.qualityOfService = .userInteractive
    f.name = "cf.mouvement"
    return f
  }()
  private var demarre = false

  // Convention du quaternion de CMAttitude, vérifiée à l'exécution grâce à la gravité
  private var versRepereDirect: Bool?
  private var cap = 0.0
  private var capArriereCourant: Double?
  private let verrou = NSLock()

  private let detecteur = DetecteurPas()
  private var racinesAmplitude: [Double] = []
  private var fouleeSysteme: Double?
  private var dernierCapEmis = 0.0

  func demarrer() {
    guard !demarre else { return }
    demarre = true
    if gestionnaire.isDeviceMotionAvailable {
      gestionnaire.deviceMotionUpdateInterval = 1.0 / 100.0
      gestionnaire.startDeviceMotionUpdates(using: .xArbitraryCorrectedZVertical, to: file) { [weak self] m, _ in
        if let m { self?.traiter(m) }
      }
    }
    if CMAltimeter.isRelativeAltitudeAvailable() {
      altimetre.startRelativeAltitudeUpdates(to: file) { [weak self] d, _ in
        guard let d else { return }
        self?.surPression?(d.timestamp, d.pressure.doubleValue * 10)
        self?.pousser?([
          "t": "altitude", "ts": d.timestamp * 1000, "relative": d.relativeAltitude.doubleValue,
          "source": "barometre", "pression": d.pressure.doubleValue * 10,
        ])
      }
    }
    if CMPedometer.isStepCountingAvailable() && CMPedometer.isDistanceAvailable() {
      podometre.startUpdates(from: Date()) { [weak self] d, _ in
        guard let d, let distance = d.distance?.doubleValue, d.numberOfSteps.intValue >= 15 else { return }
        let foulee = distance / d.numberOfSteps.doubleValue
        guard foulee > 0.35, foulee < 1.1 else { return }
        self?.file.addOperation {
          self?.fouleeSysteme = foulee
          self?.pousser?(["t": "foulee", "longueur": foulee])
        }
      }
    }
  }

  func arreter() {
    gestionnaire.stopDeviceMotionUpdates()
    altimetre.stopRelativeAltitudeUpdates()
    podometre.stopUpdates()
    demarre = false
  }

  /// Cap (repère capteurs) de l'axe optique de la caméra arrière, s'il est assez horizontal.
  func capArriere() -> Double? {
    verrou.lock()
    defer { verrou.unlock() }
    return capArriereCourant
  }

  private func traiter(_ m: CMDeviceMotion) {
    let q = m.attitude.quaternion
    let quat = simd_quatd(ix: q.x, iy: q.y, iz: q.z, r: q.w)
    let gravite = simd_double3(m.gravity.x, m.gravity.y, m.gravity.z)

    // Le quaternion transforme-t-il l'appareil vers le repère terrestre, ou l'inverse ?
    // La gravité doit valoir (0, 0, −1) dans le repère terrestre : on tranche dès que
    // le téléphone est incliné (à plat, les deux conventions donnent le même z).
    if versRepereDirect == nil, abs(gravite.z) < 0.9 {
      let a = quat.act(gravite).z
      let b = quat.inverse.act(gravite).z
      if abs(a - b) > 0.2 { versRepereDirect = a < b }
    }
    let direct = versRepereDirect ?? false
    func versRepere(_ v: simd_double3) -> simd_double3 { direct ? quat.act(v) : quat.inverse.act(v) }

    // Direction « vers l'avant » de l'utilisateur, téléphone tenu devant lui, de à plat à vertical :
    // somme des projections horizontales du haut de l'écran (+Y) et de l'axe de la caméra (−Z).
    let haut = versRepere(simd_double3(0, 1, 0))
    let arriere = versRepere(simd_double3(0, 0, -1))
    let fx = haut.x + arriere.x
    let fy = haut.y + arriere.y
    if hypot(fx, fy) > 0.3 { cap = atan2(fy, fx) }
    verrou.lock()
    capArriereCourant = hypot(arriere.x, arriere.y) > 0.5 ? atan2(arriere.y, arriere.x) : nil
    verrou.unlock()

    let ts = m.timestamp * 1000
    if ts - dernierCapEmis > 66 {
      dernierCapEmis = ts
      pousser?(["t": "cap", "ts": ts, "cap": cap])
    }

    // Accélération verticale (en g) dans le repère terrestre
    let ua = simd_double3(m.userAcceleration.x, m.userAcceleration.y, m.userAcceleration.z)
    let verticale = versRepere(ua).z
    if let amplitude = detecteur.ajouter(verticale, temps: m.timestamp) {
      let racine = pow(max(amplitude, 0.05) * 9.81, 0.25)
      racinesAmplitude.append(racine)
      if racinesAmplitude.count > 40 { racinesAmplitude.removeFirst() }
      let moyenne = racinesAmplitude.reduce(0, +) / Double(racinesAmplitude.count)
      var longueur = 0.47 * racine
      if let f = fouleeSysteme, moyenne > 0 { longueur = f * racine / moyenne }
      longueur = min(1.1, max(0.3, longueur))
      pousser?(["t": "pas", "ts": ts, "cap": cap, "longueur": longueur])
      surPas?(m.timestamp, longueur, cap)
    }
  }
}

/// Détection de pas sur l'accélération verticale filtrée : un pic au-dessus d'un seuil,
/// suivi d'un retour sous zéro, au moins 0,28 s après le pas précédent.
final class DetecteurPas {
  private var filtree = 0.0
  private var auDessus = false
  private var amax = -10.0
  private var amin = 10.0
  private var dernierPas: TimeInterval = 0
  private let seuil = 0.09

  /// Renvoie l'amplitude crête à crête (en g) quand un pas est détecté.
  func ajouter(_ a: Double, temps: TimeInterval) -> Double? {
    filtree += 0.18 * (a - filtree)
    amax = max(amax, filtree)
    amin = min(amin, filtree)
    if !auDessus, filtree > seuil {
      auDessus = true
    } else if auDessus, filtree < -0.01 {
      auDessus = false
      let amplitude = amax - amin
      amax = -10
      amin = 10
      if temps - dernierPas > 0.28, amplitude > 0.12 {
        dernierPas = temps
        return amplitude
      }
    }
    return nil
  }
}
