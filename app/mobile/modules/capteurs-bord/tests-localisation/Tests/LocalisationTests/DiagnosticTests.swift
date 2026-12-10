import Foundation
import XCTest
import Localisation

/// Traces de mise au point (lancer avec DIAGNOSTIC=1).
final class DiagnosticTests: XCTestCase {
  func testTraceSansQr() throws {
    guard ProcessInfo.processInfo.environment["DIAGNOSTIC"] == "1" else { throw XCTSkip("DIAGNOSTIC=1") }
    let plan = Commun.plan
    let arrivee = plan.liaisonsVerticales.first { $0.mode == "escalier" && (plan.noeud($0.a)?.niveau == "R1" || plan.noeud($0.de)?.niveau == "R1") && (plan.noeud($0.a)?.niveau == "RDC" || plan.noeud($0.de)?.niveau == "RDC") }!
    let haut = plan.noeud(arrivee.a)!.niveau == "R1" ? arrivee.a : arrivee.de
    let ids = Commun.cheminNoeuds(plan, de: haut, a: Commun.noeudDuRole("Cabine 7213") ?? "r1-salle-1")!
    let route = Commun.route(ids)
    let g = ProcessInfo.processInfo.environment["GRAINE"].flatMap { Int($0) } ?? 3
    var o = OptionsSimulation()
    o.graine = UInt64(200 + g)
    o.theta0 = Double(g) * 1.3
    let sim = Simulateur.simuler(plan: plan, route: route, toucher: (route[0].p + Vecteur2(0.4, -0.3), "R1", 1.5), options: o, note: "diag")
    let rej = Rejoueur(plan: plan, carte: Commun.carte, graine: UInt64(g))
    var k = 0
    _ = rej.rejouer(sim.session) { ev, loc in
      if case .verite(let t, let x, let y, _) = ev, loc.initialise {
        k += 1
        let e = loc.estimation
        if k % 3 == 0 {
          // Poids des particules à moins de 1 m de la vérité
          let vrai = loc.nuage().filter { Geo.distance($0.position, Vecteur2(x, y)) < 1.0 }.reduce(0) { $0 + $1.poids }
          print(String(format: "t=%5.1f vrai (%5.2f,%5.2f) | est (%5.2f,%5.2f) %@ part=%.2f rapport=%.1f survie=%.2f err=%.2f poidsVrai=%.3f",
                       t, x, y, e.position.x, e.position.y, e.etat.rawValue, e.poidsGroupe, min(99, e.rapportSecond), loc.survie, Geo.distance(e.position, Vecteur2(x, y)), vrai))
        }
      }
    }
  }

  func testTrace() throws {
    guard ProcessInfo.processInfo.environment["DIAGNOSTIC"] == "1" else { throw XCTSkip("DIAGNOSTIC=1") }
    let plan = Commun.plan
    var o = OptionsSimulation()
    o.graine = UInt64(ProcessInfo.processInfo.environment["GRAINE_SIM"].flatMap { UInt64($0) } ?? 101)
    if let p = ProcessInfo.processInfo.environment["PERTE"].flatMap(Double.init) { o.pertesSuivi = [p...(p + 6)] }
    let sim = Simulateur.simuler(plan: plan, route: Commun.routeGarageCabine(), qr: Commun.qrEntree, options: o, note: "diag")
    let rej = Rejoueur(plan: plan, carte: Commun.carte, graine: UInt64(ProcessInfo.processInfo.environment["GRAINE_FILTRE"].flatMap { UInt64($0) } ?? 1))
    var k = 0
    let r = rej.rejouer(sim.session) { ev, loc in
      if case .verite(let t, let x, let y, let niv) = ev, loc.initialise {
        k += 1
        let e = loc.estimation
        if k % 4 == 0 || Geo.distance(e.position, Vecteur2(x, y)) > 1.0 {
          print(String(format: "t=%5.1f vrai (%5.2f,%5.2f) %@ | est (%5.2f,%5.2f) %@ %@ r=%.2f part=%.2f rapport=%.1f survie=%.2f err=%.2f %@",
                       t, x, y, niv, e.position.x, e.position.y, e.niveau, e.etat.rawValue, e.rayon, e.poidsGroupe, min(99, e.rapportSecond), loc.survie, Geo.distance(e.position, Vecteur2(x, y)), loc.repliMarche ? "MARCHE" : ""))
        }
      }
    }
    print(r.etages)
  }
}
