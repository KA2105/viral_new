const fs=require('node:fs');
const{test}=require('node:test'),assert=require('node:assert/strict');const base='http://127.0.0.1:4100';
test('campaigns require admin, serve only active dates to Free and never show to Pro',async()=>{
 async function login(identifier){const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier,password:'ViralTest1234!'})});assert.equal(r.status,200);return(await r.json()).token;}
 const admin=await login('admin@viral.test'),free=await login('free@viral.test'),pro=await login('pro@viral.test');
 async function req(route,t,body,method){const r=await fetch(base+route,{method:method||(body===undefined?'GET':'POST'),headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return{status:r.status,body:await r.json().catch(()=>null)};}
 const form=new FormData();form.append('file',new Blob([fs.readFileSync(require('path').resolve(__dirname,'../../src/assets/viral/logo.png'))],{type:'image/png'}),'ad-cover.png');const upload=await fetch(base+'/chains/media',{method:'POST',headers:{Authorization:'Bearer '+admin},body:form});assert.equal(upload.status,201);const media=(await upload.json()).id;const mediaStatus=async()=> (await fetch(base+'/chains/media/'+media,{headers:{Authorization:'Bearer '+free}})).status;
 const payload={brand:'TEST · no real advertiser',title:'TEST campaign',body:'Local test only. Not a paid placement.',destinationUrl:'https://example.com/',mediaIds:[media],active:false};let id;
 try{assert.equal((await req('/admin/ads',free,payload)).status,403);assert.equal((await req('/admin/ads',pro,payload)).status,403);let r=await req('/admin/ads',admin,payload);assert.equal(r.status,201);id=r.body.id;
 const served=async t=>(await req('/ads',t)).body.items.some(a=>a.id===id);assert.equal(await served(free),false);assert.equal(await mediaStatus(),404);
 assert.equal((await req('/admin/ads/'+id,admin,{...payload,active:true},'PUT')).status,200);assert.equal(await served(free),true);assert.equal(await mediaStatus(),200);assert.equal(await served(pro),false);assert.equal(await served(admin),false);
 await req('/admin/ads/'+id,admin,{...payload,active:true,startsAt:'2099-01-01'},'PUT');assert.equal(await served(free),false);
 await req('/admin/ads/'+id,admin,{...payload,active:true,endsAt:'2020-01-01'},'PUT');assert.equal(await served(free),false);
 assert.equal((await req('/admin/ads/'+id,admin,{...payload,destinationUrl:'http://example.com'},'PUT')).status,400);
 await req('/admin/ads/'+id,admin,payload,'PUT');assert.equal(await served(free),false);
 assert.equal((await req('/admin/ads',admin)).body.items.some(a=>a.id===id),true);
 }finally{if(id)assert.equal((await req('/admin/ads/'+id,admin,undefined,'DELETE')).status,200);}
});
