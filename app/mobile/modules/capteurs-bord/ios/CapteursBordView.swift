import ARKit
import ExpoModulesCore

/// Aperçu caméra pour viser un QR code. Elle affiche la session ARKit partagée : pas de seconde
/// caméra, et le suivi de position continue pendant le scan.
class CapteursBordView: ExpoView {
  private let vueAR = ARSCNView(frame: .zero)

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    vueAR.session = MoteurCapteurs.partage.vision.session
    vueAR.automaticallyUpdatesLighting = false
    vueAR.rendersCameraGrain = false
    addSubview(vueAR)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    vueAR.frame = bounds
  }
}
