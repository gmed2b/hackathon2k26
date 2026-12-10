import Foundation
import Localisation

/// Simulateur de session (SIMULÉ, pour les tests) : une personne suit une route sur le plan,
/// et l'on produit ce qu'ARKit, le baromètre et le podomètre auraient mesuré, avec un bruit
/// d'odométrie visuelle et inertielle réaliste :
/// - échelle ARKit trop courte (`echelleARKit`, 1,5 % par défaut, sans LiDAR) ;
/// - cap du repère ARKit qui dérive (biais par mètre + marche aléatoire) ;
/// - bruit de position et de lacet ;
/// - baromètre bruité (0,03 hPa) ;
/// - QR vu à 1,2 m avec une erreur de pose de quelques centimètres et degrés.
/// Les chiffres obtenus sur ces sessions sont des résultats de **simulation**, pas des mesures.
struct PointRoute {
  var p: Vecteur2
  var niveau: String
  /// Altitude du sol sous la personne (m au-dessus du RDC).
  var z: Double
  /// Temps passé sur place pour atteindre ce point (s), s'il ne bouge pas (attente, ascenseur).
  var attente: Double = 0
  /// Dans une cabine d'ascenseur fermée : ARKit ne voit pas la montée et dérive (ADVIO).
  var ascenseur = false
  /// Cap imposé (la personne se tourne sur place).
  var cap: Double?
  init(_ x: Double, _ y: Double, _ niveau: String, z: Double = 0, attente: Double = 0, ascenseur: Bool = false, cap: Double? = nil) {
    p = Vecteur2(x, y)
    self.niveau = niveau
    self.z = z
    self.attente = attente
    self.ascenseur = ascenseur
    self.cap = cap
  }
}

struct OptionsSimulation {
  var graine: UInt64 = 7
  var vitesse = 1.2
  var frequence = 30.0
  /// Rapport longueur ARKit / longueur réelle.
  var echelleARKit = 0.985
  /// Dérive du cap du repère ARKit : biais (rad/m) et marche aléatoire (rad/√m).
  var deriveCapParMetre = Geo.radians(0.04)
  var deriveCapAleatoire = Geo.radians(0.15)
  var bruitPosition = 0.004
  var bruitLacet = Geo.radians(1.0)
  var hauteurYeux = 1.4
  /// Orientation et origine du repère ARKit sur le plan (inconnues du localisateur).
  var theta0 = 1.1
  var longueurPas = 0.65
  /// Portions de route (en mètres parcourus) où ARKit est `limite`.
  var pertesSuivi: [ClosedRange<Double>] = []
  /// Erreur de pose du QR : position (m, par axe) et normale (rad).
  var erreurQrPosition = 0.04
  var erreurQrNormale = Geo.radians(2)
}

struct Simulation {
  var session: SessionEnregistree
  /// Dérive de l'odométrie seule (m), à l'arrivée, si l'on connaissait le calage de départ.
  var deriveFinale: Double
  var distance: Double
}

enum Simulateur {
  /// Densifie la route : un point tous les `pas` mètres (horizontal), altitude interpolée.
  static func densifier(_ route: [PointRoute], pas: Double, dt: Double) -> [PointRoute] {
    var r: [PointRoute] = [route[0]]
    for i in 1..<route.count {
      let a = route[i - 1], b = route[i]
      let l = Geo.distance(a.p, b.p)
      let k = max(1, l > 1e-6 ? Int((l / pas).rounded(.up)) : Int((b.attente / dt).rounded()))
      for j in 1...k {
        let f = Double(j) / Double(k)
        r.append(PointRoute(a.p.x + f * (b.p.x - a.p.x), a.p.y + f * (b.p.y - a.p.y), f < 0.5 ? a.niveau : b.niveau,
                            z: a.z + f * (b.z - a.z), ascenseur: b.ascenseur, cap: b.cap))
      }
    }
    return r
  }

  /// Hélice d'un escalier en colimaçon : de `angleDepart`, `tours` tours, en montant de `denivele`.
  static func colimacon(centre: Vecteur2, rayon: Double, angleDepart: Double, tours: Double, z0: Double, denivele: Double,
                        niveauBas: String, niveauHaut: String, points: Int = 40) -> [PointRoute] {
    (0...points).map { i in
      let f = Double(i) / Double(points)
      let a = angleDepart + f * tours * 2 * .pi
      let p = centre + rayon * Vecteur2(cos(a), sin(a))
      return PointRoute(p.x, p.y, f < 0.5 ? niveauBas : niveauHaut, z: z0 + f * denivele)
    }
  }

  /// - Parameters:
  ///   - qr: repère vu au départ (id, position et orientation sur le plan). La caméra est
  ///     alors au premier point de la route, tournée vers le panneau.
  ///   - toucher: point touché au départ (sans QR), avec son rayon.
  static func simuler(plan: PlanLocalisation, route: [PointRoute], qr: PlanLocalisation.Repere? = nil,
                      toucher: (Vecteur2, String, Double)? = nil, options o: OptionsSimulation = OptionsSimulation(),
                      note: String) -> Simulation {
    var alea = Aleatoire(graine: o.graine)
    let dt = 1 / o.frequence
    let points = densifier(route, pas: o.vitesse * dt, dt: dt)
    var ev: [EvenementSession] = []
    var t = 0.0
    // Repère ARKit : position ARKit de départ arbitraire, rotation theta0 (plan = R(θ)·ar/échelle + t).
    var ar = Vecteur2(0.3, -0.2)
    var theta = o.theta0
    var deriveY = 0.0
    var yAscenseur: Double?
    var cap = 0.0
    if route.count > 1 { cap = atan2(route[1].p.y - route[0].p.y, route[1].p.x - route[0].p.x) }
    if let r = qr, let ori = r.orientation { cap = ori + .pi }
    var distance = 0.0
    var prochainPas = o.longueurPas
    var prochaineVerite = 0.0
    var prochainBaro = 0.0
    var derniereNormale = ar
    // Dérive « pure » : ARKit intégré avec le calage de départ exact.
    let theta0 = theta
    let s0 = 1 / o.echelleARKit
    let t0 = points[0].p - s0 * Geo.tourner(ar, theta0)

    func pose(_ pt: PointRoute, suivi: String) {
      // Dans la cabine fermée, ARKit ne voit pas la montée : sa hauteur reste figée.
      if pt.ascenseur { yAscenseur = yAscenseur ?? (pt.z + o.hauteurYeux + deriveY) } else if let ya = yAscenseur {
        deriveY = ya - (pt.z + o.hauteurYeux) // nouveau zéro de hauteur après la cabine
        yAscenseur = nil
      }
      let y = (yAscenseur ?? (pt.z + o.hauteurYeux + deriveY)) + alea.gauss(0, 0.005)
      let lacet = Geo.angle(cap - theta + alea.gauss(0, o.bruitLacet))
      let p = suivi == "normal" ? ar : derniereNormale
      ev.append(.pose(t: t, p: Vecteur3(p.x, y, p.y), lacet: lacet, suivi: suivi))
    }

    // Départ : quelques images immobiles, puis le QR ou le toucher.
    for _ in 0..<10 {
      pose(points[0], suivi: "normal")
      t += dt
    }
    if let r = qr {
      let camPlan = points[0].p
      let d = Geo.distance(r.position, camPlan)
      let versQr = (1 / s0) * Geo.tourner(r.position - camPlan, -theta)
      let e = o.erreurQrPosition * (1 + d)
      let centre = Vecteur3(ar.x + versQr.x + alea.gauss(0, e), 1.5 + alea.gauss(0, e), ar.y + versQr.y + alea.gauss(0, e))
      let an = (r.orientation ?? 0) - theta + alea.gauss(0, o.erreurQrNormale)
      ev.append(.repere(t: t, id: r.id, centre: centre, normale: r.orientation == nil ? nil : Vecteur3(cos(an), 0, sin(an))))
    }
    if let (p, niveau, rayon) = toucher {
      ev.append(.toucher(t: t, x: p.x, y: p.y, niveau: niveau, rayon: rayon))
    }
    ev.append(.barometre(t: t, hPa: 1013.25 - 0.12 * points[0].z))

    for k in 1..<points.count {
      let a = points[k - 1], b = points[k]
      let dp = b.p - a.p
      let l = Geo.longueur(dp)
      if let c = b.cap { cap = Geo.angle(cap + 0.15 * Geo.angle(c - cap)) } else if l > 1e-6 { cap = atan2(dp.y, dp.x) }
      distance += l
      theta += o.deriveCapParMetre * l + alea.gauss(0, o.deriveCapAleatoire * l.squareRoot())
      ar += o.echelleARKit * Geo.tourner(dp, -theta) + Vecteur2(alea.gauss(0, o.bruitPosition), alea.gauss(0, o.bruitPosition))
      // Cabine fermée en mouvement : ARKit glisse (ordre de grandeur : quelques dizaines de cm).
      if b.ascenseur, abs(b.z - a.z) > 1e-6 { ar += Vecteur2(alea.gauss(0.004, 0.003), alea.gauss(0, 0.003)) }
      deriveY += alea.gauss(0, 0.002)
      t += dt
      let perdu = o.pertesSuivi.contains { $0.contains(distance) }
      if !perdu { derniereNormale = ar }
      pose(b, suivi: perdu ? "limite" : "normal")
      if distance >= prochainPas {
        prochainPas += o.longueurPas
        let capAR = Geo.angle(cap - theta + alea.gauss(0, Geo.radians(3)))
        ev.append(.pas(t: t, longueur: o.longueurPas * (1 + alea.gauss(0, 0.05)), cap: capAR))
      }
      if t >= prochainBaro {
        prochainBaro += 0.1
        ev.append(.barometre(t: t, hPa: 1013.25 - 0.12 * b.z + alea.gauss(0, 0.03)))
      }
      if t >= prochaineVerite {
        prochaineVerite += 0.25
        ev.append(.verite(t: t, x: b.p.x, y: b.p.y, niveau: b.niveau))
      }
    }
    // Arrêt à l'arrivée : 2 s immobile.
    for _ in 0..<Int(2 * o.frequence) {
      t += dt
      pose(points[points.count - 1], suivi: "normal")
    }
    let fin = points[points.count - 1]
    ev.append(.verite(t: t, x: fin.p.x, y: fin.p.y, niveau: fin.niveau))
    let estime = t0 + s0 * Geo.tourner(ar, theta0)
    return Simulation(session: SessionEnregistree(plan: plan.id, note: note, evenements: ev),
                      deriveFinale: Geo.distance(estime, fin.p), distance: distance)
  }
}
