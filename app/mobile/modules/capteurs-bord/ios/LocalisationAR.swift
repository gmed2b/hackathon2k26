import ARKit
import Foundation
import simd

/// Ce que l'écran de guidage sait de la position, publié sur le fil principal.
struct EtatLocalisation {
  /// Le plan est chargé et le localisateur prêt.
  var pret = false
  /// Une première observation absolue (QR, point touché, numéro de porte) a eu lieu.
  var initialise = false
  /// Sortie sûre du localisateur (`Estimation.vide` tant qu'il n'est pas initialisé).
  var estimation: Estimation?
  /// Suivi ARKit de la dernière image, et sa raison s'il est limité.
  var suivi: Localisateur.Suivi = .indisponible
  var raisonSuivi: String?
  /// Dernier repère (QR) passé au localisateur, et l'instant (temps de la session, s).
  var dernierRepere: (id: String, temps: Double)?
  /// Dernier numéro de porte lu et passé au localisateur.
  var dernierePorte: (numero: String, temps: Double)?
  /// Temps de la session (s) au moment de la publication.
  var temps = 0.0
  /// Augmente à chaque redémarrage du repère ARKit : l'affichage doit sauter, pas glisser.
  var generation = 0
  /// Enregistrement de session en cours.
  var enregistre = false
}

/// Le localisateur natif (`Localisation/`) branché sur la session ARKit partagée, CoreMotion et
/// Vision : points 1 à 6 et 9 du plan de branchement (`Localisation/README.md`).
///
/// Toutes les mesures deviennent des `EvenementSession` passés au `PiloteLocalisation` sur une
/// seule file (`cf.localisation`) : ce qui est vécu en direct est exactement ce qu'on enregistre
/// et ce qu'on rejoue sur le Mac. Rien ne passe par le module web : il n'existe plus.
final class LocalisationAR {
  /// Nouvel état (fil principal), au plus ≈ 15 fois par seconde.
  var surEtat: ((EtatLocalisation) -> Void)?
  /// Un repère vient d'être utilisé (fil principal) : retour haptique.
  var surRepere: ((String) -> Void)?

  private let file = DispatchQueue(label: "cf.localisation", qos: .userInitiated)
  private var pilote: PiloteLocalisation?
  private(set) var plan: PlanLocalisation?
  private let lecture = LecturePortes()
  private let t0 = ProcessInfo.processInfo.systemUptime
  private var actif = false
  private var mouvementLanceParNous = false

  // File ARKit (cf.ar) : suivi et redémarrage
  private var debutRelocalisation: TimeInterval?
  private var ecartAvantRelance: Double?
  private var relanceEnCours = false
  private var derniersMurs: [UUID: TimeInterval] = [:]
  private var derniereLectureMurs: TimeInterval = 0
  private var enregistrementMurs = false

  // File de localisation
  private var etat = EtatLocalisation()
  private var dernierePublication = 0.0
  private var qrEnCours: (id: String, poses: [(t: Double, centre: Vecteur3, normale: Vecteur3?)])?
  private var dernierQrObserve: [String: Double] = [:]

  // MARK: Plan

  /// Charge le plan (cf-plan/1 ou cf-plan/2) hors du fil principal : la carte praticable prend
  /// un peu de temps. `fini` est appelé sur le fil principal.
  func charger(json: Data, fini: @escaping (PlanLocalisation?, String?) -> Void) {
    file.async {
      do {
        let p = try PlanLocalisation(json: json)
        let carte = CartePraticable(plan: p)
        let pilote = PiloteLocalisation(plan: p, carte: carte, graine: UInt64(Date().timeIntervalSince1970))
        // Murs vus par ARKit : enregistrés pour le rejeu, pas appliqués (peu testés).
        pilote.appliquerMurs = false
        if let ancien = self.pilote?.enregistreur { pilote.enregistreur = ancien }
        self.pilote = pilote
        self.plan = p
        self.lecture.definir(numeros: p.portes.compactMap(\.numero))
        self.etat = EtatLocalisation()
        self.etat.pret = true
        self.etat.estimation = pilote.localisateur.estimation
        self.etat.enregistre = pilote.enregistreur != nil
        self.publier(force: true)
        DispatchQueue.main.async { fini(p, nil) }
      } catch {
        DispatchQueue.main.async { fini(nil, "\(error)") }
      }
    }
  }

  /// La lecture des numéros de porte est-elle active (le plan en donne-t-il) ?
  var lecturePortesActive: Bool { lecture.actif }

  private func temps(_ t: TimeInterval) -> Double { t - t0 }

  // MARK: Démarrage

  func demarrer() {
    guard !actif else { return }
    actif = true
    let moteur = MoteurCapteurs.partage
    if !moteur.mouvement.enCours {
      moteur.mouvement.demarrer()
      mouvementLanceParNous = true
    }
    moteur.vision.surImage = { [weak self] frame in self?.image(frame) }
    moteur.vision.surQr = { [weak self] contenu, pose in self?.qr(contenu, pose) }
    moteur.mouvement.surPas = { [weak self] t, longueur, capCM in self?.pas(t, longueur, capCM) }
    moteur.mouvement.surPression = { [weak self] t, hPa in self?.pression(t, hPa) }
    lecture.surNumero = { [weak self] numero, point, t in self?.porte(numero, point, t) }
    moteur.guidage(true)
  }

  func arreter() {
    guard actif else { return }
    actif = false
    let moteur = MoteurCapteurs.partage
    moteur.vision.surImage = nil
    moteur.vision.surQr = nil
    moteur.mouvement.surPas = nil
    moteur.mouvement.surPression = nil
    lecture.surNumero = nil
    moteur.guidage(false)
    if mouvementLanceParNous {
      moteur.mouvement.arreter()
      mouvementLanceParNous = false
    }
  }

  // MARK: ARKit (file cf.ar)

  private func image(_ frame: ARFrame) {
    let t = temps(frame.timestamp)
    let c = frame.camera.transform
    let p = Vecteur3(Double(c.columns.3.x), Double(c.columns.3.y), Double(c.columns.3.z))
    let lacet = Geo.lacetCamera(colonne2: Vecteur3(Double(c.columns.2.x), Double(c.columns.2.y), Double(c.columns.2.z)))
    let suivi: Localisateur.Suivi
    var raison: String?
    var relocalise = false
    switch frame.camera.trackingState {
    case .normal: suivi = .normal
    case .notAvailable: suivi = .indisponible
    case .limited(let r):
      suivi = .limite
      switch r {
      case .excessiveMotion: raison = "mouvement"
      case .insufficientFeatures: raison = "details"
      case .initializing: raison = "initialisation"
      case .relocalizing:
        raison = "relocalisation"
        relocalise = true
      @unknown default: raison = nil
      }
    }

    // Veille §1.3 : relocalisation qui dure plus de 3 s → nouveau repère ARKit, puis réancrage.
    let vision = MoteurCapteurs.partage.vision
    if relocalise {
      if debutRelocalisation == nil { debutRelocalisation = frame.timestamp }
      if !relanceEnCours, let d = debutRelocalisation, frame.timestamp - d > 3 {
        relanceEnCours = true
        ecartAvantRelance = vision.ecartCapteurs
        vision.relancerSuivi()
      }
    } else {
      debutRelocalisation = nil
    }
    var reancrage: EvenementSession?
    if relanceEnCours, suivi == .normal, let l = lacet {
      // Cap de la caméra dans l'ancien repère = écart figé − cap CoreMotion actuel
      // (lacet ARKit = atan2(z, x) = écart − cap CoreMotion, voir VisionAR).
      if let e = ecartAvantRelance, let capCM = MoteurCapteurs.partage.mouvement.capArriere() {
        reancrage = .reancrage(t: t, capAncien: Geo.angle(e - capCM), p: p, lacet: l)
      }
      relanceEnCours = false
      ecartAvantRelance = nil
    }

    // Murs verticaux d'ARKit : enregistrés pour le rejeu (deux fois par seconde au plus).
    var murs: [EvenementSession] = []
    if enregistrementMurs, suivi == .normal, frame.timestamp - derniereLectureMurs > 0.5 {
      derniereLectureMurs = frame.timestamp
      for case let a as ARPlaneAnchor in frame.anchors where a.alignment == .vertical {
        if let vu = derniersMurs[a.identifier], frame.timestamp - vu < 2 { continue }
        let etendue = Double(max(a.planeExtent.width, a.planeExtent.height))
        guard etendue >= 0.8 else { continue }
        derniersMurs[a.identifier] = frame.timestamp
        let centre = a.transform * simd_float4(a.center, 1)
        let n = a.transform.columns.1
        murs.append(.mur(t: t, centre: Vecteur3(Double(centre.x), Double(centre.y), Double(centre.z)),
                         normale: Vecteur3(Double(n.x), Double(n.y), Double(n.z)), etendue: etendue))
      }
    }

    lecture.lire(frame, session: vision.session)

    file.async {
      guard let pilote = self.pilote else { return }
      if let r = reancrage {
        pilote.traiter(r)
        self.etat.generation += 1
      }
      pilote.traiter(.pose(t: t, p: p, lacet: lacet, suivi: suivi.rawValue))
      for m in murs { pilote.traiter(m) }
      self.etat.suivi = suivi
      self.etat.raisonSuivi = raison
      self.qrEnAttente(t: t, forcer: false)
      self.publier(t: t)
    }
  }

  /// QR lu par Vision (file cf.ar). Sans pose (QR mal vu, suivi limité), on ne fait rien.
  private func qr(_ contenu: String, _ pose: PoseQr?) {
    guard let pose else { return }
    let t = temps(pose.tempsImage ?? ProcessInfo.processInfo.systemUptime)
    file.async {
      guard let plan = self.plan, let r = plan.repere(contenu) else { return }
      // Le même panneau n'est réutilisé qu'après 2 s (on peut rester devant).
      if let d = self.dernierQrObserve[r.id], t - d < 2 { return }
      let taille = Float(r.taille ?? 0.125)
      let c = pose.centre(taille: taille)
      let centre = Vecteur3(Double(c.x), Double(c.y), Double(c.z))
      let n = pose.normale
      let normale: Vecteur3? = pose.surUnMur ? Vecteur3(Double(n.x), Double(n.y), Double(n.z)) : nil
      if self.qrEnCours?.id != r.id { self.qrEnCours = (r.id, []) }
      self.qrEnCours?.poses.removeAll { t - $0.t > 1.0 }
      self.qrEnCours?.poses.append((t, centre, normale))
      self.qrEnAttente(t: t, forcer: false)
    }
  }

  /// Veille §2a : on moyenne plusieurs poses du même QR (médiane du centre, normale moyenne
  /// sans les écarts de plus de 10°) avant de le passer au localisateur.
  private func qrEnAttente(t: Double, forcer: Bool) {
    guard let q = qrEnCours, let pilote = pilote, !q.poses.isEmpty else { return }
    let premier = q.poses[0].t
    guard q.poses.count >= 3 || t - premier > 0.8 || forcer else { return }
    qrEnCours = nil
    func mediane(_ v: [Double]) -> Double { let s = v.sorted(); return s[s.count / 2] }
    let centre = Vecteur3(mediane(q.poses.map(\.centre.x)), mediane(q.poses.map(\.centre.y)), mediane(q.poses.map(\.centre.z)))
    var normale: Vecteur3?
    let normales = q.poses.compactMap(\.normale)
    if !normales.isEmpty {
      let somme = normales.reduce(Vecteur3.zero, +)
      let moyenne = somme / max(1e-9, (somme * somme).sum().squareRoot())
      let gardees = normales.filter { ($0 * moyenne).sum() > cos(Geo.radians(10)) }
      if !gardees.isEmpty {
        let s = gardees.reduce(Vecteur3.zero, +)
        normale = s / max(1e-9, (s * s).sum().squareRoot())
      }
    }
    let tObs = q.poses.last!.t
    pilote.traiter(.repere(t: tObs, id: q.id, centre: centre, normale: normale))
    dernierQrObserve[q.id] = tObs
    etat.dernierRepere = (q.id, tObs)
    publier(t: tObs, force: true)
    let id = q.id
    DispatchQueue.main.async { self.surRepere?(id) }
  }

  // MARK: CoreMotion (file des capteurs)

  private func pas(_ ts: Double, _ longueur: Double, _ capCM: Double) {
    // Cap du pas dans le repère ARKit (gelé si le suivi est perdu) : lacet = écart − cap CoreMotion.
    guard let e = MoteurCapteurs.partage.vision.ecartCapteurs else { return }
    let t = temps(ts)
    let cap = Geo.angle(e - capCM)
    file.async {
      guard let pilote = self.pilote else { return }
      pilote.traiter(.pas(t: t, longueur: longueur, cap: cap))
      self.publier(t: t)
    }
  }

  private func pression(_ ts: Double, _ hPa: Double) {
    let t = temps(ts)
    file.async {
      self.pilote?.traiter(.barometre(t: t, hPa: hPa))
    }
  }

  // MARK: Vision (file de lecture)

  private func porte(_ numero: String, _ point: simd_float3, _ ts: TimeInterval) {
    let t = temps(ts)
    file.async {
      guard let pilote = self.pilote else { return }
      pilote.traiter(.porte(t: t, numero: numero, point: Vecteur3(Double(point.x), Double(point.y), Double(point.z))))
      self.etat.dernierePorte = (numero, t)
      self.publier(t: t, force: true)
    }
  }

  // MARK: Entrées de l'écran

  /// La personne a indiqué sa position (cap inconnu).
  func toucher(x: Double, y: Double, niveau: String, rayon: Double) {
    let t = temps(ProcessInfo.processInfo.systemUptime)
    file.async {
      self.pilote?.traiter(.toucher(t: t, x: x, y: y, niveau: niveau, rayon: rayon))
      self.publier(t: t, force: true)
    }
  }

  // MARK: Enregistrement (cf-session/1)

  func demarrerEnregistrement(note: String) {
    file.async {
      let e = EnregistreurSession(plan: self.plan?.id, note: note)
      self.pilote?.enregistreur = e
      self.enregistrementMurs = true
      self.etat.enregistre = true
      self.publier(force: true)
    }
  }

  /// Arrête l'enregistrement et écrit le fichier dans Documents/sessions. `fini` (fil principal)
  /// reçoit l'URL du fichier, ou nil s'il n'y avait rien à écrire.
  func arreterEnregistrement(fini: @escaping (URL?, String?) -> Void) {
    file.async {
      guard let e = self.pilote?.enregistreur else {
        DispatchQueue.main.async { fini(nil, nil) }
        return
      }
      self.pilote?.enregistreur = nil
      self.enregistrementMurs = false
      self.etat.enregistre = false
      self.publier(force: true)
      do {
        let dossier = try FileManager.default.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
          .appendingPathComponent("sessions", isDirectory: true)
        try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
        let f = DateFormatter()
        f.locale = Locale(identifier: "fr_FR")
        f.dateFormat = "yyyy-MM-dd'_'HH'h'mm'm'ss"
        let url = dossier.appendingPathComponent("cf-session-\(f.string(from: Date())).json")
        try e.ecrire(vers: url)
        DispatchQueue.main.async { fini(url, nil) }
      } catch {
        DispatchQueue.main.async { fini(nil, "\(error)") }
      }
    }
  }

  // MARK: Publication

  private func publier(t: Double? = nil, force: Bool = false) {
    if let t { etat.temps = t }
    guard force || etat.temps - dernierePublication >= 0.066 || etat.temps < dernierePublication else { return }
    dernierePublication = etat.temps
    if let loc = pilote?.localisateur {
      etat.initialise = loc.initialise
      etat.estimation = loc.estimation
    }
    let copie = etat
    DispatchQueue.main.async { self.surEtat?(copie) }
  }
}
