import ARKit
import CoreMotion
import Foundation

/// Horloge commune à toutes les mesures : temps depuis le démarrage du téléphone, en millisecondes
/// (même base que CMDeviceMotion.timestamp et ARFrame.timestamp).
func maintenantMs() -> Double {
  ProcessInfo.processInfo.systemUptime * 1000
}

func angleNormalise(_ a: Double) -> Double {
  atan2(sin(a), cos(a))
}

/// Chef d'orchestre des capteurs. Une seule instance, partagée par le module et la vue caméra.
final class MoteurCapteurs {
  static let partage = MoteurCapteurs()

  let mouvement = Mouvement()
  let vision = VisionAR()
  let foule = Foule()
  let balises = Balises()

  /// Appelé sur le fil principal avec un lot de messages du pont.
  var emettre: (([[String: Any]]) -> Void)?

  private var tampon: [[String: Any]] = []
  private let verrou = NSLock()
  private var minuteur: Timer?
  private var arVoulu = false

  private init() {
    let pousser: ([String: Any]) -> Void = { [weak self] m in self?.pousser(m) }
    mouvement.pousser = pousser
    vision.pousser = pousser
    foule.pousser = pousser
    balises.pousser = pousser
    vision.capArriereCapteurs = { [weak self] in self?.mouvement.capArriere() }
  }

  func capacites() -> [String] {
    var c: [String] = []
    if CMMotionManager().isDeviceMotionAvailable { c += ["pas", "cap"] }
    if CMAltimeter.isRelativeAltitudeAvailable() { c.append("altimetre") }
    if ARWorldTrackingConfiguration.isSupported { c += ["ar", "qr", "ar-guidage"] }
    c += ["foule", "balises"]
    return c
  }

  private func pousser(_ m: [String: Any]) {
    verrou.lock()
    tampon.append(m)
    if tampon.count > 600 { tampon.removeFirst(200) }
    verrou.unlock()
  }

  private func vider() {
    verrou.lock()
    let lot = tampon
    tampon.removeAll(keepingCapacity: true)
    verrou.unlock()
    if !lot.isEmpty { emettre?(lot) }
  }

  func demarrer(ar: Bool, foule avecFoule: Bool, balises avecBalises: Bool) {
    DispatchQueue.main.async {
      if self.minuteur == nil {
        self.minuteur = Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in self?.vider() }
      }
    }
    mouvement.demarrer()
    arVoulu = ar
    vision.definirOdometrie(ar)
    if ar, !vision.enCours { vision.lancer() }
    if !ar, vision.enCours { vision.pause() }
    if avecFoule { foule.demarrer() }
    if avecBalises { balises.demarrer() }
  }

  func scannerQr(_ actif: Bool) {
    vision.definirScanIntensif(actif)
    if actif && !vision.enCours { vision.lancer() }
    if !actif && !arVoulu { vision.pause() }
  }

  /// Écran de guidage en réalité augmentée ouvert ou fermé : même session ARKit, avec la
  /// détection des sols et des murs. La caméra reste allumée tant que l'écran est ouvert.
  func guidage(_ actif: Bool) {
    vision.definirGuidage(actif)
    if actif && !vision.enCours { vision.lancer() }
    if !actif && !arVoulu { vision.pause() }
  }

  func devenirBalise(major: Int, minor: Int) {
    foule.arreterAnnonce()
    balises.annoncer(major: major, minor: minor)
  }

  func arreter() {
    mouvement.arreter()
    vision.pause()
    foule.arreter()
    balises.arreter()
    DispatchQueue.main.async {
      self.minuteur?.invalidate()
      self.minuteur = nil
    }
  }
}
