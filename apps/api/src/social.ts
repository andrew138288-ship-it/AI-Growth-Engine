import {bridge,bridged,manual,extraSettings,extraRoutes} from "./extra.js";
import { channels, publish, validateSettings } from "./channels.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "./db.js";
import { encryptSecret, decryptSecret } from "./security.js";

const admin = (role?:string)=>role==="ADMIN" || role==="OWNER";
const redirect=()=> (process.env.WEB_ORIGIN || "http://localhost:3000")+"/reddit-return";
const client=()=>process.env.REDDIT_CLIENT_ID;
const agent=()=>process.env.REDDIT_USER_AGENT || "";
async function reddit(path:string, token?:string, data?:Record<string,string>){
  const response=await fetch((token?"https://oauth.reddit.com":"https://www.reddit.com")+path,{
    headers:{Authorization:token?"Bearer "+token:"Basic "+Buffer.from(client()+":"+process.env.REDDIT_CLIENT_SECRET).toString("base64"),"User-Agent":agent()},
    method:data?"POST":"GET",body:data?new URLSearchParams(data):undefined,signal:AbortSignal.timeout(15000)
  });
  if(!response.ok) throw Error("reddit_http_"+response.status);
  return response.json() as Promise<any>;
}

export async function dispatch(){
  const jobs=await prisma.publication.findMany({where:{status:"QUEUED",due:{lte:new Date()}},orderBy:{due:"asc"},take:5});
  for(const job of jobs){
    const {id,workspaceId,userId,accountId,draftId}=job;
    if(!(await prisma.publication.updateMany({where:{id,status:"QUEUED"},data:{status:"SENDING"}})).count)continue;
    let sent=false;
    try {
      const grant=await prisma.socialGrant.findFirst({where:{workspaceId,accountId}});

      const [member,account,draft]=await Promise.all([
        prisma.membership.findFirst({where:{workspaceId,userId}}),
        prisma.socialAccount.findFirst({where:{workspaceId,id:accountId}}),
        prisma.contentDraft.findFirst({where:{workspaceId,id:draftId,status:"APPROVED"}})
      ]);
      if(!admin(member?.role)||!account||draft?.title!==job.title||draft.body!==job.body) throw Error();
      if(account.platform!==job.platform||draft.platform!==job.platform)throw Error();
      if(manual(job.platform)){
        await prisma.publication.update({where:{id},data:{status:"HANDOFF",result:account.displayName}});
        continue;
      }
      if(!grant?.credential||grant.provider!==job.platform||account.status!=="CONNECTED")throw Error();
      if(bridged(job.platform)){
        const ref=await bridge(job,grant.credential,()=>{sent=true});
        if(!ref)throw Error();
        await prisma.publication.update({where:{id},data:{status:"SUBMITTED",result:ref}});
        continue;
      }
      if(job.platform!=="REDDIT"){
        const ref=await publish(job,account.platformAccountId||"",()=>{sent=true});
        if(!ref)throw Error();
        await prisma.publication.update({where:{id},data:{status:"SUBMITTED",result:String(ref)}});
        continue;
      }
      const refresh=decryptSecret(z.object({secretCiphertext:z.string(),secretIv:z.string(),secretTag:z.string()}).parse(grant.credential));
      const access=await reddit("/api/v1/access_token",undefined,{grant_type:"refresh_token",refresh_token:refresh});
      if(!access.access_token) throw Error();
      sent=true;
      const response=await reddit("/api/submit",access.access_token,{api_type:"json",kind:"self",sr:job.community,title:job.title,text:job.body});
      const ref=response.json?.data?.name || response.json?.data?.id;
      if(!ref || response.json?.errors?.length) throw Error();
      await prisma.publication.update({where:{id},data:{status:"SUBMITTED",result:String(ref)}});
    }catch{
      await prisma.publication.update({where:{id},data:{status:sent?"CHECK_REQUIRED":"BLOCKED",result:sent?"Verify on platform before retrying":"Verify approval, membership and authorization"}});
    }
  }
}

export function social(app:FastifyInstance, guard:(r:FastifyRequest)=>Promise<void>){
  channels(app,guard);
  extraRoutes(app,guard);
  const auth=(r:FastifyRequest)=>r.user as {workspaceId:string;sub:string;role:string};
  const options={preHandler:guard};
  app.get("/topics",options,async r=>{
    const rows=await prisma.researchSource.findMany({where:{researchRun:{workspaceId:auth(r).workspaceId,status:"SUCCEEDED"}},
      orderBy:{createdAt:"desc"},take:60,select:{title:true,url:true}});
    const seen=new Set<string>();
    return rows.filter(x=>{
      const key=x.title.trim().toLowerCase();
      if(key.length<3||seen.has(key)||!/^https?:\/\//i.test(x.url))return false;
      seen.add(key);return true;
    }).slice(0,8);
  });
  app.post("/reddit/start",options,async(r,res)=>{
    const {role,sub:userId,workspaceId}=auth(r);
    if(!admin(role))return res.code(403).send({error:"admin_required"});
    if(!client()||!process.env.REDDIT_CLIENT_SECRET||!agent()||!process.env.CREDENTIALS_ENCRYPTION_KEY)
      return res.code(503).send({error:"Configure Reddit client, user agent and encryption key"});
    const state=await prisma.socialGrant.create({data:{userId,workspaceId,expires:new Date(Date.now()+600000)}});
    return {url:"https://www.reddit.com/api/v1/authorize?"+new URLSearchParams({client_id:client()!,response_type:"code",state:state.id,redirect_uri:redirect(),duration:"permanent",scope:"identity submit"})};
  });
  app.post("/reddit/finish",options,async(r,res)=>{
    const {role,sub:userId,workspaceId}=auth(r);
    const parsed=z.object({state:z.string().min(8),code:z.string().min(1)}).safeParse(r.body);
    if(!admin(role)||!parsed.success)return res.code(403).send({error:"authorization_denied"});
    const used=await prisma.socialGrant.deleteMany({where:{provider:"REDDIT",id:parsed.data.state,userId,workspaceId,accountId:null,expires:{gt:new Date()}}});
    if(!used.count)return res.code(403).send({error:"expired_or_invalid_state"});
    try{
      const token=await reddit("/api/v1/access_token",undefined,{grant_type:"authorization_code",code:parsed.data.code,redirect_uri:redirect()});
      if(!token.refresh_token||!token.access_token)throw Error();
      const me=await reddit("/api/v1/me",token.access_token);
      if(!me.name||!me.id) throw Error();
      return await prisma.$transaction(async tx=>{
        const account=await tx.socialAccount.create({data:{workspaceId,platform:"REDDIT",displayName:me.name,platformAccountId:me.id,status:"CONNECTED",lastVerifiedAt:new Date(),scopes:["identity","submit"]}});
        await tx.socialGrant.create({data:{workspaceId,userId,accountId:account.id,expires:new Date(),credential:encryptSecret(token.refresh_token)}});
        return account;
      });
    }catch{return res.code(502).send({error:"reddit_authorization_failed"});}
  });
  app.get("/publications",options,async r=>prisma.publication.findMany({where:{workspaceId:auth(r).workspaceId},orderBy:{due:"desc"},take:100}));
  app.post("/publications",options,async(r,res)=>{
    const {role,sub:userId,workspaceId}=auth(r);
    if(!admin(role))return res.code(403).send({error:"admin_required"});
    const input=z.object({accountId:z.string(),draftId:z.string(),settings:z.unknown().optional(),community:z.string().default(""),due:z.string().datetime(),confirm:z.literal(true)}).safeParse(r.body);
    if(!input.success||Date.parse(input.data.due)<=Date.now())return res.code(400).send({error:"Choose a future time and confirm publication"});
    const {draftId,accountId,community,due}=input.data;
    const draft=await prisma.contentDraft.findFirst({where:{workspaceId,id:draftId,status:"APPROVED"}});
    const account=await prisma.socialAccount.findFirst({where:{workspaceId,id:accountId,status:"CONNECTED"}});
    const grant=await prisma.socialGrant.findFirst({where:{workspaceId,accountId}});
    if(!draft||!account||draft.platform!==account.platform||(!manual(account.platform)&&(account.status!=="CONNECTED"||grant?.provider!==account.platform)))return res.code(409).send({error:"Check approved draft and matching account"});
    const platform=account.platform;
    const settings=manual(platform)||bridged(platform)?extraSettings(platform,input.data.settings,draft.body):validateSettings(platform,input.data.settings,draft.title,draft.body);
    if(platform==="REDDIT"?(!/^[a-zA-Z0-9_]{2,21}$/.test(community)||draft.title.length>300||draft.body.length>40000):(!settings||community!==""))
      return res.code(400).send({error:"Check destination, character limit, visibility and approved media domain"});
    const created=await prisma.publication.createMany({skipDuplicates:true,data:[{platform,...(settings?{settings}:{}),draftId,accountId,community:community.toLowerCase(),workspaceId,userId,title:draft.title,body:draft.body,due:new Date(due)}]});
    if(!created.count)return res.code(409).send({error:"Draft already scheduled for this community"});
    return res.code(201).send({queued:true});
  });
  app.post("/publications/:id/cancel",options,async(r,res)=>{
    if(!admin(auth(r).role))return res.code(403).send({error:"admin_required"});
    const {id}=r.params as {id:string};
    const result=await prisma.publication.updateMany({where:{id,workspaceId:auth(r).workspaceId,status:"QUEUED"},data:{status:"CANCELLED"}});
    if(!result.count)return res.code(409).send({error:"Not queued"});
    return {cancelled:true};
  });
  const timer=setInterval(()=>void dispatch().catch(()=>app.log.error("Publication worker failed")),30000);
  timer.unref();
  app.addHook("onClose",async()=>{clearInterval(timer)});
}
