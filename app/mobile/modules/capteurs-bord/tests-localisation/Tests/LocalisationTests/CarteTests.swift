import Foundation
import XCTest
import Localisation

/// Étape 1 : carte praticable.
final class CarteTests: XCTestCase {
  let plan = Commun.plan
  lazy var carte = Commun.carte

  func niveau(_ id: String) -> Int { plan.indiceNiveau(id)! }

  func siPlanV1() throws {
    if plan.format != "cf-plan/1" { throw XCTSkip("coordonnées du plan cf-plan/1") }
  }

  func testSegmentQuiTraverseUneCloisonEstRefuse() throws {
    try siPlanV1()
    let rdc = niveau("RDC"), r1 = niveau("R1")
    // Cloison hall / couloir nord (x = 22,5), loin de la porte (y ≈ 11,1).
    XCTAssertFalse(carte.segmentLibre(niveau: rdc, Vecteur2(22.0, 10.3), Vecteur2(23.0, 10.3)))
    // Cloison salle de cours R+1 / escalier A (y = 6,88), loin de la porte (x ≈ 12,6).
    XCTAssertFalse(carte.segmentLibre(niveau: r1, Vecteur2(9.0, 6.0), Vecteur2(9.0, 7.5)))
    // Même cloison, segment très court et en biais : il ne passe pas « entre deux cases ».
    XCTAssertFalse(carte.segmentLibre(niveau: r1, Vecteur2(9.02, 6.81), Vecteur2(9.11, 6.97)))
    // Sortie du plan.
    XCTAssertFalse(carte.segmentLibre(niveau: rdc, Vecteur2(25, 20), Vecteur2(25, 30)))
  }

  func testPassagesEtPiecesSontLibres() throws {
    try siPlanV1()
    let rdc = niveau("RDC"), r1 = niveau("R1")
    // Porte hall → couloir nord (liaison rdc-hall-n → rdc-porte-nord).
    XCTAssertTrue(carte.segmentLibre(niveau: rdc, Vecteur2(23.0, 11.14), Vecteur2(22.0, 11.14)))
    // Dans une même pièce.
    XCTAssertTrue(carte.segmentLibre(niveau: r1, Vecteur2(5, 3), Vecteur2(14, 5)))
    // Porte de la salle nord-ouest du R+1 (cabine de la démo).
    XCTAssertTrue(carte.segmentLibre(niveau: r1, Vecteur2(12.79, 7.11), Vecteur2(12.2, 6.5)))
  }

  func testProjectionToujoursPraticable() {
    let r1 = niveau("R1")
    for x in stride(from: 0.0, through: 33.0, by: 0.37) {
      for y in stride(from: 0.0, through: 26.0, by: 0.41) {
        let q = carte.projeter(niveau: r1, Vecteur2(x, y))!
        XCTAssertTrue(carte.estPraticable(niveau: r1, q), "projection de (\(x), \(y)) dans un mur")
      }
    }
  }

  func testZonesVerticales() throws {
    try siPlanV1()
    XCTAssertTrue(carte.dansZoneVerticale(niveau: niveau("RDC"), Vecteur2(21.0, 19.0)))  // escalier B
    XCTAssertTrue(carte.dansAscenseur(niveau: niveau("RDC"), Vecteur2(24.8, 9.0)))
    XCTAssertFalse(carte.dansZoneVerticale(niveau: niveau("RDC"), Vecteur2(25.0, 14.5)))  // milieu du hall
  }

  /// Diagnostic du plan : les deux nœuds de chaque liaison d'un même niveau doivent être
  /// reliés dans le praticable (parcours en largeur sur la grille). Une liaison coupée
  /// révèle un mur mal placé ou une porte manquante.
  func testGrapheReliéDansLePraticable() {
    var coupees: [String] = []
    for l in plan.liaisons {
      guard let a = plan.noeud(l.de), let b = plan.noeud(l.a), a.niveau == b.niveau, let n = plan.indiceNiveau(a.niveau) else { continue }
      if !relies(n, a.position, b.position) { coupees.append("\(l.de) → \(l.a)") }
    }
    print("Plan \(plan.format) : \(coupees.count) liaison(s) coupée(s) dans le praticable : \(coupees)")
    print("Avertissements de la carte : \(carte.avertissements)")
    // Celles du parcours de démo (garage → cabine) doivent passer.
    let ids = Commun.cheminNoeuds(plan, de: Commun.noeudDuRole("Garage") ?? "rdc-entree", a: Commun.noeudDuRole("Cabine 7213") ?? "r1-salle-1")!
    print("Parcours de démo : \(ids.joined(separator: " → "))")
    for (a, b) in zip(ids, ids.dropFirst()) {
      XCTAssertFalse(coupees.contains("\(a) → \(b)") || coupees.contains("\(b) → \(a)"), "liaison du parcours coupée : \(a) → \(b)")
    }
  }

  /// Propriété : un segment accepté ne touche **aucune** case non praticable (vérifié en
  /// échantillonnant tous les 2 cm, sur 20 000 segments tirés au hasard autour des pièces).
  func testSegmentAccepteNeToucheJamaisUnMur() {
    var alea = Aleatoire(graine: 3)
    var acceptes = 0
    for _ in 0..<20_000 {
      let n = Int(alea.uniforme() * Double(carte.nombreNiveaux))
      let e = plan.espaces.filter { plan.indiceNiveau($0.niveau) == n }.randomElement(using: &alea)!
      let a = e.polygone[0] + Vecteur2(alea.uniforme(-1, 6), alea.uniforme(-1, 6))
      let b = a + Vecteur2(alea.gauss(0, 0.6), alea.gauss(0, 0.6))
      guard carte.segmentLibre(niveau: n, a, b) else { continue }
      acceptes += 1
      let k = max(1, Int(Geo.distance(a, b) / 0.02))
      for i in 0...k {
        let p = a + (Double(i) / Double(k)) * (b - a)
        XCTAssertTrue(carte.estPraticable(niveau: n, p), "segment accepté qui touche un mur en \(p)")
      }
    }
    XCTAssertGreaterThan(acceptes, 1000)
  }

  /// Pour chaque mur du plan v2 (polygone de plus de 2 m, loin d'une porte), un segment qui le
  /// traverse en son milieu est refusé.
  func testMursDuPlanV2Refuses() throws {
    guard plan.murs.contains(where: { $0.polygone != nil }) else { throw XCTSkip("plan sans murs en polygones") }
    var testes = 0
    for m in plan.murs {
      guard let poly = m.polygone, let n = plan.indiceNiveau(m.niveau), Geo.distance(m.a, m.b) > 2 else { continue }
      let c = poly.reduce(Vecteur2.zero, +) / Double(poly.count)
      guard !plan.portes.contains(where: { $0.niveau == m.niveau && Geo.distance($0.centre, c) < 1.5 + $0.largeur / 2 }) else { continue }
      let u = (m.b - m.a) / Geo.distance(m.a, m.b)
      let normale = Vecteur2(-u.y, u.x)
      let d = m.epaisseur / 2 + 0.3
      XCTAssertFalse(carte.segmentLibre(niveau: n, c - d * normale, c + d * normale), "mur \(m.niveau) en \(c) traversé")
      testes += 1
    }
    print("Murs du plan v2 testés : \(testes)")
    XCTAssertGreaterThan(testes, 10)
  }

  private func relies(_ n: Int, _ a: Vecteur2, _ b: Vecteur2) -> Bool {
    guard let pa = carte.projeter(niveau: n, a, distanceMax: 0.5), let pb = carte.projeter(niveau: n, b, distanceMax: 0.5) else { return false }
    let (ax, ay) = carte.indice(pa), (bx, by) = carte.indice(pb)
    var vu = Set<Int>([ay * carte.largeur + ax])
    var file = [(ax, ay)]
    var i = 0
    while i < file.count {
      let (x, y) = file[i]; i += 1
      if x == bx && y == by { return true }
      for (vx, vy) in [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)] {
        let k = vy * carte.largeur + vx
        guard !vu.contains(k), carte.estPraticable(niveau: n, carte.centre(ix: vx, iy: vy)) else { continue }
        vu.insert(k)
        file.append((vx, vy))
      }
    }
    return false
  }

  /// Le plan v2 (s'il existe) se charge et donne une carte exploitable.
  func testPlanV2SiDisponible() throws {
    let url = Commun.racineApp.appendingPathComponent("navires/FAC/sources/batiment-v2.json")
    guard FileManager.default.fileExists(atPath: url.path) else { throw XCTSkip("batiment-v2.json pas encore livré") }
    let debut = DispatchTime.now().uptimeNanoseconds
    let p = try PlanLocalisation.charger(url: url)
    let c = CartePraticable(plan: p)
    print(String(format: "Lecture du plan v2 et construction de la carte (%d × %d cases × %d niveaux) : %.0f ms", c.largeur, c.hauteur, c.nombreNiveaux,
                 Double(DispatchTime.now().uptimeNanoseconds - debut) / 1e6))
    print("cf-plan/2 : \(p.murs.count) murs, \(p.portes.count) portes, avertissements plan \(p.avertissements), carte \(c.avertissements)")
    XCTAssertGreaterThan(c.cases.filter { $0 & 1 != 0 }.count, 1000)
  }
}
