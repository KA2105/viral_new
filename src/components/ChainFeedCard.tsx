import React,{useState} from 'react';
import {View,Text,Pressable} from 'react-native';
import {useTranslation} from 'react-i18next';
import ChainDetailsModal from './ChainDetailsModal';
import {ChainMediaView} from './ChainMediaPicker';
import {feedCardStyles as styles} from './feedCardStyles';
export default function ChainFeedCard({post,onOpen}:{post:any;onOpen?:()=>void}){
 const {t}=useTranslation(),[open,setOpen]=useState(false);const c=post.chainCard;
 const details=()=>{onOpen?.();setOpen(true);};
 return <View style={styles.card}>
  <View style={styles.header}><View style={styles.avatar}><Text style={{color:'#FFF',fontWeight:'700'}}>{String(post.author||'V').slice(0,1)}</Text></View><View style={{flex:1}}><Text style={styles.author}>{post.author}</Text><Text style={styles.meta}>{t('chainFlow.'+(c.event==='chain-launch'?'launchCard':c.event==='chain-complete'?'completeCard':'joinCard'))}</Text></View></View>
  <Text style={styles.title}>{c.title}</Text>{c.event==='chain-launch'&&<Text numberOfLines={3} style={styles.body}>{c.description}</Text>}{c.event==='chain-complete'&&<Text numberOfLines={3} style={styles.body}>{c.text}</Text>}
  {!!c.media?.length&&<Pressable onPress={details}><View pointerEvents="none"><ChainMediaView ids={c.media.slice(0,1)} kinds={c.mediaKinds||{}} feed/></View>{c.media.length>1&&<Text style={styles.meta}>1 / {c.media.length}</Text>}</Pressable>}
  <Text style={styles.meta}>{t('chainFlow.progress',{count:c.completed,target:c.target})}</Text>{c.event!=='chain-launch'&&<Text style={styles.meta}>{t('chainFlow.focusOnly')}</Text>}
  <Pressable onPress={details} style={styles.action}><Text style={styles.actionText}>{t('chainFlow.details')}</Text></Pressable><ChainDetailsModal id={open?c.id:null} onClose={()=>setOpen(false)}/>
 </View>;
}
