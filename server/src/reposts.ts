import { Prisma, PrismaClient } from '@prisma/client';

export async function createRepost(db: PrismaClient, userId: number, postId: number, canPost: (user: any) => boolean) {
  return db.$transaction(async tx => {
    const shared = await tx.post.findUniqueOrThrow({ where: { id: postId } });
    const root = shared.originalPostId ? await tx.post.findUniqueOrThrow({ where: { id: shared.originalPostId } }) : shared;
    if (root.archived) throw new Error('post-unavailable');
    const existing = await tx.post.findUnique({ where: { uniq_user_repost: { userId, originalPostId: root.id } } });
    if (existing) return existing;
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    if (!canPost(user)) throw new Error('account-restricted');
    const { id, createdAt, updatedAt, userId: owner, originalPostId, reshareCount, archived, lastSharedAt, lastSharedTargets, ...content } = root;
    const post = await tx.post.create({ data: { ...content, userId, originalPostId: root.id, author: user.fullName || user.handle || String(userId), reshareCount: 0 } });
    await tx.post.update({ where: { id: root.id }, data: { reshareCount: { increment: 1 } } });
    return post;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
