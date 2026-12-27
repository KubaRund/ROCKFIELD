# PowerShell 7. Use a disposable emulator with a fresh, already installed test APK.
param(
    [Parameter(Mandatory)][ValidatePattern('^emulator-\d+$')][string]$Serial,
    [ValidateRange(1,65535)][int]$Port=5037,
    [string]$Adb='adb'
)
$ErrorActionPreference='Stop'
function Invoke-RockfieldEmulator {
    & $Adb -P $Port -s $Serial @args
    if ($LASTEXITCODE -ne 0) { throw 'ADB command failed' }
}
function Read-RockfieldScreen {
    $dump='/data/local/tmp/rockfield-android-ui.xml'
    $result=Invoke-RockfieldEmulator shell uiautomator dump $dump
    if ($result -notmatch 'dumped to') { return }
    [xml]$layout=(Invoke-RockfieldEmulator shell cat $dump)
    $layout.SelectNodes("//node[@package='cz.rockfield.guide']")
}
function Assert-RockfieldPage([string]$Expected) {
    for ($i=0; $i -lt 4; $i++) {
        $script:screen=Read-RockfieldScreen
        # WebView can expose an entire profile card as one accessible button.
        if ($script:screen | Where-Object { $_.text -like "$Expected*" -or $_.'content-desc' -like "$Expected*" }) {
            Write-Output "OK $Expected"
            return
        }
        Start-Sleep -Milliseconds 500
    }
    throw "Not on screen: $Expected"
}
function Select-RockfieldControl([string]$Name,[string]$Expected) {
    $node=$script:screen | Where-Object { $_.text -eq $Name -or $_.'content-desc' -eq $Name } | Select-Object -Last 1
    if (!$node -or $node.bounds -notmatch '\[(\d+),(\d+)\]\[(\d+),(\d+)\]') {throw "Missing $Name"}
    $x=([int]$Matches[1]+[int]$Matches[3]) -shr 1
    $y=([int]$Matches[2]+[int]$Matches[4]) -shr 1
    Invoke-RockfieldEmulator shell input tap $x $y
    Assert-RockfieldPage $Expected
}
Invoke-RockfieldEmulator shell am start -W -n cz.rockfield.guide/.MainActivity
Assert-RockfieldPage 'Připojte průvodce'
Select-RockfieldControl 'Deník' 'Soukromý deník'
Select-RockfieldControl '+ Nový zápis' 'Uložit do telefonu'
Invoke-RockfieldEmulator shell input keyevent KEYCODE_BACK
Assert-RockfieldPage 'Soukromý deník'
Select-RockfieldControl 'Výjezd' 'Moje příprava'
Select-RockfieldControl 'Offline' 'Automatické stahování'
Invoke-RockfieldEmulator shell input keyevent KEYCODE_BACK
Assert-RockfieldPage 'Připojte průvodce'
