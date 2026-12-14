BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
ALTER TABLE "ViralChain" ADD COLUMN "targetMemberCount" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "ViralChain" ADD CONSTRAINT "ViralChain_targetMemberCount_check" CHECK ("targetMemberCount" BETWEEN 2 AND 1000000);
COMMIT;
