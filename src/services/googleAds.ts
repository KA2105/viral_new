import {useEffect} from 'react';
import {NativeModules} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {create} from 'zustand';
import {useAuth} from '../store/useAuth';
import {usePro,useProPolicy} from '../store/usePro';
export const googleAdsNative=NativeModules.ViralAds;
type Consent={canRequestAds:boolean;privacyRequired:boolean};
export const useGoogleAdsState=create<{owner:number|null;ready:boolean;privacyRequired:boolean;revision:number}>(()=>({owner:null,ready:false,privacyRequired:false,revision:0}));
let preparing:Promise<Consent>|null=null,lastAge:boolean|null=null;
export function prepareGoogleAds(underAge:boolean):Promise<Consent>{
 if(!googleAdsNative?.configured)return Promise.resolve({canRequestAds:false,privacyRequired:false});
 if(preparing&&lastAge===underAge)return preparing;
 const previous=preparing;lastAge=underAge;
 preparing=(async()=>{if(previous)await previous.catch(()=>{});return googleAdsNative.prepare(underAge);})();return preparing;
}
export async function isAgeRestricted(){const raw=await AsyncStorage.getItem('viral.ageGate.birthISO');if(!raw)return true;const d=new Date(raw),now=new Date();if(!Number.isFinite(d.getTime()))return true;let age=now.getFullYear()-d.getFullYear();if(now.getMonth()<d.getMonth()||(now.getMonth()===d.getMonth()&&now.getDate()<d.getDate()))age--;return age<18;}
export function useGoogleAds(){const owner=useAuth(s=>s.backendUserId),token=useAuth(s=>s.token),policy=useProPolicy(),verifiedOwner=usePro(s=>s.ownerId),state=useGoogleAdsState();
 useEffect(()=>{let active=true;useGoogleAdsState.setState({owner:owner||null,ready:false});if(!owner||!token||verifiedOwner!==owner||!policy.showAds||!googleAdsNative?.configured)return;
 (async()=>{const result=await prepareGoogleAds(await isAgeRestricted());if(active&&useAuth.getState().backendUserId===owner&&useAuth.getState().token===token)useGoogleAdsState.setState({owner,ready:result.canRequestAds,privacyRequired:result.privacyRequired});})().catch(()=>{});return()=>{active=false;};},[owner,token,policy.showAds,verifiedOwner]);
 return {ready:verifiedOwner===owner&&policy.showAds&&state.owner===owner&&state.ready,revision:state.revision};
}
export async function changeGoogleAdsPrivacy(){if(!googleAdsNative)return;const current=useGoogleAdsState.getState();try{const result:Consent=await googleAdsNative.privacyOptions();preparing=null;lastAge=null;useGoogleAdsState.setState({owner:useAuth.getState().backendUserId,ready:result.canRequestAds,privacyRequired:result.privacyRequired,revision:current.revision+1});}catch(e){useGoogleAdsState.setState({ready:false,revision:current.revision+1});throw e;}}
