import ARKit
import Foundation
import Vision

/// ARKit (odométrie visuelle-inertielle) et lecture des QR codes par Vision, sur la même caméra.
///
/// - Déplacements : position de la caméra d'une image à l'autre, ramenée dans le repère des
///   capteurs CoreMotion (même orientation que les pas), envoyée par petits morceaux (≈ 10 Hz).
/// - QR codes : lus en passant, sans viser, 3 fois par seconde ; 10 fois par seconde en mode scan.
/// - Pose des QR codes : position et orientation du panneau par rapport à la caméra
///   (PoseQr), envoyées au module web et à l'écran de guidage en réalité augmentée.
/// La session tourne sans affichage ; la vue CapteursBordView la montre quand il faut viser,
/// et GuidageARView quand on guide en réalité augmentée.
final class VisionAR: NSObject, ARSessionDelegate {
  var pousser: (([String: Any]) -> Void)?
  /// Cap de l'axe optique dans le repère CoreMotion, pour aligner les deux repères.
  var capArriereCapteurs: (() -> Double?)?
  /// Chaque lecture de QR code avec sa pose (file ARKit). Utilisé par le guidage AR.
  var surQr: ((String, PoseQr?) -> Void)?
  /// Chaque nouvelle image ARKit (≈ 30 Hz, file ARKit). Utilisé par le localisateur du guidage AR.
  /// Ne pas garder l'image : ARKit en manque si on en retient plusieurs.
  var surImage: ((ARFrame) -> Void)?

  let session = ARSession()
  private let file = DispatchQueue(label: "cf.ar", qos: .userInteractive)
  private var minuteur: DispatchSourceTimer?
  private(set) var enCours = false

  private var odometrie = false
  private var scanIntensif = false
  private var derniereImage: TimeInterval = 0
  private var precedente: simd_float3?
  private var cumul = (u: 0.0, v: 0.0, z: 0.0)
  private var dernierEnvoi: TimeInterval = 0
  private var dernierAltitude: TimeInterval = 0
  /// Écart d'orientation entre le repère ARKit et le repère CoreMotion (rad).
  private var ecart: Double?
  private var etatSuivi = ""
  private var dernierScan: TimeInterval = 0
  private var dernierQr: (contenu: String, temps: TimeInterval)?
  /// Guidage AR affiché : plans (sol, murs), occlusion par les personnes, lecture plus fréquente.
  private var guidage = false
  private let verrouEcart = NSLock()
  private var ecartPartage: Double?

  /// Écart d'orientation entre ARKit et CoreMotion (rad), lisible depuis n'importe quel fil :
  /// cap capteurs = cap ARKit (vu de dessus, sens trigonométrique en (x, −z)) + écart.
  var ecartCapteurs: Double? {
    verrouEcart.lock()
    defer { verrouEcart.unlock() }
    return ecartPartage
  }

  /// Le guidage AR demande la détection des plans et l'occlusion par les personnes.
  /// Si la session tourne déjà, on change de configuration sans perdre le suivi.
  func definirGuidage(_ actif: Bool) {
    file.async {
      self.guidage = actif
      guard self.enCours else { return }
      self.session.run(self.configuration(), options: [])
      // À la fermeture, la vue AR peut mettre la session en pause en disparaissant :
      // on relance une fois de plus, sans perdre le suivi, pour garder l'odométrie.
      if !actif {
        self.file.asyncAfter(deadline: .now() + 0.8) {
          if self.enCours, !self.guidage { self.session.run(self.configuration(), options: []) }
        }
      }
    }
  }

  private func configuration() -> ARWorldTrackingConfiguration {
    let config = ARWorldTrackingConfiguration()
    config.worldAlignment = .gravity
    config.isAutoFocusEnabled = true
    if guidage {
      config.planeDetection = [.horizontal, .vertical]
      // Les passagers qui passent devant cachent les flèches, comme dans la réalité
      if ARWorldTrackingConfiguration.supportsFrameSemantics(.personSegmentationWithDepth) {
        config.frameSemantics.insert(.personSegmentationWithDepth)
      }
    }
    return config
  }

  func definirOdometrie(_ actif: Bool) {
    file.async { self.odometrie = actif }
  }

  func definirScanIntensif(_ actif: Bool) {
    file.async {
      self.scanIntensif = actif
      if actif { self.dernierQr = nil }
    }
  }

  func lancer() {
    guard ARWorldTrackingConfiguration.isSupported else {
      pousser?(["t": "suivi-ar", "etat": "indisponible", "raison": "ARKit non pris en charge"])
      return
    }
    session.delegate = self
    session.delegateQueue = file
    file.async {
      // Sur la file ARKit : la configuration voit le mode guidage demandé juste avant
      self.session.run(self.configuration(), options: [.resetTracking, .removeExistingAnchors])
      self.enCours = true
      self.precedente = nil
      self.minuteur?.cancel()
      let m = DispatchSource.makeTimerSource(queue: self.file)
      m.schedule(deadline: .now(), repeating: .milliseconds(33))
      m.setEventHandler { [weak self] in self?.image() }
      m.resume()
      self.minuteur = m
    }
  }

  /// Redémarre le suivi ARKit (nouveau repère). L'écart ARKit ↔ CoreMotion est recalculé.
  func relancerSuivi() {
    file.async {
      guard self.enCours else { return }
      self.session.run(self.configuration(), options: [.resetTracking])
      self.precedente = nil
      self.ecart = nil
      self.verrouEcart.lock()
      self.ecartPartage = nil
      self.verrouEcart.unlock()
    }
  }

  func pause() {
    session.pause()
    file.async {
      self.enCours = false
      self.minuteur?.cancel()
      self.minuteur = nil
      self.precedente = nil
      self.etatSuivi = ""
      self.pousser?(["t": "suivi-ar", "etat": "indisponible", "raison": "caméra arrêtée"])
    }
  }

  /// Lecture de l'image courante (on interroge la session plutôt que de garder les images).
  private func image() {
    guard let frame = session.currentFrame, frame.timestamp != derniereImage else { return }
    derniereImage = frame.timestamp
    let ts = frame.timestamp * 1000

    let etat: String
    var raison: String?
    switch frame.camera.trackingState {
    case .normal:
      etat = "normal"
    case .notAvailable:
      etat = "indisponible"
    case .limited(let r):
      etat = "limite"
      switch r {
      case .excessiveMotion: raison = "mouvement trop rapide"
      case .insufficientFeatures: raison = "pas assez de détails visibles"
      case .initializing: raison = "initialisation"
      case .relocalizing: raison = "relocalisation"
      @unknown default: raison = nil
      }
    }
    if etat != etatSuivi {
      etatSuivi = etat
      var m: [String: Any] = ["t": "suivi-ar", "etat": etat]
      if let raison { m["raison"] = raison }
      pousser?(m)
    }

    let t = frame.camera.transform
    let p = simd_float3(t.columns.3.x, t.columns.3.y, t.columns.3.z)

    // Repère ARKit vu de dessus : (x, −z) en sens trigonométrique. On l'aligne sur CoreMotion
    // en comparant le cap de l'axe optique (−Z caméra) mesuré par les deux.
    let axe = t.columns.2
    let hx = Double(-axe.x)
    let hy = Double(axe.z)
    // Seulement en suivi normal : pendant une perte de suivi, l'écart reste figé (le
    // localisateur s'en sert pour orienter les pas, et pour réancrer après un redémarrage).
    if etat == "normal", hypot(hx, hy) > 0.5, let capCM = capArriereCapteurs?() {
      let d = angleNormalise(capCM - atan2(hy, hx))
      if let e = ecart {
        ecart = atan2((1 - 0.05) * sin(e) + 0.05 * sin(d), (1 - 0.05) * cos(e) + 0.05 * cos(d))
      } else {
        ecart = d
      }
      verrouEcart.lock()
      ecartPartage = ecart
      verrouEcart.unlock()
    }

    if odometrie, etat == "normal", let prec = precedente, let e = ecart {
      let du = Double(p.x - prec.x)
      let dv = Double(-(p.z - prec.z))
      cumul.u += cos(e) * du - sin(e) * dv
      cumul.v += sin(e) * du + cos(e) * dv
      cumul.z += Double(p.y - prec.y)
      if hypot(cumul.u, cumul.v) > 0.1 || frame.timestamp - dernierEnvoi > 0.5 {
        pousser?(["t": "deplacement", "ts": ts, "du": cumul.u, "dv": cumul.v, "dz": cumul.z])
        cumul = (0, 0, 0)
        dernierEnvoi = frame.timestamp
      }
    }
    // Après une perte de suivi, on ne garde pas le saut de position de la relocalisation
    precedente = etat == "normal" ? p : nil

    if etat == "normal", frame.timestamp - dernierAltitude > 0.5 {
      dernierAltitude = frame.timestamp
      pousser?(["t": "altitude", "ts": ts, "relative": Double(p.y), "source": "ar"])
    }

    surImage?(frame)

    let periode = scanIntensif ? 0.1 : (guidage ? 0.15 : 0.33)
    if frame.timestamp - dernierScan > periode {
      dernierScan = frame.timestamp
      lireQr(frame)
    }
  }

  private func lireQr(_ frame: ARFrame) {
    let requete = VNDetectBarcodesRequest()
    requete.symbologies = [.qr]
    // Image brute (orientation .up) : les coins lus sont dans le repère des pixels de la caméra,
    // celui des paramètres internes d'ARKit. La lecture des QR ne dépend pas de leur rotation.
    let gestionnaire = VNImageRequestHandler(cvPixelBuffer: frame.capturedImage, orientation: .up, options: [:])
    do {
      try gestionnaire.perform([requete])
    } catch {
      return
    }
    guard let obs = requete.results?.first(where: { $0.payloadStringValue != nil }),
      let contenu = obs.payloadStringValue
    else { return }
    let temps = frame.timestamp
    let suiviNormal: Bool
    if case .normal = frame.camera.trackingState { suiviNormal = true } else { suiviNormal = false }
    let pose = suiviNormal ? CalculPoseQr.calculer(obs, frame: frame) : nil
    surQr?(contenu, pose)
    // Le même QR code n'est renvoyé au module web qu'après 5 s (on peut rester devant)
    if let d = dernierQr, d.contenu == contenu, temps - d.temps < 5 { return }
    dernierQr = (contenu, temps)
    var m: [String: Any] = ["t": "qr", "ts": temps * 1000, "contenu": contenu]
    if let r = pose?.relative() {
      // Longueurs pour un QR de 1 m de côté : le module web les multiplie par la taille imprimée
      m["pose"] = ["devant": r.devant, "lateral": r.lateral, "hauteur": r.hauteur, "angle": r.angle]
    }
    pousser?(m)
  }

  func sessionWasInterrupted(_ session: ARSession) {
    pousser?(["t": "suivi-ar", "etat": "indisponible", "raison": "session interrompue"])
  }

  func session(_ session: ARSession, didFailWithError error: Error) {
    pousser?(["t": "erreur", "message": "ARKit : \(error.localizedDescription)"])
  }
}
