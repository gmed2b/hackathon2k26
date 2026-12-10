import ARKit
import Combine
import ExpoModulesCore
import RealityKit
import UIKit

// MARK: - Données envoyées par le module web (JSON, format de docs/contrat-pont-natif.md)

struct DonneesGuidage: Decodable {
  struct Niveau: Decodable {
    let id: String
    let nom: String
    let altitude: Double
  }
  /// Morceau d'itinéraire sur un même niveau (points en mètres, repère du plan).
  struct Troncon: Decodable {
    let niveau: String
    let points: [[Double]]
  }
  struct Repere: Decodable {
    let id: String
    let contenu: String
    let x: Double
    let y: Double
    let niveau: String
    /// Direction vers laquelle le panneau est tourné (cap du plan, rad), si on l'a relevée.
    let orientation: Double?
    /// Côté du QR code imprimé, sans la marge blanche (m).
    let taille: Double?
  }
  struct Espace: Decodable {
    let niveau: String
    let polygone: [[Double]]
  }
  struct Destination: Decodable {
    let nom: String
    let x: Double
    let y: Double
    let niveau: String
  }
  let destination: Destination
  let trace: [Troncon]
  let reperes: [Repere]
  let niveaux: [Niveau]
  let espaces: [Espace]
  /// Orientation dominante des murs du plan (rad, à 90° près), si le plan est à angles droits.
  let manhattan: Double?
}

/// Position estimée par le module web (filtre particulaire : pas, odométrie, baromètre, plan).
struct EstimationWeb: Decodable {
  let x: Double
  let y: Double
  let niveau: String
  /// Rayon d'incertitude (m), environ deux écarts types.
  let rayon: Double
  /// Rotation du repère des capteurs vers le plan (rad) et sa dispersion, si elle est connue.
  let phi: Double?
  let dispersionPhi: Double?
  let certitudeNiveau: Double?
}

// MARK: - Module

/// Écran de guidage en réalité augmentée, affiché par l'app hôte par-dessus le module web.
public class GuidageARModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GuidageAR")

    Function("disponible") { () -> Bool in
      ARWorldTrackingConfiguration.isSupported
    }

    View(GuidageARView.self) {
      Events("onPosition", "onEtat", "onRepere")

      Prop("donnees") { (vue: GuidageARView, json: String) in
        vue.definirDonnees(json)
      }
      Prop("estimation") { (vue: GuidageARView, json: String) in
        vue.recevoirEstimation(json)
      }
      Prop("margeBas") { (vue: GuidageARView, marge: Double) in
        vue.margeBas = CGFloat(marge)
      }
    }
  }
}

// MARK: - Vue

/// Guidage en réalité augmentée.
///
/// Comment on sait où l'on est : ARKit suit très bien la caméra dans *son* repère (quelques
/// centimètres sur quelques dizaines de mètres), mais ce repère ne sait rien du navire. Le
/// « calage » (Calage) relie les deux ; on le règle par trois sources, de la plus à la moins sûre :
/// 1. un QR code « Vous êtes ici » vu par la caméra : sa pose donne la position au centimètre près
///    et, si l'on connaît l'orientation du panneau, le cap à quelques degrés près ;
/// 2. les murs détectés par ARKit : sur un plan à angles droits, ils corrigent la dérive du cap ;
/// 3. l'estimation du module web (pas, odométrie, baromètre, contraintes du plan), mélangée en
///    douceur selon les incertitudes de chacun.
/// Une fois calé, l'itinéraire du plan est dessiné au sol (chevrons) et la position précise
/// est renvoyée au module web, dix fois par seconde, pour le plan et les consignes.
final class GuidageARView: ExpoView {
  let onPosition = EventDispatcher()
  let onEtat = EventDispatcher()
  let onRepere = EventDispatcher()

  /// Place laissée en bas par l'interface de l'app hôte (points).
  var margeBas: CGFloat = 140 {
    didSet { setNeedsLayout() }
  }

  private let vueAR: ARView
  private let miniPlan = MiniPlanView(frame: .zero)
  private let ancre = AnchorEntity(world: .zero)
  /// Entité dont les coordonnées locales sont celles du plan : (x, altitude, y).
  private let racine = Entity()
  private var chevrons: [(entite: Entity, niveau: String, abscisse: Double)] = []
  private var marqueur: Entity?
  private var etiquette: Entity?
  /// Segments de l'itinéraire, avec leur abscisse (distance depuis le départ).
  private var segments: [(niveau: String, a: SIMD2<Double>, b: SIMD2<Double>, debut: Double, longueur: Double)] = []
  private var abonnement: Cancellable?
  private var actif = false

  private var donnees: DonneesGuidage?
  private var altitudes: [String: Double] = [:]
  private var calage: Calage?
  private var affiche: Calage?
  private var niveau: String?
  private var estimationEnAttente: EstimationWeb?

  /// Hauteur du téléphone au-dessus du sol : hypothèse de départ (on le tient devant soi),
  /// remplacée par la mesure dès qu'ARKit détecte le sol.
  private var hauteurYeux = 1.35
  private var solMesure = false
  private var source = "aucun"
  private var capParQr = false
  private var repereCourant: String?
  private var precedente: simd_float3?
  private var temps: TimeInterval = 0
  private var derniereEmission: TimeInterval = 0
  private var derniersPlans: TimeInterval = 0
  private var mursVus: [UUID: TimeInterval] = [:]
  private var abscisse = 0.0
  private var etatSuivi = ""

  private static let marine = UIColor(red: 37 / 255, green: 43 / 255, blue: 106 / 255, alpha: 1)
  private static let jaune = UIColor(red: 1, green: 237 / 255, blue: 0, alpha: 1)

  required init(appContext: AppContext? = nil) {
    vueAR = ARView(frame: .zero, cameraMode: .ar, automaticallyConfigureSession: false)
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    // Même session que l'odométrie et la lecture des QR codes : une seule caméra, un seul repère
    vueAR.session = MoteurCapteurs.partage.vision.session
    vueAR.renderOptions.insert(.disableMotionBlur)
    vueAR.renderOptions.insert(.disableDepthOfField)
    addSubview(vueAR)
    addSubview(miniPlan)
    racine.isEnabled = false
    ancre.addChild(racine)
    vueAR.scene.addAnchor(ancre)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    vueAR.frame = bounds
    let cote: CGFloat = 132
    miniPlan.frame = CGRect(x: bounds.maxX - cote - 16, y: bounds.maxY - margeBas - cote - 12, width: cote, height: cote)
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil, !actif {
      demarrer()
    } else if window == nil, actif {
      arreter()
    }
  }

  private func demarrer() {
    actif = true
    guard ARWorldTrackingConfiguration.isSupported else {
      signalerSuivi("indisponible", raison: "réalité augmentée non prise en charge")
      return
    }
    let moteur = MoteurCapteurs.partage
    moteur.guidage(true)
    moteur.vision.surQr = { [weak self] contenu, pose in
      DispatchQueue.main.async { self?.recevoirQr(contenu, pose) }
    }
    abonnement = vueAR.scene.subscribe(to: SceneEvents.Update.self) { [weak self] e in
      self?.miseAJour(dt: e.deltaTime)
    }
  }

  private func arreter() {
    actif = false
    abonnement?.cancel()
    abonnement = nil
    MoteurCapteurs.partage.vision.surQr = nil
    MoteurCapteurs.partage.guidage(false)
  }

  // MARK: Données

  func definirDonnees(_ json: String) {
    guard let d = try? JSONDecoder().decode(DonneesGuidage.self, from: Data(json.utf8)) else { return }
    donnees = d
    altitudes = Dictionary(d.niveaux.map { ($0.id, $0.altitude) }, uniquingKeysWith: { a, _ in a })
    abscisse = 0
    construireItineraire(d)
    construireDestination(d)
    majMiniPlan()
  }

  func recevoirEstimation(_ json: String) {
    guard !json.isEmpty, let e = try? JSONDecoder().decode(EstimationWeb.self, from: Data(json.utf8)) else { return }
    estimationEnAttente = e
  }

  private func altitude(_ n: String?) -> Double {
    n.flatMap { altitudes[$0] } ?? 0
  }

  private func trouverRepere(_ contenu: String) -> DonneesGuidage.Repere? {
    guard let d = donnees else { return nil }
    if let r = d.reperes.first(where: { $0.contenu == contenu }) { return r }
    let morceaux = contenu.split(whereSeparator: { "/?#".contains($0) }).map(String.init)
    return d.reperes.first { r in morceaux.contains(r.id) }
  }

  // MARK: Boucle d'affichage

  private func miseAJour(dt: TimeInterval) {
    temps += dt
    guard let frame = vueAR.session.currentFrame else { return }
    let cam = frame.camera.transform
    let p = simd_float3(cam.columns.3.x, cam.columns.3.y, cam.columns.3.z)
    let axe = -simd_float3(cam.columns.2.x, cam.columns.2.y, cam.columns.2.z)

    switch frame.camera.trackingState {
    case .normal:
      signalerSuivi("normal", raison: nil)
    case .notAvailable:
      signalerSuivi("indisponible", raison: nil)
      precedente = nil
      return
    case .limited(let r):
      let raison: String
      switch r {
      case .excessiveMotion: raison = "mouvement trop rapide"
      case .insufficientFeatures: raison = "pas assez de détails visibles"
      case .initializing: raison = "initialisation"
      case .relocalizing: raison = "relocalisation"
      @unknown default: raison = "suivi limité"
      }
      signalerSuivi("limite", raison: raison)
      precedente = nil
      return
    }

    // La confiance baisse avec la distance parcourue (dérive de l'odométrie, de l'ordre de
    // quelques centimètres par mètre) et un peu avec le temps (mouvements du navire).
    if let prec = precedente, var c = calage {
      let d = Double(simd_distance(simd_float2(p.x, p.z), simd_float2(prec.x, prec.z)))
      c.varPosition = pow(c.varPosition.squareRoot() + 0.02 * d + 0.002 * dt, 2)
      c.varCap = pow(c.varCap.squareRoot() + degres(0.2) * d + degres(0.05) * dt, 2)
      calage = c
      // Loin du dernier panneau, la position n'est plus « précise grâce au QR code »
      if source == "qr", c.varPosition > 1 { source = "estime" }
    }
    precedente = p

    if let e = estimationEnAttente {
      estimationEnAttente = nil
      fusionnerEstimation(e, camera: p)
    }
    if temps - derniersPlans > 0.5 {
      derniersPlans = temps
      lirePlans(frame, camera: p)
    }
    majNiveau(p)

    guard let c = calage else { return }
    let k = 1 - exp(-dt / 0.3)
    let a = affiche.map { $0.vers(c, k: k) } ?? c
    affiche = a
    let t = a.transformationScene
    racine.transform = Transform(scale: .one, rotation: t.rotation, translation: t.translation)
    racine.isEnabled = true

    let q = c.versPlan(p)
    let cap: Double? = hypot(axe.x, axe.z) > 0.2 && c.varCap < pow(degres(45), 2) ? c.capPlan(axe) : nil
    let fiable = c.varCap < pow(degres(25), 2) && c.varPosition < 36
    majChevrons(x: q.x, y: q.y, visibles: fiable)
    majEtiquette(camera: p)
    miniPlan.mettreAJour(x: q.x, y: q.y, cap: cap, precision: 2 * c.varPosition.squareRoot())

    if temps - derniereEmission > 0.1, let n = niveau {
      derniereEmission = temps
      var m: [String: Any] = [
        "x": q.x, "y": q.y, "niveau": n,
        "precision": c.varPosition.squareRoot(),
        "precisionCap": c.varCap.squareRoot() * 180 / .pi,
        "source": source,
        "fleches": fiable,
      ]
      if let cap { m["cap"] = cap }
      if let r = repereCourant { m["repere"] = r }
      onPosition(m)
    }
  }

  private func signalerSuivi(_ etat: String, raison: String?) {
    guard etat != etatSuivi else { return }
    etatSuivi = etat
    var m: [String: Any] = ["etat": etat]
    if let raison { m["raison"] = raison }
    onEtat(m)
  }

  // MARK: Recalage

  /// Estimation du module web : sert au départ, puis corrige en douceur selon les incertitudes.
  private func fusionnerEstimation(_ e: EstimationWeb, camera p: simd_float3) {
    let sigmaPos = max(0.5, e.rayon / 2)
    var thetaWeb: Double?
    if let phi = e.phi, let disp = e.dispersionPhi, disp < 0.9, let ecart = MoteurCapteurs.partage.vision.ecartCapteurs {
      // Plan ← capteurs (phi) ← ARKit (écart) : voir reperage.ts (capSurPlan)
      thetaWeb = angleNormalise(-(phi + ecart))
    }
    let sigmaCap = max(degres(8), e.dispersionPhi ?? .pi)

    guard var c = calage else {
      var c = Calage(theta: thetaWeb ?? 0, tx: 0, ty: 0, tz: 0, varPosition: sigmaPos * sigmaPos,
                     varCap: thetaWeb != nil ? sigmaCap * sigmaCap : .pi * .pi)
      c.placer(p, en: e.x, e.y)
      c.tz = altitude(e.niveau) + hauteurYeux - Double(p.y)
      calage = c
      niveau = e.niveau
      source = "estime"
      majMiniPlan()
      return
    }

    let q = c.versPlan(p)
    let ex = e.x - q.x
    let ey = e.y - q.y
    let r = sigmaPos * sigmaPos
    // Juste après un QR code, une estimation très différente est plutôt l'erreur du module web
    let ecartAdmis = 3 * (c.varPosition + r).squareRoot()
    if !(source == "qr" && hypot(ex, ey) > ecartAdmis) {
      let kp = gainKalman(c.varPosition, r)
      c.placer(p, en: q.x + kp * ex, q.y + kp * ey)
      c.varPosition *= 1 - kp
    }
    if let tw = thetaWeb {
      let innovation = angleNormalise(tw - c.theta)
      if c.varCap > pow(degres(60), 2) {
        c.tourner(de: innovation, autour: p)
        c.varCap = sigmaCap * sigmaCap
      } else {
        let kc = gainKalman(c.varCap, sigmaCap * sigmaCap)
        c.tourner(de: kc * innovation, autour: p)
        c.varCap *= 1 - kc
      }
    }
    // Étage : le baromètre du module web fait foi tant qu'aucun QR code n'a parlé
    if source != "qr", e.niveau != niveau, (e.certitudeNiveau ?? 0) > 0.8 {
      niveau = e.niveau
      c.tz = altitude(e.niveau) + hauteurYeux - Double(p.y)
      majMiniPlan()
    }
    calage = c
  }

  /// QR code vu par la caméra : recalage précis sur le panneau.
  private func recevoirQr(_ contenu: String, _ pose: PoseQr?) {
    guard actif, let r = trouverRepere(contenu), let frame = vueAR.session.currentFrame else { return }
    let cam = frame.camera.transform
    let p = simd_float3(cam.columns.3.x, cam.columns.3.y, cam.columns.3.z)
    var c = calage ?? Calage(theta: 0, tx: 0, ty: 0, tz: 0, varPosition: 4, varCap: .pi * .pi)
    var distance: Float?

    if let pose, let taille = r.taille, taille > 0 {
      let centre = pose.centre(taille: Float(taille))
      let d = simd_distance(centre, pose.positionCamera)
      // Au-delà de 4 m, la pose d'un QR de cette taille devient trop imprécise
      guard d < 4 else { return }
      distance = d
      if pose.surUnMur {
        let an = atan2(Double(pose.normale.z), Double(pose.normale.x))
        if let o = r.orientation {
          // Normale du panneau : cap « o » sur le plan, « an » dans ARKit
          let thetaQr = angleNormalise(o - an)
          if c.varCap > pow(degres(20), 2) {
            c.theta = thetaQr
            c.varCap = pow(degres(3), 2)
          } else {
            let kc = gainKalman(c.varCap, pow(degres(3), 2))
            c.theta = angleNormalise(c.theta + kc * angleNormalise(thetaQr - c.theta))
            c.varCap *= 1 - kc
          }
          capParQr = true
        } else if let mu = donnees?.manhattan, c.varCap < pow(degres(20), 2) {
          // Panneau collé à un mur : sur un plan à angles droits, son orientation est à 90° près
          let o = an + c.theta
          let residu = angleNormalise(4 * (o - mu)) / 4
          c.theta = angleNormalise(c.theta - residu)
          c.varCap = min(c.varCap, pow(degres(4), 2))
        }
      }
      c.placer(centre, en: r.x, r.y)
      c.varPosition = pow(0.05 + 0.04 * Double(d), 2)
    } else {
      // Sans pose (ou sans taille connue) : on est à un mètre environ du panneau
      c.placer(p, en: r.x, r.y)
      c.varPosition = min(c.varPosition, 1)
    }
    c.tz = altitude(r.niveau) + hauteurYeux - Double(p.y)
    let nouveauNiveau = niveau != r.niveau
    niveau = r.niveau
    calage = c
    source = "qr"
    if nouveauNiveau { majMiniPlan() }
    if repereCourant != r.id {
      repereCourant = r.id
      var m: [String: Any] = ["id": r.id, "cap": capParQr]
      if let distance { m["distance"] = Double(distance) }
      onRepere(m)
      UINotificationFeedbackGenerator().notificationOccurred(.success)
    }
  }

  /// Sols et murs détectés par ARKit : hauteur du téléphone et correction du cap.
  private func lirePlans(_ frame: ARFrame, camera p: simd_float3) {
    var meilleurSol: (y: Float, aire: Float)?
    for case let a as ARPlaneAnchor in frame.anchors {
      if a.alignment == .horizontal {
        let y = (a.transform * simd_float4(a.center, 1)).y
        let aire = a.planeExtent.width * a.planeExtent.height
        let h = p.y - y
        if h > 0.8, h < 2.0, aire > 0.6, aire > (meilleurSol?.aire ?? 0) { meilleurSol = (y, aire) }
      } else if a.alignment == .vertical {
        guard let mu = donnees?.manhattan, var c = calage, c.varCap < pow(degres(20), 2) else { continue }
        if let vu = mursVus[a.identifier], temps - vu < 2 { continue }
        guard max(a.planeExtent.width, a.planeExtent.height) > 0.8 else { continue }
        let n = simd_float3(a.transform.columns.1.x, a.transform.columns.1.y, a.transform.columns.1.z)
        guard hypot(n.x, n.z) > 0.9 else { continue }
        // Sur un plan à angles droits, la normale d'un mur fait un multiple de 90° avec « mu »
        let residu = angleNormalise(4 * (c.capPlan(n) - mu)) / 4
        guard abs(residu) < degres(12) else { continue }
        let kc = gainKalman(c.varCap, pow(degres(5), 2))
        c.tourner(de: -kc * residu, autour: p)
        c.varCap *= 1 - kc
        calage = c
        mursVus[a.identifier] = temps
      }
    }
    if let sol = meilleurSol {
      let h = Double(p.y - sol.y)
      hauteurYeux = solMesure ? 0.8 * hauteurYeux + 0.2 * h : h
      solMesure = true
      if var c = calage, let n = niveau {
        let cible = altitude(n) - Double(sol.y)
        // Seulement si ce sol est bien celui de l'étage courant (pas un palier d'escalier)
        if abs(cible - c.tz) < 0.6 {
          c.tz += 0.3 * (cible - c.tz)
          calage = c
        }
      }
    }
  }

  /// Étage courant d'après la hauteur ARKit (un escalier fait monter la caméra de 3 m environ).
  private func majNiveau(_ p: simd_float3) {
    guard let c = calage, let d = donnees, let actuel = niveau else { return }
    let sol = Double(p.y) + c.tz - hauteurYeux
    guard let plusProche = d.niveaux.min(by: { abs($0.altitude - sol) < abs($1.altitude - sol) }) else { return }
    if plusProche.id != actuel, abs(plusProche.altitude - sol) < 0.7, abs(altitude(actuel) - sol) > 1.2 {
      niveau = plusProche.id
      majMiniPlan()
    }
  }

  // MARK: Scène

  private func construireItineraire(_ d: DonneesGuidage) {
    for c in chevrons { c.entite.removeFromParent() }
    chevrons.removeAll()
    segments.removeAll()
    guard let maillage = Self.maillageChevron(echelle: 1), let contour = Self.maillageChevron(echelle: 1.22) else { return }
    var jaune = UnlitMaterial(color: Self.jaune)
    jaune.blending = .transparent(opacity: 0.95)
    var marine = UnlitMaterial(color: Self.marine)
    marine.blending = .transparent(opacity: 0.85)

    var s = 0.0
    var prochain = 0.6
    for t in d.trace {
      let pts = t.points.filter { $0.count >= 2 }.map { SIMD2<Double>($0[0], $0[1]) }
      guard pts.count >= 2 else { continue }
      let alt = altitude(t.niveau)
      for i in 0..<(pts.count - 1) {
        let a = pts[i], b = pts[i + 1]
        let l = simd_distance(a, b)
        guard l > 0.01 else { continue }
        segments.append((t.niveau, a, b, s, l))
        let dir = (b - a) / l
        let angle = atan2(dir.y, dir.x)
        while prochain <= s + l, chevrons.count < 600 {
          let u = (prochain - s) / l
          let pt = a + u * (b - a)
          let e = Entity()
          e.position = simd_float3(Float(pt.x), Float(alt) + 0.012, Float(pt.y))
          e.orientation = simd_quatf(angle: Float(-angle), axis: [0, 1, 0])
          let fond = ModelEntity(mesh: contour, materials: [marine])
          fond.position = [-0.03, -0.006, 0]
          e.addChild(fond)
          e.addChild(ModelEntity(mesh: maillage, materials: [jaune]))
          e.isEnabled = false
          racine.addChild(e)
          chevrons.append((e, t.niveau, prochain))
          prochain += 0.8
        }
        s += l
      }
      // Pas de chevron à cheval sur deux étages
      prochain = s + 0.6
    }
  }

  private func construireDestination(_ d: DonneesGuidage) {
    marqueur?.removeFromParent()
    let m = Entity()
    m.position = simd_float3(Float(d.destination.x), Float(altitude(d.destination.niveau)), Float(d.destination.y))
    var jaune = UnlitMaterial(color: Self.jaune)
    jaune.blending = .transparent(opacity: 0.55)
    let disque = ModelEntity(mesh: .generatePlane(width: 1.2, depth: 1.2, cornerRadius: 0.6), materials: [jaune])
    disque.position.y = 0.01
    m.addChild(disque)
    let mat = UnlitMaterial(color: Self.marine)
    let mat2 = ModelEntity(mesh: .generateBox(width: 0.05, height: 1.7, depth: 0.05), materials: [mat])
    mat2.position.y = 0.85
    m.addChild(mat2)
    let boule = ModelEntity(mesh: .generateSphere(radius: 0.13), materials: [UnlitMaterial(color: Self.jaune)])
    boule.position.y = 1.78
    m.addChild(boule)
    if let texture = Self.textureEtiquette(d.destination.nom) {
      var materiau = UnlitMaterial()
      materiau.color = .init(tint: .white, texture: .init(texture.resource))
      materiau.blending = .transparent(opacity: 1.0)
      let largeur: Float = 1.1
      let hauteur = largeur * texture.ratio
      let e = ModelEntity(mesh: .generatePlane(width: largeur, height: hauteur), materials: [materiau])
      e.position.y = 2.15
      m.addChild(e)
      etiquette = e
    }
    racine.addChild(m)
    marqueur = m
  }

  private func majChevrons(x: Double, y: Double, visibles: Bool) {
    guard let n = niveau else { return }
    // Abscisse le long de l'itinéraire, sans revenir en arrière de plus de 4 m
    var meilleur: (s: Double, score: Double)?
    let pos = SIMD2<Double>(x, y)
    for seg in segments where seg.niveau == n {
      let ab = seg.b - seg.a
      let u = max(0, min(1, simd_dot(pos - seg.a, ab) / max(1e-9, simd_length_squared(ab))))
      let s = seg.debut + u * seg.longueur
      if s < abscisse - 4 { continue }
      let score = simd_distance(pos, seg.a + u * ab) + max(0, abscisse - s) * 0.5
      if meilleur == nil || score < meilleur!.score { meilleur = (s, score) }
    }
    if let m = meilleur { abscisse = m.s }

    let vague = temps * 1.6
    for c in chevrons {
      let ds = c.abscisse - abscisse
      let voir = visibles && c.niveau == n && ds > -1 && ds < 22
      if c.entite.isEnabled != voir { c.entite.isEnabled = voir }
      if voir, #available(iOS 18.0, *) {
        // Une onde lumineuse avance le long des chevrons, et les plus lointains s'effacent
        let phase = (c.abscisse - vague).truncatingRemainder(dividingBy: 4)
        let onde = 0.55 + 0.45 * max(0, cos((phase < 0 ? phase + 4 : phase) / 4 * 2 * .pi))
        let lointain = ds > 14 ? max(0, 1 - (ds - 14) / 8) : 1
        c.entite.components.set(OpacityComponent(opacity: Float(onde * lointain)))
      }
    }
    if let d = donnees {
      marqueur?.isEnabled = visibles && d.destination.niveau == n
    }
  }

  /// L'étiquette de la destination se tourne toujours vers la personne.
  private func majEtiquette(camera p: simd_float3) {
    guard let e = etiquette, e.isEnabled else { return }
    let l = e.position(relativeTo: nil)
    let lacet = atan2(p.x - l.x, p.z - l.z)
    e.setOrientation(simd_quatf(angle: lacet, axis: [0, 1, 0]), relativeTo: nil)
  }

  private func majMiniPlan() {
    guard let d = donnees, let n = niveau ?? d.trace.first?.niveau else { return }
    let polys = d.espaces.filter { $0.niveau == n }.map { $0.polygone }
    let lignes = d.trace.filter { $0.niveau == n }.map { $0.points }
    let dest = d.destination.niveau == n ? (x: d.destination.x, y: d.destination.y) : nil
    miniPlan.definir(espaces: polys, trace: lignes, destination: dest)
  }

  // MARK: Ressources

  /// Chevron plat posé au sol, pointe vers +x, 0,5 m de large (faces dans les deux sens).
  private static func maillageChevron(echelle k: Float) -> MeshResource? {
    let contour: [SIMD2<Float>] = [[-0.10, -0.25], [0.20, 0], [0.06, 0], [-0.24, -0.25], [0.20, 0], [-0.10, 0.25], [-0.24, 0.25], [0.06, 0]]
    let points = contour.map { SIMD3<Float>($0.x * k, 0, $0.y * k) }
    var indices: [UInt32] = []
    for q in 0..<2 {
      let b = UInt32(q * 4)
      let tri: [UInt32] = [b, b + 1, b + 2, b, b + 2, b + 3]
      indices += tri
      indices += [tri[0], tri[2], tri[1], tri[3], tri[5], tri[4]]
    }
    var d = MeshDescriptor(name: "chevron")
    d.positions = MeshBuffers.Positions(points)
    d.normals = MeshBuffers.Normals(Array(repeating: SIMD3<Float>(0, 1, 0), count: points.count))
    d.primitives = .triangles(indices)
    return try? MeshResource.generate(from: [d])
  }

  /// Étiquette « destination » : texte blanc sur fond marine, bande jaune (charte de l'app).
  private static func textureEtiquette(_ texte: String) -> (resource: TextureResource, ratio: Float)? {
    let police = UIFont.systemFont(ofSize: 56, weight: .bold)
    let attributs: [NSAttributedString.Key: Any] = [.font: police, .foregroundColor: UIColor.white]
    let taille = (texte as NSString).size(withAttributes: attributs)
    let largeur = min(1400, ceil(taille.width) + 96)
    let hauteur: CGFloat = 120
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = false
    let image = UIGraphicsImageRenderer(size: CGSize(width: largeur, height: hauteur), format: format).image { _ in
      let fond = UIBezierPath(roundedRect: CGRect(x: 0, y: 0, width: largeur, height: hauteur), cornerRadius: 28)
      marine.setFill()
      fond.fill()
      jaune.setFill()
      UIBezierPath(roundedRect: CGRect(x: 18, y: 22, width: 12, height: hauteur - 44), cornerRadius: 6).fill()
      (texte as NSString).draw(
        in: CGRect(x: 52, y: (hauteur - taille.height) / 2, width: largeur - 72, height: taille.height),
        withAttributes: attributs)
    }
    guard let cg = image.cgImage, let t = try? TextureResource.generate(from: cg, options: .init(semantic: .color)) else { return nil }
    return (t, Float(hauteur / largeur))
  }
}
