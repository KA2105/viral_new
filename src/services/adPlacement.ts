import type {Advertisement} from '../components/AdvertisementCard';
export function advertisementAfter(index:number,ads:Advertisement[]):Advertisement|null {
 return Number.isInteger(index)&&index>=0&&(index+1)%7===0&&ads.length?ads[(Math.floor((index+1)/7)-1)%ads.length]:null;
}

export function advertisingSlotAfter(index:number,ads:Advertisement[],googleReady:boolean):{google:boolean;direct:Advertisement|null}|null {
 if(!Number.isInteger(index)||index<0||(index+1)%7!==0)return null;
 const slot=Math.floor((index+1)/7)-1;
 if(!googleReady)return ads.length?{google:false,direct:ads[slot%ads.length]}:null;
 if(!ads.length)return {google:true,direct:null};
 return {google:slot%2===1,direct:ads[Math.floor(slot/2)%ads.length]};
}
