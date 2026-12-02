#!/usr/bin/env bash
# Nightly backup: takes the planner data (from the private GitHub data repo if
# GITHUB_TOKEN is set in .env, otherwise this server's data/state.json),
# compresses it, ENCRYPTS it with BACKUP_PASSPHRASE (from .env, inside the
# container), keeps 30 days locally, and pushes a copy to OneDrive via rclone
# (the same "onedrive" remote the other backups use).
# Restoring: see ops/RESTORE.md.
#
#   25 4 * * * /root/outage-planner/ops/state-backup.sh >> /var/log/outage-planner-backup.log 2>&1

set -euo pipefail

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJECT_DIR=$(dirname -- "$SCRIPT_DIR")
COMPOSE_FILE="$PROJECT_DIR/docker-compose.yml"
BACKUP_DIR="$PROJECT_DIR/backups"
RETENTION_DAYS=30
RCLONE_REMOTE="onedrive:claude/outage-planner-backups"

FILENAME="outage_$(date +%Y%m%d_%H%M%S).json.gz.enc"
OUT="$BACKUP_DIR/$FILENAME"

mkdir -p "$BACKUP_DIR"
umask 077

compose() { docker compose -f "$COMPOSE_FILE" "$@"; }
# Use the running container if the web server is up; otherwise a throwaway one
# (the app itself is on GitHub Pages, so the server doesn't have to be running).
if [ -n "$(compose ps -q --status running outage-planner 2>/dev/null)" ]; then
  node_in() { compose exec -T outage-planner node "$@"; }
else
  node_in() { compose run --rm -T --no-deps outage-planner node "$@"; }
fi
trap 'rm -f "$OUT"' ERR

node_in server/snapshot.mjs \
  | gzip \
  | node_in server/backup-crypto.mjs encrypt \
  > "$OUT"

if [ ! -s "$OUT" ]; then
  echo "Backup produced an empty file — aborting." >&2
  rm -f "$OUT"; exit 1
fi

# Prove it opens with the current passphrase before it leaves this machine.
node_in server/backup-crypto.mjs decrypt < "$OUT" | gunzip -t

rclone copy "$OUT" "$RCLONE_REMOTE/"

find "$BACKUP_DIR" -name 'outage_*.json.gz.enc' -mtime "+$RETENTION_DAYS" -delete
rclone delete --min-age "${RETENTION_DAYS}d" "$RCLONE_REMOTE/"

echo "Backed up (encrypted) to $OUT and $RCLONE_REMOTE/$FILENAME"
