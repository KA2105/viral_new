BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
CREATE TABLE "AdCampaign" ("id" SERIAL PRIMARY KEY,"brand" TEXT NOT NULL,"title" TEXT NOT NULL,"body" TEXT NOT NULL,"mediaIds" TEXT NOT NULL DEFAULT '[]',"destinationUrl" TEXT NOT NULL,"active" BOOLEAN NOT NULL DEFAULT FALSE,"startsAt" TIMESTAMP(3),"endsAt" TIMESTAMP(3),"createdBy" INTEGER NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL);
CREATE INDEX "AdCampaign_active_startsAt_endsAt_idx" ON "AdCampaign"("active","startsAt","endsAt");
COMMIT;
