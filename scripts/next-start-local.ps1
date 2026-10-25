# Buna Laundry - serve the build produced by `npm run build:local`
#
#   npm run start:local
#   npm run start:local -- -Port 3011
#
# Uses the same relative BUNA_NEXT_DIST_DIR as scripts/next-build-local.ps1.

param(
  [int]$Port = 3000
)

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
if (-not $env:BUNA_NEXT_DIST_DIR) { $env:BUNA_NEXT_DIST_DIR = '.next-local' }

$BuildDir = Join-Path $Root $env:BUNA_NEXT_DIST_DIR
if (-not (Test-Path (Join-Path $BuildDir 'BUILD_ID'))) {
  Write-Host "Belum ada build di $BuildDir. Jalankan 'npm run build:local' lebih dulu." -ForegroundColor Red
  exit 1
}

Push-Location $Root
try {
  Write-Host "Serving $BuildDir on http://localhost:$Port" -ForegroundColor Cyan
  & npx next start -p $Port
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
