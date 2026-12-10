import Foundation

/// Enregistrement d'une session de repérage (format `cf-session/1`) et son rejeu.
///
/// Un fichier JSON :
/// ```json
/// { "format": "cf-session/1", "plan": "fac-demo", "note": "…",
///   "evenements": [
///     {"t": 0.00, "type": "pose", "p": [x, y, z], "lacet": 1.57, "suivi": "normal"},
///     {"t": 0.40, "type": "repere", "id": "QR-RDC-ENTREE", "centre": [x, y, z], "normale": [x, y, z]},
///     {"t": 0.50, "type": "pas", "longueur": 0.68, "cap": 1.55},
///     {"t": 0.50, "type": "barometre", "hPa": 1013.2},
///     {"t": 9.00, "type": "porte", "numero": "7213", "point": [x, y, z]},
///     {"t": 9.10, "type": "mur", "centre": [x, y, z], "normale": [x, y, z], "etendue": 1.2},
///     {"t": 0.00, "type": "toucher", "x": 24.6, "y": 21.0, "niveau": "R1", "rayon": 1.5},
///     {"t": 30.0, "type": "reancrage", "capAncien": 0.3, "p": [x, y, z], "lacet": 0.1},
///     {"t": 0.25, "type": "verite", "x": 26.2, "y": 21.9, "niveau": "RDC"}
///   ] }
/// ```
/// Positions et normales dans le monde ARKit (y vers le haut) ; lacets et caps en radians
/// dans le repère ARKit horizontal, atan2(z, x). `verite` (position réelle sur le plan) n'existe
/// que dans les sessions simulées ou relevées à la main : le rejeu s'en sert pour l'erreur.
public enum EvenementSession: Codable, Equatable {
  case pose(t: Double, p: Vecteur3, lacet: Double?, suivi: String)
  case repere(t: Double, id: String, centre: Vecteur3, normale: Vecteur3?)
  case porte(t: Double, numero: String, point: Vecteur3)
  case mur(t: Double, centre: Vecteur3, normale: Vecteur3, etendue: Double)
  case pas(t: Double, longueur: Double, cap: Double)
  case barometre(t: Double, hPa: Double)
  case toucher(t: Double, x: Double, y: Double, niveau: String, rayon: Double?)
  case reancrage(t: Double, capAncien: Double, p: Vecteur3, lacet: Double)
  case verite(t: Double, x: Double, y: Double, niveau: String)

  public var t: Double {
    switch self {
    case .pose(let t, _, _, _), .repere(let t, _, _, _), .porte(let t, _, _), .mur(let t, _, _, _), .pas(let t, _, _),
         .barometre(let t, _), .toucher(let t, _, _, _, _), .reancrage(let t, _, _, _), .verite(let t, _, _, _):
      return t
    }
  }

  private enum Cle: String, CodingKey {
    case t, type, p, lacet, suivi, id, centre, normale, numero, point, etendue, longueur, cap, hPa, x, y, niveau, rayon, capAncien
  }

  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Cle.self)
    let t = try c.decode(Double.self, forKey: .t)
    func v3(_ k: Cle) throws -> Vecteur3 {
      let a = try c.decode([Double].self, forKey: k)
      guard a.count == 3 else { throw DecodingError.dataCorruptedError(forKey: k, in: c, debugDescription: "3 nombres attendus") }
      return Vecteur3(a[0], a[1], a[2])
    }
    func v3o(_ k: Cle) throws -> Vecteur3? { c.contains(k) ? try v3(k) : nil }
    switch try c.decode(String.self, forKey: .type) {
    case "pose":
      self = .pose(t: t, p: try v3(.p), lacet: try c.decodeIfPresent(Double.self, forKey: .lacet),
                   suivi: try c.decodeIfPresent(String.self, forKey: .suivi) ?? "normal")
    case "repere":
      self = .repere(t: t, id: try c.decode(String.self, forKey: .id), centre: try v3(.centre), normale: try v3o(.normale))
    case "porte":
      self = .porte(t: t, numero: try c.decode(String.self, forKey: .numero), point: try v3(.point))
    case "mur":
      self = .mur(t: t, centre: try v3(.centre), normale: try v3(.normale), etendue: try c.decode(Double.self, forKey: .etendue))
    case "pas":
      self = .pas(t: t, longueur: try c.decode(Double.self, forKey: .longueur), cap: try c.decode(Double.self, forKey: .cap))
    case "barometre":
      self = .barometre(t: t, hPa: try c.decode(Double.self, forKey: .hPa))
    case "toucher":
      self = .toucher(t: t, x: try c.decode(Double.self, forKey: .x), y: try c.decode(Double.self, forKey: .y),
                      niveau: try c.decode(String.self, forKey: .niveau), rayon: try c.decodeIfPresent(Double.self, forKey: .rayon))
    case "reancrage":
      self = .reancrage(t: t, capAncien: try c.decode(Double.self, forKey: .capAncien), p: try v3(.p),
                        lacet: try c.decode(Double.self, forKey: .lacet))
    case "verite":
      self = .verite(t: t, x: try c.decode(Double.self, forKey: .x), y: try c.decode(Double.self, forKey: .y),
                     niveau: try c.decode(String.self, forKey: .niveau))
    case let autre:
      throw DecodingError.dataCorruptedError(forKey: .type, in: c, debugDescription: "type inconnu : \(autre)")
    }
  }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Cle.self)
    func arrondi(_ x: Double, _ k: Double = 10_000) -> Double { (x * k).rounded() / k }
    func v3(_ v: Vecteur3, _ k: Cle) throws { try c.encode([arrondi(v.x), arrondi(v.y), arrondi(v.z)], forKey: k) }
    try c.encode(arrondi(t, 1000), forKey: .t)
    switch self {
    case .pose(_, let p, let lacet, let suivi):
      try c.encode("pose", forKey: .type); try v3(p, .p)
      if let l = lacet { try c.encode(arrondi(l), forKey: .lacet) }
      if suivi != "normal" { try c.encode(suivi, forKey: .suivi) }
    case .repere(_, let id, let centre, let normale):
      try c.encode("repere", forKey: .type); try c.encode(id, forKey: .id); try v3(centre, .centre)
      if let n = normale { try v3(n, .normale) }
    case .porte(_, let numero, let point):
      try c.encode("porte", forKey: .type); try c.encode(numero, forKey: .numero); try v3(point, .point)
    case .mur(_, let centre, let normale, let etendue):
      try c.encode("mur", forKey: .type); try v3(centre, .centre); try v3(normale, .normale); try c.encode(arrondi(etendue), forKey: .etendue)
    case .pas(_, let longueur, let cap):
      try c.encode("pas", forKey: .type); try c.encode(arrondi(longueur), forKey: .longueur); try c.encode(arrondi(cap), forKey: .cap)
    case .barometre(_, let hPa):
      try c.encode("barometre", forKey: .type); try c.encode(arrondi(hPa), forKey: .hPa)
    case .toucher(_, let x, let y, let niveau, let rayon):
      try c.encode("toucher", forKey: .type); try c.encode(x, forKey: .x); try c.encode(y, forKey: .y)
      try c.encode(niveau, forKey: .niveau)
      if let r = rayon { try c.encode(r, forKey: .rayon) }
    case .reancrage(_, let capAncien, let p, let lacet):
      try c.encode("reancrage", forKey: .type); try c.encode(arrondi(capAncien), forKey: .capAncien); try v3(p, .p)
      try c.encode(arrondi(lacet), forKey: .lacet)
    case .verite(_, let x, let y, let niveau):
      try c.encode("verite", forKey: .type); try c.encode(arrondi(x), forKey: .x); try c.encode(arrondi(y), forKey: .y)
      try c.encode(niveau, forKey: .niveau)
    }
  }
}

public struct SessionEnregistree: Codable, Equatable {
  public var format: String = "cf-session/1"
  public var plan: String?
  public var note: String?
  public var evenements: [EvenementSession]

  public init(plan: String?, note: String? = nil, evenements: [EvenementSession] = []) {
    self.plan = plan
    self.note = note
    self.evenements = evenements
  }

  public static func charger(url: URL) throws -> SessionEnregistree {
    try JSONDecoder().decode(SessionEnregistree.self, from: Data(contentsOf: url))
  }

  public func json(lisible: Bool = false) throws -> Data {
    let e = JSONEncoder()
    e.outputFormatting = lisible ? [.prettyPrinted, .sortedKeys] : [.sortedKeys]
    return try e.encode(self)
  }
}

/// Enregistreur : on lui passe les mêmes entrées qu'au localisateur. À appeler depuis la file
/// de la session AR (pas de verrou).
public final class EnregistreurSession {
  public private(set) var session: SessionEnregistree
  public init(plan: String?, note: String? = nil) { session = SessionEnregistree(plan: plan, note: note) }
  public func ajouter(_ e: EvenementSession) { session.evenements.append(e) }
  public func ecrire(vers url: URL) throws { try session.json().write(to: url, options: .atomic) }
}

// MARK: - Rejeu

public struct EchantillonRejeu {
  public var temps: Double
  public var estimation: Estimation
  public var verite: Vecteur2
  public var niveauVrai: String
  /// Distance horizontale entre la position publiée et la vérité (m).
  public var erreur: Double
  /// La position publiée est-elle praticable (jamais dans un mur) ?
  public var praticable: Bool
}

public struct ResultatRejeu {
  public var echantillons: [EchantillonRejeu] = []
  /// Durée de chaque mise à jour du filtre (s) : propagation d'un segment ou d'un pas, avec
  /// la sortie sûre recalculée.
  public var durees: [Double] = []
  public var etages: [(temps: Double, deltaY: Double, resultat: Localisateur.ResultatEtage)] = []
  public var compteurs = Localisateur.Compteurs()

  public static func centile(_ v: [Double], _ p: Double) -> Double {
    guard !v.isEmpty else { return .nan }
    let s = v.sorted()
    let k = min(s.count - 1, max(0, Int((p * Double(s.count - 1)).rounded())))
    return s[k]
  }

  public func erreurs(_ filtre: (EchantillonRejeu) -> Bool = { _ in true }) -> [Double] {
    echantillons.filter(filtre).map(\.erreur)
  }

  public var horsPraticable: Int { echantillons.filter { !$0.praticable }.count }
}

/// Rejoue un enregistrement dans un localisateur neuf, avec le détecteur d'étage.
public final class Rejoueur {
  public let localisateur: Localisateur
  public let detecteur: DetecteurEtage
  public let detecteurBarometre: DetecteurEtage
  /// Pression au niveau de référence et gradient (hPa par mètre) pour l'altitude barométrique.
  public var gradientPression = 0.12

  public init(plan: PlanLocalisation, carte: CartePraticable? = nil, reglages: ReglagesLocalisateur = ReglagesLocalisateur(),
              graine: UInt64 = 1) {
    localisateur = Localisateur(plan: plan, carte: carte, reglages: reglages, graine: graine)
    detecteur = DetecteurEtage(plan: plan)
    detecteurBarometre = DetecteurEtage(plan: plan)
    // Altitude barométrique bruitée (0,03 hPa ≈ 0,25 m) : fenêtre et tolérance plus larges.
    detecteurBarometre.fenetre = 2.0
    detecteurBarometre.etendueStable = 1.5
  }

  public func rejouer(_ session: SessionEnregistree, rappel: ((EvenementSession, Localisateur) -> Void)? = nil) -> ResultatRejeu {
    var r = ResultatRejeu()
    let loc = localisateur
    var pressionReference: Double?
    func mesurer(_ bloc: () -> Bool) {
      let debut = DispatchTime.now().uptimeNanoseconds
      let mis = bloc()
      if mis { r.durees.append(Double(DispatchTime.now().uptimeNanoseconds - debut) / 1e9) }
    }
    func etage(_ e: DetecteurEtage.Evenement?) {
      guard let e else { return }
      let res = loc.observerEtage(deltaY: e.deltaY, signeBarometre: e.signeBarometre, temps: e.temps)
      r.etages.append((e.temps, e.deltaY, res))
      detecteur.caler()
      detecteurBarometre.caler()
    }
    for ev in session.evenements {
      switch ev {
      case .pose(let t, let p, let lacet, let suivi):
        let s = Localisateur.Suivi(rawValue: suivi) ?? .limite
        mesurer { loc.observerPose(temps: t, position: p, lacet: lacet, suivi: s) }
        if s == .normal, !loc.arkitGele { etage(detecteur.ajouterAltitude(temps: t, y: p.y)) }
      case .repere(let t, let id, let centre, let normale):
        if loc.observerRepere(id, centre: centre, normale: normale, temps: t) {
          detecteur.caler()
          detecteurBarometre.caler()
        }
      case .porte(let t, let numero, let point):
        loc.observerNumeroPorte(numero, point: point, temps: t)
      case .mur(let t, let centre, let normale, let etendue):
        loc.observerMur(centre: centre, normale: normale, etendue: etendue, temps: t)
      case .pas(let t, let longueur, let cap):
        mesurer { loc.pas(longueur: longueur, cap: cap, temps: t) }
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
      case .verite(let t, let x, let y, let niveau):
        guard loc.initialise else { break }
        let e = loc.estimation
        let v = Vecteur2(x, y)
        r.echantillons.append(EchantillonRejeu(
          temps: t, estimation: e, verite: v, niveauVrai: niveau, erreur: Geo.distance(e.position, v),
          praticable: loc.carte.estPraticable(niveau: e.indiceNiveau, e.position)))
      }
      rappel?(ev, loc)
    }
    r.compteurs = loc.compteurs
    return r
  }
}
