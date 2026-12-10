import CoreBluetooth
import Foundation

/// Estimation anonyme de l'affluence par Bluetooth Low Energy.
///
/// Chaque téléphone qui utilise le module annonce un service commun et la zone où il se trouve
/// (identifiant d'espace du plan, jamais de donnée personnelle), et écoute les autres.
/// iOS n'expose ni adresse MAC ni identifiant stable : seulement un identifiant aléatoire propre
/// à notre app. Rien n'est stocké ; seuls les comptes par zone servent (voir la note CNIL
/// dans docs/recherche/capteurs-reperage.md).
final class Foule: NSObject, CBCentralManagerDelegate, CBPeripheralManagerDelegate {
  static let service = CBUUID(string: "6F2C1A20-5B7E-4D2B-9C61-0E1F3B9A7C55")

  var pousser: (([String: Any]) -> Void)?

  private let file = DispatchQueue(label: "cf.foule")
  private var central: CBCentralManager?
  private var peripherique: CBPeripheralManager?
  private var zone = ""
  private var annonce = true
  private var vus: [UUID: (rssi: Int, zone: String?, temps: TimeInterval)] = [:]
  private var minuteur: DispatchSourceTimer?

  func demarrer() {
    file.async {
      guard self.central == nil else { return }
      self.annonce = true
      self.central = CBCentralManager(delegate: self, queue: self.file)
      self.peripherique = CBPeripheralManager(delegate: self, queue: self.file)
      let m = DispatchSource.makeTimerSource(queue: self.file)
      m.schedule(deadline: .now() + 2, repeating: 2)
      m.setEventHandler { [weak self] in self?.publier() }
      m.resume()
      self.minuteur = m
    }
  }

  func arreter() {
    file.async {
      self.central?.stopScan()
      self.peripherique?.stopAdvertising()
      self.minuteur?.cancel()
      self.minuteur = nil
      self.central = nil
      self.peripherique = nil
      self.vus.removeAll()
    }
  }

  func arreterAnnonce() {
    file.async {
      self.annonce = false
      self.peripherique?.stopAdvertising()
    }
  }

  func definirZone(_ z: String) {
    file.async {
      self.zone = String(z.prefix(20))
      self.annoncer()
    }
  }

  private func annoncer() {
    guard annonce, let p = peripherique, p.state == .poweredOn else { return }
    p.stopAdvertising()
    p.startAdvertising([
      CBAdvertisementDataServiceUUIDsKey: [Foule.service],
      CBAdvertisementDataLocalNameKey: "CF" + zone,
    ])
  }

  private func publier() {
    let maintenant = ProcessInfo.processInfo.systemUptime
    vus = vus.filter { maintenant - $0.value.temps < 12 }
    let appareils: [[String: Any]] = vus.map { id, v in
      var a: [String: Any] = ["id": String(id.uuidString.prefix(8)), "rssi": v.rssi]
      if let z = v.zone, !z.isEmpty { a["zone"] = z }
      return a
    }
    pousser?(["t": "foule", "ts": maintenant * 1000, "appareils": appareils])
  }

  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    if central.state == .poweredOn {
      central.scanForPeripherals(withServices: [Foule.service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
    } else if central.state == .unauthorized {
      pousser?(["t": "erreur", "message": "Bluetooth non autorisé : l'affluence ne sera pas mesurée"])
    }
  }

  func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
    let r = RSSI.intValue
    guard r < 0, r > -100 else { return }
    let nom = advertisementData[CBAdvertisementDataLocalNameKey] as? String
    let zone = (nom?.hasPrefix("CF") ?? false) ? String(nom!.dropFirst(2)) : nil
    vus[peripheral.identifier] = (r, zone ?? vus[peripheral.identifier]?.zone, ProcessInfo.processInfo.systemUptime)
  }

  func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    if peripheral.state == .poweredOn { annoncer() }
  }
}
