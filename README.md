# Hearly
Voice-first feedback for local service businesses. S1.1 development foundation only; no customer feedback, login, AI or production data is enabled.
 
## Local setup
Node 24, pnpm 11.25.0, Docker with Compose. Copy .env.example to .env (local credentials only). 

```sh
pnpm install --frozen-lockfile
docker compose up -d postgres
pnpm db:migrate
pnpm db:generate
pnpm dev
```

Open http://localhost:3000. GET /api/health/live checks the process; GET /api/health/ready checks actual PostgreSQL connectivity and the foundation migration. Neither exposes details. `pnpm worker:check` verifies connection; full job processing is explicitly deferred to S1.5. No authentication or production deployment is implied.

## Verification
```sh
pnpm lint
pnpm typecheck
pnpm test
docker compose --profile test up -d postgres-test
pnpm db:migrate:test
pnpm test:integration
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Integration tests require TEST_DATABASE_URL with a separate hearly_test database (or hearly_test_<suffix>), and fail closed against a matching app database name. Do not set production credentials. The test container is ephemeral, development data uses a named volume. Docker build uses the committed lockfile; run migrations separately before serving.

The baseline scope is in docs/requirements. Reviewed implementation evidence belongs in docs/decisions. No real customer onboarding until the release gate is passed.

## Owner authentication and business onboarding (S1.2)
Generate a unique local authentication secret (see .env.example). Keep it out of version control. Start the local mail catcher with `docker compose up -d postgres mailpit`. Run migrations, then visit /account to register. Open http://localhost:8025 to read verification/reset emails in local development. Use http://localhost:3000 consistently with BETTER_AUTH_URL; mismatched origins are rejected. The local mail catcher is not a production provider. For production use an approved SMTP provider over TLS and a verified HTTPS origin with a high-entropy secret. Never expose Mailpit publicly. The initial pilot supports one owned business and one active location per owner; staff and actual feedback collection are disabled.
