import ARKit
import Foundation
import Vision

/// Lecture des numéros de porte par Vision, pour le localisateur (veille §2d).
///
/// - `VNRecognizeTextRequest` en mode **`.fast`** : sous iOS 27, le mode `.accurate` a régressé
///   (forum Apple, thread 851862) ; `.fast` est inchangé.
/// - Seuls les numéros **connus du plan** (`portes[].numero`) sont cherchés, par une expression
///   régulière qui tolère les espaces (« B 104 » = « B104 »).
/// - Une lecture ne compte qu'après **deux lectures concordantes à moins de 1 s**.
/// - Le point 3D vient d'un raycast ARKit au centre du texte (plan vertical estimé, sinon toute
///   surface estimée). Sans point 3D, on ne fait rien.
/// - Au plus 2 à 3 lectures par seconde, sur une file à part (Apple conseille au plus environ
///   10 requêtes Vision par seconde pendant une session ARKit).
///
/// Les numéros viennent de l'export du plan (`numerosDesPortes`, src/navigation/adaptateur.ts) :
/// la porte qui relie une cabine à une circulation. À la fac : 7213 et 8014, imprimés et collés
/// à l'entrée des salles (data/fac/a-imprimer-fac.pdf). Si le plan n'a aucun numéro de porte, la
/// lecture est **désactivée** : `actif` est faux et `lire` ne fait rien.
final class LecturePortes {
  /// Numéro lu deux fois, et son point dans le monde ARKit. Appelé sur la file de lecture.
  var surNumero: ((String, simd_float3, TimeInterval) -> Void)?

  private(set) var actif = false
  private var numeros: [String] = []
  private var expression: NSRegularExpression?
  private let file = DispatchQueue(label: "cf.lecture-portes", qos: .utility)
  private var occupe = false
  private var derniereLecture: TimeInterval = 0
  private var candidat: (numero: String, temps: TimeInterval)?
  private var derniersEnvois: [String: TimeInterval] = [:]
  private let verrou = NSLock()

  /// Intervalle entre deux lectures (s) : 2 à 3 par seconde.
  var periode: TimeInterval = 0.4

  /// Numéros connus du plan (tels qu'affichés sur les portes).
  func definir(numeros liste: [String]) {
    let propres = Array(Set(liste.map { Self.normaliser($0) }.filter { !$0.isEmpty }))
      .sorted { $0.count > $1.count } // le plus long d'abord : « 7213 » avant « 721 »
    verrou.lock()
    defer { verrou.unlock() }
    numeros = propres
    guard !propres.isEmpty else {
      actif = false
      expression = nil
      return
    }
    // Chaque caractère peut être séparé du suivant par une espace ; pas de lettre ni de chiffre
    // collé avant ou après (« 17213 » n'est pas « 7213 »).
    let motifs = propres.map { n in n.map { NSRegularExpression.escapedPattern(for: String($0)) }.joined(separator: "\\s?") }
    expression = try? NSRegularExpression(pattern: "(?<![A-Z0-9])(" + motifs.joined(separator: "|") + ")(?![A-Z0-9])")
    actif = expression != nil
  }

  static func normaliser(_ s: String) -> String {
    s.uppercased().filter { !$0.isWhitespace }
  }

  /// À appeler à chaque image (file ARKit) : lance une lecture si la précédente est finie et
  /// si la période est écoulée. L'image est relâchée dès la fin de la lecture.
  func lire(_ frame: ARFrame, session: ARSession) {
    verrou.lock()
    let pret = actif && !occupe && frame.timestamp - derniereLecture >= periode
    if pret {
      occupe = true
      derniereLecture = frame.timestamp
    }
    let expr = expression
    let mots = numeros
    verrou.unlock()
    guard pret, let expr else { return }
    guard case .normal = frame.camera.trackingState else {
      verrou.lock(); occupe = false; verrou.unlock()
      return
    }
    file.async { [weak self] in
      self?.analyser(frame, session: session, expression: expr, mots: mots)
      self?.verrou.lock()
      self?.occupe = false
      self?.verrou.unlock()
    }
  }

  private func analyser(_ frame: ARFrame, session: ARSession, expression expr: NSRegularExpression, mots: [String]) {
    let requete = VNRecognizeTextRequest()
    requete.recognitionLevel = .fast
    // customWords n'est pris en compte qu'avec la correction de langue.
    requete.usesLanguageCorrection = true
    requete.customWords = mots
    // Région centrale : on lit ce que la personne vise.
    requete.regionOfInterest = CGRect(x: 0.1, y: 0.15, width: 0.8, height: 0.7)
    // Téléphone tenu en portrait : l'image brute du capteur est tournée d'un quart de tour.
    let gestionnaire = VNImageRequestHandler(cvPixelBuffer: frame.capturedImage, orientation: .right, options: [:])
    do { try gestionnaire.perform([requete]) } catch { return }
    guard let resultats = requete.results else { return }

    for obs in resultats {
      guard let texte = obs.topCandidates(1).first?.string else { continue }
      let haut = texte.uppercased()
      let etendue = NSRange(haut.startIndex..., in: haut)
      guard let m = expr.firstMatch(in: haut, range: etendue), let r = Range(m.range(at: 1), in: haut) else { continue }
      let numero = Self.normaliser(String(haut[r]))
      let t = frame.timestamp
      // Deux lectures identiques à moins de 1 s.
      guard let c = candidat, c.numero == numero, t - c.temps < 1.0 else {
        candidat = (numero, t)
        continue
      }
      candidat = nil
      if let dernier = derniersEnvois[numero], t - dernier < 3 { continue }
      // Centre du cadre du texte : Vision donne des coordonnées normalisées de l'image
      // redressée (origine en bas à gauche) ; ARKit attend celles de l'image brute (origine
      // en haut à gauche). Pour l'orientation `.right` : brut = (1 − v, 1 − u).
      let u = obs.boundingBox.midX, v = obs.boundingBox.midY
      let pointBrut = CGPoint(x: 1 - v, y: 1 - u)
      guard let point = raycast(frame, session: session, point: pointBrut) else { continue }
      derniersEnvois[numero] = t
      surNumero?(numero, point, t)
    }
  }

  private func raycast(_ frame: ARFrame, session: ARSession, point: CGPoint) -> simd_float3? {
    for (cible, alignement) in [(ARRaycastQuery.Target.estimatedPlane, ARRaycastQuery.TargetAlignment.vertical),
                                (.existingPlaneGeometry, .vertical), (.estimatedPlane, .any)] {
      let requete = frame.raycastQuery(from: point, allowing: cible, alignment: alignement)
      if let r = session.raycast(requete).first {
        let c = r.worldTransform.columns.3
        let p = simd_float3(c.x, c.y, c.z)
        // Plus de 6 m : la lecture n'a pas pu se faire de si loin, le raycast s'est trompé.
        let cam = frame.camera.transform.columns.3
        if simd_distance(p, simd_float3(cam.x, cam.y, cam.z)) < 6 { return p }
      }
    }
    return nil
  }
}
