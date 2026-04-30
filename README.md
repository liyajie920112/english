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
