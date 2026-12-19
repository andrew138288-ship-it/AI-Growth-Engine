import {z} from "zod";
import type {FastifyInstance, FastifyRequest} from "fastify";
import type {Publication} from "@prisma/client";
import {prisma} from "./db.js";
import {encryptSecret,decryptSecret} from "./security.js";

const providers=z.enum(["FACEBOOK","TIKTOK","YOUTUBE","TWITCH"]);
type Provider=z.infer<typeof providers>;
const redirect=()=> (process.env.WEB_ORIGIN || "http://localhost:3000")+"/reddit-return";
const graph=()=> "https://graph.facebook.com/"+process.env.FACEBOOK_GRAPH_VERSION;
function config(p:Provider){
  const id=process.env[p+"_CLIENT_ID"],secret=process.env[p+"_CLIENT_SECRET"];
  if(!id||!secret||!process.env.CREDENTIALS_ENCRYPTION_KEY ||
    (p==="FACEBOOK"&&!/^v\d+\.\d+$/.test(process.env.FACEBOOK_GRAPH_VERSION||"")))throw Error("configuration");
  const google="https://www.googleapis.com/auth/youtube.";
  return {
    FACEBOOK:{authorize:"https://www.facebook.com/"+process.env.FACEBOOK_GRAPH_VERSION+"/dialog/oauth",token:graph()+"/oauth/access_token",scope:"pages_show_list,pages_read_engagement,pages_manage_posts"},
    TIKTOK:{authorize:"https://www.tiktok.com/v2/auth/authorize/",token:"https://open.tiktokapis.com/v2/oauth/token/",scope:"user.info.basic,video.publish"},
    TWITCH:{authorize:"https://id.twitch.tv/oauth2/authorize",token:"https://id.twitch.tv/oauth2/token",scope:"user:write:chat"},
    YOUTUBE:{authorize:"https://accounts.google.com/o/oauth2/v2/auth",token:"https://oauth2.googleapis.com/token",scope:google+"upload "+google+"readonly"}
  }[p];
}
function client(p:Provider){
  return {[p==="TIKTOK"?"client_key":"client_id"]:process.env[p+"_CLIENT_ID"]!};
}
async function json(url:string,init:RequestInit={}){
  const response=await fetch(url,{signal:AbortSignal.timeout(30000),redirect:"error",...init});
  if(!response.ok)throw Error("provider");
  const data:any=await response.json();
  if(data.error&&data.error.code!=="ok")throw Error("provider");
  return data;
}
async function exchange(p:Provider,values:Record<string,string>){
  const data=await json(config(p).token,{method:"POST",body:new URLSearchParams({
    ...client(p),client_secret:process.env[p+"_CLIENT_SECRET"]!,...values
  })});
  if(!data.access_token)throw Error("access");
  return data;
}
const bearer=(token:string)=>({Authorization:"Bearer "+token});
async function tik(token:string,path:string,body:object){
  const data=await json("https://open.tiktokapis.com/v2/post/publish/"+path+"/",{
    method:"POST",headers:{...bearer(token),"Content-Type":"application/json; charset=UTF-8"},body:JSON.stringify(body)
  });
  return data.data;
}
const creator=(token:string)=>tik(token,"creator_info/query",{});
async function access(p:Provider,id:string,workspaceId:string){
  const grant=await prisma.socialGrant.findFirstOrThrow({where:{provider:p,accountId:id,workspaceId}});
  const secret=decryptSecret(z.object({secretCiphertext:z.string(),secretTag:z.string(),secretIv:z.string()}).parse(grant.credential));
  if(p==="FACEBOOK")return secret;
  const data=await exchange(p,{grant_type:"refresh_token",refresh_token:secret});
  if(data.refresh_token&&data.refresh_token!==secret)
    await prisma.socialGrant.update({where:{id:grant.id},data:{credential:encryptSecret(data.refresh_token)}});
  return String(data.access_token);
}
export function channels(app:FastifyInstance,guard:(r:FastifyRequest)=>Promise<void>){
  const opts={preHandler:guard};
  const auth=(r:FastifyRequest)=>r.user as {role:string;sub:string;workspaceId:string};
  const allowed=(r:FastifyRequest)=>["ADMIN","OWNER"].includes(auth(r).role);
  app.post("/channels/:platform/start",opts,async(r,res)=>{
    if(!allowed(r))return res.code(403).send({error:"admin_required"});
    const p=providers.safeParse((r.params as any).platform);
    if(!p.success)return res.code(400).send({error:"unsupported_platform"});
    const provider=p.data;
    let cfg;
    try{cfg=config(provider)}catch{return res.code(503).send({error:"Configure "+provider+" application credentials first"})}
    const {workspaceId,sub:userId}=auth(r);
    const state=await prisma.socialGrant.create({data:{provider,userId,workspaceId,expires:new Date(Date.now()+600000)}});
    const params=new URLSearchParams({...client(provider),response_type:"code",state:state.id,redirect_uri:redirect(),scope:cfg.scope});
    if(provider==="YOUTUBE"){params.set("access_type","offline");params.set("prompt","consent");}
    return {url:cfg.authorize+"?"+params};
  });
  app.post("/channels/:platform/finish",opts,async(r,res)=>{
    const input=z.object({state:z.string().min(8),code:z.string().min(1)}).safeParse(r.body);
    const p=providers.safeParse((r.params as any).platform);
    if(!allowed(r)||!input.success||!p.success)return res.code(403).send({error:"invalid_authorization"});
    const provider=p.data;
    const {workspaceId,sub:userId}=auth(r);
    const used=await prisma.socialGrant.deleteMany({where:{provider,userId,workspaceId,id:input.data.state,accountId:null,expires:{gt:new Date()}}});
    if(!used.count)return res.code(403).send({error:"expired_or_invalid_state"});
    try{
      const token=await exchange(provider,{code:input.data.code,redirect_uri:redirect(),grant_type:"authorization_code"});
      const headers=bearer(token.access_token);
      const entries:{id:string;name:string;secret:string}[]=[];
      if(provider==="FACEBOOK"){
        const pages=await json(graph()+"/me/accounts?fields=id,name,access_token,tasks&limit=100",{headers});
        for(const page of pages.data)if(page.access_token&&page.tasks?.includes("CREATE_CONTENT"))
          entries.push({id:page.id,name:page.name,secret:page.access_token});
      }else if(provider==="TWITCH"){
        const me=(await json("https://api.twitch.tv/helix/users",{headers:{...headers,"Client-Id":process.env.TWITCH_CLIENT_ID!}})).data[0];
        entries.push({id:me.id,name:me.display_name,secret:token.refresh_token});
      }else if(provider==="YOUTUBE"){
        const channel=(await json("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",{headers})).items[0];
        entries.push({id:channel.id,name:channel.snippet.title,secret:token.refresh_token});
      }else{
        const info=await creator(token.access_token);
        entries.push({id:token.open_id,name:info.creator_username,secret:token.refresh_token});
      }
      if(!entries.length)throw Error();
      await prisma.$transaction(async tx=>{
        for(const entry of entries){
          if(!entry.id||!entry.name||!entry.secret)throw Error();
          const where={workspaceId,platform:provider,platformAccountId:entry.id};
          const existing=await tx.socialAccount.findFirst({where});
          const data={...where,displayName:entry.name,status:"CONNECTED" as const,lastVerifiedAt:new Date(),scopes:config(provider).scope.split(/[ ,]/)};
          const account=existing?await tx.socialAccount.update({where:{id:existing.id},data}):await tx.socialAccount.create({data});
          const credential=encryptSecret(entry.secret);
          await tx.socialGrant.upsert({where:{accountId:account.id},create:{provider,userId,workspaceId,accountId:account.id,expires:new Date(),credential},update:{credential,provider,userId}});
        }
      });
      return {connected:entries.length};
    }catch{return res.code(502).send({error:"Check platform approval, account permissions and callback URL"});}
  });
  app.get("/channels/creator/:id",opts,async(r,res)=>{
    if(!allowed(r))return res.code(403).send({error:"admin_required"});
    try{return await creator(await access("TIKTOK",(r.params as any).id,auth(r).workspaceId))}
    catch{return res.code(409).send({error:"Reconnect TikTok to load creator permissions"})}
  });
}

const media=z.string().url().refine(value=>{
  const u=new URL(value);
  return u.protocol==="https:"&&u.origin===process.env.PUBLISH_MEDIA_ORIGIN&&!u.username&&!u.password&&!u.search&&!u.hash&&/\.mp4$/i.test(u.pathname);
});
const settings=z.discriminatedUnion("platform",[
  z.object({platform:z.literal("TWITCH")}),
  z.object({platform:z.literal("FACEBOOK")}),
  z.object({platform:z.literal("YOUTUBE"),url:media,privacy:z.enum(["private","unlisted","public"]),kids:z.boolean()}),
  z.object({platform:z.literal("TIKTOK"),url:media,privacy:z.string().min(1),duration:z.number().positive(),consent:z.literal(true),brand:z.boolean(),paid:z.boolean(),ai:z.boolean()})
]);
export function validateSettings(platform:string,raw:unknown,title:string,body:string){
  const parsed=settings.safeParse(raw);
  if(!parsed.success||parsed.data.platform!==platform)return null;
  if(platform==="TWITCH"&&(body.length>500||body.trimStart().startsWith("/")))return null;
  if(platform==="YOUTUBE"&&(title.length>100||Buffer.byteLength(body)>5000||/[<>]/.test(title+body)))return null;
  if(parsed.data.platform==="TIKTOK"&&(body.length>2200||(parsed.data.paid&&parsed.data.privacy==="SELF_ONLY")))return null;
  return parsed.data;
}
export async function publish(job:Publication,externalId:string,begin:()=>void){
  const data=validateSettings(job.platform,job.settings,job.title,job.body);
  if(!data||!externalId)throw Error();
  const token=await access(data.platform,job.accountId,job.workspaceId);
  const headers=bearer(token);
  if(data.platform==="TWITCH"){
    begin();
    const reply=await json("https://api.twitch.tv/helix/chat/messages",{method:"POST",
      headers:{...headers,"Client-Id":process.env.TWITCH_CLIENT_ID!,"Content-Type":"application/json"},
      body:JSON.stringify({broadcaster_id:externalId,sender_id:externalId,message:job.body})});
    return reply.data[0]?.is_sent?reply.data[0].message_id:null;
  }
  if(data.platform==="FACEBOOK"){
    begin();
    const post=await json(graph()+"/"+encodeURIComponent(externalId)+"/feed",{method:"POST",headers,body:new URLSearchParams({message:job.title+"\n\n"+job.body})});
    return post.id;
  }
  if(data.platform==="TIKTOK"){
    const info=await creator(token);
    if(!info.privacy_level_options.includes(data.privacy)||data.duration>info.max_video_post_duration_sec)throw Error();
    begin();
    const result=await tik(token,"video/init",{post_info:{title:job.body,privacy_level:data.privacy,
      disable_comment:true,disable_duet:true,disable_stitch:true,brand_content_toggle:data.paid,
      brand_organic_toggle:data.brand,is_aigc:data.ai},source_info:{source:"PULL_FROM_URL",video_url:data.url}});
    return result.publish_id;
  }
  const video=await fetch(data.url,{redirect:"error",signal:AbortSignal.timeout(900000)});
  const size=Number(video.headers.get("content-length"));
  if(!video.ok||!video.body||!Number.isSafeInteger(size)||size<1||!video.headers.get("content-type")?.startsWith("video/mp4"))throw Error();
  const start=await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(30000),
    headers:{...headers,"Content-Type":"application/json","X-Upload-Content-Type":"video/mp4","X-Upload-Content-Length":String(size)},
    body:JSON.stringify({snippet:{title:job.title,description:job.body},status:{privacyStatus:data.privacy,selfDeclaredMadeForKids:data.kids}})
  });
  const location=new URL(start.headers.get("location")||"");
  if(!start.ok||location.protocol!=="https:"||!location.hostname.endsWith(".googleapis.com"))throw Error();
  begin();
  const upload=await fetch(location.href,{method:"PUT",redirect:"error",headers:{...headers,"Content-Length":String(size),"Content-Type":"video/mp4"},
    body:video.body,duplex:"half",signal:AbortSignal.timeout(900000)} as RequestInit);
  if(!upload.ok)throw Error();
  return ((await upload.json()) as {id:string}).id;
}
