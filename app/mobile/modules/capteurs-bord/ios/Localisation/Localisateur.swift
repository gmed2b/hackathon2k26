import Foundation

/// Réglages du localisateur. Toutes les valeurs sont des **hypothèses** tant qu'elles n'ont
/// pas été mesurées à la fac (voir README.md, tableau des réglages).
public struct ReglagesLocalisateur {
  public var nombreParticules = 1000
  /// Longueur horizontale d'un segment de trajectoire ARKit avant propagation (m).
  public var longueurSegment = 0.25

  // Marche aléatoire de la transformation, par racine de mètre parcouru.
  public var sigmaPosition = 0.02
  public var sigmaCap = Geo.radians(0.5)
  public var sigmaEchelle = 0.002
  /// Bornes du facteur d'échelle ARKit → plan (ARKit sans LiDAR est court de 2 à 3 %).
  public var echelleMin = 0.95
  public var echelleMax = 1.05
  public var sigmaEchelleInitiale = 0.015

  // Repli sur la marche.
  public var delaiAvantMarche = 1.0
  public var sigmaLongueurPas = 0.07
  public var sigmaCapPas = Geo.radians(4)
  public var deriveCapParPas = Geo.radians(0.5)

  // Repère (QR, panneau).
  public var sigmaRepereBase = 0.05
  public var sigmaRepereParMetre = 0.04
  /// Incertitude de la position du repère sur le plan (relevé).
  public var sigmaRepereSurPlan = 0.10
  public var sigmaCapRepere = Geo.radians(3)
  public var sigmaCapRepereSurPlan = Geo.radians(2)
  public var distanceMaxRepere = 4.0
  /// Repère **sans orientation relevée** : sa position sur le plan est celle du nœud voisin,
  /// pas celle de l'affiche (plans v1 et v2 de la fac). Incertitude minimale de sa position.
  /// Le cap reste inconnu : il se déduit de la marche, comme après un point touché.
  public var sigmaRepereSansOrientation = 0.3

  // Numéro de porte.
  public var sigmaPorte = 0.5

  // Mur vu par ARKit.
  public var angleMaxMur = Geo.radians(8)
  public var distanceMaxMur = 0.3
  public var sigmaMur = 0.15
  public var plancherMur = 0.2
  public var etendueMinMur = 0.8

  /// Sous cette vraisemblance moyenne, une observation absolue contredit tout le nuage :
  /// on réinitialise autour d'elle plutôt que de la croire à moitié.
  public var seuilIncoherence = 1e-4

  // Étage.
  public var toleranceEtage = 0.3
  public var exigerBarometre = true
  /// Écart de hauteur ARKit au-delà duquel on est « en transit » dans un escalier (m).
  public var seuilTransit = 0.5
  /// Après un départ à cap inconnu (point touché, numéro de porte), distance minimale de
  /// marche avant d'annoncer « converge » (m). Crabb et al. : 9,5 m sans repère.
  public var distanceMinSansCap = 8.0
  /// Point touché : les hypothèses restent dans l'espace touché (la personne a désigné ce
  /// couloir, pas celui de l'autre côté du mur), sauf s'il est trop petit pour le rayon.
  public var toucherMemeEspace = true
  /// Si moins de cette part du poids survit à un segment, on « secoue » les survivants
  /// (rugosité) pour ne pas perdre la bonne hypothèse par appauvrissement.
  public var seuilRugosite = 0.5
  public var rugositePosition = 0.05
  public var rugositeCap = Geo.radians(1.5)
  public var distanceProjectionNiveau = 1.5

  // Sortie sûre.
  public var tailleCaseMode = 0.5
  public var rayonGroupe = 1.0
  public var ecartCapGroupe = Geo.radians(25)
  public var rapportMinimal = 2.0
  public var partMinimale = 0.5
  public var rayonMaxConverge = 3.0
  public var rayonMinimal = 0.2

  // Réinjection quand toutes les particules meurent.
  public var sigmaReinjection = 2.0
  public var capReinjection = Geo.radians(15)
  public var fenetrePerte = 10.0

  /// Cohérence avec le podomètre : ARKit qui avance de plus que ça sans aucun pas est rejeté.
  public var distanceMaxSansPas = 1.5

  // Ascenseur.
  /// Gel d'ARKit : groupe dominant dans la cabine d'ascenseur **et** immobile (moins de
  /// `immobiliteGel` m en `dureeImmobiliteGel` s). Dégel si ARKit s'éloigne de plus de
  /// `deplacementMaxGele` m sans changement d'étage : la personne ressort à pied.
  public var deplacementMaxGele = 1.0
  public var immobiliteGel = 0.3
  public var dureeImmobiliteGel = 2.0
  public var sigmaSortieAscenseur = 0.5
  public var capSortieAscenseur = Geo.radians(20)

  public init() {}
}

/// Transformation du repère ARKit horizontal (x, z) vers le plan : p = t + s·R(θ)·(x, z).
/// Même convention que `Calage` (qui n'a pas d'échelle : s ≈ 1).
public struct TransformationPlan: Equatable {
  public var theta: Double
  public var echelle: Double
  public var tx: Double
  public var ty: Double

  public func versPlan(_ h: Vecteur2) -> Vecteur2 {
    Vecteur2(tx, ty) + echelle * Geo.tourner(h, theta)
  }

  public func versPlan(_ p: Vecteur3) -> Vecteur2 { versPlan(Geo.horizontal(p)) }

  /// Cap du plan d'un lacet ARKit.
  public func capPlan(lacet: Double) -> Double { Geo.angle(lacet + theta) }
}

/// Ce que le localisateur publie. Il n'est **jamais** dans un mur (`position` est projetée
/// dans le praticable).
public struct Estimation {
  public enum Etat: String {
    /// Groupe dominant net : on peut afficher le point et les flèches AR.
    case converge
    /// Plusieurs hypothèses : « Position approximative », pas de flèches.
    case ambigu
    /// Non initialisé, ou toutes les hypothèses éliminées deux fois en peu de temps.
    case perdu
  }

  public var etat: Etat
  public var position: Vecteur2
  public var niveau: String
  public var indiceNiveau: Int
  /// Cap de la caméra sur le plan (rad), si connu.
  public var cap: Double?
  /// Rayon d'incertitude (m), environ deux écarts types du groupe dominant.
  public var rayon: Double
  /// Transformation ARKit → plan du groupe dominant (pour placer les flèches AR). Nil en
  /// repli marche (ARKit perdu).
  public var transformation: TransformationPlan?
  /// Part du poids dans le groupe dominant (0 à 1) et rapport au second groupe.
  public var poidsGroupe: Double
  public var rapportSecond: Double
  /// Espace du plan qui contient la position (pour afficher une zone si `ambigu`).
  public var espace: String?
  public var repliMarche: Bool

  public var flechesAutorisees: Bool { etat == .converge }

  static func vide(_ plan: PlanLocalisation) -> Estimation {
    Estimation(etat: .perdu, position: .zero, niveau: plan.niveaux.first?.id ?? "", indiceNiveau: 0, cap: nil,
               rayon: .infinity, transformation: nil, poidsGroupe: 0, rapportSecond: 0, espace: nil, repliMarche: false)
  }
}

/// Filtre à particules sur la **transformation** repère ARKit → plan (§3.2 de la veille).
///
/// Chaque particule est une hypothèse (θ, s, niveau) plus la position sur le plan du point
/// d'ancrage ARKit courant, ce qui équivaut à (tx, ty) : t = P − s·R(θ)·ancre. Cette écriture
/// fait tourner le bruit de cap autour de la personne et non autour de l'origine ARKit.
///
/// - Propagation par segments ARKit de `longueurSegment` : chaque particule transforme le
///   segment ; s'il traverse une case non praticable, son poids devient **0**.
/// - Observations absolues : repère (QR, panneau), numéro de porte ; relatives : mur vu par
///   ARKit, changement d'étage (admis seulement dans un escalier ou un ascenseur).
/// - Repli marche quand ARKit est perdu : `pas(longueur:cap:temps:)`.
/// - Sortie sûre : mode du nuage, groupe dominant seulement s'il pèse 2 fois le suivant.
///
/// Pas d'ARKit ni d'UIKit ici : on donne des positions et des lacets. Non thread-safe :
/// à appeler depuis une seule file (celle de la session AR).
public final class Localisateur {
  public enum Suivi: String {
    case normal
    case limite
    case indisponible
  }

  public enum ResultatEtage: Equatable {
    case accepte(niveau: String)
    case refuse(String)
  }

  public struct Compteurs {
    public var segments = 0
    public var segmentsRejetes = 0
    public var pas = 0
    public var extinctions = 0
    public var reinitialisations = 0
    public var etagesAcceptes = 0
    public var etagesRefuses = 0
  }

  public let plan: PlanLocalisation
  public let carte: CartePraticable
  public var reglages: ReglagesLocalisateur
  public private(set) var initialise = false
  public private(set) var repliMarche = false
  public private(set) var arkitGele = false
  public private(set) var estimation: Estimation
  public private(set) var compteurs = Compteurs()

  // Particules (structure de tableaux).
  private var px: [Double], py: [Double], th: [Double], sc: [Double], w: [Double]
  private var nv: [Int]
  private var qx: [Double], qy: [Double]
  private var tmp: (px: [Double], py: [Double], th: [Double], sc: [Double], nv: [Int], transit: [Bool])
  /// Particule entrée dans une zone verticale pendant une montée ou une descente : ses
  /// segments sont admis au niveau d'arrivée aussi, jusqu'à l'événement d'étage.
  private var transit: [Bool]
  private var debutTransit: (position: Vecteur2, niveau: Int)?
  /// Distance marchée depuis un départ à cap inconnu (nil si le cap est connu).
  private var distanceSansCap: Double?
  /// Part du poids qui a survécu au dernier segment (diagnostic).
  public private(set) var survie = 1.0
  private let n: Int
  private var alea: Aleatoire

  // État ARKit.
  private var ancre: Vecteur2?
  private var poseH: Vecteur2?
  private var poseY: Double?
  private var lacet: Double?
  private var yReference: Double?
  private var temps = 0.0
  private var debutPerteSuivi: Double?
  private var derniereNormale: Vecteur2?
  private var ancreGel: Vecteur2?
  private var historique: [(t: Double, p: Vecteur2)] = []
  private var capMarche: Double?
  /// Pas reçus pendant le délai de grâce (suivi perdu depuis moins de `delaiAvantMarche`) :
  /// appliqués si l'on bascule en marche, oubliés si ARKit revient.
  private var pasEnAttente: [(longueur: Double, cap: Double, temps: Double)] = []

  // Cohérence podomètre et pertes.
  private var podometreActif = false
  private var distanceDepuisDernierPas = 0.0
  private var extinctions: [Double] = []
  private var perdu = false
  private var sure: (transformation: TransformationPlan, niveau: Int, temps: Double)?

  public init(plan: PlanLocalisation, carte: CartePraticable? = nil, reglages: ReglagesLocalisateur = ReglagesLocalisateur(),
              graine: UInt64 = 1) {
    self.plan = plan
    self.carte = carte ?? CartePraticable(plan: plan)
    self.reglages = reglages
    n = reglages.nombreParticules
    alea = Aleatoire(graine: graine)
    px = Array(repeating: 0, count: n); py = px; th = px; sc = Array(repeating: 1, count: n)
    w = Array(repeating: 1 / Double(n), count: n); qx = px; qy = px
    nv = Array(repeating: 0, count: n)
    transit = Array(repeating: false, count: n)
    tmp = (px, py, th, sc, nv, transit)
    estimation = Estimation.vide(plan)
  }

  // MARK: Entrées ARKit

  /// Nouvelle pose de la caméra ARKit (à chaque image, ou au moins à 10 Hz).
  /// - Parameters:
  ///   - position: position de la caméra dans le monde ARKit (colonne 3 de `camera.transform`).
  ///   - lacet: lacet de l'axe de visée (`Geo.lacetCamera`), si la caméra n'est pas à la verticale.
  ///   - suivi: état du suivi ARKit (`trackingState`).
  /// - Returns: vrai si un segment a été propagé (une mise à jour du filtre).
  @discardableResult
  public func observerPose(temps t: Double, position: Vecteur3, lacet l: Double?, suivi: Suivi = .normal) -> Bool {
    temps = t
    let h = Geo.horizontal(position)
    guard suivi == .normal else {
      if debutPerteSuivi == nil { debutPerteSuivi = t }
      if !repliMarche, let d = debutPerteSuivi, t - d >= reglages.delaiAvantMarche {
        basculerEnMarche()
      }
      return false
    }
    if let debut = debutPerteSuivi {
      debutPerteSuivi = nil
      pasEnAttente.removeAll()
      let etaitEnMarche = repliMarche
      repliMarche = false
      // Retour du suivi sans redémarrage du repère : en marche, les pas ont déjà compté le
      // déplacement ; après une courte coupure, on propage le petit saut s'il est plausible.
      if !etaitEnMarche, initialise, let a = ancre, Geo.distance(a, h) < 1.5, t - debut < 2 {
        poseH = h; poseY = position.y; lacet = l
        propager(de: a, a: h)
        ancre = h
        finaliser(apresDeplacement: true)
        return true
      }
      ancre = h; poseH = h; poseY = position.y; lacet = l
      if initialise { recalculerEstimation() }
      return false
    }
    poseH = h
    poseY = position.y
    lacet = l
    derniereNormale = h
    historique.append((t, h))
    while let premier = historique.first, t - premier.t > reglages.dureeImmobiliteGel + 0.5 { historique.removeFirst() }
    if yReference == nil { yReference = position.y }
    guard initialise, let a = ancre else {
      if ancre == nil || !initialise { ancre = h }
      return false
    }
    if arkitGele {
      // ARKit n'est pas fiable dans un ascenseur fermé (ADVIO) : on ne consomme pas ses
      // déplacements, sauf si la personne est manifestement ressortie à pied (on propage
      // alors depuis le point de gel, les murs trient).
      if let g = ancreGel, Geo.distance(g, h) > reglages.deplacementMaxGele {
        arkitGele = false
        ancreGel = nil
      } else {
        return false
      }
    }
    let d = Geo.distance(a, h)
    guard d >= reglages.longueurSegment else {
      recalculerSiDeplace()
      verifierGel()
      return false
    }
    distanceDepuisDernierPas += d
    if podometreActif, distanceDepuisDernierPas > reglages.distanceMaxSansPas {
      // ARKit avance sans aucun pas : mouvement du navire ou saut d'odométrie.
      compteurs.segmentsRejetes += 1
      ancre = h
      return false
    }
    propager(de: a, a: h)
    ancre = h
    finaliser(apresDeplacement: true)
    return true
  }

  /// ARKit a redémarré son repère (`run(…, options: [.resetTracking])`) : on **réancre**.
  /// Chaque particule garde sa position sur le plan ; seule la rotation change.
  /// - Parameters:
  ///   - capDansAncienRepere: cap de l'appareil exprimé dans l'ancien repère ARKit (dernier
  ///     lacet ARKit + rotation du gyroscope depuis).
  ///   - position, lacet: première pose dans le nouveau repère.
  public func reancrer(capDansAncienRepere: Double, position: Vecteur3, lacet nouveau: Double, temps t: Double) {
    temps = t
    let dtheta = Geo.angle(capDansAncienRepere - nouveau)
    if initialise {
      // Avant de changer de repère, on fixe les positions à la dernière pose connue.
      figerDecalage()
      for i in 0..<n where w[i] > 0 {
        th[i] = Geo.angle(th[i] + dtheta + alea.gauss(0, reglages.sigmaCapPas))
      }
    }
    let h = Geo.horizontal(position)
    ancre = h; poseH = h; poseY = position.y; lacet = nouveau
    yReference = position.y
    repliMarche = false
    debutPerteSuivi = nil
    if initialise { recalculerEstimation() }
  }

  // MARK: Repli marche

  /// Un pas détecté par le podomètre.
  /// - Parameters:
  ///   - longueur: longueur estimée de la foulée (m).
  ///   - cap: direction du pas dans le repère ARKit **gelé** (dernier lacet ARKit + rotation
  ///     du gyroscope depuis), même convention que le lacet ARKit.
  /// - Returns: vrai si le pas a été propagé (ARKit perdu) ; sinon il sert seulement au test
  ///   de cohérence avec ARKit.
  @discardableResult
  public func pas(longueur: Double, cap: Double, temps t: Double) -> Bool {
    temps = t
    podometreActif = true
    distanceDepuisDernierPas = 0
    if !repliMarche, debutPerteSuivi != nil, initialise {
      pasEnAttente.append((longueur, cap, t))
      return false
    }
    guard repliMarche, initialise else { return false }
    compteurs.pas += 1
    capMarche = cap
    let r = reglages
    for i in 0..<n where w[i] > 0 {
      th[i] = Geo.angle(th[i] + alea.gauss(0, r.deriveCapParPas))
      let l = longueur * (1 + alea.gauss(0, r.sigmaLongueurPas))
      let a = th[i] + cap + alea.gauss(0, r.sigmaCapPas)
      let p0 = Vecteur2(px[i], py[i])
      let p1 = p0 + l * Vecteur2(cos(a), sin(a))
      if !carte.segmentLibre(niveau: nv[i], p0, p1) { w[i] = 0 }
      px[i] = p1.x; py[i] = p1.y
    }
    if let d = distanceSansCap { distanceSansCap = d + longueur }
    finaliser(apresDeplacement: true)
    return true
  }

  private func basculerEnMarche() {
    figerDecalage()
    repliMarche = true
    ancre = nil
    let enAttente = pasEnAttente
    pasEnAttente.removeAll()
    for p in enAttente { pas(longueur: p.longueur, cap: p.cap, temps: p.temps) }
  }

  /// Ramène les positions des particules sur la dernière pose ARKit connue.
  private func figerDecalage() {
    guard initialise, let a = ancre, let p = poseH, Geo.distance(a, p) > 0.01 else { return }
    propager(de: a, a: p)
    ancre = p
    finaliser()
  }

  // MARK: Initialisations

  /// La personne a touché sa position sur le plan : cap inconnu, particules sur 360°.
  public func initialiserParPointTouche(_ point: Vecteur2, niveau: String, rayon: Double = 1.5) {
    guard let nn = plan.indiceNiveau(niveau) else { return }
    let espaceTouche = reglages.toucherMemeEspace ? carte.projeter(niveau: nn, point).flatMap { carte.espace(niveau: nn, $0) } : nil
    func admis(_ p: Vecteur2) -> Bool {
      guard carte.estPraticable(niveau: nn, p) else { return false }
      guard let e = espaceTouche else { return true }
      return carte.espace(niveau: nn, p) == e
    }
    for i in 0..<n {
      var p = point
      var trouve = false
      for _ in 0..<30 {
        let r = rayon * alea.uniforme().squareRoot(), a = alea.uniforme(-.pi, .pi)
        p = point + r * Vecteur2(cos(a), sin(a))
        if admis(p) { trouve = true; break }
      }
      if !trouve {
        for _ in 0..<30 {
          let r = rayon * alea.uniforme().squareRoot(), a = alea.uniforme(-.pi, .pi)
          p = point + r * Vecteur2(cos(a), sin(a))
          if carte.estPraticable(niveau: nn, p) { break }
        }
      }
      if !carte.estPraticable(niveau: nn, p) { p = carte.projeter(niveau: nn, p) ?? p }
      px[i] = p.x; py[i] = p.y
      th[i] = alea.uniforme(-.pi, .pi)
      sc[i] = borneEchelle(alea.gauss(1, reglages.sigmaEchelleInitiale))
      nv[i] = nn
      w[i] = 1 / Double(n)
    }
    apresInitialisation()
    distanceSansCap = 0
    // Les positions tirées valent pour la pose courante.
    if let h = poseH { ancre = h }
  }

  /// Initialise autour d'un point ARKit dont on connaît la place sur le plan.
  private func initialiserAutour(cible: Vecteur2, niveau nn: Int, pointARKit: Vecteur2, theta: Double?,
                                 sigmaTheta: Double, sigmaPosition: Double) {
    let a = repliMarche ? pointARKit : (ancre ?? pointARKit)
    let decalage = a - pointARKit
    let sp = repliMarche ? max(sigmaPosition, 1.0) : sigmaPosition
    // Cap inconnu (repère sans orientation, numéro de porte) : comme pour un point touché, la
    // caméra est dans le même espace que le repère (on lit une affiche dans la pièce où l'on est).
    let espaceCible = theta == nil && reglages.toucherMemeEspace
      ? carte.projeter(niveau: nn, cible).flatMap { carte.espace(niveau: nn, $0) } : nil
    for i in 0..<n {
      var p = cible, t = 0.0, s = 1.0
      for _ in 0..<30 {
        t = theta.map { Geo.angle($0 + alea.gauss(0, sigmaTheta)) } ?? alea.uniforme(-.pi, .pi)
        s = borneEchelle(alea.gauss(1, reglages.sigmaEchelleInitiale))
        p = cible + Vecteur2(alea.gauss(0, sp), alea.gauss(0, sp)) + s * Geo.tourner(decalage, t)
        if carte.estPraticable(niveau: nn, p), espaceCible == nil || carte.espace(niveau: nn, p) == espaceCible { break }
      }
      if !carte.estPraticable(niveau: nn, p) { p = carte.projeter(niveau: nn, p) ?? p }
      px[i] = p.x; py[i] = p.y; th[i] = t; sc[i] = s; nv[i] = nn
      w[i] = 1 / Double(n)
    }
    if !repliMarche { ancre = a }
    compteurs.reinitialisations += 1
    apresInitialisation()
    distanceSansCap = theta == nil ? 0 : nil
  }

  private func apresInitialisation() {
    initialise = true
    finirTransit()
    perdu = false
    extinctions.removeAll()
    arkitGele = false
    ancreGel = nil
    yReference = poseY ?? yReference
    recalculerEstimation()
  }

  // MARK: Observations

  /// QR code ou panneau de pose connue dans le plan.
  /// - Parameters:
  ///   - id: identifiant du repère ou contenu du QR.
  ///   - centre: centre du repère dans le monde ARKit (`PoseQr.centre(taille:)`).
  ///   - normale: normale du panneau dans le monde ARKit, tournée vers la caméra.
  /// - Returns: faux si le repère est inconnu, trop loin, ou si aucune pose ARKit n'est connue.
  @discardableResult
  public func observerRepere(_ id: String, centre: Vecteur3, normale: Vecteur3?, temps t: Double) -> Bool {
    temps = t
    guard let r = plan.repere(id), let nr = plan.indiceNiveau(r.niveau), let cam = poseH, let camY = poseY else { return false }
    let dist = (Geo.distance(Geo.horizontal(centre), cam) * Geo.distance(Geo.horizontal(centre), cam)
      + (centre.y - camY) * (centre.y - camY)).squareRoot()
    guard dist <= reglages.distanceMaxRepere else { return false }
    let rg = reglages
    let spReleve = ((rg.sigmaRepereBase + rg.sigmaRepereParMetre * dist) * (rg.sigmaRepereBase + rg.sigmaRepereParMetre * dist)
      + rg.sigmaRepereSurPlan * rg.sigmaRepereSurPlan).squareRoot()
    let st = (rg.sigmaCapRepere * rg.sigmaCapRepere + rg.sigmaCapRepereSurPlan * rg.sigmaCapRepereSurPlan).squareRoot()
    // Sans orientation relevée, la position du repère vient du plan, pas du mur : plus large.
    let sp = r.orientation == nil ? max(spReleve, rg.sigmaRepereSansOrientation) : spReleve
    var thetaObs: Double?
    if let nrm = normale, abs(nrm.y) < 0.5, let o = r.orientation, let an = Geo.lacet(nrm) {
      thetaObs = Geo.angle(o - an)
    }
    let c = Geo.horizontal(centre)
    defer { observationAbsolue() }
    if !initialise || repliMarche {
      initialiserAutour(cible: r.position, niveau: nr, pointARKit: c, theta: thetaObs, sigmaTheta: st, sigmaPosition: sp)
      return true
    }
    if thetaObs != nil { distanceSansCap = nil }
    let ok = ponderer(niveau: nr, pointARKit: c) { q, theta in
      let e = q - r.position
      var l = exp(-(e.x * e.x + e.y * e.y) / (2 * sp * sp))
      if let to = thetaObs {
        let dt = Geo.angle(theta - to)
        l *= exp(-dt * dt / (2 * st * st))
      }
      return l
    }
    if !ok {
      initialiserAutour(cible: r.position, niveau: nr, pointARKit: c, theta: thetaObs, sigmaTheta: st, sigmaPosition: sp)
    }
    return true
  }

  /// Numéro de porte lu par Vision, placé dans le monde ARKit par un raycast.
  @discardableResult
  public func observerNumeroPorte(_ numero: String, point: Vecteur3, temps t: Double) -> Bool {
    temps = t
    guard let porte = plan.porte(numero: numero), let np = plan.indiceNiveau(porte.niveau), poseH != nil else { return false }
    let c = Geo.horizontal(point)
    let sg = reglages.sigmaPorte
    defer { observationAbsolue() }
    if !initialise || repliMarche {
      initialiserAutour(cible: porte.centre, niveau: np, pointARKit: c, theta: nil, sigmaTheta: .pi, sigmaPosition: sg * 0.6)
      return true
    }
    let ok = ponderer(niveau: np, pointARKit: c) { q, _ in
      let e = q - porte.centre
      return exp(-(e.x * e.x + e.y * e.y) / (2 * sg * sg))
    }
    if !ok {
      initialiserAutour(cible: porte.centre, niveau: np, pointARKit: c, theta: nil, sigmaTheta: .pi, sigmaPosition: sg * 0.6)
    }
    return true
  }

  /// Plan vertical détecté par ARKit (`ARPlaneAnchor`, alignement vertical) : il doit
  /// coïncider avec un mur du plan (« ICP à un point », §2e). Facultatif.
  @discardableResult
  public func observerMur(centre: Vecteur3, normale: Vecteur3, etendue: Double, temps t: Double) -> Bool {
    temps = t
    guard initialise, !repliMarche, let a = ancre, etendue >= reglages.etendueMinMur, abs(normale.y) < 0.3,
          let an = Geo.lacet(normale) else { return false }
    let decalage = Geo.horizontal(centre) - a
    let rg = reglages
    for i in 0..<n where w[i] > 0 {
      let q = Vecteur2(px[i], py[i]) + sc[i] * Geo.tourner(decalage, th[i])
      let nPlan = an + th[i]
      var l = rg.plancherMur
      for s in carte.mursProches(niveau: nv[i], q) {
        let phi = atan2(s.b.y - s.a.y, s.b.x - s.a.x) + .pi / 2
        let ecart = abs(Geo.angle(2 * (nPlan - phi))) / 2
        guard ecart <= rg.angleMaxMur else { continue }
        let d = Geo.distanceSegment(q, s.a, s.b)
        guard d <= rg.distanceMaxMur else { continue }
        l = max(l, exp(-d * d / (2 * rg.sigmaMur * rg.sigmaMur)))
      }
      w[i] *= l
    }
    finaliser()
    return true
  }

  /// Changement d'étage proposé par le détecteur (Δy ARKit, ou Δ du baromètre dans un
  /// ascenseur), avec le signe du baromètre (+1 montée, −1 descente, 0 indécis, nil absent).
  ///
  /// Admis seulement si le groupe dominant est dans un escalier ou un ascenseur (ou à moins
  /// de 3 m d'un nœud vertical), et si Δy correspond, à 30 % près, au dénivelé d'une liaison
  /// verticale qui part de là. Les particules hors de la zone verticale meurent.
  @discardableResult
  public func observerEtage(deltaY: Double, signeBarometre: Int?, temps t: Double) -> ResultatEtage {
    temps = t
    let resultat = appliquerEtage(deltaY: deltaY, signeBarometre: signeBarometre)
    yReference = poseY ?? yReference
    if case .accepte = resultat { compteurs.etagesAcceptes += 1 } else { compteurs.etagesRefuses += 1 }
    return resultat
  }

  private func appliquerEtage(deltaY: Double, signeBarometre: Int?) -> ResultatEtage {
    guard initialise else { return .refuse("localisateur non initialisé") }
    let sens = deltaY > 0 ? 1 : -1
    if let sb = signeBarometre, sb != 0, sb != sens { return .refuse("baromètre de sens contraire") }
    if reglages.exigerBarometre, signeBarometre == nil || signeBarometre == 0 {
      return .refuse("baromètre muet ou indécis")
    }
    let e = estimation
    let ne = e.indiceNiveau
    // Pendant une montée, le groupe a pu sortir de l'escalier avant que le détecteur ne
    // conclue : on juge à l'endroit où la montée a commencé.
    var reference = e.position
    if let d = debutTransit, d.niveau == ne { reference = d.position }
    guard carte.dansZoneVerticale(niveau: ne, reference) else {
      return .refuse("loin d'un escalier ou d'un ascenseur")
    }
    // Liaisons verticales qui partent d'ici, enchaînées (un ascenseur dessert plusieurs ponts).
    struct Candidat { var depart: PlanLocalisation.Noeud; var arrivee: PlanLocalisation.Noeud; var niveau: Int; var denivele: Double; var mode: String }
    var candidats: [Candidat] = []
    let espaceGroupe = carte.espace(niveau: ne, reference)
    for nd in plan.noeuds where plan.indiceNiveau(nd.niveau) == ne {
      let proche = Geo.distance(nd.position, reference) <= carte.reglages.rayonZoneVerticale
        || (espaceGroupe != nil && carte.espace(niveau: ne, nd.position) == espaceGroupe)
      guard proche else { continue }
      var vus: Set<String> = [nd.id]
      var file: [(PlanLocalisation.Noeud, Double, String?)] = [(nd, 0, nil)]
      while !file.isEmpty {
        let (cour, cumul, mode) = file.removeFirst()
        for l in plan.liaisonsVerticales {
          let autre: String
          var dz: Double
          if l.de == cour.id { autre = l.a; dz = plan.denivele(l) } else if l.a == cour.id { autre = l.de; dz = -plan.denivele(l) } else { continue }
          if let m = mode, m != l.mode { continue }
          guard !vus.contains(autre), let suiv = plan.noeud(autre), let ns = plan.indiceNiveau(suiv.niveau) else { continue }
          vus.insert(autre)
          dz += cumul
          candidats.append(Candidat(depart: nd, arrivee: suiv, niveau: ns, denivele: dz, mode: l.mode))
          file.append((suiv, dz, l.mode))
        }
      }
    }
    let admis = candidats.filter { abs(deltaY - $0.denivele) <= reglages.toleranceEtage * abs($0.denivele) && $0.niveau != ne }
    guard let choix = admis.min(by: { abs(deltaY - $0.denivele) / abs($0.denivele) < abs(deltaY - $1.denivele) / abs($1.denivele) }) else {
      return .refuse("dénivelé de \(String(format: "%.1f", deltaY)) m sans liaison verticale correspondante")
    }

    figerDecalage()
    let sauvegarde = (px, py, th, sc, w, nv)
    let espaceDepart = carte.espace(niveau: ne, choix.depart.position)
    let ascenseur = choix.mode.contains("ascenseur")
    for i in 0..<n where w[i] > 0 {
      let p = Vecteur2(px[i], py[i])
      let dansZone = nv[i] == ne && (transit[i] || carte.dansZoneVerticale(niveau: ne, p)
        && (Geo.distance(p, choix.depart.position) <= carte.reglages.rayonZoneVerticale
          || (espaceDepart != nil && carte.espace(niveau: ne, p) == espaceDepart)))
      guard dansZone else { w[i] = 0; continue }
      nv[i] = choix.niveau
      if !ascenseur, !carte.estPraticable(niveau: choix.niveau, p) {
        if let q = carte.projeter(niveau: choix.niveau, p, distanceMax: reglages.distanceProjectionNiveau) {
          px[i] = q.x; py[i] = q.y
        } else {
          w[i] = 0
        }
      }
    }
    let total = w.reduce(0, +)
    guard total > 0 else {
      (px, py, th, sc, w, nv) = sauvegarde
      return .refuse("aucune hypothèse dans la zone verticale")
    }
    if ascenseur { sortirAscenseur(arrivee: choix.arrivee, niveau: choix.niveau) }
    finirTransit()
    arkitGele = false
    ancreGel = nil
    finaliser()
    return .accepte(niveau: plan.niveaux[choix.niveau].id)
  }

  /// À la sortie d'un ascenseur : toutes les hypothèses devant la porte du niveau d'arrivée,
  /// tournées vers la sortie (à ±20°). Cet a priori est fort et gratuit (§4.3). Si le graphe
  /// donne plusieurs sorties (cabine à deux portes), les hypothèses se répartissent entre elles
  /// et la marche tranche.
  private func sortirAscenseur(arrivee: PlanLocalisation.Noeud, niveau nn: Int) {
    var directions: [Vecteur2] = []
    for l in plan.liaisons where l.mode == "marche" && (l.de == arrivee.id || l.a == arrivee.id) {
      if let v = plan.noeud(l.de == arrivee.id ? l.a : l.de), v.niveau == arrivee.niveau {
        let d = v.position - arrivee.position
        if Geo.longueur(d) > 0.1 { directions.append(d / Geo.longueur(d)) }
      }
    }
    if directions.isEmpty { directions = [Vecteur2(1, 0)] }
    for i in 0..<n {
      let direction = directions[i % directions.count]
      let devant = arrivee.position + direction
      let capSortie = atan2(direction.y, direction.x)
      var p = devant
      for _ in 0..<30 {
        p = devant + Vecteur2(alea.gauss(0, reglages.sigmaSortieAscenseur), alea.gauss(0, reglages.sigmaSortieAscenseur))
        if carte.estPraticable(niveau: nn, p) { break }
      }
      if !carte.estPraticable(niveau: nn, p) { p = carte.projeter(niveau: nn, p) ?? p }
      px[i] = p.x; py[i] = p.y; nv[i] = nn
      th[i] = lacet.map { Geo.angle(capSortie - $0 + alea.gauss(0, reglages.capSortieAscenseur)) } ?? alea.uniforme(-.pi, .pi)
      w[i] = 1 / Double(n)
    }
    if let h = poseH { ancre = h }
  }

  /// Pondère par une vraisemblance évaluée au point ARKit transformé par chaque particule.
  /// Renvoie faux si l'observation contredit tout le nuage (vraisemblance moyenne trop faible).
  private func ponderer(niveau nn: Int, pointARKit c: Vecteur2, _ vraisemblance: (Vecteur2, Double) -> Double) -> Bool {
    guard let a = ancre else { return false }
    let decalage = c - a
    var somme = 0.0, avant = 0.0
    var nouveaux = w
    for i in 0..<n where w[i] > 0 {
      avant += w[i]
      guard nv[i] == nn else { nouveaux[i] = 0; continue }
      let q = Vecteur2(px[i], py[i]) + sc[i] * Geo.tourner(decalage, th[i])
      nouveaux[i] = w[i] * vraisemblance(q, th[i])
      somme += nouveaux[i]
    }
    guard avant > 0, somme / avant >= reglages.seuilIncoherence else { return false }
    w = nouveaux
    finaliser(forcerReechantillonnage: true)
    return true
  }

  private func observationAbsolue() {
    perdu = false
    extinctions.removeAll()
    yReference = poseY ?? yReference
    recalculerEstimation()
  }

  // MARK: Filtre

  @inline(__always)
  private func borneEchelle(_ s: Double) -> Double { min(reglages.echelleMax, max(reglages.echelleMin, s)) }

  private func propager(de a: Vecteur2, a b: Vecteur2) {
    compteurs.segments += 1
    let d = b - a
    let l = Geo.longueur(d)
    let rg = reglages
    let racine = l.squareRoot()
    let sp = rg.sigmaPosition * racine, st = rg.sigmaCap * racine, ss = rg.sigmaEchelle * racine
    // Transit dans un escalier : la case peut être praticable au niveau d'arrivée.
    var sensTransit = 0
    if let y = poseY, let y0 = yReference, abs(y - y0) > rg.seuilTransit { sensTransit = y > y0 ? 1 : -1 }
    let nNiveaux = carte.nombreNiveaux
    if sensTransit == 0 {
      if debutTransit != nil { finirTransit() }
    } else if debutTransit == nil {
      debutTransit = (estimation.position, estimation.indiceNiveau)
    }
    if let d = distanceSansCap { distanceSansCap = d + l }
    for i in 0..<n where w[i] > 0 {
      let t = th[i] + alea.gauss(0, st)
      th[i] = t
      let s = borneEchelle(sc[i] + alea.gauss(0, ss))
      sc[i] = s
      let c = cos(t), si = sin(t)
      let p0 = Vecteur2(px[i], py[i])
      let p1 = Vecteur2(p0.x + s * (c * d.x - si * d.y) + alea.gauss(0, sp),
                        p0.y + s * (si * d.x + c * d.y) + alea.gauss(0, sp))
      var bis = -1
      if sensTransit != 0 {
        let cible = nv[i] + sensTransit
        if cible >= 0, cible < nNiveaux {
          if !transit[i], carte.dansZoneVerticale(niveau: nv[i], p0) || carte.dansZoneVerticale(niveau: cible, p0) { transit[i] = true }
          if transit[i] { bis = cible }
        }
      }
      if !carte.segmentLibre(niveau: nv[i], p0, p1, niveauBis: bis) { w[i] = 0 }
      px[i] = p1.x; py[i] = p1.y
    }
  }

  private func finirTransit() {
    debutTransit = nil
    for i in 0..<n { transit[i] = false }
  }

  private func finaliser(forcerReechantillonnage: Bool = false, apresDeplacement: Bool = false) {
    var somme = 0.0
    for i in 0..<n { somme += w[i] }
    // Les poids étaient normalisés avant le déplacement : la somme est la part survivante.
    if apresDeplacement { survie = min(1, somme) }
    if somme <= 0 || !somme.isFinite {
      reinjecter()
    } else {
      var carres = 0.0
      let inv = 1 / somme
      for i in 0..<n {
        w[i] *= inv
        carres += w[i] * w[i]
      }
      if forcerReechantillonnage || 1 / carres < Double(n) / 2 { reechantillonner() }
      if apresDeplacement, somme < reglages.seuilRugosite { secouer() }
    }
    if perdu, let derniere = extinctions.last, temps - derniere > reglages.fenetrePerte { perdu = false }
    recalculerEstimation()
    verifierGel()
  }

  /// Personne immobile depuis `dureeImmobiliteGel` (d'après ARKit) ?
  private var immobile: Bool {
    guard let p = poseH, let premier = historique.first, temps - premier.t >= reglages.dureeImmobiliteGel else { return false }
    return historique.allSatisfy { temps - $0.t > reglages.dureeImmobiliteGel || Geo.distance($0.p, p) < reglages.immobiliteGel }
  }

  private func verifierGel() {
    guard !arkitGele, !repliMarche, initialise, estimation.etat != .perdu,
          carte.dansAscenseur(niveau: estimation.indiceNiveau, estimation.position), immobile, let h = poseH else { return }
    // On fige les particules sur la pose courante, puis on ne bouge plus.
    if let a = ancre, Geo.distance(a, h) > 0.01 {
      propager(de: a, a: h)
      ancre = h
      finaliser(apresDeplacement: true)
    }
    arkitGele = true
    ancreGel = ancre
  }

  /// Toutes les hypothèses sont mortes : réinjection autour de la dernière estimation sûre
  /// (σ = 2 m, cap ± 15°). Deux fois en moins de 10 s : état « perdu ».
  private func reinjecter() {
    compteurs.extinctions += 1
    extinctions.append(temps)
    extinctions.removeAll { temps - $0 > reglages.fenetrePerte }
    if extinctions.count >= 2 { perdu = true }
    var centre = estimation.position
    var nn = estimation.indiceNiveau
    var theta: Double? = estimation.transformation?.theta
    var echelle = estimation.transformation?.echelle ?? 1
    if let s = sure {
      nn = s.niveau
      theta = s.transformation.theta
      echelle = s.transformation.echelle
      if !repliMarche, let h = ancre { centre = s.transformation.versPlan(h) }
    }
    let sg = reglages.sigmaReinjection
    for i in 0..<n {
      var p = centre
      for _ in 0..<30 {
        p = centre + Vecteur2(alea.gauss(0, sg), alea.gauss(0, sg))
        if carte.estPraticable(niveau: nn, p) { break }
      }
      if !carte.estPraticable(niveau: nn, p) { p = carte.projeter(niveau: nn, p) ?? p }
      px[i] = p.x; py[i] = p.y; nv[i] = nn
      th[i] = theta.map { Geo.angle($0 + alea.uniforme(-reglages.capReinjection, reglages.capReinjection)) } ?? alea.uniforme(-.pi, .pi)
      sc[i] = echelle
      w[i] = 1 / Double(n)
    }
  }

  /// Rugosité : après une forte mortalité, les survivants sont des copies les uns des
  /// autres. On les écarte un peu (sans jamais les pousser à travers un mur).
  private func secouer() {
    let rg = reglages
    for i in 0..<n where w[i] > 0 {
      let p0 = Vecteur2(px[i], py[i])
      let p1 = p0 + Vecteur2(alea.gauss(0, rg.rugositePosition), alea.gauss(0, rg.rugositePosition))
      if carte.segmentLibre(niveau: nv[i], p0, p1) { px[i] = p1.x; py[i] = p1.y }
      th[i] = Geo.angle(th[i] + alea.gauss(0, rg.rugositeCap))
    }
  }

  /// Rééchantillonnage systématique.
  private func reechantillonner() {
    let pas = 1 / Double(n)
    var u = alea.uniforme() * pas
    var cumul = w[0]
    var j = 0
    for i in 0..<n {
      while u > cumul, j < n - 1 {
        j += 1
        cumul += w[j]
      }
      tmp.px[i] = px[j]; tmp.py[i] = py[j]; tmp.th[i] = th[j]; tmp.sc[i] = sc[j]; tmp.nv[i] = nv[j]
      tmp.transit[i] = transit[j]
      u += pas
    }
    swap(&px, &tmp.px); swap(&py, &tmp.py); swap(&th, &tmp.th); swap(&sc, &tmp.sc); swap(&nv, &tmp.nv); swap(&transit, &tmp.transit)
    for i in 0..<n { w[i] = pas }
  }

  private var dernierePoseEstimee: Vecteur2?

  private func recalculerSiDeplace() {
    // Entre deux segments, la position publiée suit la caméra (décalage depuis l'ancre),
    // recalculée tous les 5 cm.
    guard initialise, let p = poseH else { return }
    if let d = dernierePoseEstimee, Geo.distance(d, p) < 0.05 { return }
    recalculerEstimation()
  }

  // MARK: Sortie sûre

  /// Mode du nuage : on regroupe les positions (cases de 0,5 m) et les caps (secteurs de
  /// 30°), on prend le pic lissé, puis le groupe des particules à moins de 1 m et 25° de lui.
  /// Le second groupe est le meilleur pic hors du premier. Convergence : groupe 1 ≥ 2 ×
  /// groupe 2 et ≥ 50 % du poids. Position publiée : moyenne du groupe 1, projetée dans le
  /// praticable.
  private func recalculerEstimation() {
    guard initialise else { estimation = Estimation.vide(plan); return }
    dernierePoseEstimee = poseH
    let rg = reglages
    var decalage = Vecteur2.zero
    if !repliMarche, let a = ancre, let p = poseH { decalage = p - a }
    let avecDecalage = decalage.x != 0 || decalage.y != 0
    let taille = rg.tailleCaseMode
    let secteurs = 12
    let largeurSecteur = 2 * Double.pi / Double(secteurs)
    var cases: [Int: Double] = [:]
    cases.reserveCapacity(n)
    @inline(__always) func cle(_ niv: Int, _ ix: Int, _ iy: Int, _ it: Int) -> Int {
      ((niv &* 65_536 &+ (ix &+ 32_768)) &* 65_536 &+ (iy &+ 32_768)) &* 16 &+ ((it % secteurs + secteurs) % secteurs)
    }
    @inline(__always) func secteur(_ t: Double) -> Int {
      var a = t.truncatingRemainder(dividingBy: 2 * .pi)
      if a < 0 { a += 2 * .pi }
      return min(secteurs - 1, Int(a / largeurSecteur))
    }
    var total = 0.0
    for i in 0..<n where w[i] > 0 {
      if avecDecalage {
        let q = Vecteur2(px[i], py[i]) + sc[i] * Geo.tourner(decalage, th[i])
        qx[i] = q.x; qy[i] = q.y
      } else {
        qx[i] = px[i]; qy[i] = py[i]
      }
      let k = cle(nv[i], Int((qx[i] / taille).rounded(.down)), Int((qy[i] / taille).rounded(.down)), secteur(th[i]))
      cases[k, default: 0] += w[i]
      total += w[i]
    }
    guard total > 0 else { estimation = Estimation.vide(plan); return }

    // Pic lissé (3 × 3 cases × 3 secteurs).
    struct Pic { var niveau: Int; var centre: Vecteur2; var theta: Double; var valeur: Double }
    func decoder(_ k: Int) -> (Int, Int, Int, Int) {
      let it = k & 15
      var r = k >> 4
      let iy = (r & 65_535) - 32_768
      r >>= 16
      let ix = (r & 65_535) - 32_768
      r >>= 16
      return (r, ix, iy, it)
    }
    var pics: [Pic] = []
    pics.reserveCapacity(cases.count)
    for k in cases.keys {
      let (niv, ix, iy, it) = decoder(k)
      var s = 0.0
      for dx in -1...1 {
        for dy in -1...1 {
          for dt in -1...1 { s += cases[cle(niv, ix + dx, iy + dy, it + dt)] ?? 0 }
        }
      }
      pics.append(Pic(niveau: niv, centre: Vecteur2((Double(ix) + 0.5) * taille, (Double(iy) + 0.5) * taille),
                      theta: (Double(it) + 0.5) * largeurSecteur, valeur: s))
    }
    pics.sort { $0.valeur > $1.valeur }

    struct Groupe { var poids: Double; var moyenne: Vecteur2; var theta: Double; var echelle: Double; var variance: Double; var niveau: Int }
    var membre = [Bool](repeating: false, count: n)
    func groupe(autour pic: Pic, exclure: [Bool]?, marquer: Bool) -> Groupe {
      var centre = pic.centre, theta = pic.theta
      var g = Groupe(poids: 0, moyenne: centre, theta: theta, echelle: 1, variance: 0, niveau: pic.niveau)
      for passe in 0..<2 {
        var sw = 0.0, sx = 0.0, sy = 0.0, sc_ = 0.0, ss = 0.0, cs = 0.0, sn = 0.0
        for i in 0..<n where w[i] > 0 && nv[i] == pic.niveau {
          if let ex = exclure, ex[i] { continue }
          let dx = qx[i] - centre.x, dy = qy[i] - centre.y
          guard dx * dx + dy * dy <= rg.rayonGroupe * rg.rayonGroupe,
                abs(Geo.angle(th[i] - theta)) <= rg.ecartCapGroupe else { continue }
          sw += w[i]; sx += w[i] * qx[i]; sy += w[i] * qy[i]; sc_ += w[i] * sc[i]
          cs += w[i] * cos(th[i]); sn += w[i] * sin(th[i])
          ss += w[i] * (dx * dx + dy * dy)
          if marquer, passe == 1 { membre[i] = true }
        }
        guard sw > 0 else { return g }
        let m = Vecteur2(sx / sw, sy / sw)
        g = Groupe(poids: sw, moyenne: m, theta: atan2(sn, cs), echelle: sc_ / sw, variance: 0, niveau: pic.niveau)
        // Variance autour de la moyenne (et non du centre de case).
        let dc = m - centre
        g.variance = max(0, ss / sw - (dc.x * dc.x + dc.y * dc.y))
        centre = m
        theta = g.theta
      }
      return g
    }
    guard let premier = pics.first else { estimation = Estimation.vide(plan); return }
    let g1 = groupe(autour: premier, exclure: nil, marquer: true)
    var g2poids = 0.0
    if let second = pics.first(where: { p in
      p.niveau != g1.niveau || Geo.distance(p.centre, g1.moyenne) > 1.5 * rg.rayonGroupe
        || abs(Geo.angle(p.theta - g1.theta)) > 1.8 * rg.ecartCapGroupe
    }) {
      g2poids = groupe(autour: second, exclure: membre, marquer: false).poids
    }

    let part = g1.poids / total
    let rapport = g2poids > 0 ? g1.poids / g2poids : .infinity
    let rayon = max(rg.rayonMinimal, 2 * g1.variance.squareRoot())
    let converge = g1.poids >= rg.rapportMinimal * g2poids && part >= rg.partMinimale && rayon <= rg.rayonMaxConverge
      && (distanceSansCap ?? .infinity) >= rg.distanceMinSansCap
    let position = carte.projeter(niveau: g1.niveau, g1.moyenne) ?? g1.moyenne
    var transformation: TransformationPlan?
    if !repliMarche, let p = poseH {
      let r = g1.echelle * Geo.tourner(p, g1.theta)
      transformation = TransformationPlan(theta: g1.theta, echelle: g1.echelle, tx: position.x - r.x, ty: position.y - r.y)
    }
    var cap: Double?
    if repliMarche { cap = capMarche.map { Geo.angle($0 + g1.theta) } } else { cap = lacet.map { Geo.angle($0 + g1.theta) } }
    let etat: Estimation.Etat = perdu ? .perdu : (converge ? .converge : .ambigu)
    estimation = Estimation(
      etat: etat, position: position, niveau: plan.niveaux[g1.niveau].id, indiceNiveau: g1.niveau, cap: cap,
      rayon: rayon, transformation: transformation, poidsGroupe: part, rapportSecond: rapport,
      espace: carte.espace(niveau: g1.niveau, position).map { plan.espaces[$0].id }, repliMarche: repliMarche)
    if etat == .converge, let tr = transformation { sure = (tr, g1.niveau, temps) }
  }

  // MARK: Inspection (tests, vue de débogage)

  /// Positions courantes des particules vivantes (pour dessiner le nuage).
  public func nuage() -> [(position: Vecteur2, niveau: Int, theta: Double, poids: Double)] {
    (0..<n).compactMap { i in w[i] > 0 ? (Vecteur2(qx[i], qy[i]), nv[i], th[i], w[i]) : nil }
  }
}
