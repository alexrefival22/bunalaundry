# Buna Laundry - local PostgreSQL control script
#
#   npm run db:start     start the local cluster (port 5433)
#   npm run db:stop      stop it
#   npm run db:status    show whether it is running + connectivity check
#
# The cluster lives outside the project folder so OneDrive never syncs the
# database files. Override the location with the BUNA_PG_HOME environment
# variable (e.g. D:\pgsql). Production servers use their own PostgreSQL
# service instead of this script.

param(
  [ValidateSet('start', 'stop', 'restart', 'status')]
  [string]$Action = 'status'
)

$ErrorActionPreference = 'Stop'

$PgHome = if ($env:BUNA_PG_HOME) { $env:BUNA_PG_HOME } else { 'C:\pgsql' }
$Bin = Join-Path $PgHome 'bin'
$DataDir = Join-Path $PgHome 'data'
$LogDir = Join-Path $PgHome 'logs'
$LogFile = Join-Path $LogDir 'server.log'
$Port = 5433

if (-not (Test-Path (Join-Path $Bin 'pg_ctl.exe'))) {
  Write-Host "PostgreSQL tidak ditemukan di $Bin." -ForegroundColor Red
  Write-Host "Set BUNA_PG_HOME ke folder instalasi PostgreSQL Anda, atau pasang PostgreSQL 17." -ForegroundColor Yellow
  exit 1
}
if (-not (Test-Path (Join-Path $DataDir 'PG_VERSION'))) {
  Write-Host "Cluster data belum diinisialisasi di $DataDir." -ForegroundColor Red
  Write-Host "Jalankan initdb terlebih dahulu (lihat README bagian Database)." -ForegroundColor Yellow
  exit 1
}

function Test-Running {
  & (Join-Path $Bin 'pg_ctl.exe') -D $DataDir status *> $null
  return $LASTEXITCODE -eq 0
}

switch ($Action) {
  'start' {
    if (Test-Running) {
      Write-Host "PostgreSQL sudah berjalan di port $Port." -ForegroundColor Green
      break
    }
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
    & (Join-Path $Bin 'pg_ctl.exe') -D $DataDir -l $LogFile -w start
    if ($LASTEXITCODE -eq 0) {
      Write-Host "PostgreSQL berjalan di 127.0.0.1:$Port (log: $LogFile)." -ForegroundColor Green
    } else {
      Write-Host "Gagal menjalankan PostgreSQL. Periksa $LogFile." -ForegroundColor Red
      exit 1
    }
  }
  'stop' {
    if (-not (Test-Running)) {
      Write-Host "PostgreSQL tidak sedang berjalan." -ForegroundColor Yellow
      break
    }
    & (Join-Path $Bin 'pg_ctl.exe') -D $DataDir -m fast -w stop
    Write-Host "PostgreSQL dihentikan." -ForegroundColor Green
  }
  'restart' {
    if (Test-Running) { & (Join-Path $Bin 'pg_ctl.exe') -D $DataDir -m fast -w stop | Out-Null }
    & (Join-Path $Bin 'pg_ctl.exe') -D $DataDir -l $LogFile -w start
    Write-Host "PostgreSQL dimulai ulang di 127.0.0.1:$Port." -ForegroundColor Green
  }
  'status' {
    if (Test-Running) {
      Write-Host "PostgreSQL berjalan (data: $DataDir, port: $Port)." -ForegroundColor Green
      # Ambil kredensial dari DATABASE_URL agar psql tidak meminta password.
      $envFile = Join-Path (Split-Path $PSScriptRoot -Parent) '.env'
      if (Test-Path $envFile) {
        $line = (Select-String -Path $envFile -Pattern '^DATABASE_URL=' | Select-Object -First 1).Line
        if ($line -match '://([^:]+):([^@]+)@([^:/]+):(\d+)/([^?"]+)') {
          $env:PGPASSWORD = $Matches[2]
          & (Join-Path $Bin 'psql.exe') -h $Matches[3] -p $Matches[4] -U $Matches[1] -d $Matches[5] -tAc 'select version();'
          break
        }
      }
      & (Join-Path $Bin 'psql.exe') -h 127.0.0.1 -p $Port -U postgres -d postgres -tAc 'select version();'
    } else {
      Write-Host "PostgreSQL tidak berjalan. Jalankan 'npm run db:start'." -ForegroundColor Yellow
      exit 1
    }
  }
}
