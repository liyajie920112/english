#!/usr/bin/env bash
set -euo pipefail

if [ $# -ne 1 ]; then
  echo "用法: ./deploy/restore-postgres.sh <backup.sql.gz>"
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY_DIR="$ROOT_DIR/deploy"
BACKUP_FILE="$1"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "备份文件不存在: $BACKUP_FILE"
  exit 1
fi

if [ ! -f "$DEPLOY_DIR/.env" ]; then
  echo "缺少 $DEPLOY_DIR/.env"
  exit 1
fi

source "$DEPLOY_DIR/.env"

echo "即将恢复到数据库: $POSTGRES_DB"
echo "备份文件: $BACKUP_FILE"
echo "警告：恢复会覆盖现有数据，请确认你已手动备份。"

gunzip -c "$BACKUP_FILE" | docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" exec -T postgres \
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"

echo "恢复完成。"
