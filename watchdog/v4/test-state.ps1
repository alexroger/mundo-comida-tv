$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/ssap-watchdog.ps1" -LibraryOnly
function Check($actual,$expected,$label) {
    if ($actual -ne $expected) { throw "FAIL: $label : $actual != $expected" }
}
$s = New-Observation
Check (Get-LaunchDecision $s 'Active' 'home' 100 $true) $true 'cold start'
Check (Get-LaunchDecision $s 'Active' 'home' 105 $true) $false 'launch cooldown'
Check (Get-LaunchDecision $s 'Active' $App 110 $true) $false 'playing'
Check $s.mode 'playing' 'foreground'
Check (Get-LaunchDecision $s 'Active' 'hdmi1' 115 $true) $false 'switch HDMI'
Check $s.mode 'manual' 'manual hold'
Check (Get-LaunchDecision $s 'Active' 'liveTV' 130 $true) $false 'change channel'
Check (Get-LaunchDecision $s '' '' 135 $false) $false 'network failure'
Check (Get-LaunchDecision $s 'Active' 'home' 145 $true) $false 'short network failure'
Check (Get-LaunchDecision $s 'Active' $App 160 $true) $false 'manual reopening'
Check $s.mode 'playing' 'manual reopening clears hold'
Check (Get-LaunchDecision $s 'Active' '' 165 $true) $false 'missing foreground'
Check $s.mode 'playing' 'no false switch'
Check (Get-LaunchDecision $s 'Active' 'home' 170 $true) $false 'manual close again'
Check (Get-LaunchDecision $s 'Active Standby' '' 175 $true) $false 'standby'
Check (Get-LaunchDecision $s '' 'home' 180 $true) $false 'unknown power'
Check (Get-LaunchDecision $s 'Active' 'home' 185 $true) $true 'power on'
Check (Get-LaunchDecision $s 'Active' $App 190 $true) $false 'playing again'
Check (Get-LaunchDecision $s 'Active' 'home' 195 $true) $false 'manual'
Check (Get-LaunchDecision $s '' '' 200 $false) $false 'unplug'
Check (Get-LaunchDecision $s 'Active' 'home' 325 $true) $true 'extended offline then active'
Write-Host 'PASS: 21 assertions'
