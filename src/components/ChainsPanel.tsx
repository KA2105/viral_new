import ChainMediaPicker from './ChainMediaPicker';
import ChainDetailsModal from './ChainDetailsModal';
import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, Switch, Share } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../store/useAuth';
import { memberRequest, useProPolicy } from '../store/usePro';
import { API_BASE_URL } from '../config/api';
import { parseChainInvite, useChainInvite } from '../services/chainInvites';

export default function ChainsPanel({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const id = useAuth(s => s.backendUserId);
  return id ? <AccountChains key={id} initiallyOpen={initiallyOpen} /> : null;
}
function AccountChains({ initiallyOpen }: { initiallyOpen: boolean }) {
  const { t } = useTranslation();
  const userId = useAuth(s => s.backendUserId);
  const policy = useProPolicy();
  const [open, setOpen] = useState(initiallyOpen);
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [detail,setDetail] = useState<number|null>(null), [detailInvite,setDetailInvite] = useState(''), [proofType,setProofType] = useState('text'), [accepted,setAccepted] = useState(false), [media,setMedia] = useState<string[]>([]), [mediaBusy,setMediaBusy] = useState(false);
  const [target, setTarget] = useState('10');
  const [description, setDescription] = useState('');
  const [isPrivate, setPrivate] = useState(false);
  const [endsAt, setEndsAt] = useState('');
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useChainInvite(s => s.pending);
  useEffect(() => { if (pending) { setInvite(pending); setOpen(true); useChainInvite.getState().setPending(''); } }, [pending]);
  const refresh = async () => { const data = await memberRequest('/chains'); setItems(data.items || []); };
  useEffect(() => { let active = true; if (open) memberRequest('/chains').then(data => { if (active) setItems(data.items || []); }).catch(() => { if (active) setMessage(t('chains.failed')); }); return () => { active = false; }; }, [open, t]);
  async function run(action: () => Promise<unknown>) {
    if (busy || mediaBusy) return;
    setBusy(true); setMessage('');
    try { await action(); await refresh(); } catch (e: any) {
      setMessage(t('chains.errors.' + e?.message, { defaultValue: t('chains.failed') }));
    } finally { setBusy(false); }
  }
  const button = (label: string, action: () => void) => <Pressable disabled={busy || mediaBusy} accessibilityRole="button" onPress={action}><Text style={{ color: '#E50914', fontWeight: '600', paddingVertical: 10 }}>{label}</Text></Pressable>;
  const inputStyle = { color: '#222', borderColor: '#bbb', borderWidth: 1, borderRadius: 8, padding: 10, marginVertical: 6 };
  return <View style={{ backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, marginTop: 4, borderWidth: 1, borderColor: '#ddd' }}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)}><Text style={{ color: '#222', fontSize: 15, fontWeight: '700' }}>{t('chains.title')} {open ? '−' : '+'}</Text>{open && <Text style={{ color: '#666', marginTop: 5 }}>{t('chains.subtitle')}</Text>}</Pressable>
    {open && <View>
      <TextInput accessibilityLabel={t('chains.invite')} value={invite} onChangeText={setInvite} autoCapitalize="none" placeholder={t('chains.invite')} placeholderTextColor="#777" style={inputStyle} />
      {button(t('chains.joinInvite'), () => { void run(async () => {
        const parsed = parseChainInvite(invite);
        if (!parsed) throw new Error('invite-required');
        setDetailInvite(parsed.inviteCode); setDetail(parsed.chainId);
      }); })}
      {policy.canStartChain ? <View>
        <Text style={{ color: '#222', fontWeight: '700', marginVertical: 8 }}>{t('chains.start')}</Text>
        <TextInput value={title} onChangeText={setTitle} maxLength={100} placeholder={t('chains.name')} placeholderTextColor="#777" style={inputStyle} />
        <TextInput value={description} onChangeText={setDescription} multiline maxLength={3000} placeholder={t('chains.description')} placeholderTextColor="#777" style={inputStyle} />
        <Text style={{ color: "#555", fontSize: 12, marginTop: 8 }}>{t("chainFlow.goal")}</Text>
        <TextInput value={target} onChangeText={setTarget} keyboardType="number-pad" accessibilityLabel={t("chainFlow.goal")} placeholder={t("chainFlow.goal")} placeholderTextColor="#777" style={inputStyle} />
        <Text style={{ color: "#666", fontSize: 12 }}>{t("chainFlow.successHint")}</Text>
        <Text style={{ color: "#555", fontSize: 12, marginTop: 8 }}>{t("chains.endDate")}</Text>
        <TextInput value={endsAt} onChangeText={setEndsAt} autoCapitalize="none" placeholder={t('chains.endDate')} placeholderTextColor="#777" style={inputStyle} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ color: '#222' }}>{t('chains.private')}</Text><Switch value={isPrivate} onValueChange={setPrivate} /></View>
        <Text style={{color:'#333',fontWeight:'700',marginTop:10}}>{t('chainFlow.proofType')}</Text><View style={{flexDirection:'row',gap:16}}>{['text','photo','video'].map(type=><Pressable key={type} onPress={()=>setProofType(type)}><Text style={{color:proofType===type?'#E50914':'#777',paddingVertical:12}}>{t('chainFlow.'+type)}</Text></Pressable>)}</View><Text style={{color:'#555'}}>{t('chainFlow.launchMedia')}</Text><ChainMediaPicker ids={media} onChange={setMedia} onBusy={setMediaBusy}/><Text style={{color:'#666',fontSize:12,lineHeight:19,marginVertical:10}}>{t('chainFlow.rules')}</Text><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Switch value={accepted} onValueChange={setAccepted}/><Text style={{color:'#333',flex:1}}>{t('chainFlow.ownerConsent')}</Text></View><Text style={{color:'#A96800',fontSize:12,marginVertical:8}}>{t('chainFlow.pendingHint')}</Text>
        {button(t('chains.start'), () => { void run(async () => { await memberRequest('/chains', { title, description, proofType, mediaIds:media, rulesAccepted:accepted, targetMemberCount: Number(target), isPrivate, endsAt: endsAt.trim() || undefined }); setTitle(''); setDescription(''); }); })}
      </View> : <Text style={{ color: '#666', marginVertical: 8 }}>{t('chains.proRequired')}</Text>}
      {button(t('chains.refresh'), () => { void run(async () => {}); })}
      {items.map(chain => <View key={chain.id} style={{ borderTopColor: '#ddd', borderTopWidth: 1, paddingVertical: 12 }}>
        <Text style={{ color: '#222', fontWeight: '700' }}>{chain.title} {chain.archived ? '· ' + t('chains.archived') : ''}</Text>
        <Text style={{ color: '#555', marginVertical: 6 }}>{chain.description}</Text>
        <Text style={{ color: '#666' }}>{t('chainFlow.progress',{count:chain.completedCount,target:chain.targetMemberCount})}{chain.badge ? ' · ' + t('chains.badges.' + chain.badge.count) : ''}</Text>
        {button(t('chainFlow.details'),()=>{setDetailInvite('');setDetail(chain.id);})}
        <Text style={{color:'#A96800',fontSize:12}}>{t('chainFlow.'+chain.moderationStatus)}</Text>
        {!chain.archived && chain.moderationStatus === 'approved' && !chain.myMembership && !chain.isPrivate && button(t('chains.join'), () => { void run(async () => { setDetailInvite(''); setDetail(chain.id); }); })}
        {!chain.archived && chain.myMembership && <Text style={{ color: '#666', marginTop: 6 }}>{t('chains.remaining')}: {chain.myMembership.remainingInvites ?? 3}</Text>}
        {!chain.archived && chain.myMembership && (chain.myMembership.remainingInvites ?? 3) > 0 && button(t('chains.share'), () => { void Share.share({ message: `${chain.title}\n${API_BASE_URL}/chain/${chain.id}?invite=${chain.myMembership.inviteCode}\nviral://chain/${chain.id}?invite=${chain.myMembership.inviteCode}` }).catch(() => setMessage(t('chains.failed'))); })}
        {!chain.archived && chain.creatorId === userId && button(t('chains.archive'), () => { void run(async () => { await memberRequest('/chains/' + chain.id + '/archive', {}); }); })}
      </View>)}
      {!!message && <Text style={{ color: '#B00020', marginTop: 8 }}>{message}</Text>}
      <ChainDetailsModal id={detail} invite={detailInvite} onClose={()=>setDetail(null)} onChanged={()=>{void refresh();}}/>
      {busy && <Text>…</Text>}
    </View>}
  </View>;
}
