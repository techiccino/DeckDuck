[CmdletBinding()]
param(
  [ValidateSet("all", "beta", "release")]
  [string]$Mode = "all"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$artifacts = Join-Path $root "artifacts"
$betaManifestKey = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAjROIqAmsH0hDBPTO44qDx82kf7U4n1/Tv6EWhY5oTOPp+v484ZPVUBcxUSgndeL87mUqG/F4fudumGTmhwmRlmbPq3xVhPGJgtzMhTtWC99+r3hqdElG250RjSw92Y7SM5FnNF4zyOPRG9kzYicD05IPd7VTQZj8wwr3IqeKD8WtkFITw3ofKBWtNzHzVf/fQGQyAg5S/ioWo+Z5Otq5LET6VvP8/bfWtpYWkD6JwNvmxzJu8sQM/y+C8Gd/g37OZbpt8q9JE0UEwplkqlCOcwiO7gkqJOf8wERRUZq7JVEN09dAf4jS4mIfUMzPrXmXFZH/BuNn9JQuVYDh+pUbgQIDAQAB"
$betaExtensionId = "hahekknnbihejlggicilbjoamipbicce"
$betaRedirectUri = "https://$betaExtensionId.chromiumapp.org/onedrive-sync"

if (-not (Test-Path $dist)) {
  throw "Build output not found. Run 'npm run build' first."
}

New-Item -ItemType Directory -Force -Path $artifacts | Out-Null

Add-Type -AssemblyName System.IO.Compression.FileSystem

function Remove-IfExists([string]$path) {
  if (Test-Path $path) {
    Remove-Item $path -Recurse -Force
  }
}

function New-ZipFromDirectory([string]$source, [string]$target) {
  Remove-IfExists $target
  [System.IO.Compression.ZipFile]::CreateFromDirectory($source, $target)
}

if ($Mode -eq "all" -or $Mode -eq "beta") {
  $testerStage = Join-Path $artifacts "DeckDuck-beta-unpacked"
  Remove-IfExists $testerStage
  Copy-Item -Path $dist -Destination $testerStage -Recurse

  $testerManifestPath = Join-Path $testerStage "manifest.json"
  $testerManifest = Get-Content -Path $testerManifestPath -Raw | ConvertFrom-Json
  $testerManifest | Add-Member -NotePropertyName key -NotePropertyValue $betaManifestKey -Force
  $testerManifest | ConvertTo-Json -Depth 100 | Set-Content -Path $testerManifestPath -Encoding utf8

  Set-Content -Path (Join-Path $artifacts "DeckDuck-beta-redirect-uri.txt") -Encoding utf8 -Value @"
DeckDuck beta extension ID:
$betaExtensionId

OneDrive redirect URI for the beta tester package:
$betaRedirectUri
"@

  New-ZipFromDirectory -source $testerStage -target (Join-Path $artifacts "DeckDuck-tester.zip")
  New-ZipFromDirectory -source $testerStage -target (Join-Path $artifacts "DeckDuck-private-beta.zip")
}

if ($Mode -eq "all" -or $Mode -eq "release") {
  New-ZipFromDirectory -source $dist -target (Join-Path $artifacts "DeckDuck-chrome-store.zip")
  New-ZipFromDirectory -source $dist -target (Join-Path $artifacts "DeckDuck-edge-store.zip")
}

Write-Host "Packaged DeckDuck artifacts ($Mode):"
if ($Mode -eq "all" -or $Mode -eq "beta") {
  Write-Host " - DeckDuck-beta-unpacked"
  Write-Host " - DeckDuck-tester.zip"
  Write-Host " - DeckDuck-private-beta.zip"
  Write-Host " - DeckDuck-beta-redirect-uri.txt"
}
if ($Mode -eq "all" -or $Mode -eq "release") {
  Write-Host " - DeckDuck-chrome-store.zip"
  Write-Host " - DeckDuck-edge-store.zip"
}
