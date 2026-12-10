import Foundation

/// Toute la chaîne de localisation d'un passage : le localisateur, les deux détecteurs d'étage
/// (hauteur ARKit, altitude barométrique) et, si on le demande, l'enregistreur de session.
///
/// **Le même code sert en direct et au rejeu.** L'écran AR (`GuidageAR.swift`) transforme ce
/// que mesurent ARKit, Vision et CoreMotion en `EvenementSession` et les passe à `traiter` ;
/// le `Rejoueur` passe ceux d'un fichier `cf-session/1`. Une marche enregistrée sur l'iPhone
/// se rejoue donc sur le Mac telle qu'elle a été vécue (à la graine du filtre près).
///
/// Pas de verrou : à appeler depuis une seule file.
public final class PiloteLocalisation {
  public struct Resultat {
    /// Le filtre a propagé un segment ARKit ou un pas.
    public var miseAJour = false
    /// Événement d'étage proposé par un détecteur, et la réponse du localisateur.
    public var etage: (deltaY: Double, resultat: Localisateur.ResultatEtage)?
  }

  public let localisateur: Localisateur
  public let detecteur: DetecteurEtage
  public let detecteurBarometre: DetecteurEtage
  /// Gradient de pression (hPa par mètre) pour l'altitude barométrique.
  public var gradientPression = 0.12
  /// Faux : les murs vus par ARKit sont enregistrés mais pas appliqués (`observerMur` est
  /// encore peu testé ; on les garde pour les essayer au rejeu).
  public var appliquerMurs = true
  /// Enregistre chaque événement reçu (sauf `verite`), tel quel.
  public var enregistreur: EnregistreurSession?

  private var pressionReference: Double?

  public init(plan: PlanLocalisation, carte: CartePraticable? = nil, reglages: ReglagesLocalisateur = ReglagesLocalisateur(),
              graine: UInt64 = 1) {
    localisateur = Localisateur(plan: plan, carte: carte, reglages: reglages, graine: graine)
    detecteur = DetecteurEtage(plan: plan)
    detecteurBarometre = DetecteurEtage(plan: plan)
    // Altitude barométrique bruitée (0,03 hPa ≈ 0,25 m) : fenêtre et tolérance plus larges.
    detecteurBarometre.fenetre = 2.0
    detecteurBarometre.etendueStable = 1.5
  }

  /// Passe un événement au localisateur (et aux détecteurs d'étage).
  @discardableResult
  public func traiter(_ ev: EvenementSession) -> Resultat {
    if case .verite = ev {} else { enregistreur?.ajouter(ev) }
    var r = Resultat()
    let loc = localisateur
    func etage(_ e: DetecteurEtage.Evenement?) {
      guard let e else { return }
      let res = loc.observerEtage(deltaY: e.deltaY, signeBarometre: e.signeBarometre, temps: e.temps)
      r.etage = (e.deltaY, res)
      detecteur.caler()
      detecteurBarometre.caler()
    }
    switch ev {
    case .pose(let t, let p, let lacet, let suivi):
      let s = Localisateur.Suivi(rawValue: suivi) ?? .limite
      r.miseAJour = loc.observerPose(temps: t, position: p, lacet: lacet, suivi: s)
      if s == .normal, !loc.arkitGele { etage(detecteur.ajouterAltitude(temps: t, y: p.y)) }
    case .repere(let t, let id, let centre, let normale):
      if loc.observerRepere(id, centre: centre, normale: normale, temps: t) {
        detecteur.caler()
        detecteurBarometre.caler()
      }
    case .porte(let t, let numero, let point):
      loc.observerNumeroPorte(numero, point: point, temps: t)
    case .mur(let t, let centre, let normale, let etendue):
      if appliquerMurs { loc.observerMur(centre: centre, normale: normale, etendue: etendue, temps: t) }
    case .pas(let t, let longueur, let cap):
      r.miseAJour = loc.pas(longueur: longueur, cap: cap, temps: t)
    case .barometre(let t, let hPa):
      detecteur.ajouterPression(temps: t, hPa: hPa)
      detecteurBarometre.ajouterPression(temps: t, hPa: hPa)
      if pressionReference == nil { pressionReference = hPa }
      let altitude = ((pressionReference ?? hPa) - hPa) / gradientPression
      let e = detecteurBarometre.ajouterAltitude(temps: t, y: altitude)
      // Le baromètre ne décide seul que dans un ascenseur, où ARKit est gelé.
      if loc.arkitGele { etage(e) }
    case .toucher(_, let x, let y, let niveau, let rayon):
      loc.initialiserParPointTouche(Vecteur2(x, y), niveau: niveau, rayon: rayon ?? 1.5)
      detecteur.caler()
    case .reancrage(let t, let capAncien, let p, let lacet):
      loc.reancrer(capDansAncienRepere: capAncien, position: p, lacet: lacet, temps: t)
      detecteur.caler()
    case .verite:
      break
    }
    return r
  }
}
