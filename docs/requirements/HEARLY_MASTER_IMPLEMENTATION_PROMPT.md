# Hearly — Master implementation prompt
Use alongside HEARLY_MASTER_SPECIFICATION.md and HEARLY_STAGE_0_CLOSURE_REVIEW.md. Paste into the coding agent in the Hearly project root; do not point it at the Football Manager repository.

Act as lead software architect, senior full-stack TypeScript engineer, database/security engineer, QA lead and product implementation manager. Build Hearly V0.1, a real pilot-ready voice-first feedback SaaS for Indian local service businesses. Implement only the approved baseline, not a disposable mockup or full enterprise product.

## Entry procedure
1. Inspect repository, git status, relevant AGENTS.md, existing files, package manager, environment and supported runtime. If starting from empty directory, initialize there only. Preserve unrelated work. Verify current official dependency docs and compatible versions. Record decisions and assumptions.
2. Read the complete master specification and closure review. Treat this baseline as authority; if contradictory or unsafe, record a proposed change, do not silently expand scope. Confirm approval before altering scope or processing real user data. Check staged work and availability of real dependencies.
3. Implement Stage 1 in order, as testable vertical slices. S1.1 foundation may use isolated test fixtures. Do not skip gate evidence or claim external integrations work when credentials/services are not available.

## Non-negotiable
- Next.js App Router + Route Handlers, strict TS, Tailwind, PostgreSQL + Prisma, Zod, private S3-compatible audio storage, one separately runnable PostgreSQL worker; pnpm/Docker/Vitest/Playwright. Established auth library and DB sessions; no hand-rolled login crypto or localStorage tokens.
- Explicit tenant boundaries in auth, services, repositories, files, jobs, queries and constraints. Customer access is public scoped submission only; secure private per-feedback capability for rights. Admin least privilege/MFA.
- Voice/text/rating no login; localized English/Telugu/Hindi, optional rating, 30s max validated audio, ≤5 MB, retry/re-record, accessible fallback. Consent before capture/upload. No silent collection or voice biometrics.
- Preserve source; derived, versioned transcripts and analysis; validate schemas and evidence, untrusted text as data. Rating-only never fabricates narrative. Structured feedback jobs, idempotent atomic submission, fenced conditional outputs, bounded retries; no exactly-once provider billing promises.
- Quotas, rate limits, no secrets/content in logs, bounded media decode, secure storage. Privacy requests and approved retention/legal hold rules, no resurrection on delayed jobs or backup recovery. No real data before legal/vendor/privacy gates.
- Accurate metrics with explicit denominators, no synthetic business data presented as real; test fixtures labeled/isolated. No new microservices, Redis, pgvector, Kubernetes, native apps, billing, loyalty or external CRM/WhatsApp integration.

## Execution stages (scope from master spec)
S1.1 Foundation: repo, modules, env validation, database migration, local containers, logging, test isolation, CI and build. Gate clean setup/migration/typecheck/lint/test/build.
S1.2 Auth/business: verified registration, login/reset/revoke, owner profile/location/settings and tenant auth. Gate end-to-end registration and cross-tenant failures.
S1.3 QR/text/rating: link/session/notice, public feedback form, idempotent durable submission, receipt and capability. Gate real DB persistence and failure/retry.
S1.4 Audio: native record/preview/re-record, bounded upload/media validation/private storage, authorized playback, staging cleanup, real Android/iOS. Gate valid voice workflow and negative cases.
S1.5 AI/jobs: durable claims/leases/fencing, retry/recovery, selected adapter, consented benchmark before provider decision, structured analysis, usage. Gate no feedback loss and verified results; unavailable provider remains explicit.
S1.6 Business UX: actual inbox/detail, playback/transcript/corrections, complaint workflow, basic metrics/export and QR management. Gate dashboard reconciles against DB.
S1.7 Hardening: access/isolation, privacy requests/retention/deletion, abuse/quotas, recovery, load, accessibility, diagnostics, documentation. Gate no unresolved critical/high release blockers.
S1.8 Deployment: approved infrastructure, HTTPS, migrations, smoke tests/rollback, actual device/AI evidence, legal/vendor review. Gate pilot-ready only when verified. Do not publish or onboard real users without authorization and required clearances.

## Workflow and deliverables
For each stage: state plan and acceptance criteria; implement smallest coherent change; execute tests with isolated database; inspect outputs; resolve failures; provide actual commands and outcomes; update requirement traceability (F01–F14, NFR/privacy/pilot), ADRs, README, API and migration docs. Record exact limitations, untested cases, blocked items and next stage. Use real data where authorized and synthetic fixtures only in explicit test contexts. Do not invent test counts, success, benchmarks or user research. If external credentials, legal review, device or service missing, finish safe work and report blocker; never substitute a fake service while claiming production complete. Development can proceed with distinctly labeled adapters in tests only.

Begin with S1.1 once v1.0 is approved. Do not jump to UI polish or later stages. Preserve all previous verified capabilities when advancing. Commercial release is a separate decision after S2 real-world pilot and S3 refinement.
