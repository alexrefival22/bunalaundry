# Buna Laundry - backup database PostgreSQL
#
#   npm run db:backup                                  dump + retensi 14 hari + verifikasi arsip
#   npm run db:backup -- -RetentionDays 30             retensi lain
#   powershell -File scripts/backup.ps1 -SkipVerify    lewati pemeriksaan pg_restore -l
#
# Dump memakai format custom (pg_dump -Fc) sehingga bisa di-restore selektif:
#   pg_restore -l backups\buna-20261021-120000.dump           (inspeksi isi arsip)
#   pg_restore -d buna_laundry_restore backups\buna-....dump   (restore ke DB uji)
#
# Penjadwalan harian (Task Scheduler):
#   Program : powershell.exe
#   Argumen : -NoProfile -ExecutionPolicy Bypass -File C:\path\BunaLaundry\scripts\backup.ps1
#   Mulai di: C:\path\BunaLaundry
#
# Kredensial dibaca dari DATABASE_URL di .env (sama seperti scripts/pg.ps1).
# Lokasi pg_dump: %BUNA_PG_HOME%\bin, lalu C:\pgsql\bin, lalu PATH.

param(
  [int]$RetentionDays = 14,
  [string]$OutputDir = '',
  [switch]$SkipVerify
)

$ErrorActionPreference = 'Stop'

$ProjectRoot = Split-Path $PSScriptRoot -Parent
if (-not $OutputDir) { $OutputDir = Join-Path $ProjectRoot 'backups' }
$LogFile = Join-Path $OutputDir 'backup.log'

function Write-Log([string]$Level, [string]$Message) {
  $line = '{0} [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Level, $Message
  if ($Level -eq 'ERROR') {
    Write-Host $line -ForegroundColor Red
  } elseif ($Level -eq 'WARN') {
    Write-Host $line -ForegroundColor Yellow
  } else {
    Write-Host $line -ForegroundColor Green
  }
  try {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
    Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
  } catch {
    Write-Host "Tidak bisa menulis log ke $LogFile" -ForegroundColor Yellow
  }
}

function Find-PgTool([string]$Name) {
  $pgHome = if ($env:BUNA_PG_HOME) { $env:BUNA_PG_HOME } else { 'C:\pgsql' }
  $candidate = Join-Path (Join-Path $pgHome 'bin') "$Name.exe"
  if (Test-Path -LiteralPath $candidate) { return $candidate }
  $onPath = Get-Command "$Name.exe" -ErrorAction SilentlyContinue
  if ($onPath) { return $onPath.Source }
  return $null
}

# ---------------------------------------------------------------- kredensial
$envFile = Join-Path $ProjectRoot '.env'
if (-not (Test-Path -LiteralPath $envFile)) {
  Write-Log 'ERROR' ".env tidak ditemukan di $ProjectRoot; tidak ada DATABASE_URL untuk dibaca."
  exit 1
}

$urlLine = (Select-String -Path $envFile -Pattern '^\s*DATABASE_URL\s*=' | Select-Object -First 1).Line
if (-not $urlLine) {
  Write-Log 'ERROR' 'DATABASE_URL tidak ada di .env.'
  exit 1
}

$url = ($urlLine -split '=', 2)[1].Trim().Trim('"').Trim("'")
if ($url -notmatch '^postgres(?:ql)?://([^:]+):([^@]*)@([^:/]+):(\d+)/([^?\"]+)') {
  Write-Log 'ERROR' 'Format DATABASE_URL tidak dikenali (harus postgresql://user:pass@host:port/db).'
  exit 1
}
$dbUser = [uri]::UnescapeDataString($Matches[1])
$dbPass = [uri]::UnescapeDataString($Matches[2])
$dbHost = $Matches[3]
$dbPort = $Matches[4]
$dbName = $Matches[5]

$pgDump = Find-PgTool 'pg_dump'
if (-not $pgDump) {
  Write-Log 'ERROR' "pg_dump tidak ditemukan. Set BUNA_PG_HOME (sekarang: '$env:BUNA_PG_HOME') atau tambahkan PostgreSQL ke PATH."
  exit 1
}
$pgRestore = Find-PgTool 'pg_restore'

# ---------------------------------------------------------------- dump
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$fileName = "buna-$stamp.dump"
$target = Join-Path $OutputDir $fileName
$started = Get-Date

Write-Log 'INFO' "Mulai backup $dbName@$dbHost`:$dbPort -> $target"

$env:PGPASSWORD = $dbPass
try {
  $dumpOutput = & $pgDump --format=custom --no-owner --no-privileges `
    --host=$dbHost --port=$dbPort --username=$dbUser --file=$target $dbName 2>&1
  $dumpCode = $LASTEXITCODE
} catch {
  $dumpOutput = @($_.Exception.Message)
  $dumpCode = 1
} finally {
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}

if ($dumpCode -ne 0) {
  if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue }
  Write-Log 'ERROR' "pg_dump gagal (exit $dumpCode): $($dumpOutput -join ' | ')"
  exit 1
}

$file = Get-Item -LiteralPath $target
if (-not $file -or $file.Length -le 0) {
  Write-Log 'ERROR' "File dump kosong atau tidak terbentuk: $target"
  exit 1
}
$sizeMb = [math]::Round($file.Length / 1MB, 2)
$seconds = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)
Write-Log 'INFO' "Dump selesai: $fileName ($sizeMb MB, $seconds detik)"

# ---------------------------------------------------------------- verifikasi
if (-not $SkipVerify) {
  if (-not $pgRestore) {
    Write-Log 'WARN' 'pg_restore tidak ditemukan; verifikasi arsip dilewati.'
  } else {
    $listOutput = & $pgRestore --list $target 2>&1
    if ($LASTEXITCODE -ne 0) {
      Write-Log 'ERROR' "Arsip tidak bisa dibaca pg_restore: $($listOutput -join ' | ')"
      exit 1
    }
    $entries = @($listOutput | Where-Object { $_ -and $_ -notmatch '^\s*;' }).Count
    Write-Log 'INFO' "Verifikasi pg_restore -l: $entries entri terbaca."
  }
}

# ---------------------------------------------------------------- retensi
$cutoff = (Get-Date).AddDays(-[math]::Abs($RetentionDays))
$old = @(Get-ChildItem -LiteralPath $OutputDir -Filter 'buna-*.dump' -File |
  Where-Object { $_.LastWriteTime -lt $cutoff })
foreach ($item in $old) {
  Remove-Item -LiteralPath $item.FullName -Force -ErrorAction SilentlyContinue
}
if ($old.Count -gt 0) {
  Write-Log 'INFO' "Retensi $RetentionDays hari: $($old.Count) dump lama dihapus."
} else {
  Write-Log 'INFO' "Retensi $RetentionDays hari: tidak ada dump lama."
}

$remaining = @(Get-ChildItem -LiteralPath $OutputDir -Filter 'buna-*.dump' -File).Count
Write-Log 'INFO' "Backup selesai. $remaining arsip tersimpan di $OutputDir."
exit 0
