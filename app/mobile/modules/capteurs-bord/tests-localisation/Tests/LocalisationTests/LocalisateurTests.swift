import Foundation
import XCTest
import Localisation

/// Étapes 2 à 6 sur le plan de la fac, avec des sessions SIMULÉES (voir Simulateur.swift).
final class LocalisateurTests: XCTestCase {
  let plan = Commun.plan

  func simulerGarageCabine(graine: UInt64 = 7, pertes: [ClosedRange<Double>] = []) -> Simulation {
    var o = OptionsSimulation()
    o.graine = graine
    o.pertesSuivi = pertes
    return Simulateur.simuler(plan: plan, route: Commun.routeGarageCabine(), qr: Commun.qrEntree, options: o,
                              note: "SIMULÉ : garage (QR entrée) → escalier B → R+1 → salle nord-ouest")
  }

  func rejouer(_ s: SessionEnregistree, graine: UInt64 = 1) -> ResultatRejeu {
    Rejoueur(plan: plan, carte: Commun.carte, graine: graine).rejouer(s)
  }

  // a. et b. Garage → escalier → R+1 → cabine, départ au QR.
  func testA_GarageCabineDepuisQr() {
    let sim = simulerGarageCabine()
    let r = rejouer(sim.session)
    print(Commun.resume("a. garage → cabine, départ QR", r, sim))
    let e = r.erreurs()
    XCTAssertFalse(e.isEmpty)
    XCTAssertLessThan(ResultatRejeu.centile(e, 0.5), 1.5, "erreur médiane")
    // Changement d'étage accepté vers le R+1, et arrivée au bon niveau.
    XCTAssertTrue(r.etages.contains { $0.resultat == .accepte(niveau: "R1") }, "étages : \(r.etages)")
    let fin = r.echantillons.last!
    XCTAssertEqual(fin.estimation.niveau, "R1")
    XCTAssertLessThan(fin.erreur, 1.5, "erreur à l'arrivée")
    XCTAssertEqual(fin.estimation.etat, .converge)
    // b. Jamais une position dans un mur.
    XCTAssertEqual(r.horsPraticable, 0)
  }

  /// a'. Même parcours, plusieurs tirages de bruit et de filtre (robustesse).
  func testA_PlusieursTirages() {
    var medianes: [Double] = [], centiles: [Double] = [], finales: [Double] = []
    var hors = 0, niveauxFaux = 0
    for g in 1...8 {
      let sim = simulerGarageCabine(graine: UInt64(100 + g))
      let r = rejouer(sim.session, graine: UInt64(g))
      let e = r.erreurs()
      medianes.append(ResultatRejeu.centile(e, 0.5))
      centiles.append(ResultatRejeu.centile(e, 0.95))
      finales.append(r.echantillons.last!.erreur)
      hors += r.horsPraticable
      if r.echantillons.last!.estimation.niveau != "R1" { niveauxFaux += 1 }
    }
    print(String(format: "[a'. 8 tirages] SIMULÉ — médianes %@ ; 95e centiles %@ ; erreurs à l'arrivée %@ ; hors praticable %d ; mauvais niveau à l'arrivée %d",
                 medianes.map { String(format: "%.2f", $0) }.joined(separator: " "),
                 centiles.map { String(format: "%.2f", $0) }.joined(separator: " "),
                 finales.map { String(format: "%.2f", $0) }.joined(separator: " "), hors, niveauxFaux))
    XCTAssertEqual(hors, 0)
    XCTAssertEqual(niveauxFaux, 0)
    XCTAssertLessThan(ResultatRejeu.centile(medianes, 0.5), 1.5)
  }

  // a''. Même destination par l'ascenseur : ARKit gelé dans la cabine (ADVIO), étage par le
  // baromètre, réancrage devant la porte d'arrivée.
  func testA_ParAscenseur() {
    let ids = Commun.cheminNoeuds(plan, de: Commun.noeudDuRole("Garage") ?? "rdc-entree",
                                  a: Commun.noeudDuRole("Cabine 7213") ?? "r1-salle-1", eviter: ["escalier"])!
    XCTAssertTrue(ids.contains { plan.noeud($0)?.type == "ascenseur" }, "le chemin ne prend pas l'ascenseur : \(ids)")
    let sim = Simulateur.simuler(plan: plan, route: Commun.route(ids, depart: Commun.cameraDevantQr()), qr: Commun.qrEntree,
                                 note: "SIMULÉ : garage → ascenseur → R+1 → salle nord-ouest")
    let rej = Rejoueur(plan: plan, carte: Commun.carte)
    var gele = false
    let r = rej.rejouer(sim.session) { _, loc in if loc.arkitGele { gele = true } }
    print(Commun.resume("a''. garage → cabine par l'ascenseur", r, sim) + "\n  étages : \(r.etages.map { "\(String(format: "%.1f", $0.deltaY)) m → \($0.resultat)" })")
    XCTAssertTrue(gele, "ARKit jamais gelé dans la cabine")
    XCTAssertTrue(r.etages.contains { $0.resultat == .accepte(niveau: "R1") })
    XCTAssertEqual(r.horsPraticable, 0)
    let fin = r.echantillons.last!
    XCTAssertEqual(fin.estimation.niveau, "R1")
    XCTAssertLessThan(fin.erreur, 1.5)
  }

  /// Odométrie plus mauvaise : ARKit court de 2,5 %, cap qui dérive de 0,08°/m.
  func testA_OdometrieDegradee() {
    var o = OptionsSimulation()
    o.echelleARKit = 0.975
    o.deriveCapParMetre = Geo.radians(0.08)
    o.deriveCapAleatoire = Geo.radians(0.3)
    var medianes: [Double] = [], centiles: [Double] = [], derives: [Double] = []
    var hors = 0
    for g in 1...5 {
      o.graine = UInt64(300 + g)
      let sim = Simulateur.simuler(plan: plan, route: Commun.routeGarageCabine(), qr: Commun.qrEntree, options: o, note: "SIMULÉ : odométrie dégradée")
      let r = rejouer(sim.session, graine: UInt64(g))
      medianes.append(ResultatRejeu.centile(r.erreurs(), 0.5))
      centiles.append(ResultatRejeu.centile(r.erreurs(), 0.95))
      derives.append(100 * sim.deriveFinale / sim.distance)
      hors += r.horsPraticable
    }
    print(String(format: "[a'''. odométrie dégradée, 5 tirages] SIMULÉ — dérive seule %@ %% ; médianes %@ ; 95e centiles %@ ; hors praticable %d",
                 derives.map { String(format: "%.1f", $0) }.joined(separator: " "),
                 medianes.map { String(format: "%.2f", $0) }.joined(separator: " "),
                 centiles.map { String(format: "%.2f", $0) }.joined(separator: " "), hors))
    XCTAssertEqual(hors, 0)
    XCTAssertLessThan(ResultatRejeu.centile(medianes, 0.5), 1.5)
  }

  // c. Départ sans QR : point touché, cap inconnu.
  func testC_DepartSansQr() {
    // Départ en haut de l'escalier B (R+1), sans QR : la personne touche sa position.
    let arrivee = plan.liaisonsVerticales.first { $0.mode == "escalier" && (plan.noeud($0.a)?.niveau == "R1" || plan.noeud($0.de)?.niveau == "R1") && (plan.noeud($0.a)?.niveau == "RDC" || plan.noeud($0.de)?.niveau == "RDC") }!
    let haut = plan.noeud(arrivee.a)!.niveau == "R1" ? arrivee.a : arrivee.de
    let ids = Commun.cheminNoeuds(plan, de: haut, a: Commun.noeudDuRole("Cabine 7213") ?? "r1-salle-1")!
    let route = Commun.route(ids)
    let depart = route[0].p
    var convergeAuMoinsUneFois = 0
    var flechesFausses = 0
    var lignes: [String] = []
    let tirages = 12
    for g in 1...tirages {
      var o = OptionsSimulation()
      o.graine = UInt64(200 + g)
      o.theta0 = Double(g) * 1.3
      let sim = Simulateur.simuler(plan: plan, route: route, toucher: (depart + Vecteur2(0.4, -0.3), "R1", 1.5), options: o,
                                   note: "SIMULÉ : départ par point touché en haut de l'escalier B, cap inconnu")
      let r = rejouer(sim.session, graine: UInt64(g))
      XCTAssertEqual(r.horsPraticable, 0)
      // Sécurité : quand on affiche des flèches (converge), la position est juste.
      let fausses = r.echantillons.filter { $0.estimation.etat == .converge && $0.erreur > 2.5 }
      flechesFausses += fausses.count
      // Distance marchée avant la première convergence durable (5 échantillons de suite).
      var premiere: Double?
      var suite = 0
      for (i, ech) in r.echantillons.enumerated() {
        suite = ech.estimation.etat == .converge ? suite + 1 : 0
        if suite >= 5 {
          premiere = Double(i - 4) * 0.25 * o.vitesse
          break
        }
      }
      if premiere != nil { convergeAuMoinsUneFois += 1 }
      let fin = r.echantillons.last!
      lignes.append(String(format: "graine %d : état final %@, erreur finale %.2f m, convergence après %@ m de marche",
                           g, fin.estimation.etat.rawValue, fin.erreur, premiere.map { String(format: "%.1f", $0) } ?? "—"))
      // Soit convergé et juste, soit ambigu (sans flèches).
      XCTAssertTrue((fin.estimation.etat == .converge && fin.erreur < 1.5) || fin.estimation.etat != .converge,
                    "graine \(g) : convergé mais faux (\(fin.erreur) m)")
    }
    print("[c. départ sans QR] SIMULÉ — \(convergeAuMoinsUneFois)/\(tirages) convergent ; échantillons « converge » à plus de 2,5 m : \(flechesFausses)\n  " + lignes.joined(separator: "\n  "))
    XCTAssertEqual(flechesFausses, 0, "flèches affichées sur une position fausse")
  }

  // d. Faux saut d'étage loin de tout escalier : refusé.
  func testD_FauxSautEtageRefuse() {
    let sim = Simulateur.simuler(plan: plan, route: routeVersRestaurant(), qr: Commun.qrEntree, note: "SIMULÉ : garage → restaurant, faux saut d'étage")
    let rej = Rejoueur(plan: plan, carte: Commun.carte)
    _ = rej.rejouer(sim.session)
    let loc = rej.localisateur
    XCTAssertEqual(loc.estimation.niveau, "RDC")
    XCTAssertFalse(loc.carte.dansZoneVerticale(niveau: loc.estimation.indiceNiveau, loc.estimation.position))
    // Le détecteur proposerait un étage (+3,6 m, baromètre d'accord) : refusé, loin de l'escalier.
    let res = loc.observerEtage(deltaY: 3.6, signeBarometre: 1, temps: 100)
    guard case .refuse(let raison) = res else { return XCTFail("saut accepté : \(res)") }
    print("[d. faux saut d'étage] refusé : \(raison) ; position (\(String(format: "%.2f, %.2f", loc.estimation.position.x, loc.estimation.position.y))) au \(loc.estimation.niveau)")
    XCTAssertEqual(loc.estimation.niveau, "RDC")
    XCTAssertTrue(loc.nuage().allSatisfy { $0.niveau == plan.indiceNiveau("RDC") })
    // Un baromètre contraire est aussi refusé, même dans un escalier.
    if case .accepte = loc.observerEtage(deltaY: 3.6, signeBarometre: -1, temps: 101) { XCTFail("baromètre contraire accepté") }
  }

  // d'. Faux saut produit par la chaîne complète (ARKit y et baromètre sautent ensemble dans le hall).
  func testD_FauxSautParLeDetecteur() {
    // Au restaurant, ARKit et le baromètre « montent » d'un étage d'un coup (valeur d'un vrai
    // escalier du plan) : le détecteur le propose, le localisateur doit le refuser.
    var route = routeVersRestaurant()
    let dz = abs(plan.denivele(plan.liaisonsVerticales.first { $0.mode == "escalier" }!))
    let fin = route[route.count - 1]
    let avant = route[route.count - 2]
    let u = (fin.p - avant.p) / max(0.01, Geo.distance(fin.p, avant.p))
    route[route.count - 1] = PointRoute(fin.p.x - 1.5 * u.x, fin.p.y - 1.5 * u.y, "RDC")
    route.append(PointRoute(fin.p.x - 1.0 * u.x, fin.p.y - 1.0 * u.y, "RDC", z: dz))
    route.append(PointRoute(fin.p.x, fin.p.y, "RDC", z: dz))
    let sim = Simulateur.simuler(plan: plan, route: route, qr: Commun.qrEntree, note: "SIMULÉ : saut de hauteur au restaurant")
    let r = rejouer(sim.session)
    print("[d'. faux saut par le détecteur] événements d'étage : \(r.etages.map { "\(String(format: "%.1f", $0.deltaY)) m → \($0.resultat)" })")
    XCTAssertFalse(r.etages.isEmpty, "le détecteur aurait dû proposer un changement")
    XCTAssertFalse(r.etages.contains { if case .accepte = $0.resultat { return true } else { return false } })
    XCTAssertEqual(r.echantillons.last!.estimation.niveau, "RDC")
    XCTAssertEqual(r.horsPraticable, 0)
  }

  /// Garage → restaurant (amphithéâtre du RDC), loin des escaliers à l'arrivée.
  func routeVersRestaurant() -> [PointRoute] {
    let ids = Commun.cheminNoeuds(plan, de: Commun.noeudDuRole("Garage") ?? "rdc-entree", a: Commun.noeudDuRole("Restaurant") ?? "rdc-amphi")!
    return Commun.route(ids, depart: Commun.cameraDevantQr())
  }

  // e. Rejeu d'un enregistrement JSON fourni dans les fixtures.
  func testE_RejeuFixture() throws {
    // Une fixture par version du plan (les coordonnées diffèrent entre cf-plan/1 et cf-plan/2).
    let version = plan.format == "cf-plan/2" ? "v2" : "v1"
    let url = Commun.dossierFixtures.appendingPathComponent("session-garage-cabine-\(version).json")
    if ProcessInfo.processInfo.environment["GENERER_FIXTURES"] == "1" {
      try FileManager.default.createDirectory(at: Commun.dossierFixtures, withIntermediateDirectories: true)
      try simulerGarageCabine(graine: 42).session.json().write(to: url)
    }
    let session = try SessionEnregistree.charger(url: url)
    XCTAssertEqual(session.format, "cf-session/1")
    // Aller-retour JSON sans perte.
    let relu = try JSONDecoder().decode(SessionEnregistree.self, from: session.json())
    XCTAssertEqual(relu, session)
    let r = rejouer(session)
    print(Commun.resume("e. rejeu de la fixture \(url.lastPathComponent)", r, nil))
    XCTAssertLessThan(ResultatRejeu.centile(r.erreurs(), 0.5), 1.5)
    XCTAssertEqual(r.horsPraticable, 0)
    XCTAssertEqual(r.echantillons.last!.estimation.niveau, "R1")
  }

  // Étape 5 : repli marche quand ARKit est perdu dans le couloir du R+1.
  func testRepliMarche() {
    // ARKit perdu sur 6 m, au R+1 (entre 65 et 80 % du parcours selon le plan).
    let total = simulerGarageCabine(graine: 9).distance
    let sim = simulerGarageCabine(graine: 9, pertes: [(0.65 * total)...(0.65 * total + 6)])
    let rej = Rejoueur(plan: plan, carte: Commun.carte)
    var vuEnMarche = false
    let r = rej.rejouer(sim.session) { _, loc in if loc.repliMarche { vuEnMarche = true } }
    print(Commun.resume("repli marche (ARKit perdu 6 m)", r, sim))
    XCTAssertTrue(vuEnMarche)
    XCTAssertGreaterThan(r.compteurs.pas, 0)
    XCTAssertEqual(r.horsPraticable, 0)
    XCTAssertLessThan(r.echantillons.last!.erreur, 2.0)
  }

  /// Observation d'un numéro de porte (plan avec `portes`, comme cf-plan/2).
  func testNumeroDePorte() throws {
    var dict = Commun.json
    let cabine = plan.noeud(Commun.noeudDuRole("Cabine 7213") ?? "r1-salle-1")!
    dict["portes"] = [["niveau": "R1", "x": cabine.position.x, "y": cabine.position.y, "largeur": 0.9, "numero": "7213"]]
    let p = try PlanLocalisation(dictionnaire: dict)
    XCTAssertNotNil(p.porte(numero: "7213"))
    let loc = Localisateur(plan: p)
    loc.observerPose(temps: 0, position: Vecteur3(0, 1.4, 0), lacet: 0)
    // Numéro lu à 1,5 m devant, à hauteur d'yeux : initialisation sur un cercle autour de la porte.
    XCTAssertTrue(loc.observerNumeroPorte("7213", point: Vecteur3(1.5, 1.5, 0), temps: 0.1))
    XCTAssertTrue(loc.initialise)
    for (q, n, _, _) in loc.nuage() {
      XCTAssertTrue(loc.carte.estPraticable(niveau: n, q))
      XCTAssertLessThan(Geo.distance(q, cabine.position), 3.0)
    }
    XCTAssertFalse(loc.observerNumeroPorte("9999", point: Vecteur3(1.5, 1.5, 0), temps: 0.2))
  }

  /// Temps de calcul d'une mise à jour (segment + sortie sûre), 1 000 particules.
  /// À lancer en release : `swift test -c release --filter testPerformance`.
  func testPerformance() {
    let sim = simulerGarageCabine(graine: 3)
    var durees: [Double] = []
    for g in 1...3 { durees += rejouer(sim.session, graine: UInt64(g)).durees.map { $0 * 1000 } }
    #if DEBUG
    let mode = "debug"
    #else
    let mode = "release"
    #endif
    print(String(format: "[performance %@] 1 000 particules, %d mises à jour : médiane %.3f ms, 95e centile %.3f ms, max %.3f ms",
                 mode, durees.count, ResultatRejeu.centile(durees, 0.5), ResultatRejeu.centile(durees, 0.95), durees.max() ?? .nan))
    #if !DEBUG
    XCTAssertLessThan(ResultatRejeu.centile(durees, 0.95), 5.0)
    #endif
  }
}
