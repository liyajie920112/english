# English Sentence Practice

Monorepo:
- `apps/api-elysia`: ElysiaJS + Prisma + PostgreSQL API
- `apps/api`: legacy NestJS API (optional, can be removed after migration)
- `apps/web`: Vue3 practice site
- `apps/admin`: Vue3 + Element Plus admin panel
- `packages/schemas`: shared Zod schemas (frontend/backend/admin reuse)

## Quick start

1. Install dependencies

```bash
pnpm install
```

2. Configure database

```bash
cp apps/api-elysia/.env.example apps/api-elysia/.env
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
- Admin: `http://localhost:5174`
