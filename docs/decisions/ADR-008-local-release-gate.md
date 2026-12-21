# ADR-008 — Local release preparation (not pilot authorization)

## Decision
Preserve the local synthetic-only architecture. Public startup and real AI dispatch are not approved. The standard start/dev commands validate the local runtime, migrations and any configured deletion journal before binding to 127.0.0.1. Production readiness is deliberately false. No outward-facing ingress or actual deployment is created.

## Admission control
Use one in-process FIFO admission gate for the serializable feedback write helper: one active operation, at most 64 queued, 2.5-second queue deadline. Backpressure returns HTTP 429. Existing transaction retries, tenant checks, uniqueness and idempotency remain; the gate is a local optimization, not a cross-process lock or distributed rate limit. Sessions share the serializable helper. Benchmark latency locally; do not infer a production SLO.

## Restore protocol
The optional journal is a prototype of independent deletion-intent durability. A capability-authorized full deletion/withdrawal or full-feedback retention writes a canonical, HMAC-signed intent (feedback/business/session UUIDs, reason and timestamp) before the PostgreSQL transaction deletes rows. File and directory fsync plus atomic no-overwrite publication protect completed writes on tested Linux filesystems. A DB failure after journal publication leaves a replayable authorized intent. Entries contain no audio, review text or access code. Replay verifies signatures and exact resource scope, removes dependencies using the normal purge path, handles an older session-only snapshot, and is idempotent. Startup/readiness rejects a stale database when the journal is configured. Stop all writers and serving before restoring/replaying. Do not use a restored older snapshot with the journal disabled.

The journal is bounded (10,000 entries at read), optional, and local. HMAC authenticity does not prove completeness, prevent removal/rollback, provide WORM storage, or protect against an attacker with the key. An authorized pending intent is not automatically applied to a live database until an offline replay (or request retry); readiness indicates unresolved rows. No guarantee for lost keys, external objects, exports, expired audio-only retention, partial restores, power loss on untested filesystems, or Windows directory fsync. Production requires an independent durable append-only ledger with completeness checkpointing, key management, retention policy, tested disaster recovery and monitoring. This does not establish compliance or secure erasure.

## Before pilot release
- Choose and authorize actual infrastructure, HTTPS ingress, private storage and deletion propagation; verify credentials, least privilege, backups, restoration, rollback and operational alerts.
- Approve privacy notices, retention, legal holds, grievance/access procedures and vendor terms; never collect real reviews before approval.
- Run physical Android/iOS browser recording, permission, interruption, low bandwidth and accessible UX journeys.
- Obtain consented evaluation audio (not production reviews): balanced English/Telugu/Hindi and code-switching, varying noise, accents and short recording lengths. Independently label human transcripts and sentiment/topics/complaints; fix benchmark protocol before evaluating. Compare candidate WER/CER by language, macro-F1, complaint recall, topic precision, failures, p50/p95 processing latency and actual cost. Keep disjoint tuning/evaluation sets. Agree thresholds and vendor/data-handling approval before any live call.
- Repeat load at target concurrency and duration with database reconciliation, worker backlog, retries, resource budgets; exercise disaster-recovery RPO/RTO and rollback.
- Final pilot decision requires explicit user authorization and verified release evidence. Local success is not production readiness.
