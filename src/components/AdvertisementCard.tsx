import React,{useState} from 'react';
import {View,Text,Pressable,Linking,Modal,Image} from 'react-native';
import Video from 'react-native-video';
import {useTranslation} from 'react-i18next';
import {useAuth} from '../store/useAuth';
import {API_BASE_URL} from '../config/api';
import {ChainMediaView} from './ChainMediaPicker';
import {feedCardStyles as styles} from './feedCardStyles';
export type Advertisement={id:number;brand:string;title:string;body:string;destinationUrl:string;media:string[];mediaKinds:Record<string,string>};
export default function AdvertisementCard({ad,onOpen}:{ad:Advertisement;onOpen?:()=>void}){
 const {t}=useTranslation(),token=useAuth(s=>s.token),[video,setVideo]=useState(false),[error,setError]=useState(false);
 const link=async()=>{onOpen?.();setError(false);try{if(!/^https:\/\//i.test(ad.destinationUrl))throw Error();await Linking.openURL(ad.destinationUrl);}catch{setError(true);}};
 const id=ad.media?.[0],isVideo=id&&ad.mediaKinds?.[id]==='video';
 return <View style={styles.card}><View style={styles.header}><View style={styles.avatar}><Text style={{color:'#FFF',fontWeight:'700'}}>{ad.brand.slice(0,1)}</Text></View><View style={{flex:1}}><Text style={styles.author}>{ad.brand}</Text><Text style={styles.meta}>{t('ads.sponsored')}</Text></View></View><Text style={styles.title}>{ad.title}</Text><Text style={styles.body}>{ad.body}</Text>
 {!!id&&(isVideo?<Pressable accessibilityLabel={t('ads.play')} onPress={()=>{onOpen?.();setVideo(true);}}><View pointerEvents="none"><Video source={{uri:API_BASE_URL+'/chains/media/'+id,headers:{Authorization:'Bearer '+token}}} paused resizeMode="contain" style={{width:'100%',aspectRatio:16/9,backgroundColor:'#0B0C10',borderRadius:16,marginVertical:8}}/></View><View style={{position:'absolute',top:'40%',left:'45%',backgroundColor:'#101218CC',padding:10,borderRadius:30}}><Text style={{color:'#FFF',fontSize:20}}>▶</Text></View></Pressable>:<ChainMediaView ids={[id]} kinds={ad.mediaKinds} feed/>)}
 <Pressable accessibilityRole="link" style={styles.action} onPress={()=>void link()}><Text style={styles.actionText}>{t('ads.learnMore')}</Text></Pressable>{error&&<Text style={styles.meta}>{t('ads.linkError')}</Text>}
 <Modal visible={video} animationType="fade" onRequestClose={()=>setVideo(false)}><View style={{flex:1,backgroundColor:'#0B0C10',justifyContent:'center'}}><Pressable onPress={()=>setVideo(false)} style={{position:'absolute',top:50,right:20,zIndex:1,padding:12}}><Text style={{color:'#FFF'}}>{t('common.close')}</Text></Pressable>{video&&<Video source={{uri:API_BASE_URL+'/chains/media/'+id,headers:{Authorization:'Bearer '+token}}} controls resizeMode="contain" style={{width:'100%',aspectRatio:16/9}}/>}</View></Modal>
 </View>;
}
