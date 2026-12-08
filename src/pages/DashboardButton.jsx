/* ══════════════════════════════════════════════════════════════
   MAIN DASHBOARD  (replaces everything from this banner to the end
   of Dashboard.jsx, including the old `const S = {...}` block)
══════════════════════════════════════════════════════════════ */
const NAV_IDS = ["ask", "formula", "structure", "analyze", "notes", "video", "quiz", "chat"];
const NAV_ICONS = { ask: "⚗️", formula: "🧮", structure: "🎨", analyze: "🔬", notes: "📝", video: "🎬", quiz: "🧩", chat: "💬" };

const tabFromPath = () => {
  const seg = window.location.pathname.replace(/^\/dashboard\/?/, "").split("/")[0];
  return NAV_IDS.includes(seg) ? seg : "ask";
};

/* Real backend check instead of a hard-coded "Active" label */
function useApiStatus() {
  const [status, setStatus] = useState("checking");
  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000); // free HF Spaces can take a while to wake
    fetch(`${API}/history`, { signal: ctrl.signal })
      .then(r => { if (!cancelled) setStatus(r.ok ? "online" : "offline"); })
      .catch(() => { if (!cancelled) setStatus("offline"); })
      .finally(() => clearTimeout(timer));
    return () => { cancelled = true; clearTimeout(timer); ctrl.abort(); };
  }, []);
  return status;
}

const STATUS_TEXT = {
  checking: ["Connecting to server…", "The server may take a moment to wake up."],
  online:   ["Server online", "FLAN-T5, RDKit and MongoDB are reachable."],
  offline:  ["Server unreachable", "Answers may fall back to offline examples."],
};

export default function Dashboard({ onLogout }) {
  const [accepted, setAccepted]           = useState(() => !!sessionStorage.getItem("chem-terms-session"));
  const [isChecked, setIsChecked]         = useState(false);
  const [lang, setLang]                   = useState(() => localStorage.getItem("chem-lang") || "en");
  const [activeTab, setActiveTab]         = useState(tabFromPath);
  const [sidebarOpen, setSidebarOpen]     = useState(() => window.innerWidth > 900);
  const [globalHistory, setGlobalHistory] = useState([]);
  const [serverHistory, setServerHistory] = useState([]);
  const apiStatus = useApiStatus();

  const t = T(lang);
  const user = localStorage.getItem("chem-current-user") || "";

  const navItems = NAV_IDS.map(id => ({ id, label: t.nav[id], icon: NAV_ICONS[id] }));
  const activeLabel = navItems.find(n => n.id === activeTab)?.label;

  useEffect(() => { localStorage.setItem("chem-lang", lang); }, [lang]);

  useEffect(() => {
    if (accepted) apiHistory().then(d => setServerHistory(Array.isArray(d) ? d : [])).catch(() => {});
  }, [accepted]);

  // browser back / forward buttons
  useEffect(() => {
    const onPop = () => setActiveTab(tabFromPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => { document.title = `${activeLabel || "Dashboard"} · ChemBot AI`; }, [activeLabel]);

  const goTo = (id) => {
    setActiveTab(id);
    if (window.location.pathname !== `/dashboard/${id}`) window.history.pushState({}, "", `/dashboard/${id}`);
    if (window.innerWidth <= 900) setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  };

  const handleLogout = () => {
    sessionStorage.removeItem("chem-terms-session");
    localStorage.removeItem("chem-current-user");
    setAccepted(false); setIsChecked(false); onLogout();
  };

  const dir = lang === "ar" ? "rtl" : "ltr";

  /* ── TERMS SCREEN ── */
  if (!accepted) {
    const te = t.terms;
    return (
      <div className="terms-page dash" dir={dir}>
        <div className="terms-card">
          <div className="terms-top">
            <span>{t.langLabel}</span>
            <LangSelect value={lang} onChange={setLang} />
          </div>
          <div className="terms-head">
            <AtomIcon size={44} />
            <h2>{te.title}</h2>
            <p>{te.sub}</p>
          </div>
          <div className="terms-powered">{te.powered} <strong>{te.model}</strong></div>
          <div className="terms-grid">
            {[[te.features, te.featureList, "#7dd3fc"], [te.policy, te.policyList, "#fbbf24"]].map(([title, items, clr]) => (
              <div key={title}>
                <h3 style={{ color: clr }}>{title}</h3>
                {items.map(item => <p key={item}>{item}</p>)}
              </div>
            ))}
          </div>
          <label className="terms-check">
            <input type="checkbox" checked={isChecked} onChange={e => setIsChecked(e.target.checked)} />
            <span>{te.agree}</span>
          </label>
          <button
            style={{ ...S.primaryBtn, width: "100%", padding: 13, fontSize: 14 }}
            disabled={!isChecked}
            onClick={() => { sessionStorage.setItem("chem-terms-session", "1"); setAccepted(true); }}>
            {te.enter}
          </button>
        </div>
      </div>
    );
  }

  /* ── MAIN LAYOUT ── */
  const allHistory = [
    ...globalHistory,
    ...serverHistory.map(h => ({ q: h.input?.slice(0, 50), ts: 0 })),
  ].filter(h => h.q).slice(0, 30);

  const [statusTitle, statusNote] = STATUS_TEXT[apiStatus];

  return (
    <div className="dash" dir={dir}>
      {/* HEADER */}
      <header className="dash-header">
        <div className="dash-left">
          <button className="icon-btn" onClick={() => setSidebarOpen(o => !o)} aria-label="Toggle navigation" aria-expanded={sidebarOpen}>☰</button>
          <AtomIcon size={26} />
          <div className="dash-brand">
            <h1>{t.appName}</h1>
            <span>{t.appSub}</span>
          </div>
        </div>
        <div className="dash-right">
          <label className="dash-lang" aria-label={t.langLabel}>
            <span aria-hidden="true">🌐</span>
            <LangSelect value={lang} onChange={setLang} />
          </label>
          {user && (
            <div className="dash-user" title={user}>
              <span className="avatar">{user[0].toUpperCase()}</span>
              <span className="dash-user-email">{user}</span>
            </div>
          )}
          <button className="dash-signout" onClick={handleLogout}>{t.signOut}</button>
        </div>
      </header>

      <div className="dash-body">
        {sidebarOpen && <div className="dash-backdrop" onClick={() => setSidebarOpen(false)} />}

        {/* SIDEBAR */}
        <aside className={`dash-sidebar${sidebarOpen ? " open" : ""}`}>
          <div className="dash-sidebar-inner">
            <nav aria-label="Main">
              <p className="dash-group-title">{t.sidebar.nav}</p>
              {navItems.map(n => (
                <button key={n.id} className={`dash-nav-item${activeTab === n.id ? " active" : ""}`}
                  onClick={() => goTo(n.id)} aria-current={activeTab === n.id ? "page" : undefined}>
                  <span className="ico" aria-hidden="true">{n.icon}</span>
                  <span>{n.label}</span>
                </button>
              ))}
            </nav>

            <p className="dash-group-title">{t.sidebar.recent}</p>
            <div className="dash-recent">
              {allHistory.slice(0, 6).map((h, i) => <p key={i} title={h.q}>{h.q}</p>)}
              {allHistory.length === 0 && <p className="empty">{t.sidebar.noHistory}</p>}
            </div>

            <div className={`dash-status ${apiStatus}`} role="status">
              <div className="row"><span className="dot" />{statusTitle}</div>
              <small>{statusNote}</small>
            </div>
          </div>
        </aside>

        {/* MAIN */}
        <main className="dash-main">
          <nav className="dash-crumbs" aria-label="Breadcrumb">
            <span>{t.history}</span><span aria-hidden="true">/</span><b>{activeLabel}</b>
          </nav>
          <div className="dash-content" key={activeTab}>
            {activeTab === "ask"       && <AskSection       lang={lang} setGlobalHistory={setGlobalHistory} />}
            {activeTab === "formula"   && <FormulaSection   lang={lang} />}
            {activeTab === "structure" && <StructureSection lang={lang} />}
            {activeTab === "analyze"   && <AnalyzeSection   lang={lang} />}
            {activeTab === "notes"     && <NotesSection     lang={lang} />}
            {activeTab === "video"     && <VideoSection     lang={lang} />}
            {activeTab === "quiz"      && <QuizSection      lang={lang} />}
            {activeTab === "chat"      && <ChatSection      lang={lang} />}
          </div>
        </main>
      </div>

      {/* FOOTER */}
      <footer className="dash-footer">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <AtomIcon size={14} />
          <strong>{t.footer.brand}</strong>
          <span>{t.footer.location}</span>
        </div>
        <div>{t.footer.model}</div>
        <div>
          <a href="mailto:admissions@kietgroup.com">admissions@kietgroup.com</a>
          {" · "}JNTU Kakinada{" · "}© {new Date().getFullYear()}
        </div>
      </footer>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   STYLE TOKENS (used by all the sections above)
══════════════════════════════════════════════════════════════ */
const S = {
  section:       { padding: "24px 28px", maxWidth: 940 },
  sectionHeader: { display: "flex", alignItems: "flex-start", gap: 14, marginBottom: 20, flexWrap: "wrap" },
  sectionTitle:  { fontSize: 21, fontWeight: 800, color: "#f8fafc", margin: 0, letterSpacing: -0.4 },
  sectionSub:    { color: "#7d8aa5", fontSize: 13, margin: "4px 0 0", lineHeight: 1.55 },
  card:          { background: "#0b1324", border: "1px solid #16223c", borderRadius: 14, padding: 22, marginBottom: 16 },
  label:         { display: "block", fontSize: 12.5, fontWeight: 700, color: "#9aa8c3", marginBottom: 9 },
  textarea:      { width: "100%", background: "#070d1c", border: "1px solid #1b2640", borderRadius: 10, padding: "13px 15px", color: "#f1f5f9", fontSize: 14, resize: "vertical", outline: "none", fontFamily: "inherit", lineHeight: 1.6, boxSizing: "border-box" },
  input:         { flex: "1 1 200px", minWidth: 0, background: "#070d1c", border: "1px solid #1b2640", borderRadius: 10, padding: "11px 15px", color: "#f1f5f9", fontSize: 14, outline: "none", fontFamily: "inherit", boxSizing: "border-box" },
  select:        { background: "#0b1324", border: "1px solid #1b2640", borderRadius: 9, padding: "7px 10px", color: "#b4c0d6", fontSize: 12.5, cursor: "pointer", outline: "none", flexShrink: 0 },
  primaryBtn:    { padding: "10px 20px", background: "#38bdf8", border: "none", borderRadius: 10, color: "#04101f", fontWeight: 700, fontSize: 13.5, cursor: "pointer", flexShrink: 0 },
  chip:          { padding: "6px 13px", background: "#0e182d", border: "1px solid #1b2640", borderRadius: 18, color: "#9aa8c3", fontSize: 12.5, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" },
  chipRow:       { display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 4 },
  inputRow:      { display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" },
  btnRow:        { display: "flex", gap: 10, alignItems: "center", marginTop: 13 },
  outputBox:     { background: "#070d1c", border: "1px solid #16223c", borderRadius: 14, padding: "18px 22px", minHeight: 80, lineHeight: 1.7, marginBottom: 16 },
  spinner:       { display: "inline-block", width: 15, height: 15, border: "2px solid rgba(56,189,248,0.2)", borderTopColor: "#38bdf8", borderRadius: "50%", animation: "spin 0.7s linear infinite" },
  iconBtn:       { width: 42, height: 42, display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid", borderRadius: 10, cursor: "pointer", fontSize: 18, flexShrink: 0, transition: "all 0.2s" },
  errorBox:      { padding: "11px 15px", borderRadius: 10, background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.25)", color: "#fecaca", fontSize: 13, marginBottom: 12 },
};