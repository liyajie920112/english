#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY_DIR="$ROOT_DIR/deploy"
BRANCH="${1:-dev-style}"

cd "$ROOT_DIR"

echo "[1/9] 拉取代码分支: $BRANCH"
git fetch origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "[2/9] 依赖安装"
pnpm install --frozen-lockfile

echo "[3/9] 构建 shared schemas"
pnpm --filter @english/schemas build

echo "[4/9] 构建 api/web/admin-next"
pnpm --filter api-elysia build
pnpm --filter web build
pnpm --filter admin-next build

echo "[5/9] 检查部署环境文件"
if [ ! -f "$DEPLOY_DIR/.env" ]; then
  echo "缺少 $DEPLOY_DIR/.env"
  exit 1
fi
if [ ! -f "$DEPLOY_DIR/env/api.env" ]; then
  echo "缺少 $DEPLOY_DIR/env/api.env"
  exit 1
fi

echo "[6/9] 构建容器镜像"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" build

echo "[7/9] 启动数据库与 Redis"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" up -d postgres redis

echo "[8/9] 执行安全迁移（不会删除现有数据）"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" run --rm api pnpm exec prisma migrate deploy

echo "[9/9] 启动 nginx 与 api"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" up -d api nginx

echo "发布完成。建议烟测："
echo "- http://<服务器IP>/ (web)"
echo "- http://<服务器IP>:8080/ (admin-next)"
echo "- http://<服务器IP>/api/ (api health)"
