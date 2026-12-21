import { Prisma } from '@prisma/client';

const copies: Record<string, [string, string]> = {
  tr: ['Zincirin onaylandı!', '“{title}” isimli zincirin onaylandı ve Viral’de yayınlandı.'],
  en: ['Your chain has been approved!', 'Your chain “{title}” has been approved and published on Viral.'],
  de: ['Deine Kette wurde genehmigt!', 'Deine Kette „{title}“ wurde genehmigt und auf Viral veröffentlicht.'],
  fr: ['Ta chaîne a été approuvée !', 'Ta chaîne « {title} » a été approuvée et publiée sur Viral.'],
  es: ['¡Tu cadena ha sido aprobada!', 'Tu cadena «{title}» ha sido aprobada y publicada en Viral.'],
  pt: ['A tua cadeia foi aprovada!', 'A tua cadeia “{title}” foi aprovada e publicada no Viral.'],
  ru: ['Твоя цепочка одобрена!', 'Твоя цепочка «{title}» одобрена и опубликована в Viral.'],
  ar: ['تمت الموافقة على سلسلتك!', 'تمت الموافقة على سلسلتك «{title}» ونشرها على Viral.'],
  hi: ['आपकी चेन स्वीकृत हो गई है!', 'आपकी चेन “{title}” स्वीकृत होकर Viral पर प्रकाशित हो गई है।'],
  zh: ['你的接力活动已获批准！', '你的接力活动“{title}”已获批准并在 Viral 上发布。'],
};

export type ChainApprovalNotice = {
  userId: number;
  email: string | null;
  postId: number;
  title: string;
  message: string;
};

export type ChainApprovalDelivery =
  (notice: ChainApprovalNotice) => Promise<void>;

export async function createChainApprovalNotice(
  tx: Prisma.TransactionClient,
  chain: { title: string },
  user: { id: number; email?: string | null; language?: string | null },
  postId: number
): Promise<ChainApprovalNotice> {
  const lang = String(user.language || 'en')
    .toLowerCase().split(/[-_]/)[0];

  const [title, template] = copies[lang] || copies.en;
  const message = template.replace('{title}', () => chain.title);

  await tx.notification.create({
    data: {
      userId: user.id,
      actorUserId: null,
      postId,
      type: 'chain-approved',
      message,
    },
  });

  return {
    userId: user.id,
    email: user.email || null,
    postId,
    title,
    message,
  };
}
