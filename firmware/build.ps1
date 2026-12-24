<#
Bouwt de firmware op Windows. Haalt de eerste keer zelf de Pico SDK en de compiler op
(ongeveer 2 GB in firmware\.tools). Alleen Git en Python 3 moeten al geinstalleerd zijn.

  .\build.ps1 -WifiSsid netwerk -WifiPassword wachtwoord
  .\build.ps1 -WifiSsid netwerk -Board pico_w      (voor een Pico W in plaats van een Pico 2 W)
#>
param(
    [Parameter(Mandatory)] [string] $WifiSsid,
    [string] $WifiPassword = '',
    [string] $MqttBroker = '192.168.4.1',
    [ValidateSet('pico_w', 'pico2_w')] [string[]] $Board = @('pico2_w')
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$SdkVersion = '2.2.0'
$SdkTools = 'https://github.com/raspberrypi/pico-sdk-tools/releases/download/v2.2.0-4'
$Downloads = @(
    @{ Name = 'cmake'; Sha256 = 'd163cd3ab4959b0a53fa8988f2ddbd2e6c501658201e6a154386bad9dbe4f836'
       Url = 'https://github.com/Kitware/CMake/releases/download/v3.31.6/cmake-3.31.6-windows-x86_64.zip' }
    @{ Name = 'ninja'; Sha256 = 'f550fec705b6d6ff58f2db3c374c2277a37691678d6aba463adcbb129108467a'
       Url = 'https://github.com/ninja-build/ninja/releases/download/v1.12.1/ninja-win.zip' }
    @{ Name = 'pioasm'; Sha256 = 'be536f01d01c66309a492291a22de4f82120c07e74c12d2dcbd0f70a35846888'
       Url = "$SdkTools/pico-sdk-tools-2.2.0-x64-win.zip" }
    @{ Name = 'picotool'; Sha256 = '42cd263ed17dd3987d0830fa239424b3958ec0407afd6985bfbf83a5fc5a55f2'
       Url = "$SdkTools/picotool-2.2.0-a4-x64-win.zip" }
    @{ Name = 'arm-gcc'; Sha256 = 'f074615953f76036e9a51b87f6577fdb4ed8e77d3322a6f68214e92e7859888f'
       Url = 'https://armkeil.blob.core.windows.net/developer/Files/downloads/gnu/14.2.rel1/binrel/arm-gnu-toolchain-14.2.rel1-mingw-w64-x86_64-arm-none-eabi.zip' }
)

function Invoke-Native([string] $Program, [string[]] $Arguments) {
    & $Program @Arguments | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "$Program is mislukt (code $LASTEXITCODE)" }
}

foreach ($value in $WifiSsid, $WifiPassword, $MqttBroker) {
    if ($value -match '["\\;$]') { throw 'De tekens " \ ; en $ werken niet in de wifi-gegevens.' }
}
foreach ($program in 'git', 'python') {
    if (-not (Get-Command $program -ErrorAction SilentlyContinue)) { throw "$program is niet gevonden. Installeer het eerst." }
}

$tools = Join-Path $PSScriptRoot '.tools'
New-Item -ItemType Directory -Force $tools | Out-Null

foreach ($item in $Downloads) {
    $target = Join-Path $tools $item.Name
    # Pas na volledig uitpakken krijgt de map zijn naam, dus een afgebroken download telt niet mee.
    if (Test-Path $target) { continue }
    Write-Host "Ophalen: $($item.Name)"
    $zip = "$target.zip"
    Invoke-Native 'curl.exe' @('-fSL', '--no-progress-meter', '-o', $zip, $item.Url)
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $item.Sha256) { throw "Checksum van $($item.Name) klopt niet" }
    New-Item -ItemType Directory -Force "$target.part" | Out-Null
    Invoke-Native "$env:SystemRoot\System32\tar.exe" @('-xf', $zip, '-C', "$target.part")
    Move-Item "$target.part" $target
    Remove-Item $zip
}

$sdk = Join-Path $tools "pico-sdk-$SdkVersion"
if (-not (Test-Path (Join-Path $sdk '.compleet'))) {
    Write-Host "Ophalen: Pico SDK $SdkVersion"
    if (-not (Test-Path $sdk)) {
        Invoke-Native 'git' @('clone', '--quiet', '-c', 'core.longpaths=true', '-c', 'advice.detachedHead=false',
            '--depth', '1', '--branch', $SdkVersion, 'https://github.com/raspberrypi/pico-sdk.git', $sdk)
    }
    Invoke-Native 'git' @('-C', $sdk, 'submodule', '--quiet', 'update', '--init', '--depth', '1',
        'lib/lwip', 'lib/cyw43-driver', 'lib/tinyusb')
    New-Item -ItemType File (Join-Path $sdk '.compleet') | Out-Null
}

$cmake = Join-Path $tools 'cmake\cmake-3.31.6-windows-x86_64\bin\cmake.exe'
$output = Join-Path $PSScriptRoot 'build\uf2'
New-Item -ItemType Directory -Force $output | Out-Null

foreach ($b in $Board) {
    Write-Host "`n== $b"
    $build = Join-Path $PSScriptRoot "build\$b"
    Invoke-Native $cmake @(
        '-G', 'Ninja', '-S', $PSScriptRoot, '-B', $build, '--log-level=WARNING',
        "-DCMAKE_MAKE_PROGRAM=$tools\ninja\ninja.exe",
        "-DPICO_SDK_PATH=$sdk",
        "-DPICO_TOOLCHAIN_PATH=$tools\arm-gcc",
        "-Dpicotool_DIR=$tools\picotool\picotool",
        "-Dpioasm_DIR=$tools\pioasm\pioasm",
        "-DPICO_BOARD=$b",
        "-DWIFI_SSID=$WifiSsid", "-DWIFI_PASSWORD=$WifiPassword", "-DMQTT_BROKER=$MqttBroker")
    Invoke-Native $cmake @('--build', $build)
    Copy-Item (Join-Path $build "greensense_$b.uf2") $output
}
Write-Host "`nKlaar. De bestanden om te flashen staan in $output"
Get-ChildItem $output -Filter *.uf2 | ForEach-Object { Write-Host "  $($_.Name)" }
