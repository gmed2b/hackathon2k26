import ExpoModulesCore

struct OptionsDemarrage: Record {
  @Field var ar: Bool = true
  @Field var foule: Bool = true
  @Field var balises: Bool = false
}

/// Module natif « CapteursBord » : expose au JavaScript les capteurs utiles au repérage à bord.
/// Les mesures partent par lots (20 par seconde au plus) sur l'événement « onMesures »
/// (messages `{ t: type, … }` de l'ancien pont vers la WebView, aujourd'hui retirée).
/// L'app ne l'appelle plus : seul l'écran de guidage AR (GuidageARModule) sert. Voir mobile/README.md, « Limites ».
public class CapteursBordModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CapteursBord")

    Events("onMesures")

    OnCreate {
      MoteurCapteurs.partage.emettre = { [weak self] messages in
        self?.sendEvent("onMesures", ["messages": messages])
      }
    }

    OnDestroy {
      MoteurCapteurs.partage.arreter()
    }

    Function("capacites") { () -> [String] in
      MoteurCapteurs.partage.capacites()
    }

    AsyncFunction("demarrer") { (options: OptionsDemarrage) in
      MoteurCapteurs.partage.demarrer(ar: options.ar, foule: options.foule, balises: options.balises)
    }

    AsyncFunction("arreter") {
      MoteurCapteurs.partage.arreter()
    }

    Function("definirZone") { (zone: String) in
      MoteurCapteurs.partage.foule.definirZone(zone)
    }

    AsyncFunction("scannerQr") { (actif: Bool) in
      MoteurCapteurs.partage.scannerQr(actif)
    }

    AsyncFunction("devenirBalise") { (major: Int, minor: Int) in
      MoteurCapteurs.partage.devenirBalise(major: major, minor: minor)
    }

    View(CapteursBordView.self) {}
  }
}
