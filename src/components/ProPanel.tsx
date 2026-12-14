import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, TextInput, Image, Platform, Linking, Alert } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../store/useAuth';
import { memberRequest, usePro, useProPolicy } from '../store/usePro';
import { purchasePro, restorePro, storeProducts, StoreProduct } from '../services/purchases';
import { API_BASE_URL } from '../config/api';

export default function ProPanel() {
  const id = useAuth(s => s.backendUserId);
  return id ? <AccountProPanel key={id} /> : null;
}
function AccountProPanel() {
  const { t } = useTranslation();
  const policy = useProPolicy();
  const error = usePro(s => s.error);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [target, setTarget] = useState('');
  const [customDate, setCustomDate] = useState('');
  const [giftDays, setGiftDays] = useState('30');
  const [giftMode, setGiftMode] = useState<'days' | 'lifetime' | 'date'>('days');
  const [notice, setNotice] = useState('');
  const storeEnabled = Platform.OS === 'ios' ? policy.stores?.ios : policy.stores?.android;
  const restoreEnabled = Platform.OS === 'ios' ? policy.restoreStores?.ios : policy.restoreStores?.android;
  useEffect(() => {
    let active = true;
    if (open && storeEnabled) storeProducts().then(items => { if (active) setProducts(items); }).catch(() => { if (active) setNotice(t('pro.storeUnavailable')); });
    return () => { active = false; };
  }, [open, storeEnabled, t]);
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true); setNotice('');
    try { await action(); } catch { setNotice(t('pro.actionFailed')); } finally { setBusy(false); }
  }
  async function cover() {
    const result = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1, quality: 0.8 });
    if (result.didCancel) return;
    const asset = result.assets?.[0];
    if (!asset?.uri) throw new Error('image-required');
    const body = new FormData();
    body.append('file', { uri: asset.uri, type: asset.type || 'image/jpeg', name: asset.fileName || 'cover.jpg' } as any);
    const response = await fetch(API_BASE_URL + '/uploads/avatar', { method: 'POST', headers: { Authorization: `Bearer ${useAuth.getState().token}` }, body });
    if (!response.ok) throw new Error('upload-failed');
    const data = await response.json();
    const uri = data.avatarUrl || data.avatarPath || data.url;
    if (!uri) throw new Error('upload-failed');
    await memberRequest('/pro/cover', { coverUri: uri });
    await usePro.getState().refresh();
  }
  async function gift(revoke = false) {
    if (!/^\d+$/.test(target) || Number(target) <= 0) throw new Error('invalid-user');
    const body = revoke ? { revoke: true } : giftMode === 'lifetime' ? { lifetime: true } : giftMode === 'date' ? { until: customDate } : { days: Number(giftDays) };
    await memberRequest('/admin/pro-gifts/' + target, body);
    setNotice(t('pro.giftSaved'));
    if (Number(target) === useAuth.getState().backendUserId) await usePro.getState().refresh();
  }
  const coverUri = policy.coverUri?.startsWith('/') ? API_BASE_URL + policy.coverUri : policy.coverUri;
  return <View style={{ marginVertical: 4 }}>
    {!!coverUri && <Image source={{ uri: coverUri }} style={{ width: '100%', aspectRatio: 2.8, borderRadius: 14, marginBottom: 10 }} resizeMode="cover" />}
    <View style={{ padding: 14, backgroundColor: '#141720', borderRadius: 10 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}>
        <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>{policy.isPro ? 'V · Viral Pro' : 'Viral Pro'} {open ? '−' : '+'}</Text>
        {open && <Text style={{ color: '#bbb', marginTop: 4 }}>{t('pro.chronological')}</Text>}
      </Pressable>
      {open && <View>
        <Text style={{ color: '#eee', lineHeight: 23, marginVertical: 12 }}>{t('pro.benefits')}</Text>
        {policy.gift && <Text style={{ color: '#fff' }}>{t('pro.giftActive')} · {policy.giftLifetime ? t('pro.lifetime') : policy.giftExpiresAt ? new Date(policy.giftExpiresAt).toLocaleDateString() : ''}</Text>}
        {policy.paid && policy.subscriptionExpiresAt && <Text style={{ color: '#fff' }}>{t('pro.renewal')} {new Date(policy.subscriptionExpiresAt).toLocaleDateString()}</Text>}
        {!policy.paid && products.map(product => <Pressable key={product.id} disabled={busy} accessibilityRole="button" onPress={() => { void run(() => purchasePro(product.id)); }}>
          <Text style={{ color: '#ff6570', paddingVertical: 12 }}>{product.id.endsWith('yearly') ? t('pro.yearly') : t('pro.monthly')} · {product.price}</Text>
        </Pressable>)}
        {!products.length && !policy.paid && <Text style={{ color: '#bbb', marginVertical: 8 }}>{t('pro.storeUnavailable')}</Text>}
        <Text style={{ color: '#bbb', marginVertical: 6 }}>{t('pro.terms')}</Text>
        <Pressable disabled={busy || !restoreEnabled} onPress={() => { void run(restorePro); }}><Text style={{ color: '#ff6570', paddingVertical: 10 }}>{t('pro.restore')}</Text></Pressable>
        {!!policy.termsUrl && <Pressable onPress={() => { void Linking.openURL(policy.termsUrl!).catch(() => setNotice(t('pro.actionFailed'))); }}><Text style={{ color: '#ff6570', paddingVertical: 8 }}>{t('pro.termsLink')}</Text></Pressable>}
        {!!policy.privacyUrl && <Pressable onPress={() => { void Linking.openURL(policy.privacyUrl!).catch(() => setNotice(t('pro.actionFailed'))); }}><Text style={{ color: '#ff6570', paddingVertical: 8 }}>{t('pro.privacyLink')}</Text></Pressable>}
        {policy.paid && <Pressable onPress={() => {
          void Linking.openURL(Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions?package=com.viral_new').catch(() => setNotice(t('pro.actionFailed')));
        }}><Text style={{ color: '#ff6570', paddingVertical: 10 }}>{t('pro.manage')}</Text></Pressable>}
        {policy.canSetCover && <Pressable disabled={busy} onPress={() => { void run(cover); }}><Text style={{ color: '#ff6570', paddingVertical: 10 }}>{t('pro.cover')}</Text></Pressable>}
        {!!policy.coverUri && <Pressable disabled={busy} onPress={() => { void run(async () => { await memberRequest('/pro/cover', { coverUri: null }); await usePro.getState().refresh(); }); }}><Text style={{ color: '#ff6570', paddingVertical: 10 }}>{t('pro.removeCover')}</Text></Pressable>}
        {policy.isAdmin && <View style={{ borderTopColor: '#555', borderTopWidth: 1, paddingTop: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>{t('pro.gift')}</Text>
          <TextInput value={target} onChangeText={setTarget} keyboardType="number-pad" placeholder={t('pro.userId')} placeholderTextColor="#aaa" style={{ color: '#fff', borderBottomColor: '#888', borderBottomWidth: 1, padding: 10 }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[7, 30, 90, 365].map(days => <Pressable key={days} onPress={() => { setGiftDays(String(days)); setGiftMode('days'); }}><Text style={{ color: giftMode === 'days' && giftDays === String(days) ? '#ff6570' : '#ccc', padding: 10 }}>{days} {t('pro.days')}</Text></Pressable>)}</View>
          <Pressable onPress={() => setGiftMode('lifetime')}><Text style={{ color: giftMode === 'lifetime' ? '#ff6570' : '#ccc', padding: 10 }}>{t('pro.lifetime')}</Text></Pressable>
          <Pressable onPress={() => setGiftMode('date')}><Text style={{ color: giftMode === 'date' ? '#ff6570' : '#ccc', padding: 10 }}>{t('pro.customDate')}</Text></Pressable>
          {giftMode === 'date' && <TextInput value={customDate} onChangeText={setCustomDate} placeholder="YYYY-MM-DD" placeholderTextColor="#aaa" style={{ color: '#fff', padding: 10 }} />}
          <Pressable disabled={busy} onPress={() => { Alert.alert(t('pro.gift'), target, [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.ok'), onPress: () => { void run(() => gift()); } }]); }}><Text style={{ color: '#ff6570', padding: 10 }}>{t('pro.grant')}</Text></Pressable>
          <Pressable disabled={busy} onPress={() => { Alert.alert(t('pro.revoke'), target, [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.ok'), onPress: () => { void run(() => gift(true)); } }]); }}><Text style={{ color: '#ff6570', padding: 10 }}>{t('pro.revoke')}</Text></Pressable>
        </View>}
        <Pressable disabled={busy} onPress={() => { void run(() => usePro.getState().refresh()); }}><Text style={{ color: '#ff6570', paddingVertical: 10 }}>{t('common.retry')}</Text></Pressable>
      </View>}
      {!!notice && <Text style={{ color: '#fff', marginTop: 10 }}>{notice}</Text>}
      {!!error && open && <Text style={{ color: '#ffb0b0', marginTop: 10 }}>{t('pro.actionFailed')}</Text>}
      {busy && <Text style={{ color: '#fff', marginTop: 10 }}>…</Text>}
    </View>
  </View>;
}
