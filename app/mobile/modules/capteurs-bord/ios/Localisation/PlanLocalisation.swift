import Foundation

/// Le plan tel que le localisateur en a besoin, lu depuis `cf-plan/1` ou `cf-plan/2`.
///
/// `cf-plan/2` est un sur-ensemble de `cf-plan/1` qui ajoute `murs` et `portes`. Les deux
/// tableaux sont facultatifs : sans eux, `CartePraticable` déduit les murs des bords des
/// polygones d'espaces et les passages des liaisons du graphe.
///
/// La lecture est tolérante (JSONSerialization plutôt que Decodable) : le format v2 est en
/// cours d'écriture, on accepte plusieurs façons d'écrire un mur ou une porte (voir
/// `lireMur` et `lirePorte`). Ce qui n'est pas compris est ignoré et noté dans
/// `avertissements`.
///
/// Repère : celui du plan (mètres). Pour la fac, x vers l'est, y vers le sud. Un cap ou une
/// orientation est un angle du plan : atan2(dy, dx), en radians.
public struct PlanLocalisation {
  public struct Niveau {
    public var id: String
    public var nom: String
    public var ordre: Int
    public var altitude: Double
  }

  public struct Espace {
    public var id: String
    public var niveau: String
    public var type: String
    public var nom: String
    public var polygone: [Vecteur2]
    /// Faux pour un local fermé au public (`public: false`, `ferme: true`, `prive: true`).
    public var praticable: Bool
  }

  public struct Noeud {
    public var id: String
    public var niveau: String
    public var position: Vecteur2
    public var type: String
    public var espace: String?
  }

  public struct Liaison {
    public var de: String
    public var a: String
    /// `marche`, `escalier`, `ascenseur`…
    public var mode: String
    /// Dénivelé de la liaison (m), s'il est donné. Prioritaire sur l'écart d'altitude des
    /// niveaux : un escalier en colimaçon peut monter plus haut qu'un étage standard.
    public var denivele: Double?
  }

  public struct Repere {
    public var id: String
    public var type: String
    public var niveau: String
    public var position: Vecteur2
    /// Direction vers laquelle le panneau est tourné (cap du plan, rad), si on l'a relevée.
    public var orientation: Double?
    public var contenu: String?
    /// Côté du QR code imprimé (m).
    public var taille: Double?
  }

  public struct Mur {
    public var niveau: String
    public var a: Vecteur2
    public var b: Vecteur2
    public var epaisseur: Double
    /// Contour du mur, quand le plan le donne comme un polygone plein (cf-plan/2). `a` et `b`
    /// sont alors les extrémités de son axe le plus long.
    public var polygone: [Vecteur2]? = nil
  }

  public struct Porte {
    public var id: String?
    public var niveau: String
    public var centre: Vecteur2
    public var largeur: Double
    /// Numéro affiché sur la porte (cabine, salle), s'il y en a un.
    public var numero: String?
    /// Normale de la porte (cap du plan, rad), si elle est connue.
    public var orientation: Double?
    /// Segment de l'ouverture (d'un tableau à l'autre), s'il est donné (`axe` ou `de`/`a`).
    public var axe: (a: Vecteur2, b: Vecteur2)? = nil
    /// `porte`, `baie`…
    public var nature: String? = nil
  }

  /// Zone sans plancher (vide sur les étages inférieurs) : jamais praticable.
  public struct Vide {
    public var niveau: String
    public var polygone: [Vecteur2]
  }

  public var format: String
  public var id: String
  /// Niveaux triés par `ordre` : l'indice dans ce tableau est l'indice de niveau utilisé
  /// partout dans le localisateur.
  public var niveaux: [Niveau]
  public var espaces: [Espace]
  public var noeuds: [Noeud]
  public var liaisons: [Liaison]
  public var reperes: [Repere]
  public var murs: [Mur]
  public var portes: [Porte]
  public var vides: [Vide]
  public var avertissements: [String] = []

  private var indexNiveaux: [String: Int] = [:]
  private var indexNoeuds: [String: Int] = [:]

  // MARK: Lecture

  public enum ErreurPlan: Error, CustomStringConvertible {
    case jsonInvalide
    case champManquant(String)
    public var description: String {
      switch self {
      case .jsonInvalide: return "Plan : JSON illisible"
      case .champManquant(let c): return "Plan : champ manquant « \(c) »"
      }
    }
  }

  public static func charger(url: URL) throws -> PlanLocalisation {
    try PlanLocalisation(json: Data(contentsOf: url))
  }

  public init(json: Data) throws {
    guard let racine = try JSONSerialization.jsonObject(with: json) as? [String: Any] else {
      throw ErreurPlan.jsonInvalide
    }
    try self.init(dictionnaire: racine)
  }

  public init(dictionnaire racine: [String: Any]) throws {
    format = racine["format"] as? String ?? "?"
    id = racine["id"] as? String ?? "?"
    var avert: [String] = []

    guard let niv = racine["niveaux"] as? [[String: Any]] else { throw ErreurPlan.champManquant("niveaux") }
    niveaux = niv.enumerated().compactMap { i, n in
      guard let id = n["id"] as? String else { return nil }
      return Niveau(
        id: id, nom: n["nom"] as? String ?? id,
        ordre: (n["ordre"] as? NSNumber)?.intValue ?? i,
        altitude: (n["altitude"] as? NSNumber)?.doubleValue ?? Double(i) * 3)
    }.sorted { $0.ordre < $1.ordre }

    espaces = (racine["espaces"] as? [[String: Any]] ?? []).compactMap { e in
      guard let id = e["id"] as? String, let niveau = e["niveau"] as? String,
            let poly = Self.points(e["polygone"]), poly.count >= 3 else { return nil }
      let ferme = (e["ferme"] as? Bool) == true || (e["public"] as? Bool) == false
        || (e["prive"] as? Bool) == true || (e["praticable"] as? Bool) == false
      return Espace(id: id, niveau: niveau, type: e["type"] as? String ?? "", nom: e["nom"] as? String ?? id,
                    polygone: poly, praticable: !ferme)
    }

    noeuds = (racine["noeuds"] as? [[String: Any]] ?? []).compactMap { n in
      guard let id = n["id"] as? String, let niveau = n["niveau"] as? String,
            let x = Self.nombre(n["x"]), let y = Self.nombre(n["y"]) else { return nil }
      return Noeud(id: id, niveau: niveau, position: Vecteur2(x, y), type: n["type"] as? String ?? "",
                   espace: n["espace"] as? String)
    }

    liaisons = (racine["liaisons"] as? [[String: Any]] ?? []).compactMap { l in
      guard let de = l["de"] as? String, let a = l["a"] as? String else { return nil }
      return Liaison(de: de, a: a, mode: l["mode"] as? String ?? "marche", denivele: Self.nombre(l["denivele"]))
    }

    reperes = (racine["reperes"] as? [[String: Any]] ?? []).compactMap { r in
      guard let id = r["id"] as? String, let niveau = r["niveau"] as? String else { return nil }
      guard let p = Self.position(r) else { return nil }
      return Repere(id: id, type: r["type"] as? String ?? "qr", niveau: niveau, position: p,
                    orientation: Self.orientation(r), contenu: r["contenu"] as? String,
                    taille: Self.nombre(r["taille"]))
    }

    var m: [Mur] = []
    for brut in racine["murs"] as? [[String: Any]] ?? [] {
      let lus = Self.lireMur(brut)
      if lus.isEmpty { avert.append("mur illisible : \(brut.keys.sorted())") }
      m.append(contentsOf: lus)
    }
    murs = m

    var p: [Porte] = []
    for brut in racine["portes"] as? [[String: Any]] ?? [] {
      if let porte = Self.lirePorte(brut) { p.append(porte) } else { avert.append("porte illisible : \(brut.keys.sorted())") }
    }
    portes = p
    vides = (racine["vides"] as? [[String: Any]] ?? []).compactMap { v in
      guard let niveau = v["niveau"] as? String, let poly = Self.points(v["polygone"]), poly.count >= 3 else { return nil }
      return Vide(niveau: niveau, polygone: poly)
    }
    avertissements = avert

    for (i, n) in niveaux.enumerated() { indexNiveaux[n.id] = i }
    for (i, n) in noeuds.enumerated() { indexNoeuds[n.id] = i }
  }

  // MARK: Accès

  public func indiceNiveau(_ id: String) -> Int? { indexNiveaux[id] }

  public func noeud(_ id: String) -> Noeud? { indexNoeuds[id].map { noeuds[$0] } }

  /// Repère par identifiant, ou par contenu du QR (`cfnav://fac-demo/repere/QR-…`).
  public func repere(_ cle: String) -> Repere? {
    if let r = reperes.first(where: { $0.id == cle || $0.contenu == cle }) { return r }
    let morceaux = cle.split(whereSeparator: { "/?#".contains($0) }).map(String.init)
    return reperes.first { morceaux.contains($0.id) }
  }

  /// Porte par numéro affiché (comparaison sans espaces ni zéros de tête).
  public func porte(numero: String) -> Porte? {
    let cle = Self.normaliserNumero(numero)
    return portes.first { $0.numero.map(Self.normaliserNumero) == cle }
  }

  static func normaliserNumero(_ s: String) -> String {
    let t = s.trimmingCharacters(in: .whitespaces).uppercased().replacingOccurrences(of: " ", with: "")
    let sansZeros = t.drop(while: { $0 == "0" })
    return sansZeros.isEmpty ? t : String(sansZeros)
  }

  public var liaisonsVerticales: [Liaison] {
    liaisons.filter { l in
      guard let a = noeud(l.de), let b = noeud(l.a) else { return false }
      return a.niveau != b.niveau
    }
  }

  /// Dénivelé (signé, du niveau de `de` vers celui de `a`) d'une liaison verticale.
  public func denivele(_ l: Liaison) -> Double {
    guard let a = noeud(l.de), let b = noeud(l.a),
          let ia = indiceNiveau(a.niveau), let ib = indiceNiveau(b.niveau) else { return 0 }
    let ecart = niveaux[ib].altitude - niveaux[ia].altitude
    if let d = l.denivele, d != 0 {
      let signe: Double = ecart != 0 ? (ecart > 0 ? 1 : -1) : (ib > ia ? 1 : -1)
      return signe * abs(d)
    }
    return ecart
  }

  // MARK: Lecture tolérante

  static func nombre(_ v: Any?) -> Double? {
    if let n = v as? NSNumber { return n.doubleValue }
    if let s = v as? String { return Double(s) }
    return nil
  }

  static func point(_ v: Any?) -> Vecteur2? {
    if let a = v as? [Any], a.count >= 2, let x = nombre(a[0]), let y = nombre(a[1]) { return Vecteur2(x, y) }
    if let d = v as? [String: Any], let x = nombre(d["x"]), let y = nombre(d["y"]) { return Vecteur2(x, y) }
    return nil
  }

  static func points(_ v: Any?) -> [Vecteur2]? {
    guard let a = v as? [Any] else { return nil }
    let r = a.compactMap(point)
    return r.count == a.count ? r : nil
  }

  static func position(_ d: [String: Any]) -> Vecteur2? {
    if let x = nombre(d["x"]), let y = nombre(d["y"]) { return Vecteur2(x, y) }
    return point(d["position"]) ?? point(d["centre"]) ?? point(d["milieu"])
  }

  /// Orientation : `orientation` (rad), `cap` (rad), `orientation_deg`, ou `normale` [nx, ny].
  static func orientation(_ d: [String: Any]) -> Double? {
    if let o = nombre(d["orientation"]) { return o }
    if let o = nombre(d["cap"]) { return o }
    if let o = nombre(d["orientation_deg"]) { return Geo.radians(o) }
    if let n = point(d["normale"]), Geo.longueur(n) > 1e-9 { return atan2(n.y, n.x) }
    return nil
  }

  /// Un mur : polygone plein `{polygone: [...]}` (cf-plan/2), `{de, a}`, `{x1, y1, x2, y2}`,
  /// `{segment: [[x,y],[x,y]]}` ou une polyligne `{points: [...]}` (ou `polyligne`).
  /// Épaisseur facultative (`epaisseur`, m).
  static func lireMur(_ d: [String: Any]) -> [Mur] {
    guard let niveau = d["niveau"] as? String else { return [] }
    let ep = nombre(d["epaisseur"]) ?? 0.15
    if let poly = points(d["polygone"]), poly.count >= 3 {
      // Axe : le plus long côté, décalé au milieu de l'épaisseur.
      var meilleur = (0, 0.0)
      for i in 0..<poly.count {
        let l = Geo.distance(poly[i], poly[(i + 1) % poly.count])
        if l > meilleur.1 { meilleur = (i, l) }
      }
      let a = poly[meilleur.0], b = poly[(meilleur.0 + 1) % poly.count]
      let c = poly.reduce(Vecteur2.zero, +) / Double(poly.count)
      let milieuCote = (a + b) / 2
      return [Mur(niveau: niveau, a: a + (c - milieuCote), b: b + (c - milieuCote), epaisseur: ep, polygone: poly)]
    }
    var pts: [Vecteur2] = []
    if let a = point(d["de"]), let b = point(d["a"]) {
      pts = [a, b]
    } else if let x1 = nombre(d["x1"]), let y1 = nombre(d["y1"]), let x2 = nombre(d["x2"]), let y2 = nombre(d["y2"]) {
      pts = [Vecteur2(x1, y1), Vecteur2(x2, y2)]
    } else if let s = points(d["segment"]) ?? points(d["points"]) ?? points(d["polyligne"]) {
      pts = s
    }
    guard pts.count >= 2 else { return [] }
    var r: [Mur] = []
    for i in 0..<(pts.count - 1) { r.append(Mur(niveau: niveau, a: pts[i], b: pts[i + 1], epaisseur: ep)) }
    if (d["ferme"] as? Bool) == true, pts.count > 2 { r.append(Mur(niveau: niveau, a: pts[pts.count - 1], b: pts[0], epaisseur: ep)) }
    return r
  }

  /// Une porte : centre (`x`/`y`, `centre` ou `position`) avec `largeur`, ou ouverture
  /// `{de, a}` (on en tire centre, largeur et normale). Numéro : `numero` (texte ou nombre).
  static func lirePorte(_ d: [String: Any]) -> Porte? {
    guard let niveau = d["niveau"] as? String else { return nil }
    var centre = position(d)
    var largeur = nombre(d["largeur"])
    var orient = orientation(d)
    if centre == nil, let a = point(d["de"]), let b = point(d["a"]) {
      centre = (a + b) / 2
      largeur = largeur ?? Geo.distance(a, b)
      if orient == nil { orient = atan2(b.y - a.y, b.x - a.x) + .pi / 2 }
    }
    var axe: (a: Vecteur2, b: Vecteur2)?
    if let s = points(d["axe"]), s.count >= 2 {
      axe = (s[0], s[1])
      centre = centre ?? (s[0] + s[1]) / 2
      largeur = largeur ?? Geo.distance(s[0], s[1])
    } else if let a = point(d["de"]), let b = point(d["a"]) {
      axe = (a, b)
    }
    guard let c = centre else { return nil }
    var numero: String?
    if let s = d["numero"] as? String { numero = s } else if let n = d["numero"] as? NSNumber { numero = n.stringValue }
    return Porte(id: d["id"] as? String, niveau: niveau, centre: c, largeur: max(0.5, largeur ?? 0.9),
                 numero: numero, orientation: orient, axe: axe, nature: d["nature"] as? String)
  }
}
