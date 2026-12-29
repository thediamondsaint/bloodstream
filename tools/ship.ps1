#Requires -Version 5.1
<#
.SYNOPSIS
    Ship Bloodstream: gate on documentation, commit, push, then prove the live site serves this build.

.DESCRIPTION
    The whole point is that "I pushed it" and "it is live" are different claims, and the
    documentation is not allowed to drift behind the code.

      1. reads BUILD out of index.html
      2. refuses to continue unless CHANGELOG.md has an entry for that exact build string
      3. commits everything, pushes main
      4. waits for the GitHub Pages build
      5. fetches the live page and greps it for the build string
      6. prints one line per step and exits non-zero on any failure

    So the price of a deploy is: bump BUILD, write the changelog entry. Both, or no push.

    ASCII only on purpose: Windows PowerShell 5.1 reads a .ps1 as ANSI unless it has a UTF-8
    BOM, so an em dash in a string literal corrupts the parse.

.EXAMPLE
    powershell -NoProfile -File tools/ship.ps1 -Message "Polish: show-orbits setting"

.EXAMPLE
    powershell -NoProfile -File tools/ship.ps1 -NoPush      # check the gate, do not push
#>
[CmdletBinding()]
param(
    [string]$Message = "",
    [switch]$NoPush,
    [string]$Repo = "thediamondsaint/bloodstream",
    [int]$WaitSeconds = 240
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$script:fail = 0
function Step($ok, $text) {
    if ($ok) { Write-Host "[ok]   $text" } else { Write-Host "[FAIL] $text"; $script:fail = 1 }
}

# --- 1. the build stamp -----------------------------------------------------
$html = Get-Content -Raw (Join-Path $root "index.html")
if ($html -notmatch 'const BUILD = "([^"]+)"') {
    Step $false "index.html has no BUILD constant"
    exit 1
}
$build = $Matches[1]
Write-Host ""
Write-Host "build: $build"
Write-Host ""

# --- 2. the documentation gate ---------------------------------------------
$changelog = Join-Path $root "CHANGELOG.md"
if (-not (Test-Path $changelog)) {
    Step $false "CHANGELOG.md is missing"
} else {
    $log = Get-Content -Raw $changelog
    Step ($log.Contains($build)) "CHANGELOG.md documents $build"
    if ($script:fail -eq 1) {
        Write-Host ""
        Write-Host "Add a section to CHANGELOG.md for $build before shipping."
        exit 1
    }
}

# --- 3. commit --------------------------------------------------------------
$dirty = (git status --porcelain)
if ($dirty) {
    if (-not $Message) { $Message = "Ship $build" }
    git add -A | Out-Null
    git commit -q -m $Message
    Step ($LASTEXITCODE -eq 0) "committed: $Message"
} else {
    Step $true "working tree already clean"
}

if ($NoPush) {
    Write-Host ""
    Write-Host "NoPush set - stopping before the remote."
    exit $script:fail
}

# --- 4. push ----------------------------------------------------------------
$env:PATH = "$env:APPDATA\npm;$env:LOCALAPPDATA\hermes\tools\bin;$env:PATH"
# Native commands write progress to stderr, and PowerShell 5.1 turns that into a terminating
# error when ErrorActionPreference is Stop. Relax it around the calls.
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"
if (Get-Command gh -ErrorAction SilentlyContinue) {
    $null = git -c credential.helper= -c 'credential.https://github.com.helper=!gh auth git-credential' push origin main 2>&1
} else {
    $null = git push origin main 2>&1
}
$pushCode = $LASTEXITCODE
$ErrorActionPreference = $prevEAP
Step ($pushCode -eq 0) "pushed main"

$local  = (git rev-parse HEAD).Trim()
$remote = (git ls-remote origin refs/heads/main).Split("`t")[0].Trim()
Step ($local -eq $remote) ("remote main is " + $local.Substring(0, 7))

# --- 5. wait for Pages ------------------------------------------------------
$url = "https://thediamondsaint.github.io/bloodstream/"
$deadline = (Get-Date).AddSeconds($WaitSeconds)
$live = $false
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 8
    try {
        $body = (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 20).Content
        if ($body -and $body.Contains($build) -and $body.Contains("Bloodstream")) { $live = $true; break }
    } catch { }
}
Step $live "live page serves $build at $url"

Write-Host ""
if ($script:fail -eq 0) {
    Write-Host "shipped $build - code, docs and the live site agree"
} else {
    Write-Host "shipped with problems - read the [FAIL] lines above"
}
exit $script:fail
