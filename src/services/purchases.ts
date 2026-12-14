import { useEffect } from 'react';
import { AppState, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { useAuth } from '../store/useAuth';
import { memberRequest, usePro } from '../store/usePro';

type Purchase = { store: string; verificationData: string; productId: string; accountToken?: string };
export type StoreProduct = { id: string; price: string };
const native = NativeModules.ViralPurchases;
const inFlight = new Map<string, Promise<void>>();
export async function verifyPurchase(purchase: Purchase) {
  const auth = useAuth.getState();
  if (!auth.token || !auth.backendUserId) return;
  const id = auth.backendUserId;
  const account = usePro.getState().policy.accountToken;
  if (purchase.accountToken && account && purchase.accountToken.toLowerCase() !== account.toLowerCase()) throw new Error('purchase-account-mismatch');
  const key = `${id}:${purchase.store}:${purchase.verificationData}`;
  if (inFlight.has(key)) return inFlight.get(key);
  const task = (async () => {
    await memberRequest('/pro/verify', { store: purchase.store, verificationData: purchase.verificationData });
    await native?.finish(purchase.verificationData);
    if (useAuth.getState().backendUserId === id) await usePro.getState().refresh();
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, task); return task;
}
export async function storeProducts(): Promise<StoreProduct[]> { return native ? native.getProducts() : []; }
export async function purchasePro(productId: string) {
  const accountToken = usePro.getState().policy.accountToken;
  if (!native || !accountToken) throw new Error('store-not-configured');
  if (usePro.getState().ownerId !== useAuth.getState().backendUserId) throw new Error('unauthorized');
  await native.purchase(productId, accountToken);
}
export async function restorePro() {
  if (!native) throw new Error('store-not-configured');
  const purchases: Purchase[] = await native.getPurchases();
  for (const purchase of purchases) await verifyPurchase(purchase);
  await usePro.getState().refresh();
}
export function usePurchaseLifecycle() {
  const userId = useAuth(s => s.backendUserId);
  const token = useAuth(s => s.token);
  useEffect(() => {
    usePro.getState().reset();
    if (!userId || !token) return;
    let active = true;
    const refresh = async () => {
      await usePro.getState().refresh();
      if (active && Platform.OS === 'android' && usePro.getState().policy.restoreStores?.android) {
        try { await restorePro(); } catch { /* Retried on foreground or manual restore. */ }
      }
    };
    const emitter = native ? new NativeEventEmitter(native) : null;
    const update = emitter?.addListener('ViralPurchaseUpdated', (purchase: Purchase) => {
      void verifyPurchase(purchase).catch(e => { if (active) usePro.setState({ error: String(e?.message || 'purchase-failed') }); });
    });
    const error = emitter?.addListener('ViralPurchaseError', e => {
      if (active && e.code !== 'cancelled') usePro.setState({ error: 'store-error' });
    });
    void refresh();
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active = false; update?.remove(); error?.remove(); foreground.remove(); };
  }, [userId, token]);
}
