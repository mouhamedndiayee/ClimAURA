#!/bin/bash
# Sauvegarde du cache climatique ARD
# Usage : bash deploy/backup-cache.sh
# Cron exemple (chaque nuit à 2h) :
#   0 2 * * * /opt/ard-kaolack-climat/deploy/backup-cache.sh

set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CACHE="$ROOT/server/cache"
DEST="${BACKUP_DIR:-$ROOT/backups}"
mkdir -p "$DEST"
STAMP=$(date +%Y%m%d_%H%M%S)
ARCHIVE="$DEST/cache_climat_$STAMP.tar.gz"

if [ ! -d "$CACHE" ]; then
  echo "Pas de dossier cache : $CACHE"
  exit 1
fi

tar -czf "$ARCHIVE" -C "$ROOT/server" cache
# garder 14 dernières sauvegardes
ls -1t "$DEST"/cache_climat_*.tar.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "Sauvegarde : $ARCHIVE"
