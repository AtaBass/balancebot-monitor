Pod::Spec.new do |s|
  s.name = 'RobotUdp'
  s.version = '1.0.0'
  s.summary = 'Local ESP32 telemetry receiver'
  s.author = 'BalanceBot'
  s.license = 'UNLICENSED'
  s.homepage = 'https://www.yildiz.edu.tr'
  s.source = { :path => '.' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
