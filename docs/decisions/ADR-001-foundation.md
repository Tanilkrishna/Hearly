# ADR-001: S1.1 Foundation
Status: implemented source, verification tracked separately.
- Single Next.js application; independent Node worker entrypoint with actual database check. Job execution deferred until S1.5.
- Node 24, Next 16, React 19, Prisma 7 (stable major rather than Prisma 8 release candidate), PostgreSQL 17, Tailwind 4, pnpm lockfile.
- Foundation migration holds a version marker; no premature customer schema. S1.2 implements identity/business persistence.
- Explicit lint and typecheck scripts. API readiness fails closed if configuration or database migration missing.
- Test database separately provisioned and guarded; no prod access. Docker Compose dev services only; production hosting not selected.
