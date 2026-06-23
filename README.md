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

## 腾讯云语音合成配置

腾讯云 TTS 复用 `TENCENT_SMS_SECRET_ID`、`TENCENT_SMS_SECRET_KEY` 和
`TENCENT_SMS_REGION`，并通过以下 JSON 环境变量配置 admin 可选音色：

```env
TENCENT_TTS_VOICES=[{"value":"101001","label":"英文女声"},{"value":"101002","label":"英文男声"}]
```

- `value` 为腾讯云基础语音合成的 `VoiceType`。
- 数组第一项作为默认音色。
- 未配置有效音色时，admin 不显示“腾讯云语音合成”选项。
- 合成固定使用英文、MP3、16kHz，并将结果缓存到现有 COS。
