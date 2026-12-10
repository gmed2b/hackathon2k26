Pod::Spec.new do |s|
  s.name           = 'CapteursBord'
  s.version        = '0.1.0'
  s.summary        = 'Capteurs de repérage à bord'
  s.description    = 'Pas, cap, altimètre, odométrie ARKit, QR codes, guidage en réalité augmentée et Bluetooth pour le module « navire interactif ».'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'CoreMotion', 'ARKit', 'SceneKit', 'RealityKit', 'Combine', 'Vision', 'CoreBluetooth', 'CoreLocation'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
