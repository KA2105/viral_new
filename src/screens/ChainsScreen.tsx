import ChainDetailsModal from '../components/ChainDetailsModal';
import ChainReviewPanel from '../components/ChainReviewPanel';
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, FlatList, ScrollView, Modal, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { memberRequest } from '../store/usePro';
import { useAuth } from '../store/useAuth';
import ChainsPanel from '../components/ChainsPanel';
import AppIcon from '../components/AppIcon';
type Chain = { id: number; title: string; description: string; createdAt: string; memberCount: number; targetMemberCount: number; completedCount: number; successful: boolean; archived: boolean; myMembership: unknown; creator?: { fullName: string; handle: string }; badge?: { count: number } };
export default function ChainsScreen() {
  const id = useAuth(s => s.backendUserId);
  return id ? <AccountChains key={id} /> : null;
}
function AccountChains() {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<Chain[]>([]), [q, setQ] = useState(''), [sort, setSort] = useState('newest'), [status, setStatus] = useState('active');
  const [since, setSince] = useState(''), [until, setUntil] = useState(''), [minimum, setMinimum] = useState('');
  const [filters, setFilters] = useState(false), [create, setCreate] = useState(false), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [page, setPage] = useState(0), [more, setMore] = useState(false), [joining, setJoining] = useState<number | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const generation = useRef(0), alive = useRef(true);
  useEffect(() => () => { alive.current = false; generation.current++; }, []);
  async function load(next = 0) {
    const run = ++generation.current;
    setLoading(true); setError('');
    try {
      const params: Record<string, string> = { q, sort, status, page: String(next), minMembers: minimum || '0' };
      if (since) params.since = since; if (until) params.until = until;
      const query = Object.entries(params).map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(value)).join('&');
      const data = await memberRequest('/chains/explore?' + query);
      if (!alive.current || run !== generation.current) return;
      setItems(previous => next ? [...previous, ...(data.items || [])].filter((c, i, all) => all.findIndex(x => x.id === c.id) === i) : data.items || []);
      setMore(!!data.hasMore); setPage(next);
    } catch { if (alive.current && run === generation.current) { setError(t('chains.filterError')); if (!next) setItems([]); } }
    finally { if (alive.current && run === generation.current) setLoading(false); }
  }
  useEffect(() => { generation.current++; setItems([]); setMore(false); const timer = setTimeout(() => { void load(); }, 300); return () => { clearTimeout(timer); generation.current++; }; }, [q, sort, status, since, until, minimum]);
  async function join(chain: Chain) { setDetail(chain.id); }
  const chip = (label: string, active: boolean, action: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={action} style={[styles.chip, active && styles.selected]}><Text style={[styles.chipText, active && { color: '#E50914' }]}>{label}</Text></Pressable>;
  const row = ({ item }: { item: Chain }) => <View style={styles.card}>
    <View style={styles.row}><Text style={styles.name}>{item.title}</Text>{item.successful && <Text style={styles.success}>{t('chains.successful')}</Text>}</View>
    {!!item.creator && <Text style={styles.meta}>{item.creator.fullName || item.creator.handle}</Text>}
    <Text numberOfLines={3} style={styles.description}>{item.description}</Text>
    <Text style={styles.meta}>{new Date(item.createdAt).toLocaleDateString(i18n.language)} · {t('chains.memberCount', { count: item.memberCount })}</Text>
    <Text style={styles.meta}>{t('chainFlow.progress', { count: item.completedCount, target: item.targetMemberCount })}</Text>
    <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(100, item.completedCount / item.targetMemberCount * 100)}%` }]} /></View>
    {!!item.badge && <Text style={styles.meta}>{t('chains.badges.' + item.badge.count)}</Text>}
    <Pressable onPress={() => setDetail(item.id)}><Text style={styles.startText}>{t('chainFlow.details')}</Text></Pressable>
    {item.archived ? <Text style={styles.meta}>{t('chains.archived')}</Text> : item.myMembership ? <Text style={styles.member}>{t('chains.joined')}</Text> : <Pressable accessibilityRole="button" disabled={joining !== null} style={styles.join} onPress={() => { void join(item); }}><Text style={styles.joinText}>{joining === item.id ? t('common.loading') : t('chains.join')}</Text></Pressable>}
  </View>;
  return <View style={styles.root}>
    <ChainDetailsModal id={detail} onClose={()=>setDetail(null)} onChanged={()=>{void load();}}/><ChainReviewPanel/><View style={styles.header}><Text style={styles.title}>{t('chains.explore')}</Text><Pressable accessibilityRole="button" onPress={() => setCreate(true)} style={styles.start}><AppIcon name="plus" color="#E50914" size={19} /><Text style={styles.startText}>{t('chains.start')}</Text></Pressable></View>
    <View style={styles.searchRow}><TextInput accessibilityLabel={t('chains.search')} placeholder={t('chains.search')} placeholderTextColor="#858B98" value={q} onChangeText={setQ} style={styles.search} /><Pressable accessibilityRole="button" accessibilityLabel={t('chains.filters')} accessibilityState={{ expanded: filters }} style={styles.filterButton} onPress={() => setFilters(!filters)}><AppIcon name="filter" size={23} /></Pressable></View>
    <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false}>{['active','successful','joined','archived','all'].map(v => chip(t('chains.' + v), status === v, () => setStatus(v)))}</ScrollView>
    {filters && <View style={styles.filterPanel}><Text style={styles.label}>{t('chains.sortLabel')}</Text><View style={styles.row}>{['newest','oldest','members'].map(v => chip(t('chains.sort.' + v), sort === v, () => setSort(v)))}</View><View style={styles.row}><TextInput style={styles.date} placeholder={t('chains.since')} placeholderTextColor="#858B98" accessibilityLabel={t('chains.since')} value={since} onChangeText={setSince} autoCapitalize="none" /><TextInput style={styles.date} placeholder={t('chains.until')} placeholderTextColor="#858B98" accessibilityLabel={t('chains.until')} value={until} onChangeText={setUntil} autoCapitalize="none" /></View><TextInput style={styles.search} placeholder={t('chains.minMembers')} accessibilityLabel={t('chains.minMembers')} placeholderTextColor="#858B98" value={minimum} onChangeText={setMinimum} keyboardType="number-pad" /><Pressable onPress={() => { setQ(''); setStatus('active'); setSort('newest'); setSince(''); setUntil(''); setMinimum(''); }}><Text style={styles.startText}>{t('chains.resetFilters')}</Text></Pressable></View>}
    {!!error && <Pressable onPress={() => { void load(); }}><Text accessibilityRole="alert" style={styles.error}>{error} · {t('common.retry')}</Text></Pressable>}
    <FlatList data={items} renderItem={row} keyExtractor={c => String(c.id)} refreshing={loading && page === 0} onRefresh={() => { void load(); }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 30 }} ListEmptyComponent={loading ? <ActivityIndicator color="#E50914" /> : <Text style={styles.meta}>{t('chains.empty')}</Text>} ListFooterComponent={more ? <Pressable style={styles.start} disabled={loading} onPress={() => { void load(page + 1); }}><Text style={styles.startText}>{loading ? t('common.loading') : t('chains.loadMore')}</Text></Pressable> : null} />
    <Modal visible={create} animationType="slide" onRequestClose={() => setCreate(false)} presentationStyle="pageSheet"><SafeAreaView style={styles.root}><View style={styles.header}><Text style={styles.title}>{t('chains.start')}</Text><Pressable onPress={() => { setCreate(false); void load(); }}><Text style={styles.startText}>{t('common.close')}</Text></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}><ChainsPanel initiallyOpen /></ScrollView></SafeAreaView></Modal>
  </View>;
}
const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#F7F7F8' }, header: { padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, title: { fontSize: 21, fontWeight: '700', color: '#171B24' }, start: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }, startText: { color: '#E50914', fontWeight: '600', fontSize: 13, paddingVertical: 8 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, searchRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 8 }, search: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: '#DFE1E6', borderRadius: 8, color: '#171B24', backgroundColor: '#FFF', paddingHorizontal: 12 }, filterButton: { padding: 12 }, chips: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 }, chip: { paddingHorizontal: 11, paddingVertical: 9, borderBottomWidth: 2, borderBottomColor: 'transparent' }, selected: { borderBottomColor: '#E50914' }, chipText: { fontSize: 12, fontWeight: '600', color: '#777D88' }, filterPanel: { padding: 16, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#DFE1E6' }, label: { fontSize: 12, color: '#777D88' }, date: { flex: 1, minHeight: 44, color: '#171B24', borderWidth: 1, borderColor: '#DFE1E6', borderRadius: 8, paddingHorizontal: 10 }, card: { padding: 16, backgroundColor: '#FFF', borderRadius: 10, marginBottom: 12 }, name: { flex: 1, fontSize: 16, fontWeight: '700', color: '#171B24' }, description: { color: '#505766', fontSize: 14, lineHeight: 21, marginVertical: 10 }, meta: { color: '#7C8290', fontSize: 12, marginVertical: 3 }, success: { color: '#20764D', fontSize: 11, fontWeight: '700' }, member: { color: '#20764D', fontSize: 13, fontWeight: '600', paddingVertical: 10 }, track: { height: 4, borderRadius: 2, backgroundColor: '#F0F0F3', marginVertical: 10, overflow: 'hidden' }, fill: { height: 4, backgroundColor: '#E50914' }, join: { minHeight: 42, backgroundColor: '#E50914', borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, joinText: { color: '#FFF', fontWeight: '700', fontSize: 13 }, error: { color: '#BB1824', padding: 16 } });
