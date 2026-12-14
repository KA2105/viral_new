import React, { useState } from 'react';
import { View, Text, Pressable, Image, ActivityIndicator } from 'react-native';
import Video from 'react-native-video';
import { launchImageLibrary } from 'react-native-image-picker';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../store/useAuth';
import { useProPolicy } from '../store/usePro';
import { API_BASE_URL } from '../config/api';
export function ChainMediaView({ ids = [], kinds = {}, invite = '', feed = false }: { ids: string[]; kinds?: Record<string,string>; invite?:string; feed?:boolean }) {
  const token = useAuth(s => s.token);
  return <View>{ids.map(id => kinds[id] === 'video' ? <Video key={id} source={{ uri: API_BASE_URL + '/chains/media/' + id + (invite?'?invite='+encodeURIComponent(invite):''), headers: { Authorization: 'Bearer ' + token } }} controls paused resizeMode="contain" style={{ width: '100%', aspectRatio: 16/9, backgroundColor:'#0B0C10', borderRadius:feed?16:0, marginVertical:8 }} /> : <Image key={id} source={{ uri: API_BASE_URL + '/chains/media/' + id + (invite?'?invite='+encodeURIComponent(invite):''), headers: { Authorization: 'Bearer ' + token } }} resizeMode="contain" style={{ width:'100%', aspectRatio:16/9, backgroundColor:feed?'#0B0C10':'#EEE', borderRadius:feed?16:0, marginVertical:8 }} />)}</View>;
}
export default function ChainMediaPicker({ ids, onChange, onBusy, requiredType, maxPhotos, maxVideoSeconds }: { ids: string[]; onChange: (ids:string[])=>void; onBusy: (busy:boolean)=>void; requiredType?: string; maxPhotos?:number; maxVideoSeconds?:number }) {
  const {t} = useTranslation(), policy = useProPolicy(), token = useAuth(s=>s.token);
  const photoLimit=Math.min(policy.maxPhotos,maxPhotos??policy.maxPhotos),videoLimit=Math.min(policy.maxVideoSeconds,maxVideoSeconds??policy.maxVideoSeconds);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[kinds,setKinds]=useState<Record<string,string>>({});
  async function pick(type:'photo'|'video') {
    if(busy)return;setBusy(true);onBusy(true);setError('');
    try {
      const result=await launchImageLibrary({mediaType:type,selectionLimit:type==='photo'?photoLimit:1});
      if(result.didCancel)return;if(result.errorCode)throw Error();
      const assets=result.assets||[];if(type==='video'&&assets.some(a=>typeof a.duration==='number'&&a.duration>videoLimit))throw Error();if(!assets.length||assets.length>photoLimit)throw Error();
      const next:string[]=[], nextKinds:Record<string,string>={};
      for(const asset of assets){if(!asset.uri)throw Error();const data=new FormData();data.append('file',{uri:asset.uri,type:asset.type|| (type==='video'?'video/mp4':'image/jpeg'),name:asset.fileName|| (type==='video'?'proof.mp4':'proof.jpg')} as any);
        const response=await fetch(API_BASE_URL+'/chains/media',{method:'POST',headers:{Authorization:'Bearer '+token},body:data});
        const body=await response.json();if(!response.ok)throw Error();next.push(body.id);nextKinds[body.id]=body.kind;
      }setKinds(nextKinds);onChange(next);
    }catch{setError(t('chainFlow.mediaError'));}finally{setBusy(false);onBusy(false);}
  }
  return <View><Text style={{color:'#666',fontSize:12,marginVertical:8}}>{t('chainFlow.mediaLimits',{photos:photoLimit,seconds:videoLimit})}</Text><View style={{flexDirection:'row',gap:18,flexWrap:'wrap'}}>{requiredType!=='video'&&<Pressable disabled={busy} onPress={()=>void pick('photo')}><Text style={{color:'#E50914',paddingVertical:10}}>{t('upload.images.label')}</Text></Pressable>}{requiredType!=='photo'&&<Pressable disabled={busy} onPress={()=>void pick('video')}><Text style={{color:'#E50914',paddingVertical:10}}>{t('upload.video.label')}</Text></Pressable>}{!!ids.length&&<Pressable disabled={busy} onPress={()=>onChange([])}><Text style={{color:'#777',paddingVertical:10}}>{t('common.cancel')}</Text></Pressable>}</View>{busy&&<ActivityIndicator color="#E50914"/>}<ChainMediaView ids={ids} kinds={kinds}/>{!!error&&<Text style={{color:'#B00020'}}>{error}</Text>}</View>;
}
