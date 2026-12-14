import React,{useState} from 'react';
import {requireNativeComponent,UIManager,View,useWindowDimensions} from 'react-native';
import {useTranslation} from 'react-i18next';
const supported=!!UIManager.getViewManagerConfig?.('ViralNativeAd');
const NativeCard=supported?requireNativeComponent<any>('ViralNativeAd'):null;
export default function GoogleNativeAdCard({eligible,onInteraction,onFailed}:{eligible:boolean;onInteraction?:()=>void;onFailed?:()=>void}){
 const {t}=useTranslation(),{width}=useWindowDimensions(),[height,setHeight]=useState(1),[failed,setFailed]=useState(false);
 if(!NativeCard||!eligible||failed)return null;
 return <View style={{height,overflow:'hidden',backgroundColor:'#101218'}}><NativeCard style={{width:'100%',height}} cardWidth={width} enabled={eligible} adLabel={t('ads.sponsored')} onAdLoaded={(event:any)=>{const h=Number(event.nativeEvent?.height);if(Number.isFinite(h)&&h>0)setHeight(Math.min(h,1200));}} onAdFailed={()=>{setFailed(true);setHeight(0);onFailed?.();}} onAdInteraction={()=>onInteraction?.()}/></View>;
}
