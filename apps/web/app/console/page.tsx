"use client";

import { Cockpit } from "./operations-desk";
import { Schedule } from "./schedule";
import { Media } from "./media";
import { useCallback, useEffect, useState, type FormEvent } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";
type Section = "overview" | "research" | "competitors" | "content" | "accounts" | "integrations" | "tasks" | "team" | "audit";
type UserSession = { token: string; user: { id: string; email: string; name: string }; workspace: { id: string; name: string; role: string } };
type Account = { id: string; platform: string; displayName: string; profileUrl?: string | null; status: string };
type Integration = { id: string; provider: string; label: string; status: string; metadata: Record<string, unknown> };
type Task = { id: string; type: string; title: string; status: string; createdAt: string };
type Member = { id: string; role: string; user: { name: string; email: string; isActive: boolean } };
type Audit = { id: string; action: string; resource: string; createdAt: string; actor?: { name: string } | null };
type ResearchRun = { id: string; category: string; query: string; country?: string | null; industry?: string | null; answer?: string | null; status: string; resultCount: number; createdAt: string; _count?: { sources: number } };
type ResearchResult = ResearchRun & { error?: string; previousAt?: string; sources: { isNew?: boolean; id: string; title: string; url: string; snippet: string; score?: number | null; publishedAt?: string | null }[] };
type Competitor = { nextCheckAt?: string | null; id: string; name: string; website?: string | null; platform?: string | null; handle?: string | null; notes?: string | null };
type ContentDraft = { id: string; platform: string; language: string; goal: string; topic: string; title: string; body: string; status: string; hashtags: string[]; reviewNote?: string | null; createdAt: string };

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const sections: { id: Section; label: string }[] = [
  { id: "overview", label: "今日概览" },
  { id: "research", label: "研究中心" },
  { id: "competitors", label: "竞品监控" },
  { id: "content", label: "AI 内容工厂" },
  { id: "accounts", label: "平台账号" },
  { id: "integrations", label: "API 管理" },
  { id: "tasks", label: "任务中心" },
  { id: "team", label: "团队权限" },
  { id: "audit", label: "审计日志" },
];

type LabData={skills:{id:string;label:string}[];sources:{path:string;label:string;param:string}[]};
function ResearchLab({token,useTopic}:{token:string;useTopic:(topic:string)=>void}){
  const [data,setData]=useState<LabData>({skills:[],sources:[]});
  const [skill,choose]=useState("outlier-post-finder");
  const [source,select]=useState("paste");
  const [busy,working]=useState(false);
  const [error,fail]=useState("");
  const [report,show]=useState("");
  const raw=skill==="scrapecreators-api";
  useEffect(()=>{request<LabData>("/research/skills",token).then(setData).catch(()=>fail("无法读取工作流"));},[token]);
  async function run(e:FormEvent<HTMLFormElement>){
    e.preventDefault();working(true);show("");fail("");
    const form=new FormData(e.currentTarget);
    try{
      const output=await request<{result:string;truncated:boolean}>("/research/skills/run",token,{method:"POST",body:JSON.stringify({skill,source,value:form.get("value"),goal:form.get("goal")||""})});
      show((output.truncated?"仅使用前 32000 字符，样本已截断。\\n":"")+output.result);
    }catch(err){fail(err instanceof Error?err.message:"执行失败");}finally{working(false);}
  }
  return <form className="console-inline-form" onSubmit={run}>
    <h2>社媒研究工作台 · {data.skills.length} 项</h2>
    <label>研究工作流<select disabled={busy} value={skill} onChange={e=>{choose(e.target.value);show("");if(e.target.value==="scrapecreators-api"&&source==="paste")select(data.sources[0]!.path);}}>
      {data.skills.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
    <label>数据来源<select disabled={busy} value={source} onChange={e=>{select(e.target.value);show("")}}>
      {!raw&&<option value="paste">粘贴已有数据</option>}{data.sources.map(x=><option key={x.path} value={x.path}>{x.label}</option>)}</select></label>
    <label>{source==="paste"?"公开样本、字幕、评论或 CSV":({url:"公开帖子完整链接",handle:"账号名（不含 @）"} as Record<string,string>)[data.sources.find(x=>x.path===source)?.param||""]||"检索关键词"}
      <textarea key={source} required rows={3} name="value" maxLength={source==="paste"?32000:500} disabled={busy}/></label>
    {!raw&&<label>分析目标<input name="goal" maxLength={500} placeholder="例如：识别跨境卖家的前三个运营痛点"/></label>}
    <small>{source!=="paste"?"查询将使用 ScrapeCreators 额度。":""}{!raw?"样本将提交给 OpenAI 分析。":"仅获取数据，不调用模型。"}</small>
    <button className="primary-button" disabled={busy||!data.skills.length}>{busy?"处理中…":"执行工作流"}</button>
    {error&&<p role="alert">{error}</p>}
    {report&&<><textarea rows={14} readOnly value={report} onFocus={e=>e.target.select()}/>
    <a download={skill+".txt"} href={"data:text/plain;charset=utf-8,"+encodeURIComponent(report)}>下载结果</a>
    {!raw&&<button type="button" className="table-action" onClick={()=>useTopic(report)}>送入内容工厂作为参考</button>}</>}
  </form>
}

export default function ConsolePage() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [section, setSection] = useState<Section>("overview");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("My Growth Workspace");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [memberRoleDrafts, setMemberRoleDrafts] = useState<Record<string, string>>({});
  const [audit, setAudit] = useState<Audit[]>([]);
  const [researchRuns, setResearchRuns] = useState<ResearchRun[]>([]);
  const [latestResearch, setLatestResearch] = useState<ResearchResult | null>(null);
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [topics,setTopics]=useState<{title:string;url:string}[]>([]);
  const [posts,setPosts]=useState<{body:string;settings?:{url?:string};platform:string;id:string;title:string;status:string;community:string;due:string;result?:string}[]>([]);
  const [contentDrafts, setContentDrafts] = useState<ContentDraft[]>([]);
  const [contentPlatform, setContentPlatform] = useState("INSTAGRAM");
  const [contentLanguage, setContentLanguage] = useState("English");
  const [contentGoal, setContentGoal] = useState("Build awareness and engagement");
  const [contentTone, setContentTone] = useState("clear, helpful and credible");
  const [contentTopic, setContentTopic] = useState("");
  const [contentAudience, setContentAudience] = useState("");
  const [contentContext, setContentContext] = useState("");
  const [researchCategory, setResearchCategory] = useState("MARKET");
  const [researchQuery, setResearchQuery] = useState("");
  const [researchCountry, setResearchCountry] = useState("");
  const [researchIndustry, setResearchIndustry] = useState("");
  const [researchTimeRange, setResearchTimeRange] = useState("month");
  const [competitorName, setCompetitorName] = useState("");
  const [competitorWebsite, setCompetitorWebsite] = useState("");
  const [competitorPlatform, setCompetitorPlatform] = useState("Instagram");
  const [competitorHandle, setCompetitorHandle] = useState("");
  const [platform, setPlatform] = useState("INSTAGRAM");
  const [displayName, setDisplayName] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [provider, setProvider] = useState("openai");
  const [integrationLabel, setIntegrationLabel] = useState("Primary");
  const [secret, setSecret] = useState("");
  const [taskType, setTaskType] = useState("RESEARCH");
  const [taskTitle, setTaskTitle] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSection = useCallback(async () => {
    if (!session) return;
    setError("");
    try {
      if(section==="overview"){
        const [a,r,d,p]=await Promise.all([request<Account[]>("/accounts",session.token),request<ResearchRun[]>("/research/runs",session.token),request<ContentDraft[]>("/content",session.token),request<typeof posts>("/publications",session.token)]);
        setAccounts(a);setResearchRuns(r);setContentDrafts(d);setPosts(p);
      }
      if (section === "accounts") setAccounts(await request<Account[]>("/accounts", session.token));
      if (section === "integrations") setIntegrations(await request<Integration[]>("/integrations", session.token));
      if (section === "tasks") setTasks(await request<Task[]>("/tasks", session.token));
      if (section === "team") setMembers(await request<Member[]>("/members", session.token));
      if (section === "audit") setAudit(await request<Audit[]>("/audit-logs", session.token));
      if (section === "research") setResearchRuns(await request<ResearchRun[]>("/research/runs", session.token));
      if (section === "competitors") setCompetitors(await request<Competitor[]>("/competitors", session.token));
      if (section === "content") {
        const [drafts,ideas,history,accounts]=await Promise.all([
          request<ContentDraft[]>("/content",session.token),request<typeof topics>("/topics",session.token),
          request<typeof posts>("/publications",session.token),request<Account[]>("/accounts",session.token)
        ]);
        setContentDrafts(drafts);setTopics(ideas);setPosts(history);setAccounts(accounts);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this section");
    }
  }, [session, section]);

  useEffect(() => { void loadSection(); }, [loadSection]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const body = mode === "login"
        ? { email, password }
        : { email, password, name, workspaceName };
      const result = await request<UserSession>(path, undefined, { method: "POST", body: JSON.stringify(body) });
      setSession(result);
      setNotice(`Signed in to ${result.workspace.name}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed");
    } finally { setBusy(false); }
  }

  async function runResearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request<ResearchResult>("/research/search", session.token, {
        method: "POST",
        body: JSON.stringify({
          category: researchCategory,
          query: researchQuery,
          country: researchCountry || undefined,
          industry: researchIndustry || undefined,
          timeRange: researchTimeRange,
        }),
      });
      await openRun(result.id);
      setNotice(`Research completed: ${result.sources.length} sources captured.`);
      setResearchRuns(await request<ResearchRun[]>("/research/runs", session.token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Research request failed. Check that a Tavily API key is configured.");
    } finally { setBusy(false); }
  }

  async function act(path:string,data:unknown){
    if(!session)return;
    setBusy(true);setError("");
    try{const result=await request<{count?:number}>(path,session.token,{method:"POST",body:JSON.stringify(data)});await loadSection();if(result?.count)setNotice(result.count+" authorized accounts synced");}
    catch(e){setError(e instanceof Error?e.message:"Request failed");}
    finally{setBusy(false);}
  }

  async function connectChannel(platform:string){
    const base=platform==="REDDIT"?"/reddit":"/channels/"+platform;
    if(!session)return;
    const popup=window.open("about:blank","_blank","popup,width=620,height=760");
    if(!popup){setError("Enable popups for authorization");return;}
    try{
      const {url}=await request<{url:string}>(base+"/start",session.token,{method:"POST",body:"{}"});
      const receive=(e:MessageEvent)=>{
        if(e.origin!==location.origin||e.source!==popup)return;
        window.removeEventListener("message",receive);
        if(!e.data?.code||e.data.state!==new URL(url).searchParams.get("state")){setError("Authorization cancelled");return;}
        void act(base+"/finish",e.data);
      };
      window.addEventListener("message",receive);
      setTimeout(()=>window.removeEventListener("message",receive),600000);
      popup.location.href=url;
    }catch(e){popup.close();setError(e instanceof Error?e.message:"Authorization failed");}
  }

  async function generateContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request<ContentDraft>("/content/generate", session.token, {
        method: "POST",
        body: JSON.stringify({
          platform: contentPlatform,
          language: contentLanguage,
          goal: contentGoal,
          tone: contentTone,
          topic: contentTopic,
          audience: contentAudience,
          productContext: contentContext || undefined,
        }),
      });
      setNotice("AI draft generated. Review it before submitting for approval.");
      setContentTopic("");
      setContentDrafts(await request<ContentDraft[]>("/content", session.token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Content generation failed. Check your OpenAI integration.");
    } finally { setBusy(false); }
  }

  async function contentAction(id: string, action: "submit" | "approve" | "reject") {
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (action === "submit") {
        await request(`/content/${id}/submit-review`, session.token, { method: "POST", body: JSON.stringify({}) });
      } else {
        await request(`/content/${id}/decision`, session.token, {
          method: "POST",
          body: JSON.stringify({ decision: action === "approve" ? "APPROVE" : "REJECT" }),
        });
      }
      setNotice(action === "submit" ? "Draft submitted for review." : action === "approve" ? "Content approved." : "Content rejected.");
      setContentDrafts(await request<ContentDraft[]>("/content", session.token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Content review action failed");
    } finally { setBusy(false); }
  }

  async function updateMemberRole(member: Member) {
    if (!session) return;
    const role = memberRoleDrafts[member.id] ?? member.role;
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/members/${member.id}/role`, session.token, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      setNotice(`Updated ${member.user.name}'s role to ${role}.`);
      setMembers(await request<Member[]>("/members", session.token));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update member role");
    } finally { setBusy(false); }
  }

  async function openRun(id:string) {
    if (!session) return;
    setBusy(true); setError("");
    try { setLatestResearch(await request<ResearchResult>("/research/runs/"+id, session.token)); }
    catch { setError("Unable to load research evidence."); }
    finally { setBusy(false); }
  }

  async function schedule(x:Competitor) {
    if (!session) return;
    setBusy(true); setError("");
    try {
      const result = await request<{nextCheckAt:string|null}>("/competitors/"+x.id+"/schedule",session.token,{
        method:"PATCH",body:JSON.stringify({daily:!x.nextCheckAt})
      });
      setCompetitors(rows=>rows.map(row=>row.id===x.id?{...row,...result}:row));
    } catch { setError("Could not change monitoring schedule."); }
    finally { setBusy(false); }
  }

  async function researchCompetitor(competitor: Competitor) {
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request<ResearchResult>("/research/search", session.token, {
        method: "POST",
        body: JSON.stringify({
          category: "COMPETITOR",
          query: `Analyze competitor ${competitor.name}: products, positioning, pricing signals, target audience, customer feedback and recent public marketing activity. Website: ${competitor.website ?? "not supplied"}. Social handle: ${competitor.handle ?? "not supplied"}.`,
        }),
      });
      await openRun(result.id);
      setSection("research");
      setNotice(`Competitor research completed for ${competitor.name}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Competitor research failed");
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>, path: string, body: unknown, success: string) {
    event.preventDefault();
    if (!session) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request(path, session.token, { method: "POST", body: JSON.stringify(body) });
      setNotice(success);
      if (path === "/integrations") setSecret("");
      if (path === "/accounts") { setDisplayName(""); setProfileUrl(""); }
      if (path === "/tasks") setTaskTitle("");
      await loadSection();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally { setBusy(false); }
  }

  if (!session) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <a className="back-link" href="/">← AI Growth Engine</a>
          <div className="console-kicker">WORKSPACE ACCESS</div>
          <h1>{mode === "login" ? "Welcome back." : "Create your workspace."}</h1>
          <p className="console-muted">Sign in to manage market research, social accounts, integrations and operational tasks.</p>
          <form onSubmit={authenticate} className="console-form">
            {mode === "register" && <>
              <label>Your name<input required minLength={2} value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></label>
              <label>Workspace name<input required minLength={2} value={workspaceName} onChange={e => setWorkspaceName(e.target.value)} /></label>
            </>}
            <label>Email<input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" /></label>
            <label>Password<input required type="password" minLength={mode === "register" ? 12 : 1} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === "register" ? "At least 12 characters" : "Your password"} /></label>
            <button className="primary-button" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create workspace"}</button>
          </form>
          <button className="text-button" onClick={() => setMode(mode === "login" ? "register" : "login")}>
            {mode === "login" ? "New here? Create a workspace" : "Already have an account? Sign in"}
          </button>
          {error && <div className="console-alert error">{error}</div>}
          <div className="console-footnote">For local development. Your bearer token stays in memory and is cleared when you leave or refresh this page.</div>
        </section>
      </main>
    );
  }

  return (
    <main className={section==="overview"?"console-shell new-desk":"console-shell"}>
      <aside className="console-sidebar">
        <a className="console-brand" href="/"><span className="console-brand-mark">✳</span> Growth Engine</a>
        <div className="console-kicker">WORKSPACE</div>
        <div className="workspace-chip"><span className="live-dot" />{session.workspace.name}</div>
        <nav>{sections.map(item => <button key={item.id} className={section === item.id ? "console-nav active" : "console-nav"} onClick={() => setSection(item.id)}>{item.label}</button>)}</nav>
        <div className="console-user"><strong>{session.user.name}</strong><span>{session.workspace.role}</span><button onClick={() => window.location.reload()}>退出登录</button></div>
      </aside>
      <section className="console-main">
        {section!=="overview"&&<header className="console-header">
          <div><div className="console-kicker">OPERATIONS / {section.toUpperCase()}</div><h1>{sections.find(x => x.id === section)?.label}</h1></div>
          <span className="phase-pill">{session.workspace.name}</span>
        </header>}
        {notice && <div className="console-alert success">{notice}</div>}
        {error && <div className="console-alert error">{error}</div>}
        {section === "overview" && <div className="console-overview">
          <Cockpit accounts={accounts} runs={researchRuns} drafts={contentDrafts} posts={posts}
            refresh={()=>void loadSection()} manage={name=>{setPlatform(name.toUpperCase());setSection("accounts")}}
            research={channel=>{setResearchQuery(channel?channel+" 市场需求、热门话题与用户痛点":"");setSection("research")}}
            topics={(channel,topic)=>{if(channel)setContentPlatform(channel.toUpperCase());if(topic){setContentTopic(topic.slice(0,240));setNotice("已将研究主题填入内容工厂")};setSection("content")}}/>
        </div>}
        {section === "research" && <div className="console-content"><ResearchLab token={session.token} useTopic={text=>{setContentContext(text.slice(0,1500));setSection("content")}}/>
          <form className="console-inline-form" onSubmit={runResearch}>
            <h2>Run evidence-backed market research</h2>
            <div className="form-row research-form-row">
              <label>Research type<select value={researchCategory} onChange={e=>setResearchCategory(e.target.value)}>{["MARKET","COMPETITOR","TREND","CUSTOMER"].map(x=><option key={x}>{x}</option>)}</select></label>
              <label>Country / market<input value={researchCountry} onChange={e=>setResearchCountry(e.target.value)} placeholder="Germany, United States…" /></label>
              <label>Industry / product<input value={researchIndustry} onChange={e=>setResearchIndustry(e.target.value)} placeholder="Beauty, apparel, consumer electronics…" /></label>
              <label>Time range<select value={researchTimeRange} onChange={e=>setResearchTimeRange(e.target.value)}>{["day","week","month","year"].map(x=><option key={x}>{x}</option>)}</select></label>
            </div>
            <label className="research-query-label">Research question<input required minLength={3} value={researchQuery} onChange={e=>setResearchQuery(e.target.value)} placeholder="What unmet demand and fast-growing product segments are emerging?" /></label>
            <button className="primary-button" disabled={busy}>Run research</button>
            <p className="console-muted">Uses the Tavily Search API. Add a provider named <strong>tavily</strong> under API integrations first. Each run stores source URLs, snippets, relevance scores and retrieval time. Search results are evidence, not verified market-size statistics.</p>
          </form>
          {latestResearch && <article className="research-answer"><div className="console-kicker">RESEARCH EVIDENCE · {latestResearch.category}</div><h3>{latestResearch.query}</h3><p>{latestResearch.previousAt && "Compared with "+new Date(latestResearch.previousAt).toLocaleString()}</p><p>{latestResearch.error ?? latestResearch.answer ?? "No summary returned; review the source results below."}</p><div className="research-sources">{latestResearch.sources.map(s=><a key={s.id} href={s.url} target="_blank" rel="noreferrer"><strong>{s.isNew && "New source · "}{s.title}</strong><small>{s.publishedAt && new Date(s.publishedAt).toLocaleDateString()} {latestResearch.category==="CUSTOMER" && "Potential buyer · verify demand"} {latestResearch.category==="TREND" && "News signal · not measured growth"}</small><span>{s.snippet}</span><small>{s.url}</small></a>)}</div></article>}
          <div className="console-table-wrap"><table><thead><tr><th>Research run</th><th>Type</th><th>Market</th><th>Status</th><th>Sources</th></tr></thead><tbody>{researchRuns.map(r=><tr key={r.id}><td><button className="table-action" disabled={busy} onClick={()=>void openRun(r.id)}>{r.query}</button><br/>{new Date(r.createdAt).toLocaleString()}</td><td>{r.category}</td><td>{[r.country,r.industry].filter(Boolean).join(" · ") || "Global"}</td><td><span className="state-tag">{r.status}</span></td><td>{r._count?.sources ?? r.resultCount}</td></tr>)}{researchRuns.length===0&&<tr><td colSpan={5} className="empty-row">No research runs yet. Configure Tavily and run your first query.</td></tr>}</tbody></table></div>
        </div>}
        {section === "competitors" && <div className="console-content">
          <form className="console-inline-form" onSubmit={e=>submit(e,"/competitors",{name:competitorName,website:competitorWebsite || undefined,platform:competitorPlatform,handle:competitorHandle || undefined},"Competitor added to your watchlist.")}>
            <h2>Add a competitor to monitor</h2><div className="form-row">
              <label>Brand / company<input required minLength={2} value={competitorName} onChange={e=>setCompetitorName(e.target.value)} placeholder="Competitor name" /></label>
              <label>Website<input type="url" value={competitorWebsite} onChange={e=>setCompetitorWebsite(e.target.value)} placeholder="https://…" /></label>
              <label>Social platform<select value={competitorPlatform} onChange={e=>setCompetitorPlatform(e.target.value)}>{["Instagram","TikTok","YouTube","LinkedIn","X","Reddit","Facebook"].map(x=><option key={x}>{x}</option>)}</select></label>
              <label>Handle<input value={competitorHandle} onChange={e=>setCompetitorHandle(e.target.value)} placeholder="@brand" /></label>
              <button className="primary-button" disabled={busy}>Add competitor</button>
            </div><p className="console-muted">Watchlist registration is active. Automated monitoring and change alerts will be delivered in the next P1 increment using permitted public sources and official APIs.</p>
          </form>
          <div className="console-table-wrap"><table><thead><tr><th>Competitor</th><th>Website</th><th>Platform</th><th>Handle</th><th>Action</th></tr></thead><tbody>{competitors.map(x=><tr key={x.id}><td>{x.name}</td><td>{x.website && /^https?:\/\//i.test(x.website) ? <a href={x.website} target="_blank" rel="noreferrer">Open ↗</a> : "—"}</td><td>{x.platform ?? "—"}</td><td>{x.handle ?? "—"}</td><td><button className="table-action" disabled={busy} onClick={()=>void researchCompetitor(x)}>Research ↗</button><button className="table-action" disabled={busy} onClick={()=>void schedule(x)}>{x.nextCheckAt?"Pause daily checks":"Enable daily search (uses credits)"}</button>{x.nextCheckAt && <small>Next due {new Date(x.nextCheckAt).toLocaleString()} · See Market research for results</small>}</td></tr>)}{competitors.length===0&&<tr><td colSpan={5} className="empty-row">No competitors added yet.</td></tr>}</tbody></table></div>
        </div>}
        {section === "content" && <div className="console-content">
          <section className="console-inline-form">
            <h2>Topics from recent evidence</h2>
            {!topics.length&&<p>Run market research to collect source headlines.</p>}
            {topics.map(t=><p key={t.title}><button className="table-action" onClick={()=>setContentTopic(t.title.slice(0,240))}>{t.title}</button> <a href={t.url} target="_blank" rel="noreferrer">Source ↗</a></p>)}
          </section>
          <section className="console-inline-form">
            <h2>Publishing calendar</h2>
            {["REDDIT","FACEBOOK","TIKTOK","YOUTUBE","TWITCH"].map(p=><button key={p} className="table-action" onClick={()=>void connectChannel(p)}>Connect {p}</button>)}
            <p>Instagram · X · LinkedIn · Discord · Threads · Pinterest — authorize in Postiz, then add provider <strong>postiz</strong> in API integrations.</p>
            <button className="table-action" disabled={busy} onClick={()=>void act("/postiz/sync",{})}>Sync Postiz accounts</button>
            <button className="table-action" onClick={()=>void loadSection()}>Refresh history</button>
            {!posts.length&&<p>Approve a supported draft to schedule a post.</p>}
            {posts.map(p=><p key={p.id}>{p.title} · {p.platform} {p.community&&"r/"+p.community} · {new Date(p.due).toLocaleString()} · {p.status} {p.result}
            {p.status==="HANDOFF"&&<span><textarea readOnly value={p.title+"\n\n"+p.body} onFocus={e=>e.target.select()}/>
            {p.settings?.url&&<a href={p.settings.url} target="_blank" rel="noreferrer">Open media</a>}
            <button className="table-action" onClick={()=>{const url=window.prompt("Paste the HTTPS link after posting manually");if(url)void act("/publications/"+p.id+"/receipt",{url});}}>Record manual post link</button></span>}
            {p.status==="QUEUED"&&<button className="table-action" onClick={()=>void act("/publications/"+p.id+"/cancel",{})}>Cancel</button>}</p>)}
          </section>
          <form className="console-inline-form" onSubmit={generateContent}>
            <h2>Generate platform-ready social copy</h2>
            <div className="form-row research-form-row">
              <label>Platform<select value={contentPlatform} onChange={e=>setContentPlatform(e.target.value)}>{["INSTAGRAM","FACEBOOK","TIKTOK","YOUTUBE","LINKEDIN","X","REDDIT","PINTEREST","THREADS","TWITCH","DISCORD","SNAPCHAT","KWAI","LEMON8"].map(x=><option key={x}>{x}</option>)}</select></label>
              <label>Language<input value={contentLanguage} onChange={e=>setContentLanguage(e.target.value)} /></label>
              <label>Campaign goal<input value={contentGoal} onChange={e=>setContentGoal(e.target.value)} /></label>
              <label>Tone<input value={contentTone} onChange={e=>setContentTone(e.target.value)} /></label>
            </div>
            <div className="form-row research-form-row content-form-row">
              <label>Topic<input required minLength={3} value={contentTopic} onChange={e=>setContentTopic(e.target.value)} placeholder="A new product launch…" /></label>
              <label>Target audience<input required minLength={2} value={contentAudience} onChange={e=>setContentAudience(e.target.value)} placeholder="First-time buyers in the UK…" /></label>
            </div>
            <label className="research-query-label">Product facts / approved claims<textarea rows={3} value={contentContext} onChange={e=>setContentContext(e.target.value)} placeholder="Only include product facts that have been verified and may be used in public marketing." /></label>
            <button className="primary-button" disabled={busy}>Generate draft</button>
            <p className="console-muted">Requires an OpenAI integration saved with provider name <strong>openai</strong>. The system creates a draft only; it does not publish. Unsupported claims are explicitly prohibited in the generation instructions.</p>
          </form>
          <div className="content-draft-list">{contentDrafts.map(d=><article className="content-draft" key={d.id}>
            <div className="content-draft-head"><div><span className="console-kicker">{d.platform} · {d.language}</span><h3>{d.title}</h3></div><span className="state-tag">{d.status}</span></div>
            <p className="content-topic">{d.goal} · {d.topic}</p><pre>{d.body}</pre>
            {d.reviewNote&&<p className="review-note">Review note: {d.reviewNote}</p>}
            <div className="draft-actions">
              {d.status === "DRAFT" || d.status === "REJECTED" ? <button className="table-action" disabled={busy} onClick={()=>void contentAction(d.id,"submit")}>Submit for review</button> : null}
              {d.status === "IN_REVIEW" && (session.workspace.role === "OWNER" || session.workspace.role === "ADMIN") ? <><button className="table-action" disabled={busy} onClick={()=>void contentAction(d.id,"approve")}>Approve</button><button className="table-action reject-action" disabled={busy} onClick={()=>void contentAction(d.id,"reject")}>Reject</button></> : null}
            </div>
            <Media title={d.title} body={d.body} tags={d.hashtags}/>
            {d.status==="APPROVED"&&<Schedule draft={d} accounts={accounts} busy={busy} load={id=>request("/channels/creator/"+id,session.token)} send={data=>void act("/publications",data)}/>}
            {d.status==="APPROVED"&&d.platform==="REDDIT"&&<form className="console-inline-form" onSubmit={e=>{
              e.preventDefault();
              const data=new FormData(e.currentTarget);
              void act("/publications",{draftId:d.id,accountId:data.get("account"),community:data.get("community"),due:new Date(String(data.get("due"))).toISOString(),confirm:true});
            }}>
              <label>Reddit account<select name="account" required><option value="">Choose account</option>{accounts.filter(a=>a.platform==="REDDIT"&&a.status==="CONNECTED").map(a=><option key={a.id} value={a.id}>{a.displayName}</option>)}</select></label>
              <label>Subreddit without r/<input name="community" required pattern="[A-Za-z0-9_]{2,21}"/></label>
              <label>Local date and time<input name="due" type="datetime-local" required/></label>
              <label><input type="checkbox" required/> I checked the community rules and authorize publishing this title and body only.</label>
              <button disabled={busy} className="primary-button">Schedule Reddit post</button>
            </form>}
          </article>)}{contentDrafts.length===0&&<div className="empty-content">No content drafts yet. Configure OpenAI and generate your first draft.</div>}</div>
        </div>}
        {section === "accounts" && <div className="console-content">{["REDDIT","FACEBOOK","TIKTOK","YOUTUBE","TWITCH"].map(p=><button key={p} className="table-action" onClick={()=>void connectChannel(p)}>Connect {p}</button>)}
            <p>Instagram · X · LinkedIn · Discord · Threads · Pinterest — authorize in Postiz, then add provider <strong>postiz</strong> in API integrations.</p>
            <button className="table-action" disabled={busy} onClick={()=>void act("/postiz/sync",{})}>Sync Postiz accounts</button>
          <form className="console-inline-form" onSubmit={e=>submit(e,"/accounts",{platform,displayName,profileUrl:profileUrl || undefined},"Social account added to inventory.")}>
            <h2>Add social account</h2><div className="form-row">
              <label>Platform<select value={platform} onChange={e=>setPlatform(e.target.value)}>{["INSTAGRAM","FACEBOOK","TIKTOK","YOUTUBE","LINKEDIN","X","REDDIT","PINTEREST","THREADS","TWITCH","DISCORD","SNAPCHAT","KWAI","LEMON8"].map(x=><option key={x}>{x}</option>)}</select></label>
              <label>Account name<input required minLength={2} value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="@brand or channel name" /></label>
              <label>Profile URL<input type="url" value={profileUrl} onChange={e=>setProfileUrl(e.target.value)} placeholder="https://…" /></label>
              <button className="primary-button" disabled={busy}>Add account</button>
            </div><p className="console-muted">This creates an account record only. OAuth authorization and live publishing are part of P3.</p>
          </form>
          <div className="console-table-wrap"><table><thead><tr><th>Platform</th><th>Account</th><th>Status</th><th>Profile</th></tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td>{a.platform}</td><td>{a.displayName}</td><td><span className="state-tag">{a.status}</span></td><td>{a.profileUrl ? <a href={a.profileUrl} target="_blank" rel="noreferrer">Open ↗</a> : "—"}</td></tr>)}{accounts.length===0&&<tr><td colSpan={4} className="empty-row">No accounts added yet.</td></tr>}</tbody></table></div>
        </div>}
        {section === "integrations" && <div className="console-content">
          <form className="console-inline-form" onSubmit={e=>submit(e,"/integrations",{provider,label:integrationLabel,secret,metadata:{createdFrom:"web-console"}},"Credential encrypted and saved. Clear the secret field for safety.")}>
            <h2>Connect an API provider</h2><div className="form-row">
              <label>Provider<input required value={provider} onChange={e=>setProvider(e.target.value)} placeholder="openai, tavily, postiz…" /></label>
              <label>Label<input required value={integrationLabel} onChange={e=>setIntegrationLabel(e.target.value)} /></label>
              <label>API key / secret<input required type="password" minLength={8} value={secret} onChange={e=>setSecret(e.target.value)} autoComplete="new-password" /></label>
              <button className="primary-button" disabled={busy}>Save securely</button>
            </div><p className="console-muted">Requires CREDENTIALS_ENCRYPTION_KEY on the API server. Secrets are encrypted with AES-256-GCM and never returned in list responses. Saving a key does not mean the provider connection has been tested.</p>
          </form>
          <div className="console-table-wrap"><table><thead><tr><th>Provider</th><th>Label</th><th>Status</th><th>Created</th></tr></thead><tbody>{integrations.map(i=><tr key={i.id}><td>{i.provider}</td><td>{i.label}</td><td><span className="state-tag">{i.status}</span></td><td>Configured</td></tr>)}{integrations.length===0&&<tr><td colSpan={4} className="empty-row">No API integrations configured.</td></tr>}</tbody></table></div>
        </div>}
        {section === "tasks" && <div className="console-content">
          <form className="console-inline-form" onSubmit={e=>submit(e,"/tasks",{type:taskType,title:taskTitle,payload:{source:"web-console"}},"Task queued.")}>
            <h2>Create an operational task</h2><div className="form-row">
              <label>Task type<select value={taskType} onChange={e=>setTaskType(e.target.value)}>{["RESEARCH","CONTENT_GENERATION","MEDIA_RENDER","PUBLISH","ANALYTICS_SYNC","CUSTOM"].map(x=><option key={x}>{x}</option>)}</select></label>
              <label>Task title<input required minLength={2} value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="Research demand in Germany…" /></label>
              <button className="primary-button" disabled={busy}>Queue task</button>
            </div><p className="console-muted">Tasks are persisted in PostgreSQL. Background execution, retry and worker orchestration are the next P0 increment.</p>
          </form>
          <div className="console-table-wrap"><table><thead><tr><th>Task</th><th>Type</th><th>Status</th><th>Created</th></tr></thead><tbody>{tasks.map(t=><tr key={t.id}><td>{t.title}</td><td>{t.type}</td><td><span className="state-tag">{t.status}</span></td><td>{new Date(t.createdAt).toLocaleString()}</td></tr>)}{tasks.length===0&&<tr><td colSpan={4} className="empty-row">No tasks queued yet.</td></tr>}</tbody></table></div>
        </div>}
        {section === "team" && <div className="console-content"><div className="console-table-wrap"><table><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Account</th><th>Action</th></tr></thead><tbody>{members.map(m=><tr key={m.id}><td>{m.user.name}</td><td>{m.user.email}</td><td>{m.role === "OWNER" ? <span className="state-tag">OWNER</span> : (session.workspace.role === "OWNER" || session.workspace.role === "ADMIN") ? <select className="role-select" value={memberRoleDrafts[m.id] ?? m.role} onChange={e=>setMemberRoleDrafts(v=>({...v,[m.id]:e.target.value}))}><option value="ADMIN">ADMIN</option><option value="OPERATOR">OPERATOR</option><option value="VIEWER">VIEWER</option></select> : <span className="state-tag">{m.role}</span>}</td><td>{m.user.isActive?"Active":"Disabled"}</td><td>{m.role !== "OWNER" && (session.workspace.role === "OWNER" || session.workspace.role === "ADMIN") ? <button className="table-action" disabled={busy || (memberRoleDrafts[m.id] ?? m.role) === m.role} onClick={()=>void updateMemberRole(m)}>Save role</button> : "—"}</td></tr>)}{members.length===0&&<tr><td colSpan={5} className="empty-row">No members found.</td></tr>}</tbody></table></div><p className="console-muted">Owners and admins can change member roles. The API prevents admins from promoting another member to ADMIN and protects the workspace OWNER role. Invitations and account deactivation are a later P0 item.</p></div>}
        {section === "audit" && <div className="console-content"><div className="console-table-wrap"><table><thead><tr><th>Action</th><th>Resource</th><th>Actor</th><th>Time</th></tr></thead><tbody>{audit.map(a=><tr key={a.id}><td>{a.action}</td><td>{a.resource}</td><td>{a.actor?.name ?? "System"}</td><td>{new Date(a.createdAt).toLocaleString()}</td></tr>)}{audit.length===0&&<tr><td colSpan={4} className="empty-row">No audit events yet.</td></tr>}</tbody></table></div></div>}
        <footer className="console-footer">AI Growth Engine · Workspace operations · P0 in progress</footer>
      </section>
    </main>
  );
}
