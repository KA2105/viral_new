import { create } from 'zustand';
export function parseChainInvite(value: string): { chainId: number; inviteCode: string } | null {
  const match = value.trim().match(/^(?:viral:\/\/chain\/|https:\/\/(?:viral-new\.onrender\.com|(?:www\.)?viralnetwork\.app)\/chain\/|)([1-9]\d*)(?:\?invite=|:)([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i);
  if (!match || !Number.isSafeInteger(Number(match[1]))) return null;
  return { chainId: Number(match[1]), inviteCode: match[2] };
}
export const useChainInvite = create<{ pending: string; setPending: (value: string) => void }>(set => ({ pending: '', setPending: pending => set({ pending }) }));
