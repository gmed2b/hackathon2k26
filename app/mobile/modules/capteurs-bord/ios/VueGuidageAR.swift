import ARKit
import Combine
import RealityKit
import UIKit

/// Point de l'itinéraire, repère du plan (m). Deux points consécutifs de niveaux différents
/// sont un escalier ou un ascenseur : pas de chevrons entre eux.
struct PointGuidage {
  var x: Double
  var y: Double
  var niveau: String
}

struct DestinationGuidage {
  var nom: String
  var x: Double
  var y: Double
  var niveau: String
  /// Milieu de la porte de la destination, s'il est connu : l'arrivée se juge devant elle.
  var porte: (x: Double, y: Double)?
}

/// Écran de guidage en réalité augmentée, version 2 : le localisateur natif (`LocalisationAR`)
/// dit où l'on est ; cette vue dessine, sans jamais montrer de flèches sur une position douteuse.
///
/// - Chevrons jaunes cernés de marine posés au sol tous les 80 cm, sur les 20 prochains mètres,
///   **seulement si** le localisateur a convergé (`flechesAutorisees`) et que le suivi ARKit est
///   normal ; sinon une consigne dit quoi faire (« Scannez le QR code du panneau le plus proche »,
///   « Position approximative : marchez quelques pas »).
/// - Mât de la destination avec son nom, occlusion par les personnes (configuration de VisionAR).
/// - Mini-plan rond, consigne en haut, état de la position en bas, en mots simples.
/// - « Vous êtes arrivé » avec retour haptique, et « la porte est à votre gauche / droite ».
/// - Réglage caché : cinq touchers sur le titre lancent ou arrêtent l'enregistrement de la
///   session (`cf-session/1`, dossier Documents/sessions), partagé ensuite par la feuille iOS.
final class VueGuidageAR: UIView {
  // Sorties vers React Native (fil principal)
  var surEstimation: (([String: Any]) -> Void)?
  var surArrivee: (([String: Any]) -> Void)?
  var surFermer: (() -> Void)?

  /// Consigne d'étape fournie par l'app (virage, escalier) ; remplacée près de la porte et à l'arrivée.
  var consigneExterne: String? {
    didSet { majTextes() }
  }
  /// Place laissée en bas par l'interface de l'app (points).
  var margeBas: CGFloat = 24 {
    didSet { setNeedsLayout() }
  }

  private let arDisponible = ARWorldTrackingConfiguration.isSupported
  private let vueAR: ARView
  private let localisation = LocalisationAR()
  private let miniPlan = MiniPlanView(frame: .zero)
  private let panneauHaut = UIView()
  private let boutonFermer = UIButton(type: .system)
  private let titre = UILabel()
  private let rec = UILabel()
  private let consigne = UILabel()
  private let panneauBas = UIView()
  private let pastille = UIView()
  private let etatTexte = UILabel()

  private let ancre = AnchorEntity(world: .zero)
  /// Entité dont les coordonnées locales sont celles du plan : (x, altitude, y).
  private let racine = Entity()
  private var chevrons: [(entite: Entity, niveau: String, abscisse: Double)] = []
  private var marqueur: Entity?
  private var etiquette: Entity?
  private var segments: [(niveau: String, a: SIMD2<Double>, b: SIMD2<Double>, debut: Double, longueur: Double)] = []
  private var abonnement: Cancellable?
  private var actif = false

  private var plan: PlanLocalisation?
  private var itineraire: [PointGuidage] = []
  private var destination: DestinationGuidage?
  private var departEnAttente: (x: Double, y: Double, niveau: String, rayon: Double)?
  private var etat = EtatLocalisation()

  /// Transformation affichée (lissée sur 0,3 s), et la génération du repère ARKit.
  private var affichee: TransformationPlan?
  private var generationAffichee = -1
  /// Hauteur ARKit du sol de l'étage affiché, et hauteur du téléphone au-dessus du sol
  /// (hypothèse 1,35 m tant qu'ARKit n'a pas vu le sol).
  private var solY: Float?
  private var niveauSol: String?
  private var hauteurYeux: Float = 1.35
  private var derniersPlans: TimeInterval = 0
  private var temps: TimeInterval = 0
  private var abscisse = 0.0
  private var position: SIMD2<Double>?
  private var cap: Double?
  private var flechesVisibles = false
  private var arrive = false
  private var derniereEmission: TimeInterval = 0
  private var touchersTitre: [TimeInterval] = []
  private var consigneAffichee = ""

  private static let marine = UIColor(red: 37 / 255, green: 43 / 255, blue: 106 / 255, alpha: 1)
  private static let jaune = UIColor(red: 1, green: 237 / 255, blue: 0, alpha: 1)

  override init(frame: CGRect) {
    vueAR = ARView(frame: .zero, cameraMode: ARWorldTrackingConfiguration.isSupported ? .ar : .nonAR,
                   automaticallyConfigureSession: false)
    super.init(frame: frame)
    clipsToBounds = true
    backgroundColor = .black
    if arDisponible {
      // Même session que l'odométrie et la lecture des QR codes : une seule caméra, un seul repère.
      vueAR.session = MoteurCapteurs.partage.vision.session
    } else {
      vueAR.environment.background = .color(.black)
    }
    vueAR.renderOptions.insert(.disableMotionBlur)
    vueAR.renderOptions.insert(.disableDepthOfField)
    addSubview(vueAR)
    racine.isEnabled = false
    ancre.addChild(racine)
    vueAR.scene.addAnchor(ancre)
    construireInterface()

    localisation.surEtat = { [weak self] e in self?.recevoir(e) }
    localisation.surRepere = { _ in UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    majTextes()
  }

  required init?(coder: NSCoder) { fatalError("init(coder:) non utilisé") }

  // MARK: Interface

  private static func police(_ taille: CGFloat, _ graisse: UIFont.Weight, style: UIFont.TextStyle) -> UIFont {
    let nom: String
    switch graisse {
    case .bold, .heavy, .black: nom = "Montserrat-Bold"
    case .semibold: nom = "Montserrat-SemiBold"
    case .medium: nom = "Montserrat-Medium"
    default: nom = "Montserrat-Regular"
    }
    let base = UIFont(name: nom, size: taille) ?? .systemFont(ofSize: taille, weight: graisse)
    return UIFontMetrics(forTextStyle: style).scaledFont(for: base, maximumPointSize: taille * 1.6)
  }

  private func construireInterface() {
    panneauHaut.backgroundColor = Self.marine.withAlphaComponent(0.94)
    panneauHaut.layer.cornerRadius = 18
    addSubview(panneauHaut)

    var config = UIButton.Configuration.filled()
    config.image = UIImage(systemName: "xmark", withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .bold))
    config.baseBackgroundColor = .white
    config.baseForegroundColor = Self.marine
    config.cornerStyle = .capsule
    boutonFermer.configuration = config
    boutonFermer.accessibilityLabel = "Fermer le guidage"
    boutonFermer.addTarget(self, action: #selector(fermer), for: .touchUpInside)
    panneauHaut.addSubview(boutonFermer)

    titre.textColor = UIColor(red: 0.84, green: 0.85, blue: 0.93, alpha: 1)
    titre.font = Self.police(14, .semibold, style: .subheadline)
    titre.adjustsFontForContentSizeCategory = true
    titre.isUserInteractionEnabled = true
    titre.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(toucherTitre)))
    titre.accessibilityTraits = .header
    panneauHaut.addSubview(titre)

    rec.text = "● Enregistrement"
    rec.textColor = .white
    rec.backgroundColor = UIColor(red: 0.69, green: 0, blue: 0.06, alpha: 1)
    rec.font = Self.police(12, .bold, style: .caption1)
    rec.textAlignment = .center
    rec.layer.cornerRadius = 10
    rec.layer.masksToBounds = true
    rec.isHidden = true
    rec.accessibilityLabel = "Enregistrement de la session en cours"
    panneauHaut.addSubview(rec)

    consigne.textColor = .white
    consigne.font = Self.police(22, .bold, style: .title2)
    consigne.adjustsFontForContentSizeCategory = true
    consigne.numberOfLines = 3
    consigne.accessibilityTraits = .updatesFrequently
    panneauHaut.addSubview(consigne)

    panneauBas.backgroundColor = UIColor(white: 1, alpha: 0.95)
    panneauBas.layer.cornerRadius = 16
    panneauBas.layer.shadowColor = UIColor.black.cgColor
    panneauBas.layer.shadowOpacity = 0.18
    panneauBas.layer.shadowRadius = 8
    panneauBas.layer.shadowOffset = CGSize(width: 0, height: 2)
    addSubview(panneauBas)
    pastille.layer.cornerRadius = 6
    panneauBas.addSubview(pastille)
    etatTexte.textColor = Self.marine
    etatTexte.font = Self.police(15, .semibold, style: .callout)
    etatTexte.adjustsFontForContentSizeCategory = true
    etatTexte.numberOfLines = 2
    panneauBas.addSubview(etatTexte)

    miniPlan.isHidden = true
    addSubview(miniPlan)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    vueAR.frame = bounds
    let s = safeAreaInsets
    let marge: CGFloat = 12
    let largeur = bounds.width - 2 * marge
    // Haut : fermer, titre, consigne
    let interieur = largeur - 32
    let hTitre = max(20, titre.sizeThatFits(CGSize(width: interieur - 60, height: 100)).height)
    let hConsigne = consigne.sizeThatFits(CGSize(width: interieur, height: 400)).height
    let hautPanneau = 14 + max(36, hTitre) + 8 + hConsigne + 16
    panneauHaut.frame = CGRect(x: marge, y: s.top + 8, width: largeur, height: hautPanneau)
    boutonFermer.frame = CGRect(x: 12, y: 12, width: 40, height: 40)
    let wRec: CGFloat = rec.isHidden ? 0 : 132
    titre.frame = CGRect(x: 62, y: 14, width: largeur - 62 - 16 - wRec, height: max(36, hTitre))
    rec.frame = CGRect(x: largeur - 16 - wRec + 6, y: 20, width: wRec - 6, height: 24)
    consigne.frame = CGRect(x: 16, y: 14 + max(36, hTitre) + 8, width: interieur, height: hConsigne)

    // Bas : état de la position, mini-plan au-dessus à droite
    let hEtat = max(24, etatTexte.sizeThatFits(CGSize(width: largeur - 56, height: 200)).height)
    let hBas = hEtat + 24
    let yBas = bounds.height - max(margeBas, s.bottom) - 12 - hBas
    panneauBas.frame = CGRect(x: marge, y: yBas, width: largeur, height: hBas)
    pastille.frame = CGRect(x: 16, y: (hBas - 12) / 2, width: 12, height: 12)
    etatTexte.frame = CGRect(x: 38, y: 12, width: largeur - 54, height: hEtat)
    let cote: CGFloat = 132
    miniPlan.frame = CGRect(x: bounds.maxX - cote - marge, y: yBas - cote - 12, width: cote, height: cote)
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
    UIApplication.shared.isIdleTimerDisabled = true
    if arDisponible { localisation.demarrer() }
    abonnement = vueAR.scene.subscribe(to: SceneEvents.Update.self) { [weak self] e in
      self?.miseAJour(dt: e.deltaTime)
    }
  }

  private func arreter() {
    actif = false
    UIApplication.shared.isIdleTimerDisabled = false
    abonnement?.cancel()
    abonnement = nil
    // Fermé pendant un enregistrement : le fichier est écrit quand même (sans feuille de partage).
    if etat.enregistre { localisation.arreterEnregistrement { _, _ in } }
    if arDisponible { localisation.arreter() }
  }

  @objc private func fermer() {
    surFermer?()
  }

  // MARK: Entrées

  func definirPlan(json: Data) {
    localisation.charger(json: json) { [weak self] p, erreur in
      guard let self else { return }
      if let p {
        self.plan = p
        // Les altitudes des étages viennent du plan : chevrons et mât reconstruits à la bonne hauteur.
        self.construireItineraire()
        self.construireDestination()
        self.majMiniPlan()
        if let d = self.departEnAttente {
          self.departEnAttente = nil
          self.localisation.toucher(x: d.x, y: d.y, niveau: d.niveau, rayon: d.rayon)
        }
      } else {
        self.etatTexte.text = "Plan illisible : \(erreur ?? "erreur inconnue")"
        self.setNeedsLayout()
      }
    }
  }

  func definirItineraire(_ points: [PointGuidage]) {
    itineraire = points
    abscisse = 0
    arrive = false
    construireItineraire()
    majMiniPlan()
  }

  func definirDestination(_ d: DestinationGuidage?) {
    destination = d
    arrive = false
    titre.text = d.map { "Vers \($0.nom)" } ?? "Guidage"
    titre.accessibilityLabel = d.map { "Guidage vers \($0.nom)" } ?? "Guidage"
    construireDestination()
    majMiniPlan()
    setNeedsLayout()
  }

  /// Point de départ connu (position touchée sur le plan) : cap inconnu, la marche le donnera.
  func definirDepart(x: Double, y: Double, niveau: String, rayon: Double) {
    if plan != nil {
      localisation.toucher(x: x, y: y, niveau: niveau, rayon: rayon)
    } else {
      departEnAttente = (x, y, niveau, rayon)
    }
  }

  private func recevoir(_ e: EtatLocalisation) {
    let niveauAvant = etat.estimation?.niveau
    let enregistrait = etat.enregistre
    etat = e
    if e.enregistre != enregistrait {
      rec.isHidden = !e.enregistre
      setNeedsLayout()
    }
    if e.initialise, e.estimation?.niveau != niveauAvant { majMiniPlan() }
    if !actif { majTextes() }
  }

  // MARK: Boucle d'affichage (fil principal, à chaque image)

  private func miseAJour(dt: TimeInterval) {
    temps += dt
    var p: simd_float3?
    if arDisponible, let frame = vueAR.session.currentFrame {
      let c = frame.camera.transform
      p = simd_float3(c.columns.3.x, c.columns.3.y, c.columns.3.z)
      if temps - derniersPlans > 0.5 {
        derniersPlans = temps
        lireSol(frame, camera: p!)
      }
    }

    let e = etat.estimation
    let suiviNormal = etat.suivi == .normal
    position = nil
    cap = nil
    if etat.initialise, let e {
      if let tr = e.transformation, let p, suiviNormal {
        // Transformation affichée : on glisse vers celle du localisateur (0,3 s), sauf après un
        // redémarrage du repère ARKit ou un grand écart (on saute).
        if var a = affichee, generationAffichee == etat.generation,
           Geo.distance(a.versPlan(Vecteur3(Double(p.x), 0, Double(p.z))), tr.versPlan(Vecteur3(Double(p.x), 0, Double(p.z)))) < 2,
           abs(Geo.angle(a.theta - tr.theta)) < Geo.radians(30) {
          let k = 1 - exp(-dt / 0.3)
          a.theta = Geo.angle(a.theta + k * Geo.angle(tr.theta - a.theta))
          a.echelle += k * (tr.echelle - a.echelle)
          a.tx += k * (tr.tx - a.tx)
          a.ty += k * (tr.ty - a.ty)
          affichee = a
        } else {
          affichee = tr
          generationAffichee = etat.generation
        }
        position = tr.versPlan(Vecteur3(Double(p.x), 0, Double(p.z)))
        cap = e.cap
      } else {
        position = e.position
        cap = e.cap
      }
    }

    // Niveau affiché et hauteur du sol
    if let e, etat.initialise, let p {
      if niveauSol != e.niveau || solY == nil {
        niveauSol = e.niveau
        solY = p.y - hauteurYeux
      }
    }

    let fleches = arDisponible && etat.initialise && suiviNormal && (e?.flechesAutorisees ?? false)
      && affichee != nil && e?.transformation != nil && solY != nil
    flechesVisibles = fleches
    if let a = affichee, let sol = solY, let n = niveauSol {
      let ech = max(0.5, a.echelle)
      let c = cos(a.theta), s = sin(a.theta)
      let t = simd_float3(Float(-(a.tx * c + a.ty * s) / ech), sol - Float(altitude(n)), Float((a.tx * s - a.ty * c) / ech))
      racine.transform = Transform(scale: simd_float3(Float(1 / ech), 1, Float(1 / ech)),
                                   rotation: simd_quatf(angle: Float(a.theta), axis: [0, 1, 0]), translation: t)
    }
    racine.isEnabled = fleches
    if let q = position { majAbscisse(q) }
    majChevrons(visibles: fleches)
    if let p { majEtiquette(camera: p) }

    miniPlan.isHidden = !(etat.initialise && position != nil)
    if let q = position, let e {
      miniPlan.mettreAJour(x: q.x, y: q.y, cap: e.flechesAutorisees ? cap : nil, precision: e.rayon.isFinite ? e.rayon : 3)
    }
    majArrivee()
    majTextes()
    emettre()
  }

  private func altitude(_ niveau: String) -> Double {
    plan?.niveaux.first { $0.id == niveau }?.altitude ?? 0
  }

  /// Sol détecté par ARKit : hauteur du téléphone, et hauteur du sol de l'étage courant.
  private func lireSol(_ frame: ARFrame, camera p: simd_float3) {
    var meilleur: (y: Float, aire: Float)?
    for case let a as ARPlaneAnchor in frame.anchors where a.alignment == .horizontal {
      let y = (a.transform * simd_float4(0, 0, 0, 1)).y
      let aire = a.planeExtent.width * a.planeExtent.height
      let h = p.y - y
      if h > 0.8, h < 2.0, aire > 0.6, aire > (meilleur?.aire ?? 0) { meilleur = (y, aire) }
    }
    guard let sol = meilleur else { return }
    hauteurYeux = 0.8 * hauteurYeux + 0.2 * (p.y - sol.y)
    // Seulement si ce sol est bien celui de l'étage courant (pas un palier d'escalier).
    if let s = solY, abs(sol.y - s) < 0.6 { solY = s + 0.3 * (sol.y - s) }
  }

  // MARK: Itinéraire et scène

  private func construireItineraire() {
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
    for i in 0..<max(0, itineraire.count - 1) {
      let pa = itineraire[i], pb = itineraire[i + 1]
      guard pa.niveau == pb.niveau else {
        // Escalier ou ascenseur : pas de chevron à cheval sur deux étages.
        prochain = s + 0.6
        continue
      }
      let a = SIMD2<Double>(pa.x, pa.y), b = SIMD2<Double>(pb.x, pb.y)
      let l = simd_distance(a, b)
      guard l > 0.01 else { continue }
      segments.append((pa.niveau, a, b, s, l))
      let alt = altitude(pa.niveau)
      let angle = atan2(b.y - a.y, b.x - a.x)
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
        chevrons.append((e, pa.niveau, prochain))
        prochain += 0.8
      }
      s += l
    }
  }

  private func construireDestination() {
    marqueur?.removeFromParent()
    marqueur = nil
    etiquette = nil
    guard let d = destination else { return }
    let m = Entity()
    m.position = simd_float3(Float(d.x), Float(altitude(d.niveau)), Float(d.y))
    var jaune = UnlitMaterial(color: Self.jaune)
    jaune.blending = .transparent(opacity: 0.55)
    let disque = ModelEntity(mesh: .generatePlane(width: 1.2, depth: 1.2, cornerRadius: 0.6), materials: [jaune])
    disque.position.y = 0.01
    m.addChild(disque)
    let mat = ModelEntity(mesh: .generateBox(width: 0.05, height: 1.7, depth: 0.05), materials: [UnlitMaterial(color: Self.marine)])
    mat.position.y = 0.85
    m.addChild(mat)
    let boule = ModelEntity(mesh: .generateSphere(radius: 0.13), materials: [UnlitMaterial(color: Self.jaune)])
    boule.position.y = 1.78
    m.addChild(boule)
    if let texture = Self.textureEtiquette(d.nom) {
      var materiau = UnlitMaterial()
      materiau.color = .init(tint: .white, texture: .init(texture.resource))
      materiau.blending = .transparent(opacity: 1.0)
      let largeur: Float = 1.1
      let e = ModelEntity(mesh: .generatePlane(width: largeur, height: largeur * texture.ratio), materials: [materiau])
      e.position.y = 2.15
      m.addChild(e)
      etiquette = e
    }
    m.isEnabled = false
    racine.addChild(m)
    marqueur = m
  }

  /// Abscisse le long de l'itinéraire, sans revenir en arrière de plus de 4 m (veille §5).
  private func majAbscisse(_ q: SIMD2<Double>) {
    guard let n = etat.estimation?.niveau else { return }
    var meilleur: (s: Double, score: Double)?
    for seg in segments where seg.niveau == n {
      let ab = seg.b - seg.a
      let u = max(0, min(1, simd_dot(q - seg.a, ab) / max(1e-9, simd_length_squared(ab))))
      let s = seg.debut + u * seg.longueur
      if s < abscisse - 4 { continue }
      let score = simd_distance(q, seg.a + u * ab) + max(0, abscisse - s) * 0.5
      if meilleur == nil || score < meilleur!.score { meilleur = (s, score) }
    }
    if let m = meilleur { abscisse = m.s }
  }

  private func majChevrons(visibles: Bool) {
    let n = niveauSol
    let vague = temps * 1.6
    for c in chevrons {
      let ds = c.abscisse - abscisse
      let voir = visibles && c.niveau == n && ds > -1 && ds < 20
      if c.entite.isEnabled != voir { c.entite.isEnabled = voir }
      if voir, #available(iOS 18.0, *) {
        // Une onde lumineuse avance le long des chevrons, et les plus lointains s'effacent.
        let phase = (c.abscisse - vague).truncatingRemainder(dividingBy: 4)
        let onde = 0.55 + 0.45 * max(0, cos((phase < 0 ? phase + 4 : phase) / 4 * 2 * .pi))
        let lointain = ds > 13 ? max(0, 1 - (ds - 13) / 7) : 1
        c.entite.components.set(OpacityComponent(opacity: Float(onde * lointain)))
      }
    }
    marqueur?.isEnabled = visibles && destination?.niveau == n
  }

  /// L'étiquette de la destination se tourne toujours vers la personne.
  private func majEtiquette(camera p: simd_float3) {
    guard let e = etiquette, e.isEnabled, marqueur?.isEnabled == true else { return }
    let l = e.position(relativeTo: nil)
    let lacet = atan2(p.x - l.x, p.z - l.z)
    e.setOrientation(simd_quatf(angle: lacet, axis: [0, 1, 0]), relativeTo: nil)
  }

  private func majMiniPlan() {
    guard let p = plan else { return }
    let n = etat.initialise ? (etat.estimation?.niveau ?? itineraire.first?.niveau) : itineraire.first?.niveau
    guard let n else { return }
    let polys = p.espaces.filter { $0.niveau == n }.map { $0.polygone.map { [$0.x, $0.y] } }
    var lignes: [[[Double]]] = []
    var courante: [[Double]] = []
    for pt in itineraire {
      if pt.niveau == n {
        courante.append([pt.x, pt.y])
      } else if !courante.isEmpty {
        lignes.append(courante)
        courante = []
      }
    }
    if !courante.isEmpty { lignes.append(courante) }
    let dest = destination.flatMap { $0.niveau == n ? (x: $0.x, y: $0.y) : nil }
    miniPlan.definir(espaces: polys, trace: lignes, destination: dest)
  }

  // MARK: Arrivée, côté de la porte, textes

  private func cible() -> (x: Double, y: Double, niveau: String)? {
    guard let d = destination else { return nil }
    if let p = d.porte { return (p.x, p.y, d.niveau) }
    return (d.x, d.y, d.niveau)
  }

  /// « à votre gauche » : angle entre le cap de la personne et la direction de la porte
  /// (repère du plan, y vers le bas : un angle positif est à droite).
  private func cote(vers c: (x: Double, y: Double)) -> String? {
    guard let q = position else { return nil }
    let direction = atan2(c.y - q.y, c.x - q.x)
    var reference = cap
    if reference == nil, let seg = segments.first(where: { abscisse >= $0.debut && abscisse <= $0.debut + $0.longueur }) {
      reference = atan2(seg.b.y - seg.a.y, seg.b.x - seg.a.x)
    }
    guard let r = reference else { return nil }
    let rel = Geo.angle(direction - r)
    if abs(rel) < Geo.radians(30) { return "devant vous" }
    if abs(rel) > Geo.radians(150) { return "derrière vous" }
    return rel > 0 ? "à votre droite" : "à votre gauche"
  }

  private func distanceCible() -> Double? {
    guard let c = cible(), let q = position, let e = etat.estimation, e.niveau == c.niveau else { return nil }
    return hypot(c.x - q.x, c.y - q.y)
  }

  private func majArrivee() {
    guard let e = etat.estimation, etat.initialise, e.flechesAutorisees, let d = distanceCible() else { return }
    if arrive {
      // On s'éloigne vraiment : le guidage reprend.
      if d > 6 { arrive = false }
      return
    }
    // Veille §5 : à moins de 1,5 m de la porte, avec une incertitude assez faible.
    guard d <= 1.5, e.rayon <= 2 else { return }
    arrive = true
    UINotificationFeedbackGenerator().notificationOccurred(.success)
    var m: [String: Any] = ["destination": destination?.nom ?? ""]
    if let q = position { m["x"] = q.x; m["y"] = q.y }
    m["niveau"] = e.niveau
    surArrivee?(m)
  }

  private func majTextes() {
    let (haut, bas, couleur) = textes()
    if consigne.text != haut {
      consigne.text = haut
      setNeedsLayout()
      if haut != consigneAffichee, UIAccessibility.isVoiceOverRunning {
        UIAccessibility.post(notification: .announcement, argument: haut)
      }
      consigneAffichee = haut
    }
    if etatTexte.text != bas {
      etatTexte.text = bas
      setNeedsLayout()
    }
    pastille.backgroundColor = couleur
  }

  private func textes() -> (String, String, UIColor) {
    let vert = UIColor(red: 0.12, green: 0.48, blue: 0.28, alpha: 1)
    let orange = UIColor(red: 0.85, green: 0.45, blue: 0.05, alpha: 1)
    let rouge = UIColor(red: 0.69, green: 0, blue: 0.06, alpha: 1)
    let scanner = "Scannez le QR code du panneau le plus proche"
    guard arDisponible else {
      return ("La réalité augmentée n'est pas disponible sur cet appareil", "Position inconnue", rouge)
    }
    guard etat.pret else { return ("Préparation du plan…", "Position inconnue", orange) }
    let e = etat.estimation
    if etat.suivi != .normal, !(e?.repliMarche ?? false) || !etat.initialise {
      let consigneSuivi: String
      switch etat.raisonSuivi {
      case "details": consigneSuivi = "Visez le sol ou les murs : la caméra ne voit pas assez de détails"
      case "mouvement": consigneSuivi = "Bougez plus lentement"
      case "relocalisation": consigneSuivi = "Gardez le téléphone levé, la caméra se repère"
      default: consigneSuivi = "Levez le téléphone devant vous et bougez-le doucement"
      }
      return (consigneSuivi, etat.initialise ? "Caméra gênée : position en attente" : "Position inconnue", orange)
    }
    guard etat.initialise, let e else { return (scanner, "Position inconnue", rouge) }
    switch e.etat {
    case .perdu:
      return (scanner, "Position perdue", rouge)
    case .ambigu:
      return ("Position approximative : marchez quelques pas pour que les flèches s'orientent",
              "Position approximative", orange)
    case .converge:
      break
    }
    // Position sûre
    var bas = "Position trouvée"
    if e.repliMarche {
      bas = "Caméra perdue : position estimée avec vos pas"
    } else if let r = etat.dernierRepere, etat.temps - r.temps < 5 {
      bas = "Position recalée sur le panneau"
    } else if let p = etat.dernierePorte, etat.temps - p.temps < 5 {
      bas = "Position recalée sur la porte \(p.numero)"
    }
    let nom = destination?.nom ?? "la destination"
    if arrive {
      let c = cible().flatMap { cote(vers: (x: $0.x, y: $0.y)) }
      return (c.map { "Vous êtes arrivé : la porte de \(nom) est \($0)" } ?? "Vous êtes arrivé : \(nom)", bas, vert)
    }
    if let d = distanceCible(), d <= 5, let c = cible(), let sens = cote(vers: (x: c.x, y: c.y)) {
      let m = max(1, Int(d.rounded()))
      return ("\(nom) : la porte est \(sens), à \(m) m", bas, vert)
    }
    if e.repliMarche {
      return (consigneExterne ?? "Continuez en suivant le plan", bas, orange)
    }
    return (consigneExterne ?? "Suivez les flèches jaunes", bas, vert)
  }

  private func emettre() {
    guard temps - derniereEmission >= 0.2 else { return }
    derniereEmission = temps
    var m: [String: Any] = ["suivi": etat.suivi.rawValue, "fleches": flechesVisibles, "arrive": arrive]
    if etat.initialise, let e = etat.estimation {
      m["etat"] = e.etat.rawValue
      let q = position ?? e.position
      m["x"] = q.x
      m["y"] = q.y
      m["niveau"] = e.niveau
      if let c = cap { m["cap"] = c }
      if e.rayon.isFinite { m["rayon"] = e.rayon }
      if let s = e.espace { m["espace"] = s }
      m["repliMarche"] = e.repliMarche
      m["abscisse"] = abscisse
    } else {
      m["etat"] = "inconnue"
    }
    surEstimation?(m)
  }

  // MARK: Enregistrement (réglage caché : 5 touchers sur le titre)

  @objc private func toucherTitre() {
    let t = ProcessInfo.processInfo.systemUptime
    touchersTitre = touchersTitre.filter { t - $0 < 2.5 } + [t]
    guard touchersTitre.count >= 5 else { return }
    touchersTitre.removeAll()
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    if etat.enregistre {
      localisation.arreterEnregistrement { [weak self] url, erreur in
        guard let self else { return }
        if let url {
          self.partager(url)
        } else if let erreur {
          self.etatTexte.text = "Enregistrement impossible : \(erreur)"
          self.setNeedsLayout()
        }
      }
    } else {
      let appareil = UIDevice.current
      let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "?"
      let f = ISO8601DateFormatter()
      var note = "Guidage AR vers \(destination?.nom ?? "?") — \(appareil.model), \(appareil.systemName) \(appareil.systemVersion), app \(version), \(f.string(from: Date()))"
      if !localisation.lecturePortesActive { note += " ; lecture des numéros de porte désactivée (aucun numéro dans le plan)" }
      note += " ; murs ARKit enregistrés, non appliqués"
      localisation.demarrerEnregistrement(note: note)
      rec.isHidden = false
      setNeedsLayout()
    }
  }

  private func partager(_ url: URL) {
    var vc = window?.rootViewController
    while let p = vc?.presentedViewController { vc = p }
    guard let vc else { return }
    let feuille = UIActivityViewController(activityItems: [url], applicationActivities: nil)
    feuille.popoverPresentationController?.sourceView = titre
    vc.present(feuille, animated: true)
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
    let police = UIFont(name: "Montserrat-Bold", size: 56) ?? UIFont.systemFont(ofSize: 56, weight: .bold)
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
