import UIKit

/// Petit plan rond, orienté dans le sens de la marche, en bas de l'écran de réalité augmentée :
/// l'étage où l'on est, l'itinéraire, la destination, et soi au centre avec son incertitude.
/// Les tracés sont en mètres (repère du plan) ; une seule transformation les place à l'écran.
final class MiniPlanView: UIView {
  /// Points par mètre : un rayon de 66 points montre environ 7 m autour de soi.
  private let echelle: CGFloat = 9
  private let contenu = CALayer()
  private let espaces = CAShapeLayer()
  private let traceBord = CAShapeLayer()
  private let trace = CAShapeLayer()
  private let destination = CAShapeLayer()
  private let incertitude = CAShapeLayer()
  private let fleche = CAShapeLayer()
  private let point = CAShapeLayer()

  private static let marine = UIColor(red: 37 / 255, green: 43 / 255, blue: 106 / 255, alpha: 1)
  private static let jaune = UIColor(red: 1, green: 237 / 255, blue: 0, alpha: 1)

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    backgroundColor = UIColor(white: 1, alpha: 0.94)
    layer.borderColor = Self.marine.cgColor
    layer.borderWidth = 3
    layer.masksToBounds = true
    accessibilityLabel = "Plan de l'étage"

    contenu.anchorPoint = .zero
    contenu.bounds = .zero
    contenu.position = .zero
    layer.addSublayer(contenu)

    espaces.fillColor = UIColor(red: 0.91, green: 0.92, blue: 0.96, alpha: 1).cgColor
    espaces.strokeColor = UIColor(red: 0.72, green: 0.74, blue: 0.84, alpha: 1).cgColor
    traceBord.strokeColor = Self.marine.cgColor
    traceBord.fillColor = nil
    traceBord.lineCap = .round
    traceBord.lineJoin = .round
    trace.strokeColor = Self.jaune.cgColor
    trace.fillColor = nil
    trace.lineCap = .round
    trace.lineJoin = .round
    destination.fillColor = Self.marine.cgColor
    destination.strokeColor = Self.jaune.cgColor
    for l in [espaces, traceBord, trace, destination] { contenu.addSublayer(l) }

    incertitude.fillColor = Self.marine.withAlphaComponent(0.12).cgColor
    incertitude.strokeColor = Self.marine.withAlphaComponent(0.35).cgColor
    incertitude.lineWidth = 1
    fleche.fillColor = Self.marine.cgColor
    fleche.strokeColor = UIColor.white.cgColor
    fleche.lineWidth = 2
    fleche.lineJoin = .round
    point.fillColor = Self.marine.cgColor
    point.strokeColor = UIColor.white.cgColor
    point.lineWidth = 2.5
    for l in [incertitude, fleche, point] { layer.addSublayer(l) }

    let f = UIBezierPath()
    f.move(to: CGPoint(x: 0, y: -11))
    f.addLine(to: CGPoint(x: 8, y: 8))
    f.addLine(to: CGPoint(x: 0, y: 3.5))
    f.addLine(to: CGPoint(x: -8, y: 8))
    f.close()
    fleche.path = f.cgPath
    point.path = UIBezierPath(ovalIn: CGRect(x: -7, y: -7, width: 14, height: 14)).cgPath
  }

  required init?(coder: NSCoder) { fatalError("init(coder:) non utilisé") }

  override func layoutSubviews() {
    super.layoutSubviews()
    layer.cornerRadius = bounds.width / 2
    let c = CGPoint(x: bounds.midX, y: bounds.midY)
    sansAnimation {
      fleche.position = c
      point.position = c
      incertitude.position = c
    }
  }

  /// Tracés de l'étage courant (polygones et itinéraire en mètres, repère du plan).
  func definir(espaces polys: [[[Double]]], trace lignes: [[[Double]]], destination dest: (x: Double, y: Double)?) {
    let e = UIBezierPath()
    for poly in polys where poly.count >= 3 {
      e.move(to: CGPoint(x: poly[0][0], y: poly[0][1]))
      for p in poly.dropFirst() { e.addLine(to: CGPoint(x: p[0], y: p[1])) }
      e.close()
    }
    let t = UIBezierPath()
    for ligne in lignes where ligne.count >= 2 {
      t.move(to: CGPoint(x: ligne[0][0], y: ligne[0][1]))
      for p in ligne.dropFirst() { t.addLine(to: CGPoint(x: p[0], y: p[1])) }
    }
    sansAnimation {
      espaces.path = e.cgPath
      espaces.lineWidth = 1 / echelle
      traceBord.path = t.cgPath
      traceBord.lineWidth = 8 / echelle
      trace.path = t.cgPath
      trace.lineWidth = 5 / echelle
      if let dest {
        let r = 7 / echelle
        destination.path = UIBezierPath(ovalIn: CGRect(x: dest.x - r, y: dest.y - r, width: 2 * r, height: 2 * r)).cgPath
        destination.lineWidth = 3 / echelle
      } else {
        destination.path = nil
      }
    }
  }

  /// Position (m), cap du plan (rad, nil s'il n'est pas connu) et incertitude (m).
  func mettreAJour(x: Double, y: Double, cap: Double?, precision: Double) {
    let c = CGPoint(x: bounds.midX, y: bounds.midY)
    // Sens de la marche vers le haut ; sans cap connu, l'avant du navire vers le haut
    let rotation = -CGFloat.pi / 2 - CGFloat(cap ?? 0)
    let t = CGAffineTransform(translationX: -x, y: -y)
      .concatenating(CGAffineTransform(scaleX: echelle, y: echelle))
      .concatenating(CGAffineTransform(rotationAngle: rotation))
      .concatenating(CGAffineTransform(translationX: c.x, y: c.y))
    let r = min(bounds.width / 2 - 4, max(9, CGFloat(precision) * echelle))
    sansAnimation {
      contenu.setAffineTransform(t)
      incertitude.path = UIBezierPath(ovalIn: CGRect(x: -r, y: -r, width: 2 * r, height: 2 * r)).cgPath
      fleche.isHidden = cap == nil
      point.isHidden = cap != nil
    }
  }

  private func sansAnimation(_ f: () -> Void) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    f()
    CATransaction.commit()
  }
}
