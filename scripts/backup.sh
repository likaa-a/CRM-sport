#!/bin/sh
set -eu
# Run from repository root. Set BACKUP_DIR to a private, encrypted filesystem.
: "${BACKUP_DIR:?Set BACKUP_DIR}"
umask 077
mkdir -p "$BACKUP_DIR"
backup="$BACKUP_DIR/sektsiya-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose exec -T db pg_dump -U sektsiya -d sektsiya -Fc > "$backup"
test -s "$backup"
printf 'Database backup saved: %s\n' "$backup"
printf 'Back up the private_files volume with the same retention policy.\n'
