import ARKit
import ExpoModulesCore
import UIKit

// MARK: - Propriétés reçues de React Native

struct PointItineraireRecord: Record {
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var niveau: String = ""
}

struct PorteRecord: Record {
  @Field var x: Double = 0
  @Field var y: Double = 0
}

struct DestinationRecord: Record {
  @Field var nom: String = ""
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var niveau: String = ""
  @Field var porte: PorteRecord?
}

struct DepartRecord: Record {
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var niveau: String = ""
  @Field var rayon: Double = 1.5
}

// MARK: - Module

/// Écran de guidage en réalité augmentée (v2), vue native pour React Native.
///
/// Propriétés : `plan` (JSON cf-plan/1 ou cf-plan/2) ou `cheminPlan` (fichier), `itineraire`
/// (points du plan avec leur niveau), `destination`, `consigne` (étape calculée par l'app),
/// `depart` (position touchée, facultative), `margeBas`.
/// Événements : `onEstimation`, `onArrivee`, `onFermer`.
public class GuidageARModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GuidageAR")

    Function("disponible") { () -> Bool in
      ARWorldTrackingConfiguration.isSupported
    }

    View(GuidageARView.self) {
      Events("onEstimation", "onArrivee", "onFermer")

      Prop("plan") { (vue: GuidageARView, json: String?) in
        vue.definirPlan(json: json)
      }
      Prop("cheminPlan") { (vue: GuidageARView, chemin: String?) in
        vue.definirCheminPlan(chemin)
      }
      Prop("itineraire") { (vue: GuidageARView, points: [PointItineraireRecord]?) in
        vue.vue.definirItineraire((points ?? []).map { PointGuidage(x: $0.x, y: $0.y, niveau: $0.niveau) })
      }
      Prop("destination") { (vue: GuidageARView, d: DestinationRecord?) in
        vue.vue.definirDestination(d.map {
          DestinationGuidage(nom: $0.nom, x: $0.x, y: $0.y, niveau: $0.niveau, porte: $0.porte.map { (x: $0.x, y: $0.y) })
        })
      }
      Prop("consigne") { (vue: GuidageARView, texte: String?) in
        vue.vue.consigneExterne = (texte?.isEmpty ?? true) ? nil : texte
      }
      Prop("depart") { (vue: GuidageARView, d: DepartRecord?) in
        vue.definirDepart(d)
      }
      Prop("margeBas") { (vue: GuidageARView, marge: Double?) in
        vue.vue.margeBas = CGFloat(marge ?? 24)
      }
    }
  }
}

// MARK: - Vue

/// Enveloppe Expo de `VueGuidageAR` (toute la logique est dans VueGuidageAR.swift et
/// LocalisationAR.swift, sans dépendance à Expo).
final class GuidageARView: ExpoView {
  let onEstimation = EventDispatcher()
  let onArrivee = EventDispatcher()
  let onFermer = EventDispatcher()

  let vue = VueGuidageAR(frame: .zero)
  private var planCharge: Int?
  private var departApplique: String?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    addSubview(vue)
    vue.surEstimation = { [weak self] m in self?.onEstimation(m) }
    vue.surArrivee = { [weak self] m in self?.onArrivee(m) }
    vue.surFermer = { [weak self] in self?.onFermer() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    vue.frame = bounds
  }

  func definirPlan(json: String?) {
    guard let json, !json.isEmpty else { return }
    // React peut renvoyer la même chaîne : on ne recharge pas un plan identique.
    let cle = json.hashValue
    guard cle != planCharge else { return }
    planCharge = cle
    vue.definirPlan(json: Data(json.utf8))
  }

  func definirCheminPlan(_ chemin: String?) {
    guard let chemin, !chemin.isEmpty else { return }
    let url = chemin.hasPrefix("file://") ? URL(string: chemin) : URL(fileURLWithPath: chemin)
    guard let url, let data = try? Data(contentsOf: url) else { return }
    let cle = chemin.hashValue
    guard cle != planCharge else { return }
    planCharge = cle
    vue.definirPlan(json: data)
  }

  func definirDepart(_ d: DepartRecord?) {
    guard let d, !d.niveau.isEmpty else { return }
    let cle = "\(d.x)|\(d.y)|\(d.niveau)|\(d.rayon)"
    guard cle != departApplique else { return }
    departApplique = cle
    vue.definirDepart(x: d.x, y: d.y, niveau: d.niveau, rayon: d.rayon)
  }
}
