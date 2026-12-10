Pod::Spec.new do |s|
  s.name           = 'CapteursBord'
  s.version        = '0.1.0'
  s.summary        = 'Capteurs de repérage à bord'
  s.description    = 'Pas, cap, altimètre, odométrie ARKit, QR codes, numéros de porte, localisateur natif (filtre à particules sur le plan) et guidage en réalité augmentée.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreMotion', 'ARKit', 'SceneKit', 'RealityKit', 'Combine', 'Vision', 'CoreBluetooth', 'CoreLocation'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    # Le filtre à particules du localisateur (1 000 particules) tourne optimisé même dans
    # l'app de développement (Debug). Sur le Mac : ≈ 1 ms par mise à jour en debug, ≈ 0,1 ms optimisé.
    'SWIFT_OPTIMIZATION_LEVEL' => '-O',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
