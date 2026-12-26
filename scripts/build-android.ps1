param(
    [switch]$SkipWebBuild,
    [switch]$Debug
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$workspace = Split-Path -Parent $root
$toolchains = Join-Path $workspace 'toolchains'
$productName = -join ([char[]](0x66B4, 0x96E8, 0x6863, 0x6848))

if (-not $env:JAVA_HOME) {
    $jdkRoot = Join-Path $toolchains 'jdk-21'
    $jdk = Get-ChildItem $jdkRoot -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $jdk) {
        throw "JDK 21 not found. Set JAVA_HOME or extract a JDK into $jdkRoot."
    }
    $env:JAVA_HOME = $jdk.FullName
}
if (-not $env:ANDROID_HOME) {
    $sdk = Join-Path $toolchains 'android-sdk'
    if (-not (Test-Path (Join-Path $sdk 'platforms\android-36'))) {
        throw "Android SDK 36 not found. Set ANDROID_HOME or install the SDK at $sdk."
    }
    $env:ANDROID_HOME = $sdk
    $env:ANDROID_SDK_ROOT = $sdk
}
if (-not $env:ANDROID_SDK_ROOT) {
    $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
}
if (-not $env:GRADLE_USER_HOME) {
    $env:GRADLE_USER_HOME = Join-Path $toolchains 'gradle-user-home'
}
$buildTemp = Join-Path $toolchains 'tmp'
New-Item -ItemType Directory -Force -Path $buildTemp | Out-Null
$env:TEMP = $buildTemp
$env:TMP = $buildTemp

$androidDir = Join-Path $root 'android'
$keystoreProperties = Join-Path $androidDir 'keystore.properties'
if (-not (Test-Path $keystoreProperties)) {
    throw 'Missing android/keystore.properties. Create the release key before building.'
}

if (-not $SkipWebBuild) {
    Write-Host '==> Build web assets and sync Capacitor'
    Push-Location $root
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Web build failed.' }
        npx cap sync android
        if ($LASTEXITCODE -ne 0) { throw 'Capacitor sync failed.' }
    } finally {
        Pop-Location
    }
}

$task = if ($Debug) { 'assembleDebug' } else { 'assembleRelease' }
Write-Host "==> Gradle $task"
Push-Location $androidDir
try {
    & '.\gradlew.bat' $task '--no-daemon'
    if ($LASTEXITCODE -ne 0) { throw "Gradle $task failed." }
} finally {
    Pop-Location
}

$apk = if ($Debug) {
    Join-Path $androidDir 'app\build\outputs\apk\debug\app-debug.apk'
} else {
    Join-Path $androidDir 'app\build\outputs\apk\release\app-release.apk'
}
if (-not (Test-Path $apk)) {
    throw "APK not found: $apk"
}

if (-not $Debug) {
    $buildTools = Get-ChildItem (Join-Path $env:ANDROID_HOME 'build-tools') -Directory |
        Sort-Object { [version]$_.Name } -Descending |
        Select-Object -First 1
    if (-not $buildTools) {
        throw 'Android build-tools not found.'
    }
    Write-Host '==> Verify APK signature'
    & (Join-Path $buildTools.FullName 'apksigner.bat') verify --verbose --print-certs $apk
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }

    Write-Host '==> Verify APK alignment'
    & (Join-Path $buildTools.FullName 'zipalign.exe') -c -P 16 -v 4 $apk | Select-Object -Last 3
    if ($LASTEXITCODE -ne 0) { throw 'APK alignment verification failed.' }

    $package = Get-Content (Join-Path $root 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $outputDir = Join-Path $root 'release-artifacts'
    New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
    $output = Join-Path $outputDir ("{0}-{1}-Android.apk" -f $productName, $package.version)
    Copy-Item -LiteralPath $apk -Destination $output -Force
    Write-Host "==> Output: $output"
} else {
    Write-Host "==> Debug APK: $apk"
}
