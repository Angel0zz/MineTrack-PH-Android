param([string]$Tools = "$env:LOCALAPPDATA\MineTrackAndroidTools")
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$java=Join-Path $Tools 'jdk17.0.21_1\bin'
$platform=Join-Path $Tools 'platform\android-35\android.jar'
$bt=Join-Path $Tools 'build\android-15'
if ($env:JAVA_HOME -and !(Test-Path "$java\javac.exe")) {$java=Join-Path $env:JAVA_HOME 'bin'}
if ($env:ANDROID_HOME -and !(Test-Path $platform)) {
  $platform=Join-Path $env:ANDROID_HOME 'platforms\android-35\android.jar'
  $bt=Join-Path $env:ANDROID_HOME 'build-tools\35.0.0'
}
function Confirm-BuildStep {
  if ($LASTEXITCODE -ne 0){throw "Build step failed ($LASTEXITCODE)"}
}
foreach ($name in @('lib','assets','classes','dex','assets\licenses')){
  New-Item -ItemType Directory -Force -Path "build\$name" | Out-Null
}
$artifacts=@{
 'org/java-websocket/Java-WebSocket/1.6.1/Java-WebSocket-1.6.1.jar'='4AD9FF6BB4D6910488A71B08D2A02545852AC327C37A38844F525F9E0332B6D5'
 'org/slf4j/slf4j-api/2.0.17/slf4j-api-2.0.17.jar'='7B751D952061954D5ABFED7181C1F645D336091B679891591D63329C622EB832'
 'org/slf4j/slf4j-nop/2.0.17/slf4j-nop-2.0.17.jar'='3716F83649EC66161A2EDEFD4F49DF34D1DD1C51CDCF941996C6987260F0A829'
}
$libs=foreach ($artifact in $artifacts.Keys) {
  $file="build\lib\" + (Split-Path $artifact -Leaf)
  if (!(Test-Path -LiteralPath $file)){
    curl.exe -fsSL "https://repo.maven.apache.org/maven2/$artifact" -o $file
    Confirm-BuildStep
  }
  if ((Get-FileHash $file).Hash -ne $artifacts[$artifact]){throw 'Dependency mismatch'}
  $file
}
if (!(Test-Path node_modules)){npm.cmd ci --ignore-scripts; Confirm-BuildStep}
npm.cmd run build
Confirm-BuildStep
Copy-Item -Path 'licenses\*.txt' -Destination 'build\assets\licenses' -Force
& "$java\javac.exe" --release 8 -encoding UTF-8 -cp ($platform+';'+($libs -join ';')) -d build\classes (Get-ChildItem native\*.java).FullName
Confirm-BuildStep
New-Item -ItemType Directory -Force -Path build\test | Out-Null
& "$java\javac.exe" --release 8 -encoding UTF-8 -cp ('build\classes;'+($libs -join ';')) -d build\test test\SocketCheck.java test\PrinterCheck.java test\TrialCheck.java
Confirm-BuildStep
& "$java\java.exe" -cp ('build\test;build\classes;'+($libs -join ';')) ph.minetrack.mobile.SocketCheck
Confirm-BuildStep
& "$java\java.exe" -cp ('build\test;build\classes;'+($libs -join ';')) ph.minetrack.mobile.PrinterCheck
Confirm-BuildStep
& "$java\java.exe" -cp ('build\test;build\classes;'+($libs -join ';')) ph.minetrack.mobile.TrialCheck
Confirm-BuildStep
& "$java\jar.exe" cf build\native.jar -C build\classes .
Confirm-BuildStep
& "$java\java.exe" -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --release --min-api 28 --lib $platform --output build\dex build\native.jar @libs
Confirm-BuildStep
& "$bt\aapt2.exe" compile --dir res -o build\resources.zip
Confirm-BuildStep
& "$bt\aapt2.exe" link -o build\raw.apk -I $platform --manifest AndroidManifest.xml -A build\assets build\resources.zip
Confirm-BuildStep
& "$java\jar.exe" uf build\raw.apk -C build\dex classes.dex
Confirm-BuildStep
& "$bt\zipalign.exe" -f 4 build\raw.apk build\aligned.apk
Confirm-BuildStep
# A local preview identity for updates on the same Windows profile. Never ship signing material with the project.
$signDir=Join-Path $env:LOCALAPPDATA 'MineTrackAndroidSigning'
New-Item -ItemType Directory -Path $signDir -Force | Out-Null
$ks=Join-Path $signDir 'preview.p12'
$sealed=Join-Path $signDir 'preview.dpapi'
Add-Type -AssemblyName System.Security
$scope=[System.Security.Cryptography.DataProtectionScope]::CurrentUser
try {
  if(!(Test-Path $sealed)){
    if(Test-Path $ks){throw 'Signing password unavailable. Preserve the existing keystore.'}
    $bytes=New-Object byte[] 32
    $rng=[System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    [IO.File]::WriteAllBytes($sealed,[System.Security.Cryptography.ProtectedData]::Protect($bytes,$null,$scope))
  }
  $env:MT_LOCAL_SIGN=[Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($sealed),$null,$scope))
  if(!(Test-Path $ks)){
    & "$java\keytool.exe" -genkeypair -alias preview -dname "CN=MineTrack PH Local Preview" -keyalg RSA -keysize 3072 -validity 10000 -keystore $ks -storetype PKCS12 -storepass:env MT_LOCAL_SIGN -keypass:env MT_LOCAL_SIGN
    Confirm-BuildStep
  }
  & "$java\java.exe" -jar "$bt\lib\apksigner.jar" sign --ks $ks --ks-pass env:MT_LOCAL_SIGN --v4-signing-enabled false --out MineTrack-PH-Trial.apk build\aligned.apk
  Confirm-BuildStep
} finally { $env:MT_LOCAL_SIGN=$null }
& "$java\java.exe" -jar "$bt\lib\apksigner.jar" verify --verbose MineTrack-PH-Trial.apk
Confirm-BuildStep
& "$bt\zipalign.exe" -c 4 MineTrack-PH-Trial.apk
Confirm-BuildStep
Get-FileHash MineTrack-PH-Trial.apk | Select-Object -ExpandProperty Hash