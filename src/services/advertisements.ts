import {useEffect,useState} from 'react';
import {AppState} from 'react-native';
import {useAuth} from '../store/useAuth';
import {memberRequest,useProPolicy} from '../store/usePro';
import type {Advertisement} from '../components/AdvertisementCard';
export {advertisementAfter} from './adPlacement';
export function useAdvertisements(){const owner=useAuth(s=>s.backendUserId),token=useAuth(s=>s.token),policy=useProPolicy();const [data,setData]=useState<{owner:number|null;items:Advertisement[]}>({owner:null,items:[]});
 useEffect(()=>{let alive=true;setData({owner:owner||null,items:[]});if(!owner||!token||!policy.showAds)return;const refresh=async()=>{try{const result=await memberRequest('/ads');if(alive&&useAuth.getState().backendUserId===owner&&useAuth.getState().token===token)setData({owner,items:result.items||[]});}catch{if(alive)setData({owner,items:[]});}};void refresh();const timer=setInterval(()=>void refresh(),60000),sub=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});return()=>{alive=false;clearInterval(timer);sub.remove();};},[owner,token,policy.showAds]);return policy.showAds&&data.owner===owner?data.items:[];
}
