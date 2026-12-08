import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AskSection, FormulaSection, StructureSection, AnalyzeSection,
  NotesSection, VideoSection, QuizSection, ChatSection,
  LangSelect, AtomIcon, T,
} from "./DashboardSections";
import { ping, apiHistory } from "../api";
import { ToastProvider, useToast } from "../components/Toast";
import ErrorBoundary from "../components/ErrorBoundary";
import CommandPalette from "../components/CommandPalette";
import { local, session } from "../lib/storage";

const NAV_IDS = ["ask", "formula", "structure", "analyze", "notes", "video", "quiz", "chat"];
const NAV_ICONS = { ask: "⚗️", formula: "🧮", structure: "🎨", analyze: "🔬", notes: "📝", video: "🎬", quiz: "🧩", chat: "💬" };

const tabFromPath = () => {
  const seg = window.location.pathname.replace(/^\/dashboard\/?/, "").split("/")[0];
  return NAV_IDS.includes(seg) ? seg : "ask";
};

/* Real backend check, with a manual retry */
function useApiStatus() {
  const [status, setStatus] = useState("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    setStatus("checking");
    ping({ signal: ctrl.signal, timeout: 20000 }) // free HF Spaces can take a while to wake
      .then(() => { if (!cancelled) setStatus("online"); })
      .catch((e) => { if (!cancelled && e.kind !== "aborted") setStatus("offline"); });
    return () => { cancelled = true; ctrl.abort(); };
  }, [attempt]);

  const recheck = useCallback(() => setAttempt((n) => n + 1), []);
  return [status, recheck];
}

/* Browser online/offline awareness */
function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  return online;
}

export default function Dashboard(props) {
  return (
    <ToastProvider>
      <DashboardInner {...props} />
    </ToastProvider>
  );
}

function DashboardInner({ onLogout }) {
  const toast = useToast();
  const [accepted, setAccepted]           = useState(() => !!session.get("chem-terms-session"));
  const [isChecked, setIsChecked]         = useState(false);
  const [lang, setLang]                   = useState(() => local.get("chem-lang", "en"));
  const [activeTab, setActiveTab]         = useState(tabFromPath);
  const [sidebarOpen, setSidebarOpen]     = useState(() => window.innerWidth > 900);
  const [paletteOpen, setPaletteOpen]     = useState(false);
  const [globalHistory, setGlobalHistory] = useState(() => {
    const saved = local.getJSON("chem-history", []);
    return Array.isArray(saved) ? saved : [];
  });
  const [serverHistory, setServerHistory] = useState([]);
  const [apiStatus, recheck]              = useApiStatus();
  const online = useOnline();
  const prevStatus = useRef("checking");

  const t = T(lang);
  const user = local.get("chem-current-user", "");

  const navItems = useMemo(
    () => NAV_IDS.map((id, i) => ({ id, n: i + 1, label: t.nav?.[id] ?? id, icon: NAV_ICONS[id] })),
    [t]
  );
  const activeLabel = navItems.find((n) => n.id === activeTab)?.label;

  /* ── persistence ── */
  useEffect(() => { local.set("chem-lang", lang); }, [lang]);
  useEffect(() => { local.setJSON("chem-history", globalHistory.slice(0, 30)); }, [globalHistory]);

  /* ── <html lang> and dir (helps Arabic and screen readers) ── */
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  /* ── server history ── */
  useEffect(() => {
    if (accepted) apiHistory().then((d) => setServerHistory(Array.isArray(d) ? d : [])).catch(() => {});
  }, [accepted]);

  /* ── browser back / forward ── */
  useEffect(() => {
    const onPop = () => setActiveTab(tabFromPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => { document.title = `${activeLabel || "Dashboard"} · ChemBot AI`; }, [activeLabel]);

  /* ── toast only on real changes: error when offline, "connected" only after an outage ── */
  useEffect(() => {
    if (apiStatus === "offline") toast.error(t.common.toastOffline);
    if (apiStatus === "online" && prevStatus.current === "offline") toast.success(t.common.toastOnline, 2500);
    prevStatus.current = apiStatus;
  }, [apiStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = useCallback((id) => {
    setActiveTab(id);
    if (window.location.pathname !== `/dashboard/${id}`) window.history.pushState({}, "", `/dashboard/${id}`);
    if (window.innerWidth <= 900) setSidebarOpen(false);
    setPaletteOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  /* ── shortcuts: Ctrl/Cmd+K opens the palette, Alt+1…8 jumps to a tool ── */
  useEffect(() => {
    if (!accepted) return;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen((o) => !o); }
      else if (e.altKey && /^[1-8]$/.test(e.key)) { e.preventDefault(); goTo(NAV_IDS[Number(e.key) - 1]); }
      else if (e.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [accepted, goTo]);

  const handleLogout = useCallback(() => {
    session.remove("chem-terms-session");
    local.remove("chem-current-user");
    setAccepted(false);
    setIsChecked(false);
    onLogout?.();
  }, [onLogout]);

  /* ── api.js fires "chem:unauthorized" on a 401: sign the person out ── */
  useEffect(() => {
    const onUnauth = () => { toast.error(t.common.toastExpired); handleLogout(); };
    window.addEventListener("chem:unauthorized", onUnauth);
    return () => window.removeEventListener("chem:unauthorized", onUnauth);
  }, [handleLogout]); // eslint-disable-line react-hooks/exhaustive-deps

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
                {items.map((item) => <p key={item}>{item}</p>)}
              </div>
            ))}
          </div>
          <label className="terms-check">
            <input type="checkbox" checked={isChecked} onChange={(e) => setIsChecked(e.target.checked)} />
            <span>{te.agree}</span>
          </label>
          <button className="btn-primary btn-block" disabled={!isChecked}
            onClick={() => { session.set("chem-terms-session", "1"); setAccepted(true); }}>
            {te.enter}
          </button>
        </div>
      </div>
    );
  }

  /* ── MAIN LAYOUT ── */
  const allHistory = [
    ...globalHistory,
    ...serverHistory.map((h) => ({ q: h.input?.slice(0, 50), ts: 0 })),
  ]
    .filter((h) => h.q)
    .filter((h, i, arr) => arr.findIndex((x) => x.q === h.q) === i) // no duplicates
    .slice(0, 30);

  const c = t.common;
  const statusMap = { checking: c.statusChecking, online: c.statusOnline, offline: c.statusOffline };
  const [statusTitle, statusNote] = statusMap[apiStatus];

  return (
    <div className="dash" dir={dir}>
      <header className="dash-header">
        <div className="dash-left">
          <button className="icon-btn" onClick={() => setSidebarOpen((o) => !o)} aria-label={t.common.toggleNav} aria-expanded={sidebarOpen}>☰</button>
          <AtomIcon size={26} />
          <div className="dash-brand">
            <h1>{t.appName}</h1>
            <span>{t.appSub}</span>
          </div>
        </div>
        <div className="dash-right">
          <button className="dash-search" onClick={() => setPaletteOpen(true)} aria-label={`${t.common.jumpTo} (Ctrl+K)`}>
            <span aria-hidden="true">🔎</span>
            <span className="dash-search-text">{t.common.jumpTo}</span>
            <kbd>Ctrl K</kbd>
          </button>
          <label className="dash-lang" aria-label={t.langLabel}>
            <span aria-hidden="true">🌐</span>
            <LangSelect value={lang} onChange={setLang} />
          </label>
          {user && (
            <div className="dash-user" title={user}>
              <span className="avatar">{(user[0] || "?").toUpperCase()}</span>
              <span className="dash-user-email">{user}</span>
            </div>
          )}
          <button className="dash-signout" onClick={handleLogout}>{t.signOut}</button>
        </div>
      </header>

      <div className="dash-body">
        {sidebarOpen && <div className="dash-backdrop" onClick={() => setSidebarOpen(false)} />}

        <aside className={`dash-sidebar${sidebarOpen ? " open" : ""}`}>
          <div className="dash-sidebar-inner">
            <nav aria-label="Main">
              <p className="dash-group-title">{t.sidebar?.nav}</p>
              {navItems.map((n) => (
                <button key={n.id} className={`dash-nav-item${activeTab === n.id ? " active" : ""}`}
                  onClick={() => goTo(n.id)} aria-current={activeTab === n.id ? "page" : undefined}>
                  <span className="ico" aria-hidden="true">{n.icon}</span>
                  <span>{n.label}</span>
                </button>
              ))}
            </nav>

            <p className="dash-group-title">{t.sidebar?.recent}</p>
            <div className="dash-recent">
              {allHistory.slice(0, 6).map((h, i) => <p key={i} title={h.q}>{h.q}</p>)}
              {allHistory.length === 0 && <p className="empty">{t.sidebar?.noHistory}</p>}
            </div>

            <div className={`dash-status ${apiStatus}`} role="status">
              <div className="row"><span className="dot" />{statusTitle}</div>
              <small>{statusNote}</small>
              {apiStatus === "offline" && <button className="dash-retry" onClick={recheck}>{t.common.checkAgain}</button>}
            </div>
          </div>
        </aside>

        <main className="dash-main">
          {!online && (
            <div className="offline-banner" role="alert">
              {t.common.offline}
            </div>
          )}
          <nav className="dash-crumbs" aria-label="Breadcrumb">
            <span>{t.history}</span><span aria-hidden="true">/</span><b>{activeLabel}</b>
          </nav>
          <div className="dash-content" key={activeTab}>
            <ErrorBoundary key={activeTab}>
              {activeTab === "ask"       && <AskSection       lang={lang} setGlobalHistory={setGlobalHistory} />}
              {activeTab === "formula"   && <FormulaSection   lang={lang} />}
              {activeTab === "structure" && <StructureSection lang={lang} />}
              {activeTab === "analyze"   && <AnalyzeSection   lang={lang} />}
              {activeTab === "notes"     && <NotesSection     lang={lang} />}
              {activeTab === "video"     && <VideoSection     lang={lang} />}
              {activeTab === "quiz"      && <QuizSection      lang={lang} />}
              {activeTab === "chat"      && <ChatSection      lang={lang} />}
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <footer className="dash-footer">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <AtomIcon size={14} />
          <strong>{t.footer?.brand}</strong>
          <span>{t.footer?.location}</span>
        </div>
        <div>{t.footer?.model}</div>
        <div>
          <a href="mailto:admissions@kietgroup.com">admissions@kietgroup.com</a>
          {" · "}JNTU Kakinada{" · "}© {new Date().getFullYear()}
        </div>
      </footer>

      <CommandPalette open={paletteOpen} items={navItems} onSelect={goTo} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}