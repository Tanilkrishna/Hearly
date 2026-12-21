-- DropIndex
DROP INDEX "consent_records_session_id_key";

-- CreateTable
CREATE TABLE "audio_assets" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "feedback_id" UUID,
    "state" VARCHAR(16) NOT NULL DEFAULT 'STAGED',
    "source_mime" VARCHAR(32) NOT NULL,
    "mime" VARCHAR(32) NOT NULL DEFAULT 'audio/wav',
    "codec" VARCHAR(32) NOT NULL DEFAULT 'pcm_s16le',
    "duration_ms" INTEGER NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "bytes" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "audio_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "audio_assets_session_id_key" ON "audio_assets"("session_id");

-- CreateIndex
CREATE UNIQUE INDEX "audio_assets_feedback_id_key" ON "audio_assets"("feedback_id");

-- CreateIndex
CREATE INDEX "audio_assets_state_expires_at_idx" ON "audio_assets"("state", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "audio_assets_session_id_link_id_key" ON "audio_assets"("session_id", "link_id");

-- CreateIndex
CREATE UNIQUE INDEX "audio_assets_feedback_id_session_id_business_id_key" ON "audio_assets"("feedback_id", "session_id", "business_id");

-- CreateIndex
CREATE UNIQUE INDEX "consent_records_session_id_purpose_key" ON "consent_records"("session_id", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_id_session_id_business_id_key" ON "feedback"("id", "session_id", "business_id");

-- AddForeignKey
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_assets_link_id_business_id_location_id_fkey" FOREIGN KEY ("link_id", "business_id", "location_id") REFERENCES "feedback_links"("id", "business_id", "location_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_assets_session_id_link_id_fkey" FOREIGN KEY ("session_id", "link_id") REFERENCES "feedback_sessions"("id", "link_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_assets_feedback_id_session_id_business_id_fkey" FOREIGN KEY ("feedback_id", "session_id", "business_id") REFERENCES "feedback"("id", "session_id", "business_id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "feedback" DROP CONSTRAINT "feedback_content_valid";
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_content_valid" CHECK (
  ("content_type" = 'RATING' AND "rating" IS NOT NULL AND "written_text" IS NULL)
  OR ("content_type" = 'TEXT' AND "written_text" IS NOT NULL AND length(btrim("written_text")) BETWEEN 1 AND 1000)
  OR ("content_type" = 'VOICE' AND "written_text" IS NULL)
);
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_state_valid" CHECK (("state"='STAGED' AND "feedback_id" IS NULL) OR ("state"='ATTACHED' AND "feedback_id" IS NOT NULL));
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_data_bounds" CHECK ("duration_ms" BETWEEN 250 AND 30000 AND "size_bytes" BETWEEN 8044 AND 960044 AND octet_length("bytes") = "size_bytes" AND "mime"='audio/wav' AND "codec"='pcm_s16le');
INSERT INTO "privacy_notice_versions" ("id","version","locale","purpose","content","effective_at") VALUES
('c2c32bca-ac7c-43ca-ad02-b0407f7e721c','s14-test-v1','en','FEEDBACK_COLLECTION','This is a local test of Hearly. Submit synthetic feedback only. Do not include names, contact details or real customer information. Your test feedback and consent record will be saved in the test database. No AI processing runs in this version. You may leave without submitting.','2026-12-21T00:00:00Z'),
('0d3dff69-2698-4729-9f0a-89de2c14a481','s14-audio-test-v1','en','AUDIO_RECORDING','Optional microphone test: allow microphone capture only for synthetic speech or test sounds. You can play, discard or re-record audio before sending. Sending a voice response stores the normalized test recording privately in the test database. Do not record anyone else or share personal information.','2026-12-21T00:00:00Z');
INSERT INTO "system_metadata" ("key","value") VALUES ('voice_feedback_version','1');
