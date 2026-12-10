import Foundation

/// Carte praticable du plan : une grille (10 cm par défaut) par niveau.
///
/// Chaque case vaut :
/// - **hors** : en dehors de tout espace, ou dans un local fermé au public ;
/// - **mur** : sur une cloison ;
/// - **praticable** : dans un espace ouvert ;
/// - **passage** : porte ou ouverture percée dans un mur (praticable).
///
/// Murs :
/// - si le plan a des `murs` (`cf-plan/2`), on les trace avec leur épaisseur ;
/// - sinon, un mur est la frontière entre deux espaces voisins (une case d'épaisseur, du
///   côté de l'espace d'indice le plus petit). Une suite de cases connexes par les faces ne
///   peut donc pas passer d'un espace à l'autre sans toucher une case de mur.
///
/// Passages :
/// - chaque `porte` du plan ouvre un disque de son diamètre (`largeur`) ;
/// - sans murs ou sans portes dans le plan, chaque liaison du graphe entre deux nœuds d'un
///   même niveau ouvre le mur qu'elle traverse (disque de `rayonPassage`), si le mur
///   traversé fait moins de `epaisseurMaxPassage`.
///
/// On calcule aussi :
/// - la distance de chaque case praticable au mur le plus proche ;
/// - pour chaque case non praticable, la case praticable la plus proche (projection) ;
/// - les zones verticales (escalier, ascenseur, et 3 m autour des nœuds des liaisons
///   verticales), seules autorisées à changer de niveau (§4.3 de la veille).
public final class CartePraticable {
  public enum Case: UInt8 {
    case hors = 0
    case praticable = 1
    case mur = 2
    case passage = 3
  }

  public struct Reglages {
    /// Taille d'une case (m).
    public var resolution: Double = 0.10
    /// Rayon d'un passage déduit d'une liaison du graphe (m). Hypothèse : porte de 90 cm.
    public var rayonPassage: Double = 0.45
    /// Un mur plus épais que ça, traversé par une liaison, n'est pas ouvert (m).
    public var epaisseurMaxPassage: Double = 1.0
    /// Rayon autour d'un nœud de liaison verticale où un changement de niveau est admis (m).
    public var rayonZoneVerticale: Double = 3.0
    /// Marge autour du plan (m).
    public var marge: Double = 1.0
    /// Demi-profondeur d'une porte donnée par son axe (m) : on ouvre de part et d'autre de
    /// l'axe, assez pour traverser un mur de 60 cm.
    public var profondeurPassage: Double = 0.4
    /// Types d'espaces fermés au public (en plus des drapeaux `public: false`, `ferme: true`).
    public var typesFermes: Set<String> = ["local", "technique", "local-technique", "equipage"]
    public init() {}
  }

  public let plan: PlanLocalisation
  public let reglages: Reglages
  public let resolution: Double
  public let origine: Vecteur2
  public let largeur: Int
  public let hauteur: Int
  public let nombreNiveaux: Int
  /// Cases par niveau, rangées niveau par niveau puis ligne par ligne.
  public private(set) var cases: [UInt8]
  /// Indice de l'espace (dans `plan.espaces`) de chaque case, −1 hors de tout espace.
  public private(set) var espaces: [Int32]
  /// Bit 0 : zone verticale (escalier, ascenseur, abords d'un nœud vertical). Bit 1 : ascenseur.
  public private(set) var zones: [UInt8]
  /// Distance au mur (m) pour une case praticable ; 0 sinon.
  public private(set) var distanceMur: [Float]
  /// Case praticable la plus proche d'une case non praticable (indice global), −1 si aucune.
  public private(set) var plusProchePraticable: [Int32]
  /// Murs sous forme de segments, par niveau (pour l'observation « mur vu par ARKit »).
  public private(set) var segmentsMurs: [[(a: Vecteur2, b: Vecteur2)]]
  private var seauxMurs: [[Int: [Int]]]
  private let tailleSeau = 2.0
  public private(set) var avertissements: [String] = []

  var tailleNiveau: Int { largeur * hauteur }

  public init(plan: PlanLocalisation, reglages: Reglages = Reglages()) {
    self.plan = plan
    self.reglages = reglages
    resolution = reglages.resolution

    // Emprise commune à tous les niveaux : une case a le même indice à chaque niveau.
    var mini = Vecteur2(Double.infinity, Double.infinity)
    var maxi = Vecteur2(-Double.infinity, -Double.infinity)
    func etendre(_ p: Vecteur2) {
      mini = Vecteur2(min(mini.x, p.x), min(mini.y, p.y))
      maxi = Vecteur2(max(maxi.x, p.x), max(maxi.y, p.y))
    }
    for e in plan.espaces { e.polygone.forEach(etendre) }
    for m in plan.murs { etendre(m.a); etendre(m.b) }
    for n in plan.noeuds { etendre(n.position) }
    if !mini.x.isFinite { mini = .zero; maxi = Vecteur2(1, 1) }
    origine = mini - Vecteur2(reglages.marge, reglages.marge)
    largeur = Int(((maxi.x - mini.x + 2 * reglages.marge) / resolution).rounded(.up)) + 1
    hauteur = Int(((maxi.y - mini.y + 2 * reglages.marge) / resolution).rounded(.up)) + 1
    nombreNiveaux = max(1, plan.niveaux.count)
    let total = largeur * hauteur * nombreNiveaux
    cases = [UInt8](repeating: Case.hors.rawValue, count: total)
    espaces = [Int32](repeating: -1, count: total)
    zones = [UInt8](repeating: 0, count: total)
    distanceMur = [Float](repeating: 0, count: total)
    plusProchePraticable = [Int32](repeating: -1, count: total)
    segmentsMurs = Array(repeating: [], count: nombreNiveaux)
    seauxMurs = Array(repeating: [:], count: nombreNiveaux)

    etiqueterEspaces()
    marquerVides()
    if plan.murs.isEmpty { mursDesFrontieres() } else { tracerMurs() }
    if !plan.portes.isEmpty { ouvrirPortes() }
    if plan.murs.isEmpty || plan.portes.isEmpty { ouvrirLiaisons() }
    marquerZonesVerticales()
    calculerDistances()
    preparerSegmentsMurs()
  }

  // MARK: Accès

  @inline(__always)
  public func indice(_ p: Vecteur2) -> (ix: Int, iy: Int) {
    (Int(((p.x - origine.x) / resolution).rounded(.down)), Int(((p.y - origine.y) / resolution).rounded(.down)))
  }

  @inline(__always)
  public func centre(ix: Int, iy: Int) -> Vecteur2 {
    Vecteur2(origine.x + (Double(ix) + 0.5) * resolution, origine.y + (Double(iy) + 0.5) * resolution)
  }

  /// Indice global d'une case, ou nil hors de la grille.
  @inline(__always)
  public func indiceGlobal(niveau: Int, _ p: Vecteur2) -> Int? {
    let (ix, iy) = indice(p)
    guard niveau >= 0, niveau < nombreNiveaux, ix >= 0, iy >= 0, ix < largeur, iy < hauteur else { return nil }
    return niveau * tailleNiveau + iy * largeur + ix
  }

  public func etat(niveau: Int, _ p: Vecteur2) -> Case {
    guard let i = indiceGlobal(niveau: niveau, p) else { return .hors }
    return Case(rawValue: cases[i]) ?? .hors
  }

  @inline(__always)
  public func estPraticable(niveau: Int, _ p: Vecteur2) -> Bool {
    guard let i = indiceGlobal(niveau: niveau, p) else { return false }
    return cases[i] & 1 != 0
  }

  /// Espace (indice dans `plan.espaces`) au point, ou nil.
  public func espace(niveau: Int, _ p: Vecteur2) -> Int? {
    guard let i = indiceGlobal(niveau: niveau, p) else { return nil }
    let e = espaces[i]
    return e >= 0 ? Int(e) : nil
  }

  public func dansZoneVerticale(niveau: Int, _ p: Vecteur2) -> Bool {
    guard let i = indiceGlobal(niveau: niveau, p) else { return false }
    return zones[i] & 1 != 0
  }

  public func dansAscenseur(niveau: Int, _ p: Vecteur2) -> Bool {
    guard let i = indiceGlobal(niveau: niveau, p) else { return false }
    return zones[i] & 2 != 0
  }

  /// Distance au mur le plus proche (m), 0 hors du praticable.
  public func distanceAuMur(niveau: Int, _ p: Vecteur2) -> Double {
    guard let i = indiceGlobal(niveau: niveau, p) else { return 0 }
    return Double(distanceMur[i])
  }

  /// Le point lui-même s'il est praticable, sinon le centre de la case praticable la plus
  /// proche. Nil seulement si le niveau n'a aucune case praticable.
  public func projeter(niveau: Int, _ p: Vecteur2) -> Vecteur2? {
    guard let i = indiceGlobal(niveau: niveau, p) else {
      // Hors grille : on ramène dans la grille puis on projette.
      let x = min(max(p.x, origine.x + resolution / 2), origine.x + (Double(largeur) - 0.5) * resolution)
      let y = min(max(p.y, origine.y + resolution / 2), origine.y + (Double(hauteur) - 0.5) * resolution)
      let q = Vecteur2(x, y)
      return indiceGlobal(niveau: niveau, q) == nil ? nil : projeter(niveau: niveau, q)
    }
    if cases[i] & 1 != 0 { return p }
    let j = Int(plusProchePraticable[i])
    guard j >= 0 else { return nil }
    let local = j - niveau * tailleNiveau
    return centre(ix: local % largeur, iy: local / largeur)
  }

  /// Projection limitée à une distance maximale.
  public func projeter(niveau: Int, _ p: Vecteur2, distanceMax: Double) -> Vecteur2? {
    guard let q = projeter(niveau: niveau, p), Geo.distance(p, q) <= distanceMax else { return nil }
    return q
  }

  /// Le segment [a, b] reste-t-il dans le praticable ? On parcourt **toutes** les cases que
  /// le segment traverse (Amanatides et Woo), sans tolérance : une seule case de mur ou hors
  /// du plan suffit à le refuser.
  ///
  /// `niveauBis` (facultatif) : une case est aussi admise si elle est praticable à cet autre
  /// niveau (transit dans un escalier, où les deux niveaux se superposent).
  @inline(__always)
  public func segmentLibre(niveau: Int, _ a: Vecteur2, _ b: Vecteur2, niveauBis: Int = -1) -> Bool {
    let base = niveau * tailleNiveau
    let baseBis = niveauBis >= 0 && niveauBis < nombreNiveaux ? niveauBis * tailleNiveau : -1
    let ax = (a.x - origine.x) / resolution, ay = (a.y - origine.y) / resolution
    let bx = (b.x - origine.x) / resolution, by = (b.y - origine.y) / resolution
    var ix = Int(ax.rounded(.down)), iy = Int(ay.rounded(.down))
    let fx = Int(bx.rounded(.down)), fy = Int(by.rounded(.down))
    let w = largeur, h = hauteur

    @inline(__always) func libre(_ x: Int, _ y: Int) -> Bool {
      guard x >= 0, y >= 0, x < w, y < h else { return false }
      let k = y * w + x
      if cases[base + k] & 1 != 0 { return true }
      return baseBis >= 0 && cases[baseBis + k] & 1 != 0
    }

    if !libre(ix, iy) { return false }
    let dx = bx - ax, dy = by - ay
    let pasX = dx > 0 ? 1 : -1, pasY = dy > 0 ? 1 : -1
    var tMaxX = dx != 0 ? (dx > 0 ? (Double(ix) + 1 - ax) : (ax - Double(ix))) / abs(dx) : .infinity
    var tMaxY = dy != 0 ? (dy > 0 ? (Double(iy) + 1 - ay) : (ay - Double(iy))) / abs(dy) : .infinity
    let tDx = dx != 0 ? 1 / abs(dx) : .infinity
    let tDy = dy != 0 ? 1 / abs(dy) : .infinity
    var restant = abs(fx - ix) + abs(fy - iy)
    while restant > 0 {
      if tMaxX < tMaxY {
        ix += pasX
        tMaxX += tDx
      } else {
        iy += pasY
        tMaxY += tDy
      }
      if !libre(ix, iy) { return false }
      restant -= 1
    }
    return true
  }

  /// Cases traversées par un segment (indices locaux au niveau), pour la construction.
  func casesTraversees(_ a: Vecteur2, _ b: Vecteur2) -> [(Int, Int)] {
    let ax = (a.x - origine.x) / resolution, ay = (a.y - origine.y) / resolution
    let bx = (b.x - origine.x) / resolution, by = (b.y - origine.y) / resolution
    var ix = Int(ax.rounded(.down)), iy = Int(ay.rounded(.down))
    let fx = Int(bx.rounded(.down)), fy = Int(by.rounded(.down))
    var r = [(ix, iy)]
    let dx = bx - ax, dy = by - ay
    let pasX = dx > 0 ? 1 : -1, pasY = dy > 0 ? 1 : -1
    var tMaxX = dx != 0 ? (dx > 0 ? (Double(ix) + 1 - ax) : (ax - Double(ix))) / abs(dx) : .infinity
    var tMaxY = dy != 0 ? (dy > 0 ? (Double(iy) + 1 - ay) : (ay - Double(iy))) / abs(dy) : .infinity
    let tDx = dx != 0 ? 1 / abs(dx) : .infinity
    let tDy = dy != 0 ? 1 / abs(dy) : .infinity
    var restant = abs(fx - ix) + abs(fy - iy)
    while restant > 0 {
      if tMaxX < tMaxY { ix += pasX; tMaxX += tDx } else { iy += pasY; tMaxY += tDy }
      r.append((ix, iy))
      restant -= 1
    }
    return r
  }

  // MARK: Construction

  private func etiqueterEspaces() {
    // Du plus grand au plus petit : un espace imbriqué (ascenseur dans un hall) l'emporte.
    let ordre = plan.espaces.indices.sorted { Geo.aire(plan.espaces[$0].polygone) > Geo.aire(plan.espaces[$1].polygone) }
    for ie in ordre {
      let e = plan.espaces[ie]
      guard let n = plan.indiceNiveau(e.niveau) else { continue }
      let base = n * tailleNiveau
      var mini = Vecteur2(Double.infinity, Double.infinity), maxi = -mini
      for p in e.polygone {
        mini = Vecteur2(min(mini.x, p.x), min(mini.y, p.y))
        maxi = Vecteur2(max(maxi.x, p.x), max(maxi.y, p.y))
      }
      let (x0, y0) = indice(mini), (x1, y1) = indice(maxi)
      for iy in max(0, y0)...min(hauteur - 1, y1) {
        for ix in max(0, x0)...min(largeur - 1, x1) where Geo.dansPolygone(centre(ix: ix, iy: iy), e.polygone) {
          let k = base + iy * largeur + ix
          espaces[k] = Int32(ie)
          cases[k] = estOuvert(ie) ? Case.praticable.rawValue : Case.hors.rawValue
        }
      }
    }
  }

  /// L'espace est-il ouvert au public ?
  public func estOuvert(_ ie: Int) -> Bool {
    let e = plan.espaces[ie]
    return e.praticable && !reglages.typesFermes.contains(e.type.lowercased())
  }

  private func remplir(niveau n: Int, polygone: [Vecteur2], bord: Double, _ action: (Int) -> Void) {
    var mini = Vecteur2(Double.infinity, Double.infinity), maxi = -mini
    for p in polygone {
      mini = Vecteur2(min(mini.x, p.x), min(mini.y, p.y))
      maxi = Vecteur2(max(maxi.x, p.x), max(maxi.y, p.y))
    }
    let (x0, y0) = indice(mini - Vecteur2(bord, bord)), (x1, y1) = indice(maxi + Vecteur2(bord, bord))
    guard x1 >= 0, y1 >= 0, x0 < largeur, y0 < hauteur else { return }
    let base = n * tailleNiveau
    for iy in max(0, y0)...min(hauteur - 1, y1) {
      for ix in max(0, x0)...min(largeur - 1, x1) {
        let c = centre(ix: ix, iy: iy)
        var dedans = Geo.dansPolygone(c, polygone)
        if !dedans, bord > 0 {
          for i in 0..<polygone.count where Geo.distanceSegment(c, polygone[i], polygone[(i + 1) % polygone.count]) <= bord {
            dedans = true
            break
          }
        }
        if dedans { action(base + iy * largeur + ix) }
      }
    }
  }

  private func marquerVides() {
    for v in plan.vides {
      guard let n = plan.indiceNiveau(v.niveau) else { continue }
      remplir(niveau: n, polygone: v.polygone, bord: 0) { cases[$0] = Case.hors.rawValue }
    }
  }

  private func mursDesFrontieres() {
    for n in 0..<nombreNiveaux {
      let base = n * tailleNiveau
      for iy in 0..<hauteur {
        for ix in 0..<largeur {
          let k = base + iy * largeur + ix
          let e = espaces[k]
          guard e >= 0 else { continue }
          for (vx, vy) in [(ix + 1, iy), (ix - 1, iy), (ix, iy + 1), (ix, iy - 1)] {
            guard vx >= 0, vy >= 0, vx < largeur, vy < hauteur else { continue }
            let v = espaces[base + vy * largeur + vx]
            if v >= 0, v != e, e < v {
              cases[k] = Case.mur.rawValue
              break
            }
          }
        }
      }
    }
  }

  private func tracerMurs() {
    for m in plan.murs {
      guard let n = plan.indiceNiveau(m.niveau) else { continue }
      if let poly = m.polygone {
        // Polygone plein, plus ses bords à 0,75 case : étanche même s'il est très fin.
        remplir(niveau: n, polygone: poly, bord: 0.75 * resolution) { cases[$0] = Case.mur.rawValue }
        continue
      }
      // Demi-épaisseur au moins égale à 0,75 case : le tracé reste connexe et étanche.
      let demi = max(m.epaisseur / 2, 0.75 * resolution)
      let base = n * tailleNiveau
      let mini = Vecteur2(min(m.a.x, m.b.x) - demi, min(m.a.y, m.b.y) - demi)
      let maxi = Vecteur2(max(m.a.x, m.b.x) + demi, max(m.a.y, m.b.y) + demi)
      let (x0, y0) = indice(mini), (x1, y1) = indice(maxi)
      guard x1 >= 0, y1 >= 0, x0 < largeur, y0 < hauteur else { continue }
      for iy in max(0, y0)...min(hauteur - 1, y1) {
        for ix in max(0, x0)...min(largeur - 1, x1) where Geo.distanceSegment(centre(ix: ix, iy: iy), m.a, m.b) <= demi {
          cases[base + iy * largeur + ix] = Case.mur.rawValue
        }
      }
    }
  }

  /// Ouvre un disque : les cases de mur et hors plan deviennent « passage ».
  private func ouvrir(niveau n: Int, centre c: Vecteur2, rayon: Double) {
    let base = n * tailleNiveau
    let (x0, y0) = indice(c - Vecteur2(rayon, rayon)), (x1, y1) = indice(c + Vecteur2(rayon, rayon))
    guard x1 >= 0, y1 >= 0, x0 < largeur, y0 < hauteur else { return }
    for iy in max(0, y0)...min(hauteur - 1, y1) {
      for ix in max(0, x0)...min(largeur - 1, x1) where Geo.distance(centre(ix: ix, iy: iy), c) <= rayon {
        let k = base + iy * largeur + ix
        if cases[k] & 1 == 0, espaces[k] < 0 || estOuvert(Int(espaces[k])) {
          cases[k] = Case.passage.rawValue
        }
      }
    }
  }

  private func ouvrirPortes() {
    for p in plan.portes {
      guard let n = plan.indiceNiveau(p.niveau) else { continue }
      if let axe = p.axe {
        ouvrir(niveau: n, axe: axe, profondeur: reglages.profondeurPassage)
      } else {
        ouvrir(niveau: n, centre: p.centre, rayon: p.largeur / 2)
      }
    }
  }

  /// Ouvre un rectangle : la largeur de l'axe de la porte, `profondeur` de chaque côté.
  private func ouvrir(niveau n: Int, axe: (a: Vecteur2, b: Vecteur2), profondeur: Double) {
    let d = axe.b - axe.a
    let l2 = d.x * d.x + d.y * d.y
    guard l2 > 1e-6 else { return ouvrir(niveau: n, centre: axe.a, rayon: profondeur) }
    let base = n * tailleNiveau
    let mini = Vecteur2(min(axe.a.x, axe.b.x) - profondeur, min(axe.a.y, axe.b.y) - profondeur)
    let maxi = Vecteur2(max(axe.a.x, axe.b.x) + profondeur, max(axe.a.y, axe.b.y) + profondeur)
    let (x0, y0) = indice(mini), (x1, y1) = indice(maxi)
    guard x1 >= 0, y1 >= 0, x0 < largeur, y0 < hauteur else { return }
    for iy in max(0, y0)...min(hauteur - 1, y1) {
      for ix in max(0, x0)...min(largeur - 1, x1) {
        let c = centre(ix: ix, iy: iy) - axe.a
        let t = (c.x * d.x + c.y * d.y) / l2
        guard t >= 0, t <= 1 else { continue }
        let perp = abs(c.x * d.y - c.y * d.x) / l2.squareRoot()
        guard perp <= profondeur else { continue }
        let k = base + iy * largeur + ix
        if cases[k] & 1 == 0, espaces[k] < 0 || estOuvert(Int(espaces[k])) { cases[k] = Case.passage.rawValue }
      }
    }
  }

  /// Chaque liaison d'un même niveau perce les murs fins qu'elle traverse.
  private func ouvrirLiaisons() {
    for l in plan.liaisons {
      guard let a = plan.noeud(l.de), let b = plan.noeud(l.a), a.niveau == b.niveau,
            let n = plan.indiceNiveau(a.niveau) else { continue }
      let base = n * tailleNiveau
      let parcours = casesTraversees(a.position, b.position)
      var debut: Int?
      func fermer(_ fin: Int) {
        guard let d = debut else { return }
        let pa = centre(ix: parcours[d].0, iy: parcours[d].1)
        let pb = centre(ix: parcours[fin].0, iy: parcours[fin].1)
        if Geo.distance(pa, pb) <= reglages.epaisseurMaxPassage {
          for i in d...fin { ouvrir(niveau: n, centre: centre(ix: parcours[i].0, iy: parcours[i].1), rayon: reglages.rayonPassage) }
        } else {
          avertissements.append("liaison \(l.de) → \(l.a) : mur de \(String(format: "%.1f", Geo.distance(pa, pb))) m non ouvert")
        }
        debut = nil
      }
      for (i, (ix, iy)) in parcours.enumerated() {
        let dedans = ix >= 0 && iy >= 0 && ix < largeur && iy < hauteur
        let bloque = !dedans || cases[base + iy * largeur + ix] & 1 == 0
        if bloque { if debut == nil { debut = i } } else if debut != nil { fermer(i - 1) }
      }
      if debut != nil { fermer(parcours.count - 1) }
    }
  }

  private func marquerZonesVerticales() {
    for k in 0..<cases.count where espaces[k] >= 0 {
      let t = plan.espaces[Int(espaces[k])].type.lowercased()
      if t.contains("ascenseur") { zones[k] |= 3 } else if t.contains("escalier") || t.contains("escalator") { zones[k] |= 1 }
    }
    let r = reglages.rayonZoneVerticale
    for l in plan.liaisonsVerticales {
      for id in [l.de, l.a] {
        guard let nd = plan.noeud(id), let n = plan.indiceNiveau(nd.niveau) else { continue }
        let base = n * tailleNiveau
        let (x0, y0) = indice(nd.position - Vecteur2(r, r)), (x1, y1) = indice(nd.position + Vecteur2(r, r))
        for iy in max(0, y0)...min(hauteur - 1, y1) {
          for ix in max(0, x0)...min(largeur - 1, x1) where Geo.distance(centre(ix: ix, iy: iy), nd.position) <= r {
            zones[base + iy * largeur + ix] |= 1
          }
        }
      }
    }
  }

  /// Transformée de distance approchée (propagation de la source la plus proche en deux
  /// passes, 8 voisins) : précise à quelques centimètres, largement assez ici.
  private func plusProcheSource(niveau n: Int, source: (UInt8) -> Bool) -> [Int32] {
    let base = n * tailleNiveau
    let w = largeur, h = hauteur
    var src = [Int32](repeating: -1, count: tailleNiveau)
    for k in 0..<tailleNiveau where source(cases[base + k]) { src[k] = Int32(k) }
    @inline(__always) func d2(_ k: Int, _ s: Int32) -> Int {
      let dx = k % w - Int(s) % w, dy = k / w - Int(s) / w
      return dx * dx + dy * dy
    }
    @inline(__always) func essayer(_ k: Int, _ x: Int, _ y: Int) {
      guard x >= 0, y >= 0, x < w, y < h else { return }
      let s = src[y * w + x]
      guard s >= 0 else { return }
      if src[k] < 0 || d2(k, s) < d2(k, src[k]) { src[k] = s }
    }
    for y in 0..<h {
      for x in 0..<w {
        let k = y * w + x
        essayer(k, x - 1, y); essayer(k, x - 1, y - 1); essayer(k, x, y - 1); essayer(k, x + 1, y - 1)
      }
      for x in stride(from: w - 1, through: 0, by: -1) { essayer(y * w + x, x + 1, y) }
    }
    for y in stride(from: h - 1, through: 0, by: -1) {
      for x in stride(from: w - 1, through: 0, by: -1) {
        let k = y * w + x
        essayer(k, x + 1, y); essayer(k, x + 1, y + 1); essayer(k, x, y + 1); essayer(k, x - 1, y + 1)
      }
      for x in 0..<w { essayer(y * w + x, x - 1, y) }
    }
    return src
  }

  private func calculerDistances() {
    for n in 0..<nombreNiveaux {
      let base = n * tailleNiveau
      let versMur = plusProcheSource(niveau: n) { $0 & 1 == 0 }
      let versPraticable = plusProcheSource(niveau: n) { $0 & 1 != 0 }
      for k in 0..<tailleNiveau {
        if cases[base + k] & 1 != 0 {
          let s = versMur[k]
          if s >= 0 {
            let dx = Double(k % largeur - Int(s) % largeur), dy = Double(k / largeur - Int(s) / largeur)
            distanceMur[base + k] = Float(((dx * dx + dy * dy).squareRoot() - 0.5) * resolution)
          } else {
            distanceMur[base + k] = Float.greatestFiniteMagnitude
          }
        } else {
          let s = versPraticable[k]
          plusProchePraticable[base + k] = s >= 0 ? Int32(base) + s : -1
        }
      }
    }
  }

  private func preparerSegmentsMurs() {
    if plan.murs.isEmpty {
      for (ie, e) in plan.espaces.enumerated() where estOuvert(ie) {
        guard let n = plan.indiceNiveau(e.niveau) else { continue }
        for i in 0..<e.polygone.count {
          segmentsMurs[n].append((e.polygone[i], e.polygone[(i + 1) % e.polygone.count]))
        }
      }
    } else {
      for m in plan.murs {
        guard let n = plan.indiceNiveau(m.niveau) else { continue }
        if let poly = m.polygone {
          // Les faces du mur (côtés de plus de 30 cm).
          for i in 0..<poly.count where Geo.distance(poly[i], poly[(i + 1) % poly.count]) >= 0.3 {
            segmentsMurs[n].append((poly[i], poly[(i + 1) % poly.count]))
          }
        } else {
          segmentsMurs[n].append((m.a, m.b))
        }
      }
    }
    for n in 0..<nombreNiveaux {
      for (i, s) in segmentsMurs[n].enumerated() {
        let marge = 0.5
        let x0 = Int(((min(s.a.x, s.b.x) - marge) / tailleSeau).rounded(.down))
        let x1 = Int(((max(s.a.x, s.b.x) + marge) / tailleSeau).rounded(.down))
        let y0 = Int(((min(s.a.y, s.b.y) - marge) / tailleSeau).rounded(.down))
        let y1 = Int(((max(s.a.y, s.b.y) + marge) / tailleSeau).rounded(.down))
        for y in y0...y1 { for x in x0...x1 { seauxMurs[n][cleSeau(x, y), default: []].append(i) } }
      }
    }
  }

  @inline(__always) private func cleSeau(_ x: Int, _ y: Int) -> Int { (x &+ 100_000) &* 1_000_003 &+ (y &+ 100_000) }

  /// Segments de mur proches d'un point (à moins de 0,5 m environ, par seaux de 2 m).
  public func mursProches(niveau: Int, _ p: Vecteur2) -> [(a: Vecteur2, b: Vecteur2)] {
    guard niveau >= 0, niveau < nombreNiveaux else { return [] }
    let x = Int((p.x / tailleSeau).rounded(.down)), y = Int((p.y / tailleSeau).rounded(.down))
    return (seauxMurs[niveau][cleSeau(x, y)] ?? []).map { segmentsMurs[niveau][$0] }
  }
}
