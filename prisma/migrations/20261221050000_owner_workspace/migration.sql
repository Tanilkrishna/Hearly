CREATE TABLE "owner_actions" (
  "id" BIGSERIAL PRIMARY KEY,
  "business_id" UUID NOT NULL,
  "feedback_id" UUID NOT NULL,
  "actor_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "generation" INTEGER NOT NULL,
  "kind" VARCHAR(24) NOT NULL,
  "value" VARCHAR(8000) NOT NULL,
  "prior_value" VARCHAR(24),
  "note" VARCHAR(500),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("feedback_id","business_id") REFERENCES "feedback"("id","business_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "owner_action_valid" CHECK ("generation">=0 AND (
    ("kind"='REVIEW' AND "value" IN ('NEW','REVIEWED')) OR
    ("kind"='COMPLAINT' AND "value" IN ('NEW','ACKNOWLEDGED','IN_PROGRESS','RESOLVED','DISMISSED')) OR
    ("kind"='SENTIMENT' AND "value" IN ('POSITIVE','NEGATIVE','NEUTRAL','MIXED','UNKNOWN')) OR
    ("kind"='TRANSCRIPT' AND length(btrim("value"))>0)
  ))
);
CREATE INDEX "owner_actions_feedback_id_generation_kind_id_idx" ON "owner_actions"("feedback_id","generation","kind","id");
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_review_status_valid" CHECK ("review_status" IN ('NEW','REVIEWED'));
ALTER TABLE "complaints" ADD CONSTRAINT "complaint_status_valid" CHECK ("status" IN ('NEW','ACKNOWLEDGED','IN_PROGRESS','RESOLVED','DISMISSED'));
INSERT INTO "system_metadata" ("key","value") VALUES ('owner_workspace_version','1');
