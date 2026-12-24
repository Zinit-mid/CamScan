Pod::Spec.new do |s|
  s.name = 'ScanImage'
  s.version = '0.1.0'
  s.summary = 'Local document image processing'
  s.description = 'Non-destructive document transformations and PDF export'
  s.author = 'Scan Viet'
  s.homepage = 'https://example.invalid/scanviet'
  s.license = { :type => 'Proprietary' }
  s.platforms = { :ios => '15.1' }
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.{h,m,mm,swift}"
  s.swift_version = '5.9'
end
