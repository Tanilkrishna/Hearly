# Hearly
Voice-first feedback for local service businesses. S1.7 local synthetic-only owner workspace and privacy controls; no real customer collection or live AI provider is enabled.
 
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

## S1.3 local feedback collection
Only use synthetic data. Set `FEEDBACK_SANDBOX_ENABLED=true` in your local .env and keep `BETTER_AUTH_URL` on a loopback HTTP origin (localhost or 127.0.0.1; same port as the app). Do not expose this local server through a tunnel or public proxy. After applying migrations, sign in, edit the business settings, select text and/or rating, enable local test collection, and create a labeled feedback link. Copy it or download its PNG QR. A loopback QR works on the machine hosting the app, not on a separate phone. Open the link in a separate browser session; consent, submit synthetic feedback, and save the receipt. Voice, AI processing, privacy management and production collection are not yet available.

The browser collection test uses an isolated seeded PostgreSQL database; CI prepares the seed with scripts/seed-feedback-test.ts. Do not run the seed against any real dataset.

## S1.4 local voice feedback
Install FFmpeg and FFprobe on the local runtime (the Docker runtime image installs both). Set local synthetic collection as described above, apply the voice migration, and enable VOICE in your business settings. The public page requires affirmative general and audio consent before recording starts. Use the record/stop controls, preview playback, or discard and re-record. Text/rating remain available when enabled. Input is capped at 5 MiB; decoded audio is capped by the business audio limit (default 30 seconds), normalized to mono 16 kHz PCM WAV, and stored in a private PostgreSQL row in this synthetic-only baseline. The production private S3-compatible adapter and hardened media isolation are outstanding. S1.6 adds authenticated owner-only playback; there is no public playback URL. Do not expose the test server, or record real customers.

To delete expired unattached synthetic staging records, run `node --import tsx scripts/cleanup-audio-test.ts` with TEST_DATABASE_URL, FEEDBACK_SANDBOX_ENABLED=true and a loopback BETTER_AUTH_URL exported. The script uses the isolated-test database guard and deletes at most 100 expired staged rows per invocation. Attached audio is not deleted by it. Production scheduled cleanup/retention is not implemented.

## S1.5 synthetic processing worker
Apply all migrations. The runtime worker is disabled by default. To run the **local synthetic** worker, export or set `AI_PIPELINE_MODE=fixture`, `FEEDBACK_SANDBOX_ENABLED=true`, a loopback HTTP BETTER_AUTH_URL, and a loopback PostgreSQL DATABASE_URL named hearly_dev or hearly_test(_suffix). Run `pnpm worker` in a separate terminal, or `pnpm worker --once` to consume at most one available job. `pnpm worker:check` only checks database readiness.

Text fixture analysis uses explicitly limited English/Telugu literal rules; outputs are labelled synthetic-fixture. Unknown audio is deliberately failed with FIXTURE_AUDIO_UNMAPPED rather than pretending it was transcribed. Integration tests inject explicit transcripts keyed to synthetic audio SHA-256. The OpenAI candidate adapter has injected transport only; the worker rejects non-fixture providers. No credentials or live provider dispatch are supported at this stage. All real customer, provider, privacy, storage, security and model-evaluation gates remain open.

## S1.6 owner workspace
Apply the owner workspace migration, sign in and use **Open feedback dashboard** in business settings (or visit /business/inbox). The overview and inbox use actual database rows, not example charts. Default date range is the last 30 local calendar days. Search, method, sentiment, review and complaint filters affect the inbox and export; overview uses dates only. The CSV is limited to 5,000 results and spreadsheet formulas are escaped. The audio endpoint is authenticated and checks ownership, consent, attachment state and expiry on every request.

Corrections append actor-attributed entries without overwriting customer text or original model output. Transcript corrections suppress stale analysis and topics; a subsequent owner sentiment correction is explicitly attributed. Automatic reanalysis of owner corrections is deferred. Complaint transitions and notes are audited independently of the original model output. No real recordings, external provider, deployment or pilot authorized. See ADR-006 and S1.6 verification for limits.

## S1.7 synthetic privacy and hardening
After migrations, local receipt holders can visit /privacy (or follow the receipt link), enter the UUID and private code, view their test review, load its recording, record an idempotent correction, or confirm withdrawal/deletion. The original content is preserved for corrections. Deletion/withdrawal remove live local records only, not prior exports or backups. No real data permitted. Old open feedback sessions must refresh the notice before submission; old AI jobs are cancelled rather than processing under outdated synthetic consent.

```sh
pnpm diagnose              # aggregate read-only diagnostics, exit 2 for stale/overdue work
pnpm maintenance --once    # one bounded retention batch, local sandbox only
pnpm maintenance           # opt-in local recurring retention until stopped
```

For the synthetic HTTP burst only, start the app with the isolated browser test DB, set TEST_DATABASE_URL and DATABASE_URL to the same loopback hearly_test database, set TEST_FEEDBACK_LINK_TOKEN using scripts/seed-feedback-test.ts, and enable local test collection. Run `pnpm diagnose:load`. It writes 10 synthetic reviews and verifies 10 identical retries do not duplicate them. Never run against real data. See ADR-007 and S1.7 verification for outstanding release gates.

## S1.8 local release preparation
`pnpm dev` and `pnpm start` now require the configured loopback origin, a local hearly_dev or hearly_test database, local SMTP, disabled/fixture AI, and applied migrations. The server binds only 127.0.0.1; pass a port matching BETTER_AUTH_URL. The container image is a build artifact, not a public deployment configuration. No external ingress, reverse proxy or tunnel is supported.

```sh
pnpm release:check
pnpm release:check --production  # intentionally fails: production prerequisites are open
pnpm diagnose:restore --synthetic-only  # local test DB admin capability; creates and removes two new synthetic DBs
```

Optional local deletion journal (Linux-tested): create a dedicated private directory (0700) outside the repository and database backup, generate a separate 32-byte hex key, and configure HEARLY_DELETION_LEDGER_DIR and HEARLY_DELETION_LEDGER_KEY. Do not commit the key or journal. Keep the journal outside snapshot rollback. On an offline restore, stop the web app, workers and maintenance, restore the snapshot, configure the same independent journal/key, and run `pnpm release:replay-deletions --offline-confirm` on the restored local database before allowing service. Then run `pnpm release:check`. This replays full-feedback deletion/withdrawal/retention intents, not every retention event, exported file or external copy. Without the journal, never restore an older snapshot into service. See ADR-008 and S1.8 verification for scope and release blockers.
