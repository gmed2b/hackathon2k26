import Foundation

/// Détecteur de changement d'étage, porté de `front-3d/src/moteur/etage.ts` (médiane glissante
/// et hystérésis), mais sans niveau absolu : il propose un **événement** au localisateur, qui
/// décide (§4.3 de la veille : un changement d'étage est un événement, pas une mesure).
///
/// Entrée : une altitude relative (la hauteur ARKit de la caméra, ou l'altitude barométrique
/// dans un ascenseur où ARKit est gelé) et, à part, la pression.
/// Sortie : quand l'altitude s'est écartée de la référence d'au moins `seuil` puis s'est
/// stabilisée pendant `stabilite`, un événement (Δy, signe du baromètre). La référence est
/// alors recalée : l'événement n'est émis qu'une fois.
///
/// On ne suppose pas de hauteur d'étage fixe : un escalier en colimaçon peut monter plus haut
/// qu'un étage standard. C'est le localisateur qui compare Δy au dénivelé de la liaison.
public final class DetecteurEtage {
  public struct Evenement: Equatable {
    public var temps: Double
    public var deltaY: Double
    /// +1 montée, −1 descente, 0 indécis, nil sans baromètre.
    public var signeBarometre: Int?
  }

  /// Écart minimal pour proposer un changement (m). Hypothèse : 60 % du plus petit dénivelé.
  public var seuil: Double
  /// Fenêtre de la médiane glissante (s).
  public var fenetre = 1.0
  /// Durée de stabilité avant d'émettre (s), comme `stabilite` de etage.ts (1,2 s).
  public var stabilite = 1.2
  /// Étendue maximale des altitudes dans la fenêtre pour dire « stable » (m).
  public var etendueStable = 0.3
  /// Variation de pression minimale pour donner un signe (hPa). 0,1 hPa ≈ 0,8 m.
  public var seuilPression = 0.1

  private var altitudes: [(t: Double, y: Double)] = []
  private var pressions: [(t: Double, p: Double)] = []
  private var referenceY: Double?
  private var referenceP: Double?
  private var candidatDepuis: Double?

  public init(seuil: Double) { self.seuil = seuil }

  /// Seuil tiré du plan : 60 % du plus petit dénivelé des liaisons verticales.
  public convenience init(plan: PlanLocalisation) {
    let d = plan.liaisonsVerticales.map { abs(plan.denivele($0)) }.filter { $0 > 0.5 }.min() ?? 3.0
    self.init(seuil: max(1.2, 0.6 * d))
  }

  /// Référence posée maintenant (après un QR, ou un changement accepté ou refusé).
  public func caler() {
    referenceY = mediane(altitudes.map(\.y))
    referenceP = mediane(pressions.map(\.p))
    candidatDepuis = nil
  }

  public func ajouterPression(temps t: Double, hPa: Double) {
    pressions.append((t, hPa))
    while let p = pressions.first, p.t < t - fenetre { pressions.removeFirst() }
    if referenceP == nil { referenceP = hPa }
  }

  /// Nouvelle altitude relative (m). Renvoie un événement quand un changement est stable.
  public func ajouterAltitude(temps t: Double, y: Double) -> Evenement? {
    altitudes.append((t, y))
    while let a = altitudes.first, a.t < t - fenetre { altitudes.removeFirst() }
    guard let med = mediane(altitudes.map(\.y)) else { return nil }
    guard let ref = referenceY else {
      referenceY = med
      return nil
    }
    let d = med - ref
    guard abs(d) >= seuil else {
      candidatDepuis = nil
      return nil
    }
    let ys = altitudes.map(\.y)
    guard let mini = ys.min(), let maxi = ys.max(), maxi - mini <= etendueStable else {
      candidatDepuis = nil // encore dans l'escalier
      return nil
    }
    guard let depuis = candidatDepuis else {
      candidatDepuis = t
      return nil
    }
    guard t - depuis >= stabilite else { return nil }
    var signe: Int?
    if let p = mediane(pressions.map(\.p)), let p0 = referenceP {
      let dp = p - p0
      signe = abs(dp) < seuilPression ? 0 : (dp < 0 ? 1 : -1)
    }
    let e = Evenement(temps: t, deltaY: d, signeBarometre: signe)
    caler()
    return e
  }

  private func mediane(_ v: [Double]) -> Double? {
    guard !v.isEmpty else { return nil }
    let s = v.sorted()
    return s[s.count / 2]
  }
}
