import CoreBluetooth
import CoreLocation
import Foundation

/// Balises Bluetooth (iBeacon), pour le jour où le navire en est équipé.
///
/// - Écoute : CoreLocation mesure la distance aux balises de notre identifiant (≈ 1 Hz).
///   Les trames iBeacon ne sont visibles que par CoreLocation, pas par CoreBluetooth.
/// - Annonce : un téléphone posé à un endroit connu peut jouer la balise pour la démonstration
///   (seulement tant que l'app est au premier plan).
final class Balises: NSObject, CLLocationManagerDelegate, CBPeripheralManagerDelegate {
  static let uuid = UUID(uuidString: "6F2C1A20-5B7E-4D2B-9C61-0E1F3B9A7C56")!

  var pousser: (([String: Any]) -> Void)?

  private var localisation: CLLocationManager?
  private var emetteur: CBPeripheralManager?
  private var aAnnoncer: [String: Any]?

  func demarrer() {
    DispatchQueue.main.async {
      guard self.localisation == nil else { return }
      let l = CLLocationManager()
      l.delegate = self
      self.localisation = l
      l.requestWhenInUseAuthorization()
    }
  }

  func arreter() {
    DispatchQueue.main.async {
      self.localisation?.stopRangingBeacons(satisfying: CLBeaconIdentityConstraint(uuid: Balises.uuid))
      self.localisation = nil
      self.emetteur?.stopAdvertising()
      self.emetteur = nil
    }
  }

  func annoncer(major: Int, minor: Int) {
    DispatchQueue.main.async {
      let region = CLBeaconRegion(uuid: Balises.uuid, major: CLBeaconMajorValue(major), minor: CLBeaconMinorValue(minor), identifier: "cf-balise")
      self.aAnnoncer = region.peripheralData(withMeasuredPower: nil) as? [String: Any]
      if let e = self.emetteur, e.state == .poweredOn, let d = self.aAnnoncer {
        e.stopAdvertising()
        e.startAdvertising(d)
      } else if self.emetteur == nil {
        self.emetteur = CBPeripheralManager(delegate: self, queue: nil)
      }
    }
  }

  func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    if peripheral.state == .poweredOn, let d = aAnnoncer { peripheral.startAdvertising(d) }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    switch manager.authorizationStatus {
    case .authorizedWhenInUse, .authorizedAlways:
      manager.startRangingBeacons(satisfying: CLBeaconIdentityConstraint(uuid: Balises.uuid))
    case .denied, .restricted:
      pousser?(["t": "erreur", "message": "Localisation refusée : les balises ne seront pas utilisées"])
    default:
      break
    }
  }

  func locationManager(_ manager: CLLocationManager, didRange beacons: [CLBeacon], satisfying constraint: CLBeaconIdentityConstraint) {
    let liste: [[String: Any]] = beacons.filter { $0.rssi != 0 }.map {
      ["major": $0.major.intValue, "minor": $0.minor.intValue, "rssi": $0.rssi, "distance": $0.accuracy]
    }
    pousser?(["t": "balises", "ts": maintenantMs(), "balises": liste])
  }
}
