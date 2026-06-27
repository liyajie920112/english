#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY_DIR="$ROOT_DIR/deploy"
BRANCH="${1:-}"
LOCAL_PREBUILD="${LOCAL_PREBUILD:-0}"

cd "$ROOT_DIR"

echo "[0/9] 预检查"
if [ -n "$BRANCH" ]; then
  if [ -n "$(git status --porcelain)" ]; then
    echo "检测到未提交改动。为避免覆盖本地文件，已禁止自动切分支/拉代码。"
    echo "请先提交或暂存后再执行，或直接不传分支参数运行。"
    exit 1
  fi
fi

if [ ! -f "$DEPLOY_DIR/.env" ]; then
  echo "缺少 $DEPLOY_DIR/.env"
  exit 1
fi
if [ ! -f "$DEPLOY_DIR/env/api.env" ]; then
  echo "缺少 $DEPLOY_DIR/env/api.env"
  exit 1
fi
if ! grep -q '^CAP_ADMIN_KEY=.\{32,\}$' "$DEPLOY_DIR/.env"; then
  echo "缺少或未正确配置 CAP_ADMIN_KEY（建议至少 32 位）"
  echo "请在 $DEPLOY_DIR/.env 中配置 Cap dashboard 登录密钥。"
  exit 1
fi
if ! grep -q '^DATABASE_URL=postgresql://' "$DEPLOY_DIR/env/api.env"; then
  echo "缺少或未正确配置 DATABASE_URL（需以 postgresql:// 开头）"
  echo "请在 $DEPLOY_DIR/env/api.env 中配置服务器 PostgreSQL 内网连接串。"
  exit 1
fi

if [ -n "$BRANCH" ]; then
  echo "[1/9] 拉取代码分支: $BRANCH"
  git fetch origin
  git checkout "$BRANCH"
  git pull --ff-only origin "$BRANCH"
else
  echo "[1/9] 跳过 git checkout/pull（使用当前工作区）"
fi

if [ "$LOCAL_PREBUILD" = "1" ]; then
  echo "[2/9] 本地依赖安装（LOCAL_PREBUILD=1）"
  pnpm install --frozen-lockfile

  echo "[3/9] 本地构建 shared schemas（LOCAL_PREBUILD=1）"
  pnpm --filter @english/schemas build

  echo "[4/9] 本地构建 api/web/admin-next（LOCAL_PREBUILD=1）"
  pnpm --filter api-elysia build
  pnpm --filter web build
  pnpm --filter admin-next build
else
  echo "[2/9] 跳过本地预构建（LOCAL_PREBUILD=${LOCAL_PREBUILD}）"
  echo "[3/9] 依赖与构建将在 Docker build 阶段完成"
  echo "[4/9] 如需保留旧流程，可用 LOCAL_PREBUILD=1 ./deploy/deploy.sh"
fi

echo "[5/9] 构建容器镜像"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" build

echo "[6/9] 启动 Redis 与 Cap 依赖"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" up -d redis cap-valkey

echo "[7/9] 执行安全迁移（不会删除现有数据）"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" run --rm api pnpm exec prisma migrate deploy

echo "[8/9] 启动 cap、api 与 nginx"
docker compose --env-file "$DEPLOY_DIR/.env" -f "$DEPLOY_DIR/docker-compose.yml" up -d cap api nginx

echo "[9/9] 发布完成，请进行烟测"
echo "- Web:   http://english.liyajie.cn"
echo "- Admin: http://admin.liyajie.cn"
echo "- Cap:   http://<服务器IP>:${CAP_HOST_PORT:-3010} （建议通过宿主机 Nginx 暴露独立域名）"
echo "- API:   http://<服务器IP>/api/"
