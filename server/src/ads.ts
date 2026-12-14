import { Express, RequestHandler } from 'express';
import { PrismaClient } from '@prisma/client';
import { proPolicy } from './proPolicy';
import { chainMediaInfo, mediaIds } from './chainContent';
import {activeAdWhere} from './adPolicy';
export function validateAd(body:any) {
 const brand=String(body.brand||'').trim(), title=String(body.title||'').trim(), text=String(body.body||'').trim();
 const url=new URL(String(body.destinationUrl||''));
 if(url.protocol!=='https:'||url.username||url.password||url.href.length>2000||!brand||brand.length>100||!title||title.length>120||!text||text.length>2000)throw Error('invalid-ad');
 const startsAt=body.startsAt?new Date(body.startsAt):null,endsAt=body.endsAt?new Date(body.endsAt):null;
 if((startsAt&&!Number.isFinite(startsAt.getTime()))||(endsAt&&!Number.isFinite(endsAt.getTime()))||(startsAt&&endsAt&&endsAt<=startsAt))throw Error('invalid-ad');
 const ids=mediaIds(body.mediaIds||[]);if(ids.length>1)throw Error('invalid-ad-media');
 return {brand,title,body:text,destinationUrl:url.href,active:body.active===true,startsAt,endsAt,mediaIds:JSON.stringify(ids)};
}
export function registerAds(app:Express,db:PrismaClient){
 const auth:RequestHandler=(req,res,next)=>{if(!req.authUserId)return res.sendStatus(401);next();};
 const admin:RequestHandler=async(req,res,next)=>{try{const u=await db.user.findUnique({where:{id:req.authUserId!}});if(u?.role!=='admin')return res.sendStatus(403);next();}catch{res.sendStatus(500);}};
 async function serialize(ad:any){return {...ad,...await chainMediaInfo(db,ad.mediaIds)};}
 app.get('/ads',auth,async(req,res)=>{try{res.setHeader('Cache-Control','private, no-store');const user=await db.user.findUniqueOrThrow({where:{id:req.authUserId!}});if(!proPolicy(user).showAds)return res.json({items:[]});const rows=await db.adCampaign.findMany({where:activeAdWhere(),orderBy:{id:'asc'},take:20});res.json({items:await Promise.all(rows.map(serialize))});}catch{res.sendStatus(500);}});
 app.get('/admin/ads',auth,admin,async(req,res)=>{try{res.setHeader('Cache-Control','private, no-store');const rows=await db.adCampaign.findMany({orderBy:{id:'desc'},take:100});res.json({items:await Promise.all(rows.map(serialize))});}catch{res.sendStatus(500);}});
 const save:RequestHandler=async(req,res)=>{try{
  const data=validateAd(req.body),id=req.params.id?Number(req.params.id):null;if(id!==null&&(!Number.isSafeInteger(id)||id<1))throw Error('invalid-ad');
  const old=id?await db.adCampaign.findUnique({where:{id}}):null;if(id&&!old)return res.sendStatus(404);
  const ids:string[]=JSON.parse(data.mediaIds);
  if(ids.length&&old?.mediaIds!==data.mediaIds){const files=await db.chainMedia.findMany({where:{id:{in:ids},userId:req.authUserId!}});if(files.length!==ids.length||files.some(f=>(f.kind==='video'&&(!f.duration||f.duration>30))||(f.kind!=='image'&&f.kind!=='video')))throw Error('invalid-ad-media');}
  const ad=id?await db.adCampaign.update({where:{id},data}):await db.adCampaign.create({data:{...data,createdBy:req.authUserId!}});res.status(id?200:201).json(await serialize(ad));
 }catch(e:any){res.status(400).json({error:e.message==='invalid-ad-media'?'invalid-ad-media':'invalid-ad'});}};
 app.post('/admin/ads',auth,admin,save);app.put('/admin/ads/:id',auth,admin,save);
 app.delete('/admin/ads/:id',auth,admin,async(req,res)=>{try{const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1)return res.sendStatus(400);await db.adCampaign.deleteMany({where:{id}});res.json({ok:true});}catch{res.sendStatus(500);}});
}
