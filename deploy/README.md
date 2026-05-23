# 服务器发布说明（Docker Compose + 宿主机 Nginx）

## 1. 准备环境

- Linux 服务器（建议 Ubuntu 22.04+）
- 已安装 `docker`、`docker compose`、`git`
- 已安装宿主机 `nginx`（公网入口）
- 可选安装 `node 22`、`pnpm 10`（仅当你要开启本地预构建检查时需要）
- 服务器 PostgreSQL 已安装并可访问（本项目不再启动容器 PostgreSQL）

## 2. 初始化部署配置

在项目根目录执行：

```bash
cp deploy/.env.example deploy/.env
cp deploy/env/api.env.example deploy/env/api.env
```

然后编辑：

- `deploy/.env`
- `deploy/env/api.env`

其中 `deploy/env/api.env` 里的 `DATABASE_URL` 为必填项，需指向服务器 PostgreSQL 内网地址。

外部 PostgreSQL 前置要求：

- 已创建目标数据库与账号（如 `english_prod`）。
- 已授予该账号建表/迁移权限（`prisma migrate deploy` 需要）。
- 已放行 Docker 容器来源到 PostgreSQL 的 5432 访问。

> 说明：生产密钥只放这两个文件，不要提交到 Git。

## 3. 首次部署（容器应用）

```bash
chmod +x deploy/deploy.sh
./deploy/deploy.sh
```

如果需要发布前自动拉指定分支（要求工作区无改动）：

```bash
./deploy/deploy.sh dev-style
```

部署后，容器只监听宿主机本地端口：

- Web 容器入口：`127.0.0.1:8081 -> container:80`
- Admin 容器入口：`127.0.0.1:8082 -> container:8080`

## 4. 宿主机 Nginx 反向代理（公网唯一入口）

将示例配置复制到宿主机：

```bash
sudo cp deploy/nginx/host/english.conf.example /etc/nginx/sites-available/english.conf
sudo ln -sf /etc/nginx/sites-available/english.conf /etc/nginx/sites-enabled/english.conf
```

检查并重载：

```bash
sudo nginx -t
sudo systemctl reload nginx
```

示例域名分流：

- `english.liyajie.cn -> http://127.0.0.1:8081`
- `admin.liyajie.cn -> http://127.0.0.1:8082`

## 5. HTTPS（Certbot）

首次签发：

```bash
sudo certbot --nginx -d english.liyajie.cn -d admin.liyajie.cn
```

验证自动续期：

```bash
sudo certbot renew --dry-run
```

## 6. 后续发版

```bash
./deploy/deploy.sh
```

默认会跳过本地 `pnpm install/build`，直接走 Docker 构建，避免重复安装依赖导致发布变慢。

如需在发布前先做一次本地预构建检查，可临时开启：

```bash
LOCAL_PREBUILD=1 ./deploy/deploy.sh
```

## 7. 域名变更流程

1. 修改 DNS 指向当前服务器公网 IP。
2. 修改宿主机 Nginx 站点配置（`server_name` 与反代目标）。
3. 执行 `sudo nginx -t && sudo systemctl reload nginx`。
4. 如域名新增/变更，重新执行 certbot 签发证书。

不需要重建 Docker `nginx` 镜像。

## 8. 数据库备份

数据库备份由服务器 PostgreSQL 平台能力负责（本项目不再提供 PostgreSQL 备份/恢复脚本）。
