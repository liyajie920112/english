#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY_DIR="$ROOT_DIR/deploy"
BACKUP_DIR="$DEPLOY_DIR/backups/postgres"
STAMP="$(date +%F_%H%M%S)"

mkdir -p "$BACKUP_DIR"

if [ ! -f "$DEPLOY_DIR/.env" ]; then
  echo "缺少 $DEPLOY_DIR/.env"
  exit 1
fi

source "$DEPLOY_DIR/.env"

OUT_FILE="$BACKUP_DIR/${POSTGRES_DB}_${STAMP}.sql.gz"

docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip > "$OUT_FILE"

echo "备份完成: $OUT_FILE"

# 仅保留最近 14 天
find "$BACKUP_DIR" -type f -name "*.sql.gz" -mtime +14 -delete
