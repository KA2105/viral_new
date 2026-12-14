BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
ALTER TABLE "User" ADD COLUMN "coverUri" TEXT,
ADD COLUMN "proGiftUntil" TIMESTAMP(3), ADD COLUMN "proGiftLifetime" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "proGiftGrantedBy" INTEGER, ADD COLUMN "subscriptionExpiresAt" TIMESTAMP(3),
ADD COLUMN "purchaseAccountToken" TEXT;
CREATE UNIQUE INDEX "User_purchaseAccountToken_key" ON "User"("purchaseAccountToken");
ALTER TABLE "Post" ADD COLUMN "originalPostId" INTEGER;
ALTER TABLE "Post" ADD CONSTRAINT "Post_originalPostId_fkey" FOREIGN KEY ("originalPostId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "uniq_user_repost" ON "Post"("userId", "originalPostId");
CREATE TABLE "ProPurchase" (
 "id" SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "store" TEXT NOT NULL,
 "originalId" TEXT NOT NULL, "productId" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL,
 "verificationData" TEXT NOT NULL, "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ProPurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "uniq_store_purchase" ON "ProPurchase"("store", "originalId");
CREATE INDEX "ProPurchase_userId_expiresAt_idx" ON "ProPurchase"("userId", "expiresAt");
CREATE TABLE "ViralChain" (
 "id" SERIAL PRIMARY KEY, "creatorId" INTEGER NOT NULL, "title" TEXT NOT NULL, "description" TEXT NOT NULL,
 "isPrivate" BOOLEAN NOT NULL DEFAULT false, "endsAt" TIMESTAMP(3), "archived" BOOLEAN NOT NULL DEFAULT false,
 "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "remindedAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ViralChain_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ViralChain_creatorId_createdAt_idx" ON "ViralChain"("creatorId", "createdAt");
CREATE INDEX "ViralChain_archived_lastActivityAt_idx" ON "ViralChain"("archived", "lastActivityAt");
CREATE TABLE "ChainMember" (
 "id" SERIAL PRIMARY KEY, "chainId" INTEGER NOT NULL, "userId" INTEGER NOT NULL, "parentMemberId" INTEGER,
 "inviteCode" TEXT NOT NULL, "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ChainMember_chainId_fkey" FOREIGN KEY ("chainId") REFERENCES "ViralChain"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "ChainMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ChainMember_inviteCode_key" ON "ChainMember"("inviteCode");
CREATE UNIQUE INDEX "uniq_chain_member" ON "ChainMember"("chainId", "userId");
CREATE INDEX "ChainMember_chainId_parentMemberId_idx" ON "ChainMember"("chainId", "parentMemberId");
COMMIT;
