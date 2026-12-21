-- CreateTable
CREATE TABLE "feedback_links" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "public_token" VARCHAR(43) NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "disabled_at" TIMESTAMPTZ(3),

    CONSTRAINT "feedback_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "privacy_notice_versions" (
    "id" UUID NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "locale" VARCHAR(8) NOT NULL,
    "purpose" VARCHAR(32) NOT NULL,
    "content" TEXT NOT NULL,
    "effective_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "privacy_notice_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_sessions" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "completed_at" TIMESTAMPTZ(3),
    "language" VARCHAR(8) NOT NULL,

    CONSTRAINT "feedback_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "notice_version_id" UUID NOT NULL,
    "notice_language" VARCHAR(8) NOT NULL,
    "purpose" VARCHAR(32) NOT NULL,
    "decision" BOOLEAN NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMPTZ(3),

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "submission_key" UUID NOT NULL,
    "payload_digest" VARCHAR(64) NOT NULL,
    "content_type" VARCHAR(16) NOT NULL,
    "rating" INTEGER,
    "written_text" VARCHAR(1000),
    "selected_language" VARCHAR(8) NOT NULL,
    "review_status" VARCHAR(16) NOT NULL DEFAULT 'NEW',
    "privacy_state" VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    "generation" INTEGER NOT NULL DEFAULT 0,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_access_tokens" (
    "feedback_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "feedback_access_tokens_pkey" PRIMARY KEY ("feedback_id")
);

-- CreateTable
CREATE TABLE "processing_jobs" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "feedback_id" UUID NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    "idempotency_key" VARCHAR(100) NOT NULL,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "generation" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "processing_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "feedback_links_public_token_key" ON "feedback_links"("public_token");

-- CreateIndex
CREATE INDEX "feedback_links_business_id_created_at_idx" ON "feedback_links"("business_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_links_id_business_id_location_id_key" ON "feedback_links"("id", "business_id", "location_id");

-- CreateIndex
CREATE UNIQUE INDEX "privacy_notice_versions_version_locale_purpose_key" ON "privacy_notice_versions"("version", "locale", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_sessions_token_hash_key" ON "feedback_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "feedback_sessions_link_id_started_at_idx" ON "feedback_sessions"("link_id", "started_at");

-- CreateIndex
CREATE INDEX "feedback_sessions_expires_at_idx" ON "feedback_sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_sessions_id_link_id_key" ON "feedback_sessions"("id", "link_id");

-- CreateIndex
CREATE UNIQUE INDEX "consent_records_session_id_key" ON "consent_records"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_session_id_key" ON "feedback"("session_id");

-- CreateIndex
CREATE INDEX "feedback_business_id_submitted_at_id_idx" ON "feedback"("business_id", "submitted_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_session_id_link_id_key" ON "feedback"("session_id", "link_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_business_id_submission_key_key" ON "feedback"("business_id", "submission_key");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_id_business_id_key" ON "feedback"("id", "business_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_access_tokens_token_hash_key" ON "feedback_access_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "processing_jobs_idempotency_key_key" ON "processing_jobs"("idempotency_key");

-- CreateIndex
CREATE INDEX "processing_jobs_status_available_at_idx" ON "processing_jobs"("status", "available_at");

-- CreateIndex
CREATE UNIQUE INDEX "business_locations_id_business_id_key" ON "business_locations"("id", "business_id");

-- AddForeignKey
ALTER TABLE "feedback_links" ADD CONSTRAINT "feedback_links_location_id_business_id_fkey" FOREIGN KEY ("location_id", "business_id") REFERENCES "business_locations"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_sessions" ADD CONSTRAINT "feedback_sessions_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "feedback_links"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "feedback_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_notice_version_id_fkey" FOREIGN KEY ("notice_version_id") REFERENCES "privacy_notice_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_link_id_business_id_location_id_fkey" FOREIGN KEY ("link_id", "business_id", "location_id") REFERENCES "feedback_links"("id", "business_id", "location_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_session_id_link_id_fkey" FOREIGN KEY ("session_id", "link_id") REFERENCES "feedback_sessions"("id", "link_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_access_tokens" ADD CONSTRAINT "feedback_access_tokens_feedback_id_fkey" FOREIGN KEY ("feedback_id") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_feedback_id_business_id_fkey" FOREIGN KEY ("feedback_id", "business_id") REFERENCES "feedback"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Content and lifecycle constraints, including composite tenant FKs generated above.
ALTER TABLE "feedback_links" ADD CONSTRAINT "public_token_format" CHECK ("public_token" ~ '^[A-Za-z0-9_-]{43}$');
ALTER TABLE "feedback_links" ADD CONSTRAINT "link_disabled_consistency" CHECK ("active" = ("disabled_at" IS NULL));
ALTER TABLE "feedback_sessions" ADD CONSTRAINT "session_expiry_valid" CHECK ("expires_at" > "started_at");
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_content_valid" CHECK (
  ("content_type" = 'RATING' AND "rating" IS NOT NULL AND "written_text" IS NULL)
  OR ("content_type" = 'TEXT' AND "written_text" IS NOT NULL AND length(btrim("written_text")) BETWEEN 1 AND 1000)
);
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_rating_valid" CHECK ("rating" IS NULL OR "rating" BETWEEN 1 AND 5);
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_generation_valid" CHECK ("generation" >= 0);
ALTER TABLE "processing_jobs" ADD CONSTRAINT "job_attempts_valid" CHECK ("attempt_count" >= 0 AND "generation" >= 0);
INSERT INTO "privacy_notice_versions" ("id","version","locale","purpose","content","effective_at") VALUES
('f392a716-eef8-4fb8-b855-11f845dad0e3','s13-test-v1','en','FEEDBACK_COLLECTION','This is a local test of Hearly. Submit synthetic feedback only; do not include names, contact details or real customer information. Your test rating or text and consent record will be saved in the test database. No recordings or AI processing occur in this version. You may leave without submitting.','2026-12-21T00:00:00Z');
INSERT INTO "system_metadata" ("key","value") VALUES ('feedback_collection_version','1');
