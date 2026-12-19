"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";
type Section = "overview" | "accounts" | "integrations" | "tasks" | "team" | "audit";
type UserSession = { token: string; user: { id: string; email: string; name: string }; workspace: { id: string; name: string; role: string } };
type Account = { id: string; platform: string; displayName: string; profileUrl?: string | null; status: string };
type Integration = { id: string; provider: string; label: string; status: string; metadata: Record<string, unknown> };
type Task = { id: string; type: string; title: string; status: string; createdAt: string };
type Member = { id: string; role: string; user: { name: string; email: string; isActive: boolean } };
type Audit = { id: string; action: string; resource: string; createdAt: string; actor?: { name: string } | null };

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
  { id: "overview", label: "Overview" },
  { id: "accounts", label: "Social accounts" },
  { id: "integrations", label: "API integrations" },
  { id: "tasks", label: "Task center" },
  { id: "team", label: "Team & roles" },
  { id: "audit", label: "Audit log" },
];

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
  const [audit, setAudit] = useState<Audit[]>([]);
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
      if (section === "accounts") setAccounts(await request<Account[]>("/accounts", session.token));
      if (section === "integrations") setIntegrations(await request<Integration[]>("/integrations", session.token));
      if (section === "tasks") setTasks(await request<Task[]>("/tasks", session.token));
      if (section === "team") setMembers(await request<Member[]>("/members", session.token));
      if (section === "audit") setAudit(await request<Audit[]>("/audit-logs", session.token));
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
    <main className="console-shell">
      <aside className="console-sidebar">
        <a className="console-brand" href="/"><span className="console-brand-mark">G</span> Growth Engine</a>
        <div className="console-kicker">WORKSPACE</div>
        <div className="workspace-chip"><span className="live-dot" />{session.workspace.name}</div>
        <nav>{sections.map(item => <button key={item.id} className={section === item.id ? "console-nav active" : "console-nav"} onClick={() => setSection(item.id)}>{item.label}</button>)}</nav>
        <div className="console-user"><strong>{session.user.name}</strong><span>{session.workspace.role}</span><button onClick={() => setSession(null)}>Sign out</button></div>
      </aside>
      <section className="console-main">
        <header className="console-header">
          <div><div className="console-kicker">OPERATIONS / {section.toUpperCase()}</div><h1>{sections.find(x => x.id === section)?.label}</h1></div>
          <span className="phase-pill">P0 FOUNDATION</span>
        </header>
        {notice && <div className="console-alert success">{notice}</div>}
        {error && <div className="console-alert error">{error}</div>}
        {section === "overview" && <div className="console-overview">
          <div className="console-welcome"><div className="console-kicker">COMMAND CENTER</div><h2>Build growth with<br />evidence, not guesswork.</h2><p>Manage your workspace foundation before activating market intelligence, AI content production and social publishing.</p></div>
          <div className="console-grid">
            {[["Social accounts","Register the channels your team operates.","accounts"],["API integrations","Securely store provider credentials.","integrations"],["Task center","Queue research and content work.","tasks"],["Team & roles","Manage workspace access.","team"]].map(([title,desc,id])=><button key={id} className="console-tile" onClick={()=>setSection(id as Section)}><span>OPEN MODULE ↗</span><h3>{title}</h3><p>{desc}</p></button>)}
          </div>
        </div>}
        {section === "accounts" && <div className="console-content">
          <form className="console-inline-form" onSubmit={e=>submit(e,"/accounts",{platform,displayName,profileUrl:profileUrl || undefined},"Social account added to inventory.")}>
            <h2>Add social account</h2><div className="form-row">
              <label>Platform<select value={platform} onChange={e=>setPlatform(e.target.value)}>{["INSTAGRAM","FACEBOOK","TIKTOK","YOUTUBE","LINKEDIN","X","REDDIT","PINTEREST","THREADS"].map(x=><option key={x}>{x}</option>)}</select></label>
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
        {section === "team" && <div className="console-content"><div className="console-table-wrap"><table><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Account</th></tr></thead><tbody>{members.map(m=><tr key={m.id}><td>{m.user.name}</td><td>{m.user.email}</td><td><span className="state-tag">{m.role}</span></td><td>{m.user.isActive?"Active":"Disabled"}</td></tr>)}{members.length===0&&<tr><td colSpan={4} className="empty-row">No members found.</td></tr>}</tbody></table></div><p className="console-muted">Role assignment endpoints are available to workspace owners and admins. UI role editing will be added after permission regression tests.</p></div>}
        {section === "audit" && <div className="console-content"><div className="console-table-wrap"><table><thead><tr><th>Action</th><th>Resource</th><th>Actor</th><th>Time</th></tr></thead><tbody>{audit.map(a=><tr key={a.id}><td>{a.action}</td><td>{a.resource}</td><td>{a.actor?.name ?? "System"}</td><td>{new Date(a.createdAt).toLocaleString()}</td></tr>)}{audit.length===0&&<tr><td colSpan={4} className="empty-row">No audit events yet.</td></tr>}</tbody></table></div></div>}
        <footer className="console-footer">AI Growth Engine · Workspace operations · P0 in progress</footer>
      </section>
    </main>
  );
}
