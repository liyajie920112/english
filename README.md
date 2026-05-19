# English Sentence Practice

Monorepo:
- `apps/api-elysia`: ElysiaJS + Prisma + PostgreSQL API
- `apps/web`: Vue3 practice site
- `apps/admin-next`: Vue3 + Naive UI admin panel
- `packages/schemas`: shared Zod schemas (frontend/backend/admin reuse)

## Quick start

1. Install dependencies

```bash
pnpm install
```

2. Configure database

```bash
# edit DATABASE_URL
```

3. Generate Prisma client and migrate

```bash
pnpm --filter api-elysia prisma:generate
pnpm --filter api-elysia prisma:migrate
```

4. Start all apps

```bash
pnpm dev
```

- API: `http://localhost:3000`
- Practice web: `http://localhost:5173`
- Admin Next: `http://localhost:5180`

## 腾讯云短信验证码配置（登录）

在 `apps/api-elysia/.env*` 中配置以下变量：

- `AUTH_SMS_PROVIDER=tencent`
- `AUTH_SMS_ALLOW_TEST_FALLBACK=true|false`
- `TENCENT_SMS_SECRET_ID`
- `TENCENT_SMS_SECRET_KEY`
- `TENCENT_SMS_SDK_APP_ID`
- `TENCENT_SMS_SIGN_NAME`
- `TENCENT_SMS_TEMPLATE_ID_LOGIN`
- `TENCENT_SMS_REGION=ap-guangzhou`

说明：

- `development/test` 可开启 `AUTH_SMS_ALLOW_TEST_FALLBACK=true`，未配置腾讯云时回退 `AUTH_SMS_TEST_CODE`。
- `production` 必须关闭回退（`false`），并完整配置腾讯云参数。
- 短信模板变量顺序需与代码 `TemplateParamSet=[验证码, 有效分钟]` 保持一致。

## 服务器部署（Docker Compose）

已提供可直接使用的部署资产：

- `deploy/docker-compose.yml`
- `deploy/Dockerfile.api`
- `deploy/Dockerfile.nginx`
- `deploy/nginx/nginx.conf`
- `deploy/deploy.sh`
- `deploy/backup-postgres.sh`

快速开始请看：`deploy/README.md`
