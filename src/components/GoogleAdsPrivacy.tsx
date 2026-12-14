import React,{useEffect,useState} from 'react';
import {View,Text,Pressable,Modal,ScrollView,ActivityIndicator,Alert} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {googleAdsNative,prepareGoogleAds,changeGoogleAdsPrivacy,useGoogleAdsState} from '../services/googleAds';
import {useProPolicy} from '../store/usePro';
import {PREVIEW_MODE} from '../config/preview';
import GoogleNativeAdCard from './GoogleNativeAdCard';
export function GoogleAdsPrivacy(){const{t}=useTranslation(),required=useGoogleAdsState(s=>s.privacyRequired);useEffect(()=>{googleAdsNative?.privacyStatus().then((r:any)=>useGoogleAdsState.setState({privacyRequired:r.privacyRequired})).catch(()=>{});},[]);return required?<Pressable onPress={()=>{void changeGoogleAdsPrivacy().catch(()=>Alert.alert(t('common.error'),t('googleAds.privacyError')));}} style={{padding:14,borderBottomWidth:1,borderColor:'#DDD'}}><Text style={{color:'#222',fontWeight:'600'}}>{t('googleAds.privacy')}</Text></Pressable>:null;}
export function GoogleAdsTestPreview(){const{t}=useTranslation(),policy=useProPolicy();const[open,setOpen]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState(false);if(!PREVIEW_MODE||!googleAdsNative?.testing||!policy.isAdmin)return null;
 return <><Pressable onPress={()=>{setOpen(true);setError(false);void prepareGoogleAds(false).then(r=>{setReady(r.canRequestAds);if(!r.canRequestAds)setError(true);}).catch(()=>setError(true));}} style={{padding:14,borderBottomWidth:1,borderColor:'#DDD'}}><Text style={{color:'#222',fontWeight:'600'}}>{t('googleAds.testPreview')}</Text></Pressable><Modal visible={open} animationType="slide" onRequestClose={()=>setOpen(false)}><SafeAreaView style={{flex:1,backgroundColor:'#0B0C10'}}><Pressable onPress={()=>setOpen(false)}><Text style={{color:'#FFF',padding:16,textAlign:'right'}}>{t('common.close')}</Text></Pressable><Text style={{color:'#FFD76B',padding:16}}>{t('googleAds.testNotice')}</Text><ScrollView>{ready?<GoogleNativeAdCard eligible onFailed={()=>setError(true)}/>:!error?<ActivityIndicator color="#E50914"/>:null}{error&&<Text style={{color:'#B6BAC9',padding:16}}>{t('googleAds.noFill')}</Text>}</ScrollView></SafeAreaView></Modal></>;
}
