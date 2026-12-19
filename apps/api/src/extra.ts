import type {FastifyInstance,FastifyRequest} from "fastify";
import type {Publication,SocialPlatform} from "@prisma/client";
import {z} from "zod";
import {prisma} from "./db.js";
import {decryptSecret} from "./security.js";

const mapping=new Map<string,SocialPlatform>([
  ["instagram","INSTAGRAM"],["instagram-standalone","INSTAGRAM"],["x","X"],
  ["linkedin","LINKEDIN"],["linkedin-page","LINKEDIN"],["threads","THREADS"],
  ["discord","DISCORD"],["pinterest","PINTEREST"]
]);
export const manual=(p:string)=>["SNAPCHAT","KWAI","LEMON8"].includes(p);
export const bridged=(p:string)=>Array.from(mapping.values()).some(x=>x===p);
export function extraSettings(p:string,raw:unknown,body:string){
  const parsed=z.object({platform:z.string(),destination:z.string().trim().max(100).default(""),url:z.string().max(2000).default("")}).safeParse(raw);
  if(!parsed.success||parsed.data.platform!==p)return null;
  const {destination,url}=parsed.data;
  if(["DISCORD","PINTEREST"].includes(p)&&!/^\d+$/.test(destination))return null;
  if(["INSTAGRAM","PINTEREST"].includes(p)&&!url)return null;
  if(url){
    if(!URL.canParse(url))return null;
    const u=new URL(url);
    if(u.protocol!=="https:"||u.origin!==process.env.PUBLISH_MEDIA_ORIGIN||u.username||u.password||u.search||u.hash)return null;
    if(!manual(p)&&!(/\.(jpe?g|png)$/i.test(u.pathname)))return null;
  }
  if(p==="DISCORD"&&/@(everyone|here)|<@/.test(body))return null;
  const limits:Record<string,number>={X:280,THREADS:500,DISCORD:2000,PINTEREST:500,INSTAGRAM:2200,LINKEDIN:3000};
  if(Array.from(body).length>(limits[p]??Infinity))return null;
  return parsed.data;
}
async function client(workspaceId:string,id?:string){
  const record=await prisma.apiIntegration.findFirstOrThrow({where:{workspaceId,id,provider:"postiz",status:{not:"DISABLED"}},orderBy:{createdAt:"desc"}});
  const key=decryptSecret(z.object({secretCiphertext:z.string(),secretIv:z.string(),secretTag:z.string()}).parse(record));
  const base=process.env.POSTIZ_API_BASE||"https://api.postiz.com/public/v1";
  return {id:record.id,async call(path:string,data?:object){
    const r=await fetch(base+path,{headers:{Authorization:key,"Content-Type":"application/json"},method:data?"POST":"GET",body:JSON.stringify(data),redirect:"error",signal:AbortSignal.timeout(60000)});
    if(!r.ok)throw Error("Postiz request failed");
    return r.json();
  }};
}
const list=z.array(z.object({id:z.string().min(1),identifier:z.string(),name:z.string(),disabled:z.boolean().optional(),inBetweenSteps:z.boolean().optional()}));
export function extraRoutes(app:FastifyInstance,guard:(r:FastifyRequest)=>Promise<void>){
  const opts={preHandler:guard};
  const auth=(r:FastifyRequest)=>r.user as {workspaceId:string;sub:string;role:string};
  app.post("/postiz/sync",opts,async(r,res)=>{
    const {workspaceId,sub:userId,role}=auth(r);
    if(!["OWNER","ADMIN"].includes(role))return res.code(403).send({error:"admin_required"});
    try{
      const api=await client(workspaceId);
      const rows=list.parse(await api.call("/integrations"));
      let count=0;
      for(const row of rows){
        const platform=mapping.get(row.identifier);
        if(!platform||row.disabled||row.inBetweenSteps)continue;
        const where={workspaceId,platform,platformAccountId:"postiz:"+row.id};
        await prisma.$transaction(async tx=>{
          const existing=await tx.socialAccount.findFirst({where});
          const data={...where,displayName:row.name,status:"CONNECTED" as const,lastVerifiedAt:new Date()};
          const account=existing?await tx.socialAccount.update({where:{id:existing.id},data}):await tx.socialAccount.create({data});
          const grant={workspaceId,userId,provider:platform,credential:{integration:api.id,identifier:row.identifier,remote:row.id}};
          await tx.socialGrant.upsert({where:{accountId:account.id},create:{...grant,accountId:account.id,expires:new Date()},update:grant});
        });
        count++;
      }
      if(!count)return res.code(409).send({error:"No active supported accounts in Postiz"});
      return {count};
    }catch{return res.code(409).send({error:"Check the postiz API integration and authorized channels"});}
  });
  app.post("/publications/:id/receipt",opts,async(r,res)=>{
    const {workspaceId,role}=auth(r);
    if(!["OWNER","ADMIN"].includes(role))return res.code(403).send({error:"admin_required"});
    const input=z.object({url:z.string().url().max(2000).startsWith("https://")}).safeParse(r.body);
    if(!input.success)return res.code(400).send({error:"Enter the HTTPS post link"});
    const result=await prisma.publication.updateMany({where:{id:(r.params as {id:string}).id,workspaceId,status:"HANDOFF"},data:{status:"USER_REPORTED",result:input.data.url}});
    if(!result.count)return res.code(409).send({error:"Handoff unavailable"});
    return {recorded:true};
  });
}
export async function bridge(job:Publication,credential:unknown,begin:()=>void){
  const grant=z.object({integration:z.string(),identifier:z.string(),remote:z.string()}).parse(credential);
  const options=extraSettings(job.platform,job.settings,job.body);
  if(!options||mapping.get(grant.identifier)!==job.platform)throw Error();
  const api=await client(job.workspaceId,grant.integration);
  const active=list.parse(await api.call("/integrations")).some(x=>x.id===grant.remote&&x.identifier===grant.identifier&&!x.disabled&&!x.inBetweenSteps);
  if(!active)throw Error();
  const settings:Record<string,string>={__type:grant.identifier};
  if(job.platform==="X")settings.who_can_reply_post="everyone";
  if(job.platform==="DISCORD")settings.channel=options.destination;
  if(job.platform==="PINTEREST"){settings.board=options.destination;settings.title=job.title.slice(0,100);}
  if(job.platform==="INSTAGRAM")settings.post_type="post";
  const image=options.url?[z.object({id:z.string(),path:z.string()}).parse(await api.call("/upload-from-url",{url:options.url}))]:[];
  begin();
  const receipt=await api.call("/posts",{type:"now",date:new Date().toISOString(),shortLink:false,tags:[],posts:[{integration:{id:grant.remote},value:[{content:job.body,image}],settings}]});
  return z.array(z.object({postId:z.string().min(1)})).parse(receipt)[0]?.postId;
}
