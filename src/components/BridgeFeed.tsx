import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, Linking, AppState, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../store/useAuth';
import { API_BASE_URL } from '../config/api';

type Source = { id: string; title: string };
type Card = { id: string; title: string; url: string; publishedAt: string; source: string };

export default function BridgeFeed() {
  const userId = useAuth(s => s.backendUserId);
  const token = useAuth(s => s.token);
  // Remount on account/session change: old requests cannot populate another account.
  return userId && token ? <AccountBridge key={`${userId}:${token}`} userId={userId} token={token} /> : null;
}

function AccountBridge({ userId, token }: { userId: number; token: string }) {
  const { t, i18n } = useTranslation();
  const tr = i18n.language.startsWith('tr');
  const [sources, setSources] = useState<Source[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const addController = useRef<AbortController | null>(null);
  const storageKey = `viral_bridge_youtube_v1:${userId}`;

  useEffect(() => () => { addController.current?.abort(); }, []);

  async function fetchSource(channel: string, signal: AbortSignal) {
    const response = await fetch(`${API_BASE_URL}/bridge/youtube?channel=${encodeURIComponent(channel)}`, {
      headers: { Authorization: `Bearer ${token}` }, signal,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || 'UPSTREAM_ERROR');
    }
    return response.json() as Promise<{ channel: Source; cards: Omit<Card, 'source'>[] }>;
  }

  function message(reason: unknown) {
    const code = reason instanceof Error ? reason.message : '';
    if (code === 'NOT_CONFIGURED') return t('bridge.notConfigured');
    if (code === 'INVALID_CHANNEL' || code === 'CHANNEL_NOT_FOUND') return t('bridge.invalidChannel');
    return t('bridge.failed');
  }

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey).then(raw => {
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) throw new Error('Invalid sources');
      if (active) setSources(parsed.filter(s => /^UC[\w-]{22}$/.test(s?.id) && typeof s?.title === 'string').slice(0, 10));
    }).catch(() => { if (active) setError(t('bridge.readFailed')); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [storageKey, tr]);

  useEffect(() => {
    if (!ready || !sources.length) { setCards([]); setLoaded(false); return; }
    let active = true;
    let running = false;
    const controller = new AbortController();
    const refresh = async () => {
      if (running || AppState.currentState !== 'active') return;
      running = true;
      const results = await Promise.allSettled(sources.map(async source => {
        const data = await fetchSource(source.id, controller.signal);
        return data.cards.map(card => ({ ...card, source: data.channel.title }));
      }));
      if (active) {
        const fresh = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
        setCards(fresh.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 10));
        const failure = results.find(result => result.status === 'rejected');
        setError(failure?.status === 'rejected' ? message(failure.reason) : '');
        setLoaded(true);
      }
      running = false;
    };
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 10 * 60 * 1000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active = false; controller.abort(); clearInterval(timer); listener.remove(); };
  // Requests are bound to this mounted account and its selected sources.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, ready, tr]);

  async function save(next: Source[]) {
    await AsyncStorage.setItem(storageKey, JSON.stringify(next));
    setSources(next);
  }

  async function add() {
    if (!input.trim() || busy || !ready) return;
    if (sources.length >= 10) { setError(t('bridge.limit')); return; }
    setBusy(true); setError('');
    const controller = new AbortController();
    addController.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const data = await fetchSource(input.trim(), controller.signal);
      if (controller.signal.aborted) return;
      if (!sources.some(s => s.id === data.channel.id)) await save([...sources, data.channel]);
      setInput('');
    } catch (reason) { setError(message(reason)); }
    finally { clearTimeout(timeout); addController.current = null; setBusy(false); }
  }

  return <View style={styles.panel}>
    <Pressable accessibilityRole="button" onPress={() => setOpen(!open)}>
      <Text style={styles.heading}>{t('bridge.title')} · {open ? '−' : '+'}</Text>
      <Text style={styles.hint}>{t('bridge.subtitle')}</Text>
    </Pressable>
    {open && <View>
      <Text style={styles.hint}>{t('bridge.deviceHint')}</Text>
      <TextInput style={styles.input} value={input} onChangeText={setInput} autoCapitalize="none" autoCorrect={false} maxLength={250}
        accessibilityLabel={t('bridge.channel')} placeholder="YouTube @handle / https://youtube.com/channel/..." placeholderTextColor="#999" />
      <Pressable accessibilityRole="button" disabled={busy || !ready} onPress={() => { void add(); }}><Text style={styles.action}>{busy ? '…' : t('bridge.add')}</Text></Pressable>
      {sources.map(source => <View key={source.id} style={styles.row}>
        <Text style={styles.source}>{source.title}</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
          setBusy(true);
          void save(sources.filter(s => s.id !== source.id)).catch(() => setError(t('bridge.saveFailed'))).finally(() => setBusy(false));
        }}><Text style={styles.action}>{t('bridge.remove')}</Text></Pressable>
      </View>)}
    </View>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {cards.slice(0, open ? 10 : 3).map(card => <Pressable key={card.id} accessibilityRole="link" style={styles.card} onPress={() => {
      if (/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(card.url)) void Linking.openURL(card.url).catch(() => setError(t('bridge.openFailed')));
    }}>
      <Text style={styles.hint}>YouTube · {card.source} · {new Date(card.publishedAt).toLocaleDateString(i18n.language)}</Text>
      <Text style={styles.title}>{card.title}</Text>
      <Text style={styles.action}>{t('bridge.open')}</Text>
    </Pressable>)}
    {!cards.length && !!sources.length && !error && <Text style={styles.hint}>{loaded ? (t('bridge.empty')) : (t('bridge.loading'))}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { margin: 12, padding: 14, backgroundColor: '#181818', borderRadius: 14 },
  heading: { color: '#fff', fontSize: 18, fontWeight: '700' },
  hint: { color: '#bbb', fontSize: 12, marginVertical: 5 },
  input: { color: '#fff', borderColor: '#555', borderWidth: 1, borderRadius: 8, padding: 10, marginVertical: 8 },
  action: { color: '#ff6570', paddingVertical: 8, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  source: { color: '#eee', flex: 1 },
  card: { borderTopColor: '#444', borderTopWidth: 1, marginTop: 8, paddingTop: 8 },
  title: { color: '#fff', fontSize: 15 },
  error: { color: '#ff9a9a', marginVertical: 8 },
});
