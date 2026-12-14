require('./load-ts.cjs');
const{test}=require('node:test'),assert=require('node:assert/strict');
const{validateChainMedia,mediaIds}=require('../src/chainContent.ts');
test('chain evidence enforces owned files, proof format and current Free/Pro limits',async()=>{
 const photos=Array.from({length:20},(_,i)=>({id:String(i),userId:1,kind:'image'}));let files=photos.slice(0,6);const db={chainMedia:{findMany:async({where})=>files.filter(f=>f.userId===where.userId&&where.id.in.includes(f.id))}};const ids=()=>files.map(f=>f.id);
 await assert.rejects(validateChainMedia(db,ids(),{id:1}));
 await validateChainMedia(db,ids(),{id:1,isPro:true});files=photos;await validateChainMedia(db,ids(),{id:1,isPro:true});await assert.rejects(validateChainMedia(db,ids(),{id:2,isPro:true}));
 files=[{id:'v',userId:1,kind:'video',duration:31}];await assert.rejects(validateChainMedia(db,ids(),{id:1}));await validateChainMedia(db,ids(),{id:1,isPro:true},'video');await assert.rejects(validateChainMedia(db,ids(),{id:1,isPro:true},'photo'));
 files[0].duration=301;await assert.rejects(validateChainMedia(db,ids(),{id:1,isPro:true}));
 await assert.rejects(validateChainMedia(db,[],{id:1},'photo'));await assert.rejects(validateChainMedia(db,[],{id:1},'video'));
 files=[photos[0],{id:'v',userId:1,kind:'video',duration:10}];await assert.rejects(validateChainMedia(db,ids(),{id:1,isPro:true}));assert.throws(()=>mediaIds(['not-a-media-id']));
});
