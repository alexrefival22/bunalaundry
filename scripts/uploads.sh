#!/usr/bin/env bash
set -euo pipefail

# Usage:
#   bash scripts/uploads.sh backup
#   bash scripts/uploads.sh restore <archive.tar.gz>
#   bash scripts/uploads.sh migrate [legacy_dir]
#
# UPLOAD_DIR must point to the same persistent directory used by the app.
# Default: <project>/storage/uploads

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UPLOAD_DIR="${UPLOAD_DIR:-$ROOT/storage/uploads}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups/uploads}"
ACTION="${1:-backup}"

case "$ACTION" in
  backup)
    if [ ! -d "$UPLOAD_DIR" ]; then
      echo "Direktori upload tidak ditemukan: $UPLOAD_DIR" >&2
      exit 1
    fi
    mkdir -p "$BACKUP_DIR"
    archive="$BACKUP_DIR/uploads-$(date +%Y%m%d-%H%M%S).tar.gz"
    tar -czf "$archive" -C "$UPLOAD_DIR" .
    echo "$archive"
    ;;
  restore)
    archive="${2:-}"
    if [ -z "$archive" ] || [ ! -f "$archive" ]; then
      echo "Usage: bash scripts/uploads.sh restore <archive.tar.gz>" >&2
      exit 1
    fi
    mkdir -p "$UPLOAD_DIR"
    tar -xzf "$archive" -C "$UPLOAD_DIR"
    echo "Dipulihkan ke $UPLOAD_DIR"
    ;;
  migrate)
    legacy="${2:-$ROOT/.next/standalone/public/uploads}"
    if [ ! -d "$legacy" ]; then
      echo "Direktori lama tidak ditemukan: $legacy" >&2
      exit 1
    fi
    if [ "$(cd "$legacy" && pwd -P)" = "$(cd "$UPLOAD_DIR" 2>/dev/null && pwd -P)" ]; then
      echo "Direktori sumber dan tujuan sama; tidak ada yang disalin."
      exit 0
    fi
    mkdir -p "$UPLOAD_DIR"
    cp -an "$legacy"/. "$UPLOAD_DIR"/
    echo "Disalin dari $legacy ke $UPLOAD_DIR"
    ;;
  *)
    echo "Usage: bash scripts/uploads.sh {backup|restore <archive>|migrate [legacy_dir]}" >&2
    exit 1
    ;;
esac