import { create } from 'zustand';
import { useAuth } from './useAuth';
import { API_BASE_URL } from '../config/api';

export type ProPolicy = { isPro: boolean; isAdmin: boolean; maxPhotos: number; maxVideoSeconds: number;
  canSetCover: boolean; canStartChain: boolean; showAds: boolean; paid: boolean; gift: boolean;
  giftLifetime: boolean; giftExpiresAt: string | null; subscriptionExpiresAt: string | null;
  coverUri?: string | null; accountToken?: string; termsUrl?: string | null; privacyUrl?: string | null;
  stores?: { android: boolean; ios: boolean }; restoreStores?: { android: boolean; ios: boolean } };
export const FREE_POLICY: ProPolicy = { isPro: false, isAdmin: false, maxPhotos: 5, maxVideoSeconds: 30,
  canSetCover: false, canStartChain: false, showAds: true, paid: false, gift: false,
  giftLifetime: false, giftExpiresAt: null, subscriptionExpiresAt: null };
export async function memberRequest(path: string, body?: unknown, method?: string) {
  const { token } = useAuth.getState();
  if (!token) throw new Error('unauthorized');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch(API_BASE_URL + path, { method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'request-failed');
    return data;
  } finally { clearTimeout(timeout); }
}
export const usePro = create<{ ownerId: number | null; policy: ProPolicy; error: string; refresh: () => Promise<void>; reset: () => void }>((set) => ({
  ownerId: null, policy: FREE_POLICY, error: '',
  reset: () => set({ ownerId: null, policy: FREE_POLICY, error: '' }),
  refresh: async () => {
    const { backendUserId, token } = useAuth.getState();
    if (!backendUserId || !token) { set({ ownerId: null, policy: FREE_POLICY }); return; }
    try {
      const policy = await memberRequest('/pro');
      if (useAuth.getState().backendUserId !== backendUserId || useAuth.getState().token !== token) return;
      set({ ownerId: backendUserId, policy, error: '' });
    } catch (e) {
      if (useAuth.getState().backendUserId === backendUserId) set({ error: e instanceof Error ? e.message : 'request-failed' });
    }
  },
}));
export function useProPolicy() {
  const id = useAuth(s => s.backendUserId);
  const ownerId = usePro(s => s.ownerId);
  const policy = usePro(s => s.policy);
  return ownerId === id ? policy : FREE_POLICY;
}
