"use client";
import {useState} from "react";
type Props={
 accounts:{id:string;platform:string;displayName:string;status:string}[];
 runs:{id:string;query:string;status:string;resultCount:number}[];
 drafts:{id:string;title:string;status:string;platform:string}[];
 posts:{id:string;title:string;status:string;platform:string;due:string}[];
 research:(channel:string)=>void; topics:(channel:string,topic:string)=>void;
 manage:(platform:string)=>void; refresh:()=>void;
};
type DeskState={day:number;tab:number;expand:boolean};
function renderDesk(data:Props,state:DeskState){
 const {accounts,runs,drafts,posts}=data;
 const esc=(s:string)=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const channels="TikTok YouTube Instagram X Reddit Facebook LinkedIn Snapchat Threads Discord Pinterest Twitch Kwai Lemon8".split(" ");
 const today=new Date();today.setHours(0,0,0,0);
 const days=Array.from({length:7},(_,i)=>{const d=new Date(today);d.setDate(d.getDate()+i);return d});
 const queue=posts.filter(p=>p.status==="QUEUED").sort((a,b)=>Date.parse(a.due)-Date.parse(b.due));
 const agenda=days.map(d=>queue.filter(p=>new Date(p.due).toDateString()===d.toDateString()));
 const reviews=drafts.filter(d=>d.status==="IN_REVIEW"),open=drafts.filter(d=>d.status==="DRAFT"),approved=drafts.filter(d=>d.status==="APPROVED");
 const blocked=posts.filter(p=>["BLOCKED","CHECK_REQUIRED","HANDOFF"].includes(p.status));
 const topics=runs.filter(r=>r.status==="SUCCEEDED"&&r.resultCount>0);
 const linked=accounts.filter(a=>a.status==="CONNECTED");
 const group=[reviews,blocked,open][state.tab]||[];
 const main=blocked.length?["有 "+blocked.length+" 条发布需要核对","请先检查平台回执或完成人工交接，避免重复发布。","查看发布记录","content"]:reviews.length?["有 "+reviews.length+" 份草稿等你审核","核对内容和目标账号，确认后再排期。","开始审核","content"]:open.length?["继续打磨 "+open.length+" 份草稿","从最近的选题开始，补齐素材和产品信息。","继续创作","content"]:["找到下一个好选题","从真实的买家问题出发，为不同渠道准备内容。","开始研究","research"];
 const wave=Array.from({length:42},(_,i)=>'<path d="M0 '+(260+i*2)+' C160 '+(230-i*8)+' 250 '+(40+i*10)+' 490 '+(-60+i*4)+'" stroke="white" stroke-width="1.1" opacity="'+(.24+i*.012)+'" fill="none"/>').join("");
 const task=(title:string,sub:string,act:string,mark:string)=>'<button class="task" data-act="'+act+'"><strong>'+mark+'</strong><span><b>'+esc(title)+'</b><small>'+esc(sub)+'</small></span><i>↗</i></button>';
 const empty=(s:string)=>'<div class="empty">'+s+'</div>';
 const nums=[open.length,reviews.length,approved.length],sum=nums.reduce((a,b)=>a+b,0)||1;
 const selected=agenda[state.day]||[];
 return `<div class="row"><div><small>${today.toLocaleDateString("zh-CN",{month:"long",day:"numeric",weekday:"long"})}　/　运营工作台</small><h1>今日概览</h1></div><div class="row"><button class="pill" data-act="refresh">↻　刷新</button><button class="pill primary" data-act="content">＋　打开内容工厂</button></div></div>
 <div class="grid"><div class="stack">
 <section class="panel focus"><svg aria-hidden="true" viewBox="0 0 470 260" preserveAspectRatio="none">${wave}</svg><div class="eyebrow">TODAY　 /　优先处理</div><h2>${main[0]}</h2><p>${main[1]}</p><button class="pill" data-act="${main[3]}">${main[2]}　→</button></section>
 <section class="panel"><div class="row"><h2>发布日历</h2><small>未来 7 天 · 本地时间</small></div>
 <div class="week">${days.map((d,i)=>`<button class="day" data-act="day:${i}" aria-pressed="${state.day===i}">${i?"周"+"日一二三四五六"[d.getDay()]:"今天"}<b>${d.getDate()}</b><em>${agenda[i]?.length||"–"}</em></button>`).join("")}</div>
 ${selected.map(p=>task(p.title,p.platform,"content",new Date(p.due).toTimeString().slice(0,5))).join("")||empty("当天还没有待发布内容。")}<button class="link" data-act="content">管理排期与记录 →</button></section>
 <section class="panel"><div class="row section-head"><h2>研究选题</h2><button class="link" data-act="research">市场情报 ↗</button></div>
 ${topics.slice(0,4).map((r,i)=>task(r.query,r.resultCount+" 条来源 · 用作创作主题","topic:"+i,"0"+(i+1))).join("")||empty("完成市场研究后，有来源的主题会出现在这里。")}</section></div>
 <div class="stack"><section class="panel"><div class="row"><h2>工作清单</h2><small>${reviews.length+blocked.length+open.length} 项</small></div>
 <div class="tabs">${["待审核","需核对","草稿"].map((t,i)=>`<button data-act="tab:${i}" aria-pressed="${state.tab===i}">${t} ${[reviews.length,blocked.length,open.length][i]}</button>`).join("")}</div>
 ${group.slice(0,5).map(x=>task(x.title,x.platform+" · "+(state.tab===1?"发布记录":"内容工厂"),"content",esc(x.platform.slice(0,2)))).join("")||empty("这组任务已清空。")}</section>
 <section class="panel"><h2>内容进度</h2><div class="bar">${nums.map((n,i)=>'<div style="background:'+["#aab7d4","#ffb957","#3158ed"][i]+';width:'+n/sum*100+'%"></div>').join("")}</div><div class="legend">${nums.map((n,i)=>'<small>'+["草稿","待审核","已批准"][i]+'<b>'+n+'</b></small>').join("")}</div><button class="link" data-act="content">进入内容工厂 →</button></section>
 <section class="panel"><div class="row section-head"><h2>渠道管理</h2><button class="link" data-act="expand" aria-expanded="${state.expand}">${state.expand?"收起":"全部 14 个"}　⌄</button></div>
 <small>${linked.length} 个已连接账号　/　共登记 ${accounts.length} 个</small>
 ${state.expand?'<div class="channel">'+channels.map(n=>'<button data-act="account:'+n+'">'+n+' · '+linked.filter(a=>a.platform===n.toUpperCase()).length+'</button>').join("")+'</div>':linked.slice(0,3).map(a=>task(a.displayName,a.platform+" · 已连接","account:"+esc(a.platform),esc(a.platform.slice(0,2)))).join("")}
 </section></div></div><p class="muted">仅统计当前工作区已载入的记录。账号连接状态不代表发布成功。</p>`
}
export function Cockpit(props:Props){
 const [state,set]=useState<DeskState>({day:0,tab:0,expand:false});
 return <><style>{"*{box-sizing:border-box}\n.desk{--ink:#182237;--blue:#244ae1;--edge:#e1e5ec;--dim:#606d82;color:var(--ink);font:14px/1.55 \"Inter\",\"Segoe UI\",\"Microsoft YaHei\",sans-serif;min-width:0;color-scheme:light}\n.desk button{appearance:none;background:none;color:inherit;cursor:pointer;font:inherit;border:0;padding:0;text-align:left;transition:background .15s,color .15s}\n.desk button:focus-visible{outline:3px solid #fc9934;outline-offset:2px}\n.desk h1,.desk h2,.desk p{margin:0}.desk h1{font-size:clamp(25px,3vw,33px);letter-spacing:-1px}.desk h2{font-size:18px;letter-spacing:-.4px}.desk small{font-size:12px;color:var(--dim)}\n.desk .row{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}\n.desk .pill{border:1px solid #d6ddea;border-radius:9px;background:white;padding:9px 15px;font-weight:600}\n.desk .pill:hover{background:#edf2ff}.desk .primary{background:var(--blue);color:white;border-color:transparent}.desk .primary:hover{background:#1836b7}\n.desk .grid{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(305px,1fr);gap:20px;margin-top:24px;align-items:start}\n.desk .stack{display:grid;gap:20px;min-width:0}.desk .panel{background:#fff;border:1px solid var(--edge);border-radius:18px;box-shadow:0 3px 8px #21345704;padding:23px;min-width:0}\n.desk .focus{isolation:isolate;overflow:hidden;position:relative;padding:27px 30px;background:linear-gradient(115deg,#102fba,#2853f6 68%,#5682ff);color:white;border:none}\n.desk .focus svg{position:absolute;right:-6%;top:0;width:66%;height:100%;z-index:-1}\n.desk .focus h2{margin:22px 0 6px;font-size:clamp(23px,2.2vw,32px);line-height:1.3;letter-spacing:-.8px}\n.desk .focus p{color:#edf3ff;max-width:66%;min-height:45px;overflow-wrap:anywhere}\n.desk .focus button{color:#1539bd;margin-top:18px;border:0}\n.desk .eyebrow{font:600 11px monospace;letter-spacing:1.6px}.desk .eyebrow:before{content:\"\";display:inline-block;background:#c8ff92;width:8px;height:8px;border-radius:50%;margin-right:8px}\n.desk .link{color:#2348ce;font-size:13px;font-weight:600}.desk .link:hover{text-decoration:underline}\n.desk .week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:21px 0 12px}\n.desk .day{text-align:center;border:1px solid var(--edge);border-radius:12px;padding:11px 0;color:var(--dim);font-size:12px}\n.desk .day b{display:block;font-size:19px;margin:4px 0;color:var(--ink)}\n.desk .day em{font:12px monospace;color:#3154d9}\n.desk .day:hover,.desk .task:hover{background:#f2f6ff}\n.desk button[aria-pressed=true]{background:#eaf0ff;color:#2149d2;border-color:#5978f5}\n.desk .task{width:100%;display:flex;align-items:center;gap:12px;padding:15px 2px;border-top:1px solid #edf0f4;min-width:0}\n.desk .task span{min-width:0;flex:1}.desk .task b,.desk .task small{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}\n.desk .task b{font-size:14px;font-weight:600}.desk .task i{font-style:normal;color:#627088;font-size:12px}.desk .task strong{font:600 13px monospace;color:#2543b2;background:#eef2ff;border-radius:9px;padding:9px}\n.desk .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:17px 0 10px}\n.desk .tabs button{padding:6px 10px;border-radius:8px;background:#f4f6fa;font-size:12px}\n.desk .empty{padding:24px 0;font-size:13px;color:var(--dim)}\n.desk .bar{height:9px;border-radius:6px;background:#edf0f5;display:flex;overflow:hidden;margin:20px 0 15px}\n.desk .legend{display:flex;justify-content:space-between;gap:6px;margin-bottom:19px}\n.desk .legend b{display:block;font-size:23px;font-variant-numeric:tabular-nums}\n.desk .muted{color:var(--dim);font-size:12px;margin:18px 0}\n.desk .section-head{margin-bottom:13px}.desk .channel{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:14px}\n.desk .channel button{border-radius:9px;background:#f5f7fb;padding:10px;font-size:12px}.desk .channel button:hover{background:#e0eaff}\n@media(max-width:1060px){.desk .grid{grid-template-columns:minmax(0,1fr)}}\n@media(max-width:600px){.desk .panel{padding:16px}.desk .focus p{max-width:86%}.desk .focus svg{opacity:.55}.desk .week{gap:3px}.desk .day{font-size:10px}.desk .day b{font-size:16px}.desk .grid,.desk .stack{gap:12px}.desk .task{gap:7px}.desk .pill{padding:8px 11px}}\n@media(prefers-reduced-motion:reduce){.desk button{transition:none}}"}</style><div className="desk" onClick={event=>{
 const button=(event.target as HTMLElement).closest("button");
 const action=button?.dataset.act;if(!action)return;
 const [key,arg=""]=action.split(":");
 if(key==="day"||key==="tab"||key==="expand"){
 set({...state,[key]:key==="expand"?!state.expand:Number(arg)});
 const root=event.currentTarget;
 requestAnimationFrame(()=>Array.from(root.querySelectorAll("button")).find(b=>b.dataset.act===action)?.focus({preventScroll:true}));
 }else if(key==="refresh")void props.refresh();
 else if(key==="research")props.research("");
 else if(key==="account")props.manage(arg);
 else if(key==="content")props.topics("","");
 else if(key==="topic")props.topics("",props.runs.filter(r=>r.status==="SUCCEEDED"&&r.resultCount>0)[Number(arg)]?.query||"");
 }} dangerouslySetInnerHTML={{__html:renderDesk(props,state)}}/></>;
}
