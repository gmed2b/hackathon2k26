import Foundation
import Localisation

/// Chemins et données communes aux tests.
enum Commun {
  /// Dossier `app/` du dépôt, retrouvé depuis ce fichier.
  static let racineApp: URL = {
    var u = URL(fileURLWithPath: #filePath)
    for _ in 0..<7 { u.deleteLastPathComponent() }
    return u
  }()

  static let dossierFixtures = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")

  /// Plan des tests : `PLAN_FAC` (chemin relatif à `app/`) s'il est défini, sinon
  /// `data/fac/batiment-v2.json` (cf-plan/2) s'il existe, sinon `data/fac/batiment.json`.
  static func cheminPlan() -> URL {
    if let p = ProcessInfo.processInfo.environment["PLAN_FAC"] { return racineApp.appendingPathComponent(p) }
    let v2 = racineApp.appendingPathComponent("data/fac/batiment-v2.json")
    if FileManager.default.fileExists(atPath: v2.path) { return v2 }
    return racineApp.appendingPathComponent("data/fac/batiment.json")
  }

  static let json: [String: Any] = {
    (try? JSONSerialization.jsonObject(with: Data(contentsOf: cheminPlan()))) as? [String: Any] ?? [:]
  }()

  /// Nœud d'un lieu de la démo, par son rôle (« Garage », « Cabine 7213 », « Restaurant »).
  static func noeudDuRole(_ role: String) -> String? {
    for l in json["lieux"] as? [[String: Any]] ?? [] {
      if let r = l["role_demo"] as? String, r.contains(role) { return l["noeud"] as? String }
    }
    return nil
  }

  static let planBrut: PlanLocalisation = {
    do { return try PlanLocalisation(dictionnaire: json) } catch { fatalError("Plan illisible : \(error)") }
  }()

  /// Plan des tests, avec une **hypothèse de test** : le QR de l'entrée est tourné vers la
  /// suite du parcours (les plans v1 et v2 ne donnent pas encore l'orientation des panneaux).
  static let plan: PlanLocalisation = {
    var p = planBrut
    if let i = p.reperes.firstIndex(where: { $0.id == "QR-RDC-ENTREE" }), p.reperes[i].orientation == nil,
       let route = cheminNoeuds(p, de: noeudDuRole("Garage") ?? "rdc-entree", a: noeudDuRole("Cabine 7213") ?? "r1-salle-1"),
       route.count > 1, let suivant = p.noeud(route[1]) {
      let d = suivant.position - p.reperes[i].position
      p.reperes[i].orientation = atan2(d.y, d.x)
    }
    return p
  }()

  static let carte = CartePraticable(plan: plan)

  static var qrEntree: PlanLocalisation.Repere { plan.repere("QR-RDC-ENTREE")! }

  /// Plus court chemin dans le graphe (Dijkstra), en évitant certains modes.
  static func cheminNoeuds(_ p: PlanLocalisation, de: String, a: String, eviter: Set<String> = ["ascenseur"]) -> [String]? {
    var voisins: [String: [(String, Double)]] = [:]
    for l in p.liaisons where !eviter.contains(l.mode) {
      guard let x = p.noeud(l.de), let y = p.noeud(l.a) else { continue }
      let c = Geo.distance(x.position, y.position) + (x.niveau != y.niveau ? 10 : 0)
      voisins[l.de, default: []].append((l.a, c))
      voisins[l.a, default: []].append((l.de, c))
    }
    var dist: [String: Double] = [de: 0], prec: [String: String] = [:], faits = Set<String>()
    while let (u, du) = dist.filter({ !faits.contains($0.key) }).min(by: { $0.value < $1.value }) {
      if u == a { break }
      faits.insert(u)
      for (v, c) in voisins[u] ?? [] where du + c < dist[v] ?? .infinity {
        dist[v] = du + c
        prec[v] = u
      }
    }
    guard dist[a] != nil else { return nil }
    var r = [a]
    while let q = prec[r[0]] { r.insert(q, at: 0) }
    return r
  }

  static func altitude(_ niveau: String) -> Double {
    plan.niveaux.first { $0.id == niveau }?.altitude ?? 0
  }

  /// Route marchée le long d'une suite de nœuds. Un escalier devient une hélice d'un tour et
  /// demi (colimaçon) qui monte du dénivelé de la liaison.
  static func route(_ ids: [String], depart: Vecteur2? = nil) -> [PointRoute] {
    let n = ids.compactMap { plan.noeud($0) }
    var z = altitude(n[0].niveau)
    var r: [PointRoute] = [PointRoute((depart ?? n[0].position).x, (depart ?? n[0].position).y, n[0].niveau, z: z)]
    for i in 1..<n.count {
      let a = n[i - 1], b = n[i]
      if a.niveau == b.niveau {
        r.append(PointRoute(b.position.x, b.position.y, b.niveau, z: z))
        continue
      }
      let l = plan.liaisons.first { ($0.de == a.id && $0.a == b.id) || ($0.de == b.id && $0.a == a.id) }!
      let dz = l.de == a.id ? plan.denivele(l) : -plan.denivele(l)
      if l.mode == "ascenseur" {
        // Attente immobile dans la cabine, montée (≈ 1 m/s) en se tournant vers la porte,
        // puis arrêt avant l'ouverture. La suite de la route sort de la cabine.
        let suivant = i + 1 < n.count ? n[i + 1].position : b.position
        let capSortie = atan2(suivant.y - b.position.y, suivant.x - b.position.x)
        r.append(PointRoute(a.position.x, a.position.y, a.niveau, z: z, attente: 3, ascenseur: true))
        r.append(PointRoute(b.position.x, b.position.y, b.niveau, z: z + dz, attente: max(4, abs(dz)), ascenseur: true, cap: capSortie))
        z += dz
        r.append(PointRoute(b.position.x, b.position.y, b.niveau, z: z, attente: 3, ascenseur: true, cap: capSortie))
        continue
      }
      let c = (a.position + b.position) / 2
      let rayon = max(0.5, Geo.distance(a.position, b.position) / 2)
      let depart = Geo.distance(a.position, b.position) > 0.2 ? atan2(a.position.y - c.y, a.position.x - c.x) : 0
      r += Simulateur.colimacon(centre: c, rayon: rayon, angleDepart: depart, tours: 1.5, z0: z, denivele: dz,
                                niveauBas: a.niveau, niveauHaut: b.niveau).dropFirst()
      z += dz
      r.append(PointRoute(b.position.x, b.position.y, b.niveau, z: z))
    }
    return r
  }

  /// Route de démonstration : garage (QR de l'entrée, caméra à 1,2 m devant) → escalier B →
  /// R+1 → salle nord-ouest du R+1 (la « cabine 7213 »).
  static func routeGarageCabine() -> [PointRoute] {
    let ids = cheminNoeuds(plan, de: noeudDuRole("Garage") ?? "rdc-entree", a: noeudDuRole("Cabine 7213") ?? "r1-salle-1")!
    return route(ids, depart: cameraDevantQr())
  }

  /// Position de la caméra devant le QR de l'entrée (praticable).
  static func cameraDevantQr() -> Vecteur2 {
    let r = qrEntree
    let o = r.orientation ?? 0
    for d in [1.2, 0.9, 0.6] {
      let p = r.position + d * Vecteur2(cos(o), sin(o))
      if carte.estPraticable(niveau: plan.indiceNiveau(r.niveau)!, p) { return p }
    }
    return r.position
  }

  static func resume(_ nom: String, _ r: ResultatRejeu, _ sim: Simulation?) -> String {
    let e = r.erreurs()
    let ec = r.erreurs { $0.estimation.etat == .converge }
    let d = r.durees.map { $0 * 1000 }
    var s = "[\(nom)] SIMULÉ"
    if let sim { s += String(format: " — %.1f m parcourus, dérive de l'odométrie seule à l'arrivée : %.2f m (%.1f %%)", sim.distance, sim.deriveFinale, 100 * sim.deriveFinale / sim.distance) }
    s += String(format: "\n  erreur médiane %.2f m, 95e centile %.2f m, max %.2f m (%d échantillons)",
                ResultatRejeu.centile(e, 0.5), ResultatRejeu.centile(e, 0.95), e.max() ?? .nan, e.count)
    s += String(format: "\n  en état « converge » : médiane %.2f m, 95e centile %.2f m (%d échantillons, %.0f %% du temps)",
                ResultatRejeu.centile(ec, 0.5), ResultatRejeu.centile(ec, 0.95), ec.count, 100 * Double(ec.count) / Double(max(1, e.count)))
    s += String(format: "\n  mise à jour : médiane %.3f ms, 95e centile %.3f ms, max %.3f ms (%d mises à jour)",
                ResultatRejeu.centile(d, 0.5), ResultatRejeu.centile(d, 0.95), d.max() ?? .nan, d.count)
    s += "\n  positions hors praticable : \(r.horsPraticable) ; segments \(r.compteurs.segments), rejetés \(r.compteurs.segmentsRejetes), extinctions \(r.compteurs.extinctions), étages acceptés \(r.compteurs.etagesAcceptes), refusés \(r.compteurs.etagesRefuses), pas propagés \(r.compteurs.pas)"
    return s
  }
}

extension Aleatoire: RandomNumberGenerator {
  public mutating func next() -> UInt64 { suivant() }
}
