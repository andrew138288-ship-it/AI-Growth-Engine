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

export function Cockpit({research,topics}:{research:(channel:string)=>void;topics:()=>void}){
  const [selected,select]=useState("");
  const [hover,highlight]=useState("");
  const active=hover||selected;
  return <section className="flowmap" aria-label="平台驾驶舱">
    <div className="flowlist" onMouseLeave={()=>highlight("")}>
      {channels.map(([name,Icon,color])=><button key={name} aria-pressed={selected===name}
        onMouseEnter={()=>highlight(name)} onFocus={()=>highlight(name)} onBlur={()=>highlight("")}
        onClick={()=>select(selected===name?"":name)}>
        <span style={{background:color,color:["Lemon8","Snapchat"].includes(name)?"#111":"white"}}><Icon/></span>{name}
      </button>)}
    </div>
    <svg className="flowlines" viewBox="0 0 300 560" preserveAspectRatio="none" aria-hidden="true">
      {channels.map(([name],i)=>{
        const y=i*40+20,end=280+(i-6.5)*12;
        return <path key={name} data-channel={name} d={`M0 ${y} C126 ${y} 174 ${end} 300 ${end}`}
          fill="none" stroke={name===active?"#88ffd5":"#37655e"} strokeWidth={name===active?2:1.2} vectorEffect="non-scaling-stroke"/>;
      })}
    </svg>
    <div className="flowhub">
      <small>INTELLIGENCE / 01</small>
      <h2>市场情报与自动选题</h2>
      <p aria-live="polite">{selected||"全部平台"} · {selected?"已选研究方向":"14 个研究方向"}</p>
      <button onClick={()=>research(selected)}>进入市场研究 ↗</button>
      <button onClick={topics}>查看自动选题 →</button>
    </div>
  </section>;
}
