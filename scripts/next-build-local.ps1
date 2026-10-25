# Buna Laundry - production build that avoids the OneDrive lock on `.next`
#
#   npm run build:local
#
# The project folder lives inside OneDrive. OneDrive keeps handles on files in
# `.next` while syncing them, so `next build` can fail with EBUSY or
# EINVAL readlink while a dev server / sync cycle touches the same folder.
# This script points next.config.ts at `.next-local` (gitignored) so the build
# does not fight OneDrive over the default output folder, while keeping the
# output inside the project so Next's generated route types still resolve
# `next/...` imports.
#
# Override with BUNA_NEXT_DIST_DIR if another folder is preferred (must be a
# relative path inside the project).

$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
if (-not $env:BUNA_NEXT_DIST_DIR) { $env:BUNA_NEXT_DIST_DIR = '.next-local' }

Push-Location $Root
try {
  Write-Host "Build output: $(Join-Path $Root $env:BUNA_NEXT_DIST_DIR)" -ForegroundColor Cyan
  & npm run build
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
