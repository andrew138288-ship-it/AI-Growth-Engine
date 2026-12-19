"use client";
import {useState,useRef} from "react";

type Creator={creator_username:string;privacy_level_options:string[];max_video_post_duration_sec:number};
export function Schedule({draft,accounts,load,send,busy}:{
  draft:{id:string;platform:string;title:string;body:string};
  accounts:{id:string;platform:string;displayName:string;status:string}[];
  load:(id:string)=>Promise<Creator>;
  send:(data:unknown)=>void;busy:boolean
}){
  const {platform}=draft;
  const tik=platform==="TIKTOK", youtube=platform==="YOUTUBE";
  const [account,setAccount]=useState("");
  const [creator,setCreator]=useState<Creator>();
  const [url,setUrl]=useState("");
  const [duration,setDuration]=useState(0);
  const [warning,setWarning]=useState("");
  const active=useRef("");
  const [paid,setPaid]=useState(false);
  const manual=["SNAPCHAT","KWAI","LEMON8"].includes(platform);
  const image=["PINTEREST","INSTAGRAM"].includes(platform);
  const destination=["DISCORD","PINTEREST"].includes(platform);
  if(platform==="REDDIT")return null;
  return <form className="console-inline-form" onSubmit={e=>{
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const privacy=String(form.get("privacy"));
    const settings={platform,destination:String(form.get("destination")||""),url,duration,privacy,kids:form.get("kids")==="yes",brand:form.has("brand"),paid,ai:form.has("ai"),consent:form.has("confirm")};
    send({draftId:draft.id,accountId:account,due:new Date(String(form.get("due"))).toISOString(),confirm:form.has("confirm"),settings});
  }}>
    <h3>{manual?"Prepare manual handoff":"Schedule"} · {platform}</h3>
    {manual?<p>Save the account in Social accounts first. When due, refresh history, copy the draft, post in the app and enter its public link.</p>:
      platform==="TWITCH"?<p>Send the body to your own Twitch chat · 500 characters maximum.</p>:
      !tik&&!youtube&&platform!=="FACEBOOK"?<p>Uses an authorized Postiz account. Sync accounts before scheduling.</p>:null}
    <label>Destination<select required value={account} onChange={async e=>{
      const id=e.target.value;active.current=id;setAccount(id);setCreator(undefined);setWarning("");
      if(tik&&id)try{const data=await load(id);if(active.current===id)setCreator(data);}
      catch{if(active.current===id)setWarning("Reconnect TikTok to load audience permissions.");}
    }}><option value="">Choose a connected account</option>
      {accounts.filter(a=>a.platform===platform&&(manual||a.status==="CONNECTED")).map(a=><option value={a.id} key={a.id}>{a.displayName}</option>)}
    </select></label>
    {destination&&<label>{platform==="DISCORD"?"Discord channel ID":"Pinterest board ID"}<input name="destination" required pattern="[0-9]+"/></label>}
    {(image||manual)&&<label>{manual?"Media URL (optional)":"Public image URL · JPEG or PNG"}<input type="url" required={image} value={url} onChange={e=>setUrl(e.target.value)}/></label>}
    {image&&url.startsWith("https://")&&<img alt="Scheduled image preview" src={url} referrerPolicy="no-referrer" style={{maxWidth:300}}/>}
    {warning&&<p role="alert">{warning}</p>}
    {creator&&<p>@{creator.creator_username} · Up to {creator.max_video_post_duration_sec}s · Comments, duet and stitch off</p>}
    {(tik||youtube)&&<>
      <label>Public MP4 on your configured media domain<input type="url" required value={url} onChange={e=>{setDuration(0);setUrl(e.target.value)}}/></label>
      {url.startsWith("https://")&&<video key={url} controls preload="metadata" style={{maxWidth:"100%",maxHeight:320}} src={url} onLoadedMetadata={e=>setDuration(e.currentTarget.duration)} onError={()=>setDuration(0)}/>}
      {url&&!duration&&<p>Waiting for a playable MP4.</p>}
      {creator&&duration>creator.max_video_post_duration_sec&&<p>Video exceeds this creator’s duration limit.</p>}
      <label>Visibility<select key={account+String(paid)} name="privacy" required defaultValue=""><option value="">Choose visibility</option>
        {(youtube?["private","unlisted","public"]:creator?.privacy_level_options??[]).filter(x=>!paid||x!=="SELF_ONLY").map(x=><option key={x}>{x}</option>)}
      </select></label>
      {youtube&&<label>Made for kids?<select name="kids" required><option value="">Choose audience</option><option value="yes">Yes</option><option value="no">No</option></select></label>}
      {tik&&<>
        <label><input type="checkbox" name="brand"/> Promotes my own brand</label>
        <label><input type="checkbox" checked={paid} onChange={e=>setPaid(e.target.checked)}/> Paid partnership · private visibility unavailable</label>
        <label><input type="checkbox" name="ai"/> AI-generated content</label>
        <p>By posting, you agree to TikTok’s <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noreferrer">Music Usage Confirmation</a> and applicable <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noreferrer">Branded Content Policy</a>.</p>
      </>}
    </>}
    <label>Local date and time<input required name="due" type="datetime-local"/></label>
    <label><input key={account+url} name="confirm" type="checkbox" required/> {manual?"Prepare this draft for manual posting.":"I authorize this "+platform+" post with the selected settings."}</label>
    <button className="primary-button" disabled={busy||((tik||youtube)&&!(duration>0))||(tik&&(!creator||duration>creator.max_video_post_duration_sec))}>{manual?"Schedule handoff":"Schedule post"}</button>
  </form>;
}
