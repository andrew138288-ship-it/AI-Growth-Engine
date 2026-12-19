"use client";

import {useState} from "react";
import {FaTiktok,FaYoutube,FaInstagram,FaXTwitter,FaRedditAlien,FaFacebookF,FaLinkedinIn,FaSnapchat,FaThreads,FaDiscord,FaPinterestP,FaTwitch} from "react-icons/fa6";

function Kwai(){
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><circle cx="7" cy="6" r="4"/><circle cx="17" cy="6" r="4"/><rect x="3" y="10" width="13" height="12" rx="3"/><path d="M16 15l5-3v9l-5-3M7 14h5"/></svg>;
}
function Lemon(){
  return <svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4Q13-2 21 5Q25 13 19 20Q11 25 4 20Q-1 12 4 4"/><text x="12" y="18" fill="#fff435" textAnchor="middle" fontSize="17" fontWeight="900">8</text></svg>;
}
const channels=[
  ["TikTok",FaTiktok,"#050508"],["YouTube",FaYoutube,"#ed1634"],["Instagram",FaInstagram,"linear-gradient(35deg,#ffae32,#ed2169,#793dec)"],
  ["X",FaXTwitter,"#050508"],["Reddit",FaRedditAlien,"#ff4800"],["Facebook",FaFacebookF,"#1877f2"],
  ["LinkedIn",FaLinkedinIn,"#0969ac"],["Snapchat",FaSnapchat,"#fffc00"],["Threads",FaThreads,"#060607"],
  ["Discord",FaDiscord,"#5865f2"],["Pinterest",FaPinterestP,"#db0020"],["Twitch",FaTwitch,"#8844ee"],
  ["Kwai",Kwai,"#ff6700"],["Lemon8",Lemon,"#fff435"]
] as const;

type Props={
 accounts:{id:string;platform:string;displayName:string;status:string}[];
 runs:{id:string;query:string;status:string;resultCount:number}[];
 drafts:{id:string;title:string;status:string;platform:string}[];
 posts:{id:string;title:string;status:string;platform:string;due:string}[];
 research:(channel:string)=>void; topics:(channel:string,topic:string)=>void;
 manage:(platform:string)=>void; refresh:()=>void;
};
export function Cockpit({accounts,runs,drafts,posts,research,topics,manage,refresh}:Props){
 const [selected,select]=useState("");
 const [topic,pick]=useState("");
 const groups=channels.map(([name])=>accounts.filter(a=>a.platform===name.toUpperCase()));
 const live=groups.map(group=>group.some(a=>a.status==="CONNECTED"));
 const metrics=[["接入平台",live.filter(Boolean).length+" / 14"],["近期研究",runs.length],["待审核稿件",drafts.filter(d=>d.status==="IN_REVIEW").length],["待发布任务",posts.filter(p=>p.status==="QUEUED").length]];
 const lines=(right:boolean)=><svg className="ge-lines" viewBox="0 0 160 560" preserveAspectRatio="none" aria-hidden="true">
 {channels.map(([name],i)=>{
  const y=i*40+20,mid=280+(i-6.5)*15;
  return <path key={name} data-channel={name} className={live[i]?(selected===name?"hot":"wired"):"off"} d={right?`M0 ${mid} C80 ${mid} 80 ${y} 160 ${y}`:`M0 ${y} C80 ${y} 80 ${mid} 160 ${mid}`}/>;
 })}</svg>;
 const circle=(factory:boolean)=><svg viewBox="0 0 160 118" aria-hidden="true" className="ge-instrument">
 {factory?Array.from({length:5},(_,i)=><path key={i} d="M24 40 80 13 136 40 80 67Z" transform={`translate(0 ${i*10})`} stroke="currentColor" fill="#241f43" fillOpacity=".55"/>):<>
 {[15,30,45,55].map(r=><circle key={r} cx="80" cy="59" r={r} stroke="currentColor" strokeOpacity=".44" fill="none"/>)}
 <path d="M80 4V114M25 59H135" stroke="currentColor" strokeOpacity=".3"/>
 <path className="ge-scan" d="M80 59L80 4A55 55 0 0 1 131 38Z" fill="currentColor" fillOpacity=".22"/>
 <path d="M80 59L131 38" stroke="currentColor"/><circle cx="80" cy="59" r="4" fill="currentColor"/></>}
 </svg>;
 return <div className="ge">
 <div className="ge-stats">{metrics.map(([label,n],i)=><div key={label}><small>0{i+1}　{label}</small><b>{n}</b></div>)}</div>
 <div className="ge-caption"><span>工作流视图　·　{selected||"全部平台"}</span><button onClick={()=>{select("");pick("")}}>清除选择</button><button onClick={refresh}>刷新数据 ↻</button></div>
 <section className="ge-map" aria-label="社媒运营流程">
 <div className="ge-rail"><h3>平台来源 <small>14</small></h3>{channels.map(([name,Icon,color],i)=><button key={name} aria-label={name} aria-pressed={selected===name} onClick={()=>select(selected===name?"":name)}><span style={{background:color,color:[7,13].includes(i)?"black":"white"}}><Icon/></span>{name}<i className={live[i]?"lit":""}/></button>)}</div>
 {lines(false)}
 <section className="ge-unit"><small>01　/　INTELLIGENCE</small>{circle(false)}<h2>市场热点情报</h2>
 <p>{selected||"跨平台"} · 研究与分析</p>
 <div className="ge-items">{runs.filter(r=>r.status==="SUCCEEDED").slice(0,3).map(r=><button key={r.id} aria-pressed={topic===r.query} onClick={()=>pick(topic===r.query?"":r.query)}>{r.query} · {r.resultCount} 条来源</button>)}
 {!runs.some(r=>r.status==="SUCCEEDED")&&<p>暂无研究结果。选择平台后，可查询市场需求或分析公开评论。</p>}</div>
 <button className="ge-action" onClick={()=>research(selected)}>进入市场研究 ↗</button></section>
 <div className="ge-arrow">选题<span>⟶</span></div>
 <section className="ge-unit ge-ai"><small>02　/　AI STUDIO</small>{circle(true)}<h2>AI 内容工厂</h2><p>{topic||"文案 · 海报 · 视频 · 字幕"}</p>
 <div className="ge-items">{drafts.filter(d=>!selected||d.platform===selected.toUpperCase()).slice(0,3).map(d=><div key={d.id}>{d.platform} · {d.title}</div>)}
 {!drafts.some(d=>!selected||d.platform===selected.toUpperCase())&&<p>选取研究主题，生成适合目标平台的草稿，审核后再安排发布。</p>}</div>
 <button className="ge-action" onClick={()=>topics(selected,topic)}>{topic?"用选题创建草稿 →":"查看自动选题 →"}</button></section>
 {lines(true)}
 <div className="ge-rail ge-accounts"><h3>账号矩阵 <small>{accounts.length} 个账号</small></h3>
 {channels.map(([name,Icon,color],i)=><button key={name} title={groups[i]?.map(x=>x.displayName).join("、")||"接入账号"} onClick={()=>manage(name)}><span style={{background:color,color:[7,13].includes(i)?"black":"white"}}><Icon/></span><strong>{groups[i]?.[0]?.displayName||name}</strong><small>{live[i]?"已连接":groups[i]?.length?"已登记":"＋ 接入"}{(groups[i]?.length||0)>1?" · "+groups[i]?.length:""}</small></button>)}</div>
 </section>
 <div className="ge-caption">连线表示后台账号连接状态，不代表实时采集或发布成功。统计范围为当前载入的记录。</div>
 </div>
}