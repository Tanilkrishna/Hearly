CREATE TABLE "customer_corrections" (
  "id" BIGSERIAL PRIMARY KEY,
  "feedback_id" UUID NOT NULL,
  "business_id" UUID NOT NULL,
  "request_key" UUID NOT NULL,
  "text" VARCHAR(1000) NOT NULL CHECK(length(btrim("text"))>0),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("feedback_id","business_id") REFERENCES "feedback"("id","business_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "customer_corrections_feedback_id_request_key_key" ON "customer_corrections"("feedback_id","request_key");
CREATE INDEX "customer_corrections_feedback_id_id_idx" ON "customer_corrections"("feedback_id","id");
CREATE TABLE "privacy_receipts" (
  "token_hash" VARCHAR(64) PRIMARY KEY,
  "receipt_id" UUID NOT NULL,
  "action" VARCHAR(16) NOT NULL CHECK("action" IN ('DELETE','WITHDRAW')),
  "completed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "privacy_receipts_expires_at_idx" ON "privacy_receipts"("expires_at");
CREATE TABLE "request_quotas" (
  "key" VARCHAR(96) PRIMARY KEY,
  "count" INTEGER NOT NULL CHECK("count">0),
  "expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "request_quotas_expires_at_idx" ON "request_quotas"("expires_at");
CREATE INDEX "feedback_submitted_at_id_idx" ON "feedback"("submitted_at","id");
INSERT INTO "system_metadata" ("key","value") VALUES ('hardening_version','1');
