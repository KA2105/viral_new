import React,{useState} from 'react';
import AdvertisementCard,{Advertisement} from './AdvertisementCard';
import GoogleNativeAdCard from './GoogleNativeAdCard';
export default function FeedAdvertisementSlot({direct,google,onInteraction}:{direct?:Advertisement|null;google:boolean;onInteraction:()=>void}){const[failed,setFailed]=useState(false);return google&&!failed?<GoogleNativeAdCard eligible onInteraction={onInteraction} onFailed={()=>setFailed(true)}/>:direct?<AdvertisementCard ad={direct} onOpen={onInteraction}/>:null;}
