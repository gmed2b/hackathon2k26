// swift-tools-version:5.9
// Tests du localisateur natif, sur le Mac (`swift test`, ou `swift test -c release` pour les temps).
// Les sources sont celles de l'app : `Sources/Localisation` est un lien vers `../ios/Localisation`.
import PackageDescription

let package = Package(
  name: "TestsLocalisation",
  platforms: [.macOS(.v13)],
  targets: [
    .target(name: "Localisation", path: "Sources/Localisation", exclude: ["README.md"]),
    .testTarget(
      name: "LocalisationTests",
      dependencies: ["Localisation"],
      path: "Tests/LocalisationTests",
      exclude: ["Fixtures"]
    ),
  ]
)
