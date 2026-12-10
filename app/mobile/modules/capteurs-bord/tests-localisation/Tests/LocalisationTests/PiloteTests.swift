import Foundation
import XCTest
import Localisation

/// QR sans orientation relevée, et équivalence « direct » (pilote de l'écran AR) ↔ rejeu.
/// Sessions SIMULÉES (voir Simulateur.swift).
final class PiloteTests: XCTestCase {
  /// Les plans de la fac n'ont pas encore l'orientation des affiches : le QR ne donne que la
  /// position, le cap se déduit de la marche (comme après un point touché). L'API le permet
  /// déjà (`observerRepere` sans orientation dans le plan = cap uniforme sur 360°) ; on vérifie :
  /// initialisation par le QR, pas de flèches avant 7 m de marche, arrivée juste au R+1.
  func testQrSansOrientation() throws {
    let planBrut = Commun.planBrut
    guard let qr = planBrut.repere("QR-RDC-ENTREE") else { throw XCTSkip("pas de QR d'entrée dans le plan") }
    guard qr.orientation == nil else { throw XCTSkip("le plan donne déjà l'orientation du QR d'entrée") }
    let carte = CartePraticable(plan: planBrut)
    var convergents = 0
    var flechesFausses = 0
    var lignes: [String] = []
    let tirages = 6
    for g in 1...tirages {
      var o = OptionsSimulation()
      o.graine = UInt64(400 + g)
      o.theta0 = Double(g) * 0.9
      // La caméra mesure la normale du panneau (simulée avec l'orientation de test) ; le
      // localisateur, lui, lit le plan brut, sans orientation.
      let sim = Simulateur.simuler(plan: Commun.plan, route: Commun.routeGarageCabine(), qr: Commun.qrEntree, options: o,
                                   note: "SIMULÉ : QR d'entrée sans orientation dans le plan")
      var rg = ReglagesLocalisateur()
      if let v = ProcessInfo.processInfo.environment["SIGMA_SANS_ORIENTATION"], let d = Double(v) { rg.sigmaRepereSansOrientation = d }
      let rej = Rejoueur(plan: planBrut, carte: carte, reglages: rg, graine: UInt64(g))
      var initialiseParQr = false
      let r = rej.rejouer(sim.session) { ev, loc in
        if case .repere = ev, loc.initialise { initialiseParQr = true }
      }
      XCTAssertTrue(initialiseParQr, "graine \(g) : le QR sans orientation n'a pas initialisé le localisateur")
      XCTAssertEqual(r.horsPraticable, 0)
      let fausses = r.echantillons.filter { $0.estimation.etat == .converge && $0.erreur > 2.5 }.count
      flechesFausses += fausses
      // LIMITE CONNUE (simulation) : juste après les 8 m de marche, le colimaçon de la fac peut
      // faire converger un moment sur une hypothèse décalée d'environ 3 m, puis le filtre se
      // corrige. On borne cette durée ; le remède est de relever l'orientation des affiches.
      XCTAssertLessThanOrEqual(fausses, 15, "graine \(g) : \(fausses) échantillons « converge » faux")
      // Pas de flèches avant d'avoir marché (cap inconnu).
      let premier = r.echantillons.firstIndex { $0.estimation.etat == .converge }
      if let i = premier {
        let marche = Double(i) * 0.25 * o.vitesse
        XCTAssertGreaterThanOrEqual(marche, 7.0, "graine \(g) : convergé après \(marche) m seulement")
      }
      let fin = r.echantillons.last!
      if fin.estimation.etat == .converge { convergents += 1 }
      XCTAssertTrue(fin.estimation.etat != .converge || fin.erreur < 1.5, "graine \(g) : convergé mais faux (\(fin.erreur) m)")
      lignes.append(String(format: "graine %d : état final %@, niveau %@, erreur finale %.2f m, première convergence %@, « converge » faux : %d",
                           g, fin.estimation.etat.rawValue, fin.estimation.niveau, fin.erreur,
                           premier.map { String(format: "après %.1f m", Double($0) * 0.25 * o.vitesse) } ?? "—", fausses))
    }
    print("[QR sans orientation] SIMULÉ — \(convergents)/\(tirages) convergés à l'arrivée ; échantillons « converge » à plus de 2,5 m : \(flechesFausses)\n  "
          + lignes.joined(separator: "\n  "))
    XCTAssertEqual(convergents, tirages, "tous les tirages doivent converger à l'arrivée")
  }

  /// L'écran AR passe ses mesures au pilote, qui les enregistre ; le rejeu du fichier écrit
  /// redonne la même estimation (aux arrondis du fichier près).
  func testEnregistrementPuisRejeuIdentique() throws {
    let sim = Simulateur.simuler(plan: Commun.plan, route: Commun.routeGarageCabine(), qr: Commun.qrEntree,
                                 note: "SIMULÉ : équivalence direct / rejeu")
    let direct = PiloteLocalisation(plan: Commun.plan, carte: Commun.carte, graine: 5)
    direct.enregistreur = EnregistreurSession(plan: Commun.plan.id, note: "test")
    for ev in sim.session.evenements { direct.traiter(ev) }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("cf-session-test-\(UUID().uuidString).json")
    defer { try? FileManager.default.removeItem(at: url) }
    try direct.enregistreur!.ecrire(vers: url)
    let relue = try SessionEnregistree.charger(url: url)
    XCTAssertEqual(relue.format, "cf-session/1")
    XCTAssertFalse(relue.evenements.contains { if case .verite = $0 { return true } else { return false } },
                   "les vérités ne sont pas enregistrées")
    let rej = Rejoueur(plan: Commun.plan, carte: Commun.carte, graine: 5)
    _ = rej.rejouer(relue)
    let a = direct.localisateur.estimation, b = rej.localisateur.estimation
    XCTAssertEqual(a.etat, b.etat)
    XCTAssertEqual(a.niveau, b.niveau)
    // Le fichier arrondit au 1/10 000 : le tirage aléatoire du filtre peut diverger un peu.
    XCTAssertLessThan(Geo.distance(a.position, b.position), 0.3)
  }
}
