# 服务器发布说明（Docker Compose）

## 1. 准备环境

- Linux 服务器（建议 Ubuntu 22.04+）
- 已安装 `docker`、`docker compose`、`git`
- 可选安装 `node 22`、`pnpm 10`（仅当你要开启本地预构建检查时需要）

## 2. 初始化部署配置

在项目根目录执行：

```bash
cp deploy/.env.example deploy/.env
cp deploy/env/api.env.example deploy/env/api.env
```

然后编辑：

- `deploy/.env`
- `deploy/env/api.env`

其中 `NGINX_HTTP_PORT` 用于控制 nginx 对宿主机暴露端口（默认 `8081`）。

> 说明：生产密钥只放这两个文件，不要提交到 Git。

## 3. 首次部署

```bash
chmod +x deploy/deploy.sh deploy/backup-postgres.sh deploy/restore-postgres.sh
./deploy/deploy.sh
```

如果需要发布前自动拉指定分支（要求工作区无改动）：

```bash
./deploy/deploy.sh dev-style
```

部署完成后访问：

- Web: `http://english.liyajie.cn`（`Host=english.liyajie.cn`）
- Admin Next: `http://admin.liyajie.cn`（`Host=admin.liyajie.cn`）
- API Health: `http://<服务器IP>/api/`

> 如果希望域名直接走 `80` 端口，可在 `deploy/.env` 里设置 `NGINX_HTTP_PORT=80`。

## 4. 后续发版

```bash
./deploy/deploy.sh
```

默认会跳过本地 `pnpm install/build`，直接走 Docker 构建，避免重复安装依赖导致发布变慢。

如需在发布前先做一次本地预构建检查，可临时开启：

```bash
LOCAL_PREBUILD=1 ./deploy/deploy.sh
```

## 5. 数据库备份

手动备份：

```bash
./deploy/backup-postgres.sh
```

恢复（谨慎）：

```bash
./deploy/restore-postgres.sh deploy/backups/postgres/<文件名>.sql.gz
```

## 6. 推荐 cron（每日自动备份）

```bash
0 3 * * * cd /srv/english && /bin/bash ./deploy/backup-postgres.sh >> /var/log/english-backup.log 2>&1
```
