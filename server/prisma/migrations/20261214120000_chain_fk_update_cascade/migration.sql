BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';

ALTER TABLE "Post" DROP CONSTRAINT "Post_chainId_fkey";
ALTER TABLE "Post" ADD CONSTRAINT "Post_chainId_fkey" FOREIGN KEY ("chainId") REFERENCES "ViralChain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ChainCompletion" DROP CONSTRAINT "ChainCompletion_chainId_fkey";
ALTER TABLE "ChainCompletion" ADD CONSTRAINT "ChainCompletion_chainId_fkey" FOREIGN KEY ("chainId") REFERENCES "ViralChain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ChainCompletion" DROP CONSTRAINT "ChainCompletion_userId_fkey";
ALTER TABLE "ChainCompletion" ADD CONSTRAINT "ChainCompletion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ChainMedia" DROP CONSTRAINT "ChainMedia_userId_fkey";
ALTER TABLE "ChainMedia" ADD CONSTRAINT "ChainMedia_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;