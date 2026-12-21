-- AlterTable
ALTER TABLE "processing_jobs" ADD COLUMN     "fencing_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "finished_at" TIMESTAMPTZ(3),
ADD COLUMN     "last_error_code" VARCHAR(64),
ADD COLUMN     "lease_expires_at" TIMESTAMPTZ(3),
ADD COLUMN     "lease_token" UUID;

-- CreateTable
CREATE TABLE "transcriptions" (
    "id" UUID NOT NULL,
    "feedback_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "generation" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "original_text" VARCHAR(8000) NOT NULL,
    "language" VARCHAR(16) NOT NULL,
    "status" VARCHAR(16) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transcriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_analyses" (
    "id" UUID NOT NULL,
    "feedback_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "generation" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "source_transcript_id" UUID,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "prompt_version" VARCHAR(40) NOT NULL,
    "taxonomy_version" VARCHAR(32) NOT NULL,
    "sentiment" VARCHAR(16) NOT NULL,
    "summary" VARCHAR(500) NOT NULL,
    "complaint_detected" BOOLEAN NOT NULL,
    "complaint_evidence" VARCHAR(300),
    "suggested_priority" VARCHAR(16),
    "suggested_action" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_topics" (
    "analysis_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "sentiment" VARCHAR(16) NOT NULL,
    "evidence" VARCHAR(300) NOT NULL,

    CONSTRAINT "feedback_topics_pkey" PRIMARY KEY ("analysis_id","code")
);

-- CreateTable
CREATE TABLE "complaints" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "feedback_id" UUID NOT NULL,
    "source_analysis_id" UUID NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'NEW',
    "priority" VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_records" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "unit" VARCHAR(16) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "estimated_cost_micros" INTEGER NOT NULL,
    "reported_cost_micros" INTEGER,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "status" VARCHAR(16) NOT NULL DEFAULT 'RESERVED',
    "provider_request_id" VARCHAR(128),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_daily_budgets" (
    "business_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "audio_ms" INTEGER NOT NULL DEFAULT 0,
    "text_chars" INTEGER NOT NULL DEFAULT 0,
    "reserved_cost_micros" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ai_daily_budgets_pkey" PRIMARY KEY ("business_id","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "transcriptions_feedback_id_generation_revision_key" ON "transcriptions"("feedback_id", "generation", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "transcriptions_id_feedback_id_business_id_generation_key" ON "transcriptions"("id", "feedback_id", "business_id", "generation");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_analyses_feedback_id_generation_revision_key" ON "feedback_analyses"("feedback_id", "generation", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_analyses_id_feedback_id_business_id_key" ON "feedback_analyses"("id", "feedback_id", "business_id");

-- CreateIndex
CREATE UNIQUE INDEX "complaints_feedback_id_key" ON "complaints"("feedback_id");

-- CreateIndex
CREATE INDEX "complaints_business_id_status_idx" ON "complaints"("business_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "complaints_feedback_id_business_id_key" ON "complaints"("feedback_id", "business_id");

-- CreateIndex
CREATE INDEX "usage_records_business_id_created_at_idx" ON "usage_records"("business_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "usage_records_job_id_attempt_key" ON "usage_records"("job_id", "attempt");

-- CreateIndex
CREATE INDEX "processing_jobs_status_lease_expires_at_idx" ON "processing_jobs"("status", "lease_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "processing_jobs_id_business_id_key" ON "processing_jobs"("id", "business_id");

-- AddForeignKey
ALTER TABLE "transcriptions" ADD CONSTRAINT "transcriptions_feedback_id_business_id_fkey" FOREIGN KEY ("feedback_id", "business_id") REFERENCES "feedback"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_analyses" ADD CONSTRAINT "feedback_analyses_feedback_id_business_id_fkey" FOREIGN KEY ("feedback_id", "business_id") REFERENCES "feedback"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_analyses" ADD CONSTRAINT "feedback_analyses_source_transcript_id_feedback_id_busines_fkey" FOREIGN KEY ("source_transcript_id", "feedback_id", "business_id", "generation") REFERENCES "transcriptions"("id", "feedback_id", "business_id", "generation") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_topics" ADD CONSTRAINT "feedback_topics_analysis_id_fkey" FOREIGN KEY ("analysis_id") REFERENCES "feedback_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_feedback_id_business_id_fkey" FOREIGN KEY ("feedback_id", "business_id") REFERENCES "feedback"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_source_analysis_id_feedback_id_business_id_fkey" FOREIGN KEY ("source_analysis_id", "feedback_id", "business_id") REFERENCES "feedback_analyses"("id", "feedback_id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_job_id_business_id_fkey" FOREIGN KEY ("job_id", "business_id") REFERENCES "processing_jobs"("id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "processing_jobs" ADD CONSTRAINT "job_state_valid" CHECK ("status" IN ('PENDING','RUNNING','SUCCEEDED','FAILED','CANCELLED'));
ALTER TABLE "processing_jobs" ADD CONSTRAINT "job_lease_valid" CHECK (("status"='RUNNING' AND "lease_token" IS NOT NULL AND "lease_expires_at" IS NOT NULL AND "finished_at" IS NULL) OR ("status"<>'RUNNING' AND "lease_token" IS NULL AND "lease_expires_at" IS NULL));
ALTER TABLE "processing_jobs" ADD CONSTRAINT "job_fencing_valid" CHECK ("fencing_version">=0 AND "attempt_count" BETWEEN 0 AND 3);
ALTER TABLE "transcriptions" ADD CONSTRAINT "transcription_status_valid" CHECK (("status"='READY' AND length(btrim("original_text"))>0) OR ("status"='NO_SPEECH' AND "original_text"=''));
ALTER TABLE "feedback_analyses" ADD CONSTRAINT "analysis_sentiment_valid" CHECK ("sentiment" IN ('POSITIVE','NEGATIVE','NEUTRAL','MIXED','UNKNOWN'));
ALTER TABLE "feedback_analyses" ADD CONSTRAINT "complaint_evidence_required" CHECK ((NOT "complaint_detected" AND "complaint_evidence" IS NULL AND "suggested_priority" IS NULL) OR ("complaint_detected" AND "complaint_evidence" IS NOT NULL AND "suggested_priority" IN ('NORMAL','HIGH')));
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_values_valid" CHECK ("attempt">0 AND "quantity">=0 AND "estimated_cost_micros">=0 AND ("reported_cost_micros" IS NULL OR "reported_cost_micros">=0) AND "status" IN ('RESERVED','SUCCEEDED','FAILED','UNKNOWN'));
ALTER TABLE "ai_daily_budgets" ADD CONSTRAINT "budget_values_valid" CHECK ("attempts">=0 AND "audio_ms">=0 AND "text_chars">=0 AND "reserved_cost_micros">=0);
ALTER TABLE "ai_daily_budgets" ADD CONSTRAINT "budget_business_fk" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT;
INSERT INTO "system_metadata" ("key","value") VALUES ('ai_pipeline_version','1');
