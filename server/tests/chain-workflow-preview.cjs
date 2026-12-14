const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto');
// Explicit local-only integration test. Never accepts a database URL or production host.
const runtime=path.resolve(__dirname,'../../../preview-runtime');
const {PrismaClient}=require(path.join(runtime,'client'));
const base='http://127.0.0.1:4100';
test('chain review, protected media, Focus audience, proof approval and single completion count',async()=>{
 const db=new PrismaClient({datasources:{db:{url:'file:'+path.join(runtime,'local.sqlite').replace(/\\/g,'/')}}});
 try{
 const bcrypt=require('bcryptjs'),tag=Date.now(),password='ViralTest1234!';const users=[];
 for(const label of ['creator','member','friend','stranger'])users.push(await db.user.create({data:{deviceId:crypto.randomUUID(),email:`${label}-${tag}@viral.test`,fullName:'TEST '+label,isPro:label==='creator',passwordHash:await bcrypt.hash(password,4)}}));
 const [creator,member,friend,stranger]=users;await db.friendship.create({data:{user1Id:member.id,user2Id:friend.id}});
 async function login(email){const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier:email,password})});assert.equal(r.status,200);return(await r.json()).token;}
 const tokens=await Promise.all(users.map(u=>login(u.email))),admin=await login('admin@viral.test');
 async function req(route,token,body){const r=await fetch(base+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return{status:r.status,body:await r.json().catch(()=>null)};}
 const form=new FormData();const png=require('node:fs').readFileSync(path.resolve(__dirname,'../../src/assets/viral/logo.png'));form.append('file',new Blob([png],{type:'image/png'}),'cover.png');let r=await fetch(base+'/chains/media',{method:'POST',headers:{Authorization:'Bearer '+tokens[0]},body:form});assert.equal(r.status,201);const media=(await r.json()).id;
 assert.equal((await fetch(base+'/chains/media/'+media)).status,401);assert.equal((await fetch(base+'/chains/media/'+media,{headers:{Authorization:'Bearer '+tokens[3]}})).status,404);
 const payload={title:'TEST proof chain '+tag,description:'Complete a kind action and describe what you did.',targetMemberCount:2,proofType:'text',mediaIds:[media],rulesAccepted:true};
 assert.equal((await req('/chains',tokens[0],{...payload,rulesAccepted:false})).status,400);
 r=await req('/chains',tokens[0],payload);assert.equal(r.status,201);const id=r.body.id;assert.equal(r.body.successful,false);assert.equal(r.body.moderationStatus,'pending');
 assert.equal((await req('/chains/'+id,tokens[1])).status,404);assert.equal((await req('/chains/'+id+'/join',tokens[1],{acceptedTask:true})).status,400);
 assert.equal((await req('/admin/chains/'+id+'/review',tokens[0],{decision:'approved'})).status,403);
 assert.equal((await req('/admin/chains/'+id+'/review',admin,{decision:'approved'})).status,200);
 assert.equal((await fetch(base+'/chains/media/'+media,{headers:{Authorization:'Bearer '+tokens[3]}})).status,200);
 r=await req('/chains/'+id,tokens[1]);assert.equal(r.status,200);assert.equal(r.body.description,payload.description);assert.equal(r.body.media[0],media);
 assert.equal((await req('/chains/'+id+'/join',tokens[1],{})).status,400);
 assert.equal((await req('/chains/'+id+'/join',tokens[1],{acceptedTask:true})).status,200);assert.equal((await req('/chains/'+id+'/join',tokens[1],{acceptedTask:true})).status,200);
 let detail=(await req('/chains/'+id,tokens[1])).body;assert.equal(detail.completedCount,0);assert.equal(detail.successful,false);
 const events=await db.post.findMany({where:{chainId:id}});const join=events.find(p=>p.postType==='chain-join');assert.ok(join);assert.equal(events.filter(p=>p.postType==='chain-launch').length,1);assert.equal(events.filter(p=>p.postType==='chain-join').length,1);
 const feeds=await Promise.all(tokens.map(t=>req('/feed?limit=200',t)));assert.ok(feeds[1].body.some(p=>p.id===join.id));assert.ok(feeds[2].body.some(p=>p.id===join.id));assert.ok(!feeds[3].body.some(p=>p.id===join.id));assert.ok(feeds[3].body.find(p=>p.chainId===id)?.chainCard);
 assert.equal((await req('/posts/'+join.id+'/comments',tokens[3])).status,404);assert.equal((await req('/p/'+join.id,tokens[3])).status,404);assert.equal((await req('/feed/'+join.id+'/repost',tokens[1],{})).status,403);
 assert.equal((await req('/chains/'+id+'/complete',tokens[3],{text:'Fake proof from non-member',rulesAccepted:true})).status,400);
 assert.equal((await req('/chains/'+id+'/complete',tokens[1],{text:'',rulesAccepted:true})).status,400);
 r=await req('/chains/'+id+'/complete',tokens[1],{text:'I helped a neighbour carry groceries.',rulesAccepted:true});assert.equal(r.status,202);const proofId=r.body.id;assert.equal((await req('/chains/'+id,tokens[1])).body.completedCount,0);
 assert.equal((await req('/admin/chain-proofs/'+proofId+'/review',admin,{decision:'approved'})).status,200);detail=(await req('/chains/'+id,tokens[1])).body;assert.equal(detail.completedCount,1);assert.equal(detail.successful,false);
 const completionCard=(await req('/feed?limit=200',tokens[2])).body.find(p=>p.chainId===id&&p.postType==='chain-complete'&&p.userId===member.id);assert.equal(completionCard.chainCard.text,'I helped a neighbour carry groceries.');assert.ok(!(await req('/feed?limit=200',tokens[3])).body.some(p=>p.chainId===id&&p.postType==='chain-complete'));

 assert.equal((await req('/chains/'+id+'/complete',tokens[1],{text:'Duplicate submission must not count again.',rulesAccepted:true})).body.id,proofId);assert.equal((await req('/admin/chain-proofs/'+proofId+'/review',admin,{decision:'approved'})).status,400);assert.equal((await req('/chains/'+id,tokens[1])).body.completedCount,1);
 await req('/chains/'+id+'/join',tokens[2],{acceptedTask:true});r=await req('/chains/'+id+'/complete',tokens[2],{text:'I completed a second kind action today.',rulesAccepted:true});assert.equal((await req('/admin/chain-proofs/'+r.body.id+'/review',admin,{decision:'approved'})).status,200);assert.equal((await req('/chains/'+id,tokens[1])).body.successful,true);
 assert.equal((await req('/admin/chain-proofs/'+proofId+'/review',admin,{decision:'rejected',reason:'Evidence withdrawn after review'})).status,200);detail=(await req('/chains/'+id,tokens[1])).body;assert.equal(detail.completedCount,1);assert.equal(detail.successful,false);
 assert.equal((await req('/admin/chains/'+id+'/review',admin,{decision:'rejected',reason:'Chain removed following a report'})).status,200);assert.equal((await req('/chains/'+id,tokens[3])).status,404);assert.ok(!(await req('/feed?limit=200',tokens[3])).body.some(p=>p.chainId===id));assert.equal((await fetch(base+'/chains/media/'+media,{headers:{Authorization:'Bearer '+tokens[3]}})).status,404);
 }finally{await db.$disconnect();}
});
