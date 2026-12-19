const workstreams = [
  { name: "Market intelligence", phase: "P1", status: "Queued", detail: "Country demand, trend signals and source-backed opportunity briefs" },
  { name: "Audience & competitor research", phase: "P1", status: "Queued", detail: "Audience needs, competitor content and qualified public signals" },
  { name: "AI content factory", phase: "P2", status: "Queued", detail: "Briefs, localized copy, creative production and review" },
  { name: "Social publishing", phase: "P3", status: "Queued", detail: "Platform authorization, scheduling and publish evidence" },
];

export default function Home() {
  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">G</span><span>Growth Engine</span></div>
        <div className="nav-label">WORKSPACE</div>
        <a className="nav-item active" href="/">Overview</a>
        <a className="nav-item" href="#roadmap">Roadmap</a>
        <a className="nav-item" href="#platforms">Platform readiness</a>
        <div className="sidebar-footer"><span className="status-dot" /> Local development</div>
      </aside>
      <section className="main">
        <header className="topbar"><div><div className="eyebrow">OPERATIONS / OVERVIEW</div><h1>Growth command center</h1></div><a className="phase-pill" href="/console" style={{ textDecoration: "none" }}>OPEN WORKSPACE ↗</a></header>
        <section className="hero">
          <div><div className="eyebrow light">AI GROWTH ENGINE</div><h2>Turn market signals<br />into measurable growth.</h2><p>One workspace for research, content operations and compliant social publishing.</p></div>
          <div className="hero-orbit"><div className="orbit-core">G</div><span className="orbit-node node-a">Research</span><span className="orbit-node node-b">Create</span><span className="orbit-node node-c">Publish</span></div>
        </section>
        <div className="section-heading"><div><div className="eyebrow">DELIVERY TRACKER</div><h2>Build roadmap</h2></div><span className="muted">P0 → P3</span></div>
        <div className="cards" id="roadmap">
          {workstreams.map((item, index) => <article className="card" key={item.name}><div className="card-top"><span className="index">0{index + 1}</span><span className="phase">{item.phase}</span></div><h3>{item.name}</h3><p>{item.detail}</p><div className="card-bottom"><span className="status-dot idle" />{item.status}</div></article>)}
        </div>
        <section className="platform-panel" id="platforms"><div><div className="eyebrow">INTEGRATION POLICY</div><h2>Platform readiness before automation</h2><p>Each network gets its own capability and permission checklist. No connector is marked live until authorization and end-to-end publishing are verified.</p></div><div className="platform-tags"><span>Instagram / Meta</span><span>TikTok</span><span>YouTube</span><span>LinkedIn</span><span>Reddit</span><span>X</span><span>Pinterest</span></div></section>
        <footer>AI Growth Engine <span>·</span> P0 foundation scaffold <span>·</span> Evidence before claims</footer>
      </section>
    </main>
  );
}
