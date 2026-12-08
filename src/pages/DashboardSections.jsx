// ChemBot Dashboard — tool sections (Ask, Formulas, Structures, PDF, Notes, Video, Quiz, Chat)
// The app shell lives in Dashboard.jsx. API calls live in ../api.js.
// Translations, prompt builders and the formula database live in ./chemData.js

import { useEffect, useState, useRef, useCallback } from "react";
import { API, apiPredict, apiTranslate, apiStructure, apiPDFAnalyze } from "../api";
import {
  T, LANGUAGES, VOICE_LANG, FORMULA_DB,
  buildPrompt, buildChatPrompt, isChemistryQuery,
} from "./chemData";

export { T };
export { apiHistory } from "../api";

/* ══════════════════════════════════════════════════════════════
   FORMULA HELPERS
══════════════════════════════════════════════════════════════ */
function deduplicateFormulas(data) {
  const seen = new Set();
  return data.filter(item => {
    const key = item.formula.replace(/\s/g, "").toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function getLocalFormulas(target) {
  const exactKey = Object.keys(FORMULA_DB).find(k => k.toLowerCase() === target.toLowerCase());
  if (exactKey) return deduplicateFormulas(FORMULA_DB[exactKey]);
  const lower = target.toLowerCase();
  for (const [k, v] of Object.entries(FORMULA_DB)) {
    if (k.toLowerCase().includes(lower) || lower.includes(k.toLowerCase()))
      return deduplicateFormulas(v);
  }
  const words = lower.split(/\s+/).filter(w => w.length > 3);
  const merged = [];
  const usedKeys = new Set();
  for (const [k, v] of Object.entries(FORMULA_DB)) {
    if (!usedKeys.has(k) && words.some(w => k.toLowerCase().includes(w))) {
      merged.push(...v); usedKeys.add(k);
    }
  }
  return merged.length ? deduplicateFormulas(merged) : null;
}

/* ══════════════════════════════════════════════════════════════
   VOICE HOOKS
══════════════════════════════════════════════════════════════ */
function useVoiceInput(lang) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const recRef = useRef(null);
  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    recRef.current = new SR();
    recRef.current.continuous = false;
    recRef.current.interimResults = true;
    recRef.current.lang = VOICE_LANG[lang] || "en-US";
    recRef.current.onresult = e => {
      const t = Array.from(e.results).map(r => r[0].transcript).join("");
      setTranscript(t);
    };
    recRef.current.onend = () => setListening(false);
    return () => recRef.current?.abort();
  }, [lang]);
  const start = () => { if (recRef.current) { setTranscript(""); recRef.current.lang = VOICE_LANG[lang] || "en-US"; recRef.current.start(); setListening(true); } };
  const stop  = () => { if (recRef.current) { recRef.current.stop(); setListening(false); } };
  return { listening, transcript, start, stop, setTranscript };
}

function useTTS() {
  const speak = useCallback((text, lang = "en") => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = VOICE_LANG[lang] || "en-US";
    u.rate = 0.9; u.pitch = 1; u.volume = 1;
    window.speechSynthesis.speak(u);
  }, []);
  const stop = useCallback(() => window.speechSynthesis?.cancel(), []);
  return { speak, stop };
}

/* ══════════════════════════════════════════════════════════════
   QUIZ WIDGET — Interactive MCQ
══════════════════════════════════════════════════════════════ */
export function QuizWidget({ questions }) {
  const [current,   setCurrent]   = useState(0);
  const [selected,  setSelected]  = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [showExpl,  setShowExpl]  = useState({});

  if (!questions || questions.length === 0) {
    return <div style={QS.empty}>No quiz questions found.</div>;
  }

  const q      = questions[current];
  const total  = questions.length;
  const isLast = current === total - 1;
  const score  = submitted ? questions.filter((qq, i) => selected[i] === qq.answer).length : null;

  const handleSelect = (letter) => { if (submitted) return; setSelected(prev => ({ ...prev, [current]: letter })); };
  const handleSubmit = () => setSubmitted(true);
  const optLetter    = (opt) => opt.trim()[0];

  const optStyle = (letter) => {
    if (!submitted) return { ...QS.opt, ...(selected[current] === letter ? QS.optSel : {}) };
    if (letter === q.answer) return { ...QS.opt, ...QS.optCorrect };
    if (selected[current] === letter && letter !== q.answer) return { ...QS.opt, ...QS.optWrong };
    return { ...QS.opt, ...QS.optDim };
  };

  return (
    <div style={QS.wrap}>
      <div style={QS.header}>
        <span style={QS.badge}>QUIZ</span>
        <span style={QS.counter}>Q{current + 1} / {total}</span>
        {submitted && (
          <span style={{ ...QS.badge, background: score >= total * 0.6 ? "#22c55e22" : "#ef444422", color: score >= total * 0.6 ? "#22c55e" : "#ef4444", borderColor: score >= total * 0.6 ? "#22c55e44" : "#ef444444" }}>
            Score: {score}/{total}
          </span>
        )}
      </div>
      <div style={QS.progBg}>
        <div style={{ ...QS.progFill, width: `${((current + 1) / total) * 100}%` }} />
      </div>
      <p style={QS.question}>{q.question}</p>
      <div style={QS.opts}>
        {q.options.map((opt, i) => {
          const letter = optLetter(opt);
          return (
            <button key={i} style={optStyle(letter)} onClick={() => handleSelect(letter)}>
              <span style={QS.optLetter}>{letter}</span>
              <span style={QS.optText}>{opt.slice(2).trim()}</span>
              {submitted && letter === q.answer && <span style={QS.tick}>✓</span>}
              {submitted && selected[current] === letter && letter !== q.answer && <span style={QS.cross}>✗</span>}
            </button>
          );
        })}
      </div>
      {submitted && (
        <div style={QS.expl}>
          <button style={QS.explToggle} onClick={() => setShowExpl(p => ({ ...p, [current]: !p[current] }))}>
            {showExpl[current] ? "▾ Hide" : "▸ Show"} Explanation
          </button>
          {showExpl[current] && <div style={QS.explText}>📖 {q.explanation}</div>}
        </div>
      )}
      <div style={QS.nav}>
        <button style={QS.navBtn} onClick={() => setCurrent(c => Math.max(0, c - 1))} disabled={current === 0}>← Prev</button>
        {!submitted && isLast && (
          <button style={{ ...QS.navBtn, ...QS.submitBtn }} onClick={handleSubmit} disabled={Object.keys(selected).length < total}>Submit Quiz</button>
        )}
        {submitted && !isLast && (
          <button style={{ ...QS.navBtn, ...QS.submitBtn }} onClick={() => setCurrent(c => c + 1)}>Next →</button>
        )}
        {!isLast && !submitted && (
          <button style={QS.navBtn} onClick={() => setCurrent(c => Math.min(total - 1, c + 1))} disabled={!selected[current]}>Next →</button>
        )}
      </div>
      {submitted && (
        <div style={QS.scoreBar}>
          {questions.map((_, i) => (
            <div key={i}
              style={{ ...QS.scoreDot, background: selected[i] === questions[i].answer ? "#22c55e" : "#ef4444", opacity: i === current ? 1 : 0.65, transform: i === current ? "scale(1.25)" : "scale(1)", cursor: "pointer" }}
              onClick={() => setCurrent(i)}
              title={`Q${i + 1}: ${selected[i] === questions[i].answer ? "Correct" : "Wrong"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const QS = {
  wrap:       { background:"rgba(56,189,248,0.04)", border:"1px solid rgba(56,189,248,0.18)", borderRadius:14, padding:"18px 20px", marginTop:10 },
  empty:      { color:"#64748b", fontSize:13, padding:12, textAlign:"center" },
  header:     { display:"flex", alignItems:"center", gap:8, marginBottom:10 },
  badge:      { padding:"3px 10px", borderRadius:20, fontSize:10, fontWeight:800, background:"rgba(56,189,248,0.12)", color:"#38bdf8", border:"1px solid rgba(56,189,248,0.25)", letterSpacing:1 },
  counter:    { fontSize:12, color:"#64748b", fontWeight:700, marginLeft:"auto" },
  progBg:     { height:3, background:"rgba(255,255,255,0.07)", borderRadius:3, marginBottom:16, overflow:"hidden" },
  progFill:   { height:"100%", background:"linear-gradient(90deg,#38bdf8,#818cf8)", borderRadius:3, transition:"width 0.4s ease" },
  question:   { fontSize:14, fontWeight:700, color:"#f1f5f9", lineHeight:1.6, margin:"0 0 14px" },
  opts:       { display:"flex", flexDirection:"column", gap:8, marginBottom:14 },
  opt:        { display:"flex", alignItems:"center", gap:10, padding:"10px 14px", borderRadius:9, border:"1px solid rgba(255,255,255,0.1)", background:"rgba(255,255,255,0.03)", cursor:"pointer", transition:"all 0.18s", textAlign:"left" },
  optSel:     { background:"rgba(56,189,248,0.1)", borderColor:"rgba(56,189,248,0.5)", boxShadow:"0 0 12px rgba(56,189,248,0.15)" },
  optCorrect: { background:"rgba(34,197,94,0.1)", borderColor:"rgba(34,197,94,0.5)", cursor:"default" },
  optWrong:   { background:"rgba(239,68,68,0.1)", borderColor:"rgba(239,68,68,0.5)", cursor:"default" },
  optDim:     { opacity:0.45, cursor:"default" },
  optLetter:  { width:24, height:24, borderRadius:6, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800, background:"rgba(255,255,255,0.07)", color:"#94a3b8", flexShrink:0 },
  optText:    { fontSize:13, color:"#e2e8f0", flex:1, lineHeight:1.4 },
  tick:       { color:"#22c55e", fontSize:14, fontWeight:900, flexShrink:0 },
  cross:      { color:"#ef4444", fontSize:14, fontWeight:900, flexShrink:0 },
  expl:       { marginBottom:12 },
  explToggle: { background:"none", border:"none", color:"#38bdf8", fontSize:12, cursor:"pointer", padding:"3px 0", fontWeight:600 },
  explText:   { background:"rgba(56,189,248,0.05)", border:"1px solid rgba(56,189,248,0.15)", borderRadius:8, padding:"10px 12px", fontSize:12, color:"#94a3b8", lineHeight:1.65, marginTop:6 },
  nav:        { display:"flex", gap:8, justifyContent:"space-between", alignItems:"center", marginTop:4 },
  navBtn:     { padding:"8px 16px", borderRadius:8, border:"1px solid rgba(255,255,255,0.12)", background:"rgba(255,255,255,0.04)", color:"#94a3b8", fontSize:12, fontWeight:600, cursor:"pointer", transition:"all 0.18s" },
  submitBtn:  { background:"linear-gradient(135deg,#0ea5e9,#38bdf8)", border:"none", color:"#020617", fontWeight:800, flex:1, maxWidth:160 },
  scoreBar:   { display:"flex", gap:6, justifyContent:"center", marginTop:14, flexWrap:"wrap" },
  scoreDot:   { width:10, height:10, borderRadius:"50%", transition:"all 0.2s", cursor:"pointer" },
};

/* ══════════════════════════════════════════════════════════════
   POINTWISE ANSWER RENDERER
══════════════════════════════════════════════════════════════ */
export function PointwiseAnswer({ text }) {
  if (!text) return null;

  const lines = text.split("\n");
  const elements = [];
  let key = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) { elements.push(<div key={key++} style={{ height:8 }} />); continue; }

    if (trimmed.startsWith("## ")) {
      elements.push(
        <div key={key++} style={PS.h2wrap}>
          <span style={PS.h2dot} />
          <h3 style={PS.h2}>{trimmed.slice(3)}</h3>
        </div>
      );
      continue;
    }
    if (trimmed.startsWith("# ")) {
      elements.push(<h2 key={key++} style={PS.h1}>{trimmed.slice(2)}</h2>);
      continue;
    }
    if (trimmed.startsWith("### ")) {
      elements.push(<div key={key++} style={{ color:"#38bdf8", fontSize:13, fontWeight:700, margin:"12px 0 6px", textTransform:"uppercase", letterSpacing:0.8 }}>{trimmed.slice(4)}</div>);
      continue;
    }

    const numMatch = trimmed.match(/^(\d+)[\.\)]\s+(.+)$/);
    if (numMatch) {
      elements.push(
        <div key={key++} style={PS.numRow}>
          <span style={PS.numBadge}>{numMatch[1]}</span>
          <span style={PS.numText}>{renderInline(numMatch[2])}</span>
        </div>
      );
      continue;
    }

    const stepMatch = trimmed.match(/^Step\s+(\d+)[:\.]\s+(.+)$/i);
    if (stepMatch) {
      elements.push(
        <div key={key++} style={PS.stepRow}>
          <div style={PS.stepNum}><span style={PS.stepNumTxt}>{stepMatch[1]}</span></div>
          <div style={PS.stepContent}>{renderInline(stepMatch[2])}</div>
        </div>
      );
      continue;
    }

    if (trimmed.startsWith("- ") || trimmed.startsWith("• ") || trimmed.startsWith("* ")) {
      elements.push(
        <div key={key++} style={PS.bullet}>
          <span style={PS.bulletDot}>▸</span>
          <span style={PS.bulletText}>{renderInline(trimmed.slice(2))}</span>
        </div>
      );
      continue;
    }

    if (trimmed === "---" || trimmed === "***") {
      elements.push(<div key={key++} style={PS.hr} />);
      continue;
    }

    if (trimmed.startsWith("```")) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]); i++;
      }
      const codeText = codeLines.join("\n").trim();
      if (!trimmed.includes("json:quiz")) {
        elements.push(
          <div key={key++} style={PS.code}><code style={{ fontFamily:"monospace", fontSize:12 }}>{codeText}</code></div>
        );
      }
      continue;
    }

    if (trimmed.startsWith("**") && trimmed.endsWith("**")) {
      elements.push(<p key={key++} style={PS.boldLine}>{trimmed.slice(2, -2)}</p>);
      continue;
    }

    elements.push(<p key={key++} style={PS.para}>{renderInline(trimmed)}</p>);
  }

  return <div style={PS.root}>{elements}</div>;
}

function renderInline(text) {
  const parts = [];
  let idx = 0;
  const pattern = /(\*\*(.+?)\*\*|`(.+?)`|_(.+?)_|💡.+)/g;
  let lastIndex = 0;
  let match;
  pattern.lastIndex = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    if (match[2]) {
      parts.push(<strong key={idx++} style={{ color:"#f1f5f9", fontWeight:700 }}>{match[2]}</strong>);
    } else if (match[3]) {
      parts.push(<code key={idx++} style={{ background:"rgba(56,189,248,0.1)", padding:"1px 6px", borderRadius:4, fontSize:"0.9em", color:"#38bdf8", fontFamily:"monospace" }}>{match[3]}</code>);
    } else if (match[4]) {
      parts.push(<em key={idx++} style={{ color:"#94a3b8" }}>{match[4]}</em>);
    } else {
      parts.push(<span key={idx++} style={{ color:"#fbbf24" }}>{match[0]}</span>);
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts.length > 0 ? parts : text;
}

const PS = {
  root:        { padding:"4px 0" },
  h1:          { fontSize:17, fontWeight:800, color:"#f1f5f9", margin:"12px 0 6px", letterSpacing:-0.3 },
  h2wrap:      { display:"flex", alignItems:"center", gap:8, margin:"14px 0 6px" },
  h2dot:       { width:3, height:18, borderRadius:2, background:"linear-gradient(180deg,#38bdf8,#818cf8)", flexShrink:0 },
  h2:          { fontSize:13, fontWeight:800, color:"#38bdf8", margin:0, letterSpacing:0.5, textTransform:"uppercase" },
  para:        { fontSize:13, color:"#94a3b8", lineHeight:1.7, margin:"4px 0" },
  boldLine:    { fontSize:13, fontWeight:700, color:"#e2e8f0", margin:"4px 0" },
  numRow:      { display:"flex", alignItems:"flex-start", gap:10, padding:"5px 0", borderBottom:"1px solid rgba(255,255,255,0.04)" },
  numBadge:    { width:22, height:22, borderRadius:6, background:"linear-gradient(135deg,rgba(56,189,248,0.15),rgba(129,140,248,0.15))", border:"1px solid rgba(56,189,248,0.2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:800, color:"#38bdf8", flexShrink:0, marginTop:1 },
  numText:     { fontSize:13, color:"#e2e8f0", lineHeight:1.65, flex:1 },
  stepRow:     { display:"flex", alignItems:"flex-start", gap:10, padding:"6px 0" },
  stepNum:     { width:26, height:26, borderRadius:"50%", background:"rgba(56,189,248,0.1)", border:"1px solid rgba(56,189,248,0.3)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 },
  stepNumTxt:  { fontSize:11, fontWeight:800, color:"#38bdf8" },
  stepContent: { fontSize:13, color:"#e2e8f0", lineHeight:1.65, flex:1, paddingTop:3 },
  bullet:      { display:"flex", alignItems:"flex-start", gap:8, padding:"3px 0" },
  bulletDot:   { color:"#38bdf8", fontSize:10, flexShrink:0, marginTop:4 },
  bulletText:  { fontSize:13, color:"#e2e8f0", lineHeight:1.65, flex:1 },
  hr:          { height:1, background:"rgba(255,255,255,0.06)", margin:"12px 0" },
  code:        { background:"rgba(0,0,0,0.3)", border:"1px solid rgba(56,189,248,0.15)", borderRadius:8, padding:"10px 14px", margin:"8px 0", overflowX:"auto" },
};

/* ══════════════════════════════════════════════════════════════
   CHAT MESSAGE
══════════════════════════════════════════════════════════════ */
export function ChatMessage({ role, content }) {
  const isBot = role === "assistant" || role === "bot";

  const quizMatch = content.match(/```json:quiz\s*([\s\S]*?)```/);
  const quizData  = quizMatch ? (() => {
    try { return JSON.parse(quizMatch[1]); } catch { return null; }
  })() : null;
  const displayText = content.replace(/```json:quiz[\s\S]*?```/, "").trim();

  return (
    <div style={{ ...CM.wrap, justifyContent: isBot ? "flex-start" : "flex-end" }}>
      {isBot && <div style={CM.avatar}>⚗</div>}
      <div style={{ ...CM.bubble, ...(isBot ? CM.botBubble : CM.userBubble), maxWidth: isBot ? "88%" : "72%" }}>
        {isBot ? (
          <>
            <PointwiseAnswer text={displayText} />
            {quizData && quizData.length > 0 && <QuizWidget questions={quizData} />}
          </>
        ) : (
          <p style={CM.userText}>{content}</p>
        )}
      </div>
      {!isBot && <div style={CM.userAvatar}>👤</div>}
    </div>
  );
}

const CM = {
  wrap:       { display:"flex", alignItems:"flex-start", gap:10, padding:"8px 0" },
  avatar:     { width:32, height:32, borderRadius:10, background:"rgba(56,189,248,0.1)", border:"1px solid rgba(56,189,248,0.2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, flexShrink:0, marginTop:2 },
  userAvatar: { width:32, height:32, borderRadius:10, background:"rgba(129,140,248,0.1)", border:"1px solid rgba(129,140,248,0.2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, flexShrink:0, marginTop:2 },
  bubble:     { borderRadius:14, padding:"14px 16px", position:"relative" },
  botBubble:  { background:"rgba(10,13,30,0.85)", border:"1px solid rgba(255,255,255,0.07)", borderTopLeftRadius:4 },
  userBubble: { background:"rgba(56,189,248,0.1)", border:"1px solid rgba(56,189,248,0.2)", borderTopRightRadius:4 },
  userText:   { fontSize:13, color:"#e2e8f0", margin:0, lineHeight:1.65 },
};

/* ══════════════════════════════════════════════════════════════
   QUIZ LAUNCHER
══════════════════════════════════════════════════════════════ */
export function QuizLauncher({ onSend }) {
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(5);
  const QUICK = ["Acid & Base","Oxidation Reduction","Organic Chemistry","Chemical Bonding","Thermodynamics","Electrochemistry","Reaction Kinetics","Periodic Table","Equilibrium"];

  const launch = () => {
    if (!topic.trim()) return;
    onSend(`QUIZ:${count}: ${topic.trim()}`);
    setTopic("");
  };

  return (
    <div style={QL.wrap}>
      <div style={QL.row}>
        <input value={topic} onChange={e => setTopic(e.target.value)} onKeyDown={e => e.key === "Enter" && launch()}
          placeholder="Enter quiz topic (e.g. acid base, organic, redox)…" style={QL.input} />
        <select value={count} onChange={e => setCount(Number(e.target.value))} style={QL.select}>
          {[3,5,7,10].map(n => <option key={n} value={n}>{n} Qs</option>)}
        </select>
        <button onClick={launch} style={QL.btn}>Generate Quiz</button>
      </div>
      <div style={QL.chips}>
        <span style={QL.chipLabel}>Quick topics:</span>
        {QUICK.map(t => <button key={t} style={QL.chip} onClick={() => setTopic(t)}>{t}</button>)}
      </div>
    </div>
  );
}

const QL = {
  wrap:      { padding:"12px 16px", background:"rgba(56,189,248,0.03)", borderTop:"1px solid rgba(255,255,255,0.06)", borderRadius:"0 0 14px 14px" },
  row:       { display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" },
  input:     { flex:"1 1 180px", minWidth:0, padding:"9px 14px", background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:9, color:"#f1f5f9", fontSize:13, outline:"none", fontFamily:"inherit" },
  select:    { padding:"9px 10px", background:"rgba(255,255,255,0.05)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:9, color:"#94a3b8", fontSize:12, cursor:"pointer", outline:"none" },
  btn:       { padding:"9px 18px", background:"linear-gradient(135deg,#0ea5e9,#38bdf8)", border:"none", borderRadius:9, color:"#020617", fontSize:12, fontWeight:800, cursor:"pointer" },
  chips:     { display:"flex", flexWrap:"wrap", gap:6, alignItems:"center" },
  chipLabel: { fontSize:11, color:"#475569", fontWeight:700, marginRight:2 },
  chip:      { padding:"4px 11px", borderRadius:20, fontSize:11, fontWeight:600, background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", color:"#64748b", cursor:"pointer", transition:"all 0.18s" },
};

/* ══════════════════════════════════════════════════════════════
   SHARED UI COMPONENTS
══════════════════════════════════════════════════════════════ */
export const AtomIcon = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" style={{ animation:"atomSpin 10s linear infinite" }}>
    <circle cx="12" cy="12" r="2.2" fill="#38bdf8" />
    <ellipse cx="12" cy="12" rx="10" ry="3.8" />
    <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(60 12 12)" />
    <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(120 12 12)" />
  </svg>
);

export function LangSelect({ value, onChange }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} style={S.select}>
      {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
    </select>
  );
}

function MicBtn({ lang, onResult, t }) {
  const { listening, transcript, start, stop, setTranscript } = useVoiceInput(lang);
  useEffect(() => {
    if (transcript && !listening) { onResult(transcript); setTranscript(""); }
  }, [transcript, listening]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button onClick={listening ? stop : start} title={listening ? t.voice.stop : t.voice.start}
      style={{ ...S.iconBtn, background: listening ? "rgba(239,68,68,0.2)" : "rgba(56,189,248,0.12)", borderColor: listening ? "#ef4444" : "#38bdf8", animation: listening ? "pulse 1.2s infinite" : "none" }}>
      {listening ? "🔴" : "🎤"}
    </button>
  );
}

function SpeakBtn({ text, lang, t }) {
  const { speak, stop } = useTTS();
  const [on, setOn] = useState(false);
  if (!text) return null;
  const toggle = () => {
    if (on) { stop(); setOn(false); }
    else { speak(text, lang); setOn(true); setTimeout(() => setOn(false), Math.max(text.length * 60, 3000)); }
  };
  return (
    <button onClick={toggle} title={t.voice.speak}
      style={{ ...S.iconBtn, background: on ? "rgba(34,197,94,0.2)" : "rgba(56,189,248,0.1)", borderColor: on ? "#22c55e" : "#38bdf8", fontSize:16 }}>
      {on ? "🔊" : "🔈"}
    </button>
  );
}

function FileZone({ onFile, accept = "*", label, file }) {
  const ref = useRef(); const [drag, setDrag] = useState(false);
  return (
    <div onClick={() => ref.current.click()}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]); }}
      style={{ border:`2px dashed ${drag ? "#38bdf8" : "rgba(56,189,248,0.25)"}`, borderRadius:12, padding:22, textAlign:"center", cursor:"pointer", background: drag ? "rgba(56,189,248,0.05)" : "transparent", transition:"all 0.2s" }}>
      <input ref={ref} type="file" accept={accept} style={{ display:"none" }} onChange={e => onFile(e.target.files[0])} />
      <div style={{ fontSize:26, marginBottom:5 }}>📁</div>
      <div style={{ color: file ? "#38bdf8" : "#64748b", fontSize:13, fontWeight:600 }}>{file ? `✅ ${file.name}` : label}</div>
    </div>
  );
}

function Spinner({ text }) {
  return (
    <div style={{ display:"flex", alignItems:"center", gap:10, padding:"18px 0" }}>
      <span style={S.spinner} />
      <span style={{ color:"#64748b", fontSize:14 }}>{text}</span>
    </div>
  );
}

function OutputBox({ content, loading, placeholder, lang, t, loadingText }) {
  if (loading) return <div style={S.outputBox}><Spinner text={loadingText || "Generating…"} /></div>;
  if (!content) return <div style={{ ...S.outputBox, color:"#475569" }}>{placeholder}</div>;

  return (
    <div style={{ position:"relative" }}>
      <div style={{ position:"absolute", top:12, right:12, zIndex:2 }}>
        <SpeakBtn text={content} lang={lang} t={t} />
      </div>
      <div style={{ ...S.outputBox, paddingTop:20 }}>
        <PointwiseAnswer text={content} />
      </div>
    </div>
  );
}

function SectionHeader({ icon, title, sub, badge }) {
  return (
    <div style={S.sectionHeader}>
      <div style={{ width:50, height:50, borderRadius:13, background:"rgba(56,189,248,0.08)", border:"1px solid rgba(56,189,248,0.18)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:24, flexShrink:0 }}>{icon}</div>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:3, flexWrap:"wrap" }}>
          <h2 style={S.sectionTitle}>{title}</h2>
          {badge && <span style={{ padding:"2px 9px", borderRadius:14, fontSize:10, fontWeight:700, background:"rgba(56,189,248,0.12)", color:"#38bdf8", border:"1px solid rgba(56,189,248,0.2)" }}>{badge}</span>}
        </div>
        <p style={S.sectionSub}>{sub}</p>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 1 — ASK CHEMISTRY
══════════════════════════════════════════════════════════════ */
export function AskSection({ lang, setGlobalHistory }) {
  const t = T(lang);
  const [q, setQ] = useState("");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const generate = async (question) => {
    const trimmed = (typeof question === "string" ? question : q).trim();
    if (!trimmed) return;
    if (/\S+@\S+\.\S+/.test(trimmed)) { setErr(t.ask.emailError); return; }
    if (/^\d+$/.test(trimmed))         { setErr(t.ask.numberError); return; }
    if (!isChemistryQuery(trimmed, lang)) { setErr(t.ask.emptyError); return; }
    setLoading(true); setOut(""); setErr("");
    try {
      const prompt = buildPrompt(
        `You are a chemistry expert tutor. Answer the following question in a clear structured format.\nUse ## for section headings.\nUse numbered lists (1. 2. 3.) for steps or sequences.\nUse bullet points (- ) for key facts or properties.\nDo NOT write plain unbroken paragraphs.\nQuestion: ${trimmed}`,
        lang
      );
      const res = await apiPredict(prompt, lang);
      setOut(res);
      if (setGlobalHistory) setGlobalHistory(h => [{ q: trimmed.slice(0, 50), ts: Date.now() }, ...h.slice(0, 29)]);
    } catch (e) { setErr("❌ " + e.message); }
    setLoading(false);
  };

  return (
    <div style={S.section}>
      <SectionHeader icon="⚗️" title={t.ask.title} sub={t.ask.sub} badge="FLAN-T5" />
      <div style={S.card}>
        <label style={S.label}>{t.ask.label}</label>
        <div style={S.inputRow}>
          <textarea style={{ ...S.textarea, flex:"1 1 240px" }} value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => e.key === "Enter" && e.ctrlKey && generate()} rows={4} placeholder={t.ask.placeholder} />
          <MicBtn lang={lang} t={t} onResult={v => { setQ(v); generate(v); }} />
        </div>
        <div style={S.btnRow}>
          <button style={S.primaryBtn} onClick={() => generate()} disabled={loading}>{loading ? t.ask.loading : t.ask.btn}</button>
          <span style={{ color:"#475569", fontSize:11 }}>{t.ask.hint}</span>
        </div>
      </div>
      {err && <div style={S.errorBox}>{err}</div>}
      <OutputBox content={out} loading={loading} lang={lang} t={t} placeholder={t.ask.placeholder2} loadingText={t.ask.loading} />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 2 — FORMULAS
══════════════════════════════════════════════════════════════ */
const FORMULA_TYPE = {
  organic:   { c:"#22c55e", bg:"rgba(34,197,94,0.10)",  bd:"rgba(34,197,94,0.25)" },
  inorganic: { c:"#38bdf8", bg:"rgba(56,189,248,0.10)", bd:"rgba(56,189,248,0.25)" },
  equation:  { c:"#a855f7", bg:"rgba(168,85,247,0.10)", bd:"rgba(168,85,247,0.25)" },
};

function FormulaCard({ f }) {
  const tc = FORMULA_TYPE[f.type] || FORMULA_TYPE.equation;
  return (
    <div style={{ background:"rgba(14,18,40,0.95)", border:"1px solid rgba(56,189,248,0.12)", borderRadius:12, padding:"14px 16px", display:"flex", flexDirection:"column", gap:4, transition:"border-color 0.2s" }}
      onMouseEnter={e => e.currentTarget.style.borderColor = "rgba(56,189,248,0.35)"}
      onMouseLeave={e => e.currentTarget.style.borderColor = "rgba(56,189,248,0.12)"}>
      <span style={{ alignSelf:"flex-start", padding:"2px 8px", borderRadius:9, fontSize:10, fontWeight:700, background:tc.bg, color:tc.c, border:`1px solid ${tc.bd}` }}>{f.type}</span>
      <div style={{ color:"#f1f5f9", fontSize:13, fontWeight:700, lineHeight:1.4 }}>{f.name}</div>
      <div style={{ color:"#38bdf8", fontSize:15, fontFamily:"'Courier New', monospace", fontWeight:700, letterSpacing:0.4, wordBreak:"break-word" }}>{f.formula}</div>
      {f.mw && <div style={{ color:"#f59e0b", fontSize:11, fontWeight:700 }}>MW: {f.mw}</div>}
      <div style={{ color:"#64748b", fontSize:11, lineHeight:1.55, marginTop:2 }}>{f.desc}</div>
    </div>
  );
}

function FormulaGroup({ title, list }) {
  if (list.length === 0) return null;
  return (
    <>
      <div style={{ color:"#7dd3fc", fontSize:11, fontWeight:800, letterSpacing:1.2, textTransform:"uppercase", padding:"10px 0 8px", borderBottom:"1px solid rgba(255,255,255,0.05)", marginBottom:12 }}>{title}</div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(260px, 1fr))", gap:12, marginBottom:20 }}>
        {list.map((f, i) => <FormulaCard key={i} f={f} />)}
      </div>
    </>
  );
}

export function FormulaSection({ lang }) {
  const t = T(lang);
  const [topic, setTopic] = useState("");
  const [formulas, setFormulas] = useState(null);
  const [rawOut, setRawOut] = useState("");
  const [loading, setLoading] = useState(false);
  const [activeCat, setActiveCat] = useState(null);
  const cats = Object.keys(FORMULA_DB);

  const generate = async (forceTopic) => {
    const target = (typeof forceTopic === "string" ? forceTopic : topic || "").trim();
    if (!target) return;
    setActiveCat(target); setLoading(true); setFormulas(null); setRawOut("");
    const local = getLocalFormulas(target);
    if (local && local.length > 0) { setFormulas(local); setLoading(false); return; }
    try {
      const prompt = buildPrompt(`List ALL important chemistry formulas for: "${target}". For every formula include: Name | Formula | Molecular Weight (or N/A) | Brief explanation. Do not repeat any formula. Be thorough.`, lang);
      const res = await apiPredict(prompt, lang);
      setRawOut(res);
    } catch (e) { setRawOut("❌ " + e.message); }
    setLoading(false);
  };

  const organicList  = formulas?.filter(f => f.type === "organic")   || [];
  const equationList = formulas?.filter(f => f.type === "equation")  || [];
  const inorgList    = formulas?.filter(f => f.type === "inorganic") || [];

  return (
    <div style={S.section}>
      <SectionHeader icon="🧮" title={t.formula.title} sub={t.formula.sub} badge="FLAN-T5" />
      <div style={S.card}>
        <label style={S.label}>{t.formula.label}</label>
        <div style={S.chipRow}>
          {cats.map(c => (
            <button key={c} style={{ ...S.chip, ...(activeCat === c ? { background:"rgba(56,189,248,0.18)", borderColor:"#38bdf8", color:"#7dd3fc" } : {}) }}
              onClick={() => { setTopic(c); generate(c); }}>{c}</button>
          ))}
        </div>
        <label style={{ ...S.label, marginTop:16 }}>{t.formula.customLabel}</label>
        <div style={S.inputRow}>
          <input style={S.input} value={topic} onChange={e => setTopic(e.target.value)}
            placeholder={t.formula.placeholder} onKeyDown={e => e.key === "Enter" && generate()} />
          <MicBtn lang={lang} t={t} onResult={v => { setTopic(v); generate(v); }} />
          <button style={S.primaryBtn} onClick={() => generate()} disabled={loading}>{loading ? "…" : t.formula.btn}</button>
        </div>
      </div>
      {loading && <div style={S.outputBox}><Spinner text={t.formula.loading} /></div>}
      {formulas && !loading && (
        <div style={S.card}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16, flexWrap:"wrap", gap:6 }}>
            <span style={{ color:"#f1f5f9", fontWeight:800, fontSize:15 }}>{activeCat}</span>
            <span style={{ color:"#64748b", fontSize:12 }}>{formulas.length} unique formulas</span>
          </div>
          <FormulaGroup title="📐 Equations & Laws" list={equationList} />
          <FormulaGroup title="🧬 Molecular Formulas & Weights" list={organicList} />
          <FormulaGroup title="⚗️ Inorganic / Coordination" list={inorgList} />
        </div>
      )}
      {rawOut && !loading && <OutputBox content={rawOut} loading={false} lang={lang} t={t} />}
      {!formulas && !rawOut && !loading && <div style={{ ...S.outputBox, color:"#475569" }}>{t.formula.placeholder2}</div>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 3 — STRUCTURE
══════════════════════════════════════════════════════════════ */
export function StructureSection({ lang }) {
  const t = T(lang);
  const [compound, setCompound] = useState("");
  const [imgUrl, setImgUrl] = useState(null);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const supported = ["water","methane","ethane","ethanol","benzene","carbon dioxide","ammonia","glucose","aspirin","caffeine","acetic acid","sulfuric acid","sodium hydroxide","hydrogen peroxide","nitric acid","acetone","toluene","citric acid","paracetamol","ibuprofen"];

  const generate = async (c) => {
    const target = typeof c === "string" ? c : compound;
    if (!target.trim()) return;
    setLoading(true); setImgUrl(null); setMsg("");
    try {
      const data = await apiStructure(target.trim().toLowerCase());
      if (data.image_url) setImgUrl(`${API}${data.image_url}`);
      const translatedMsg = await apiTranslate(data.message || "", lang);
      setMsg(translatedMsg);
    } catch (e) { setMsg("❌ " + e.message); }
    setLoading(false);
  };

  return (
    <div style={S.section}>
      <SectionHeader icon="🎨" title={t.structure.title} sub={t.structure.sub} badge="RDKit" />
      <div style={S.card}>
        <label style={S.label}>{t.structure.label}</label>
        <div style={S.chipRow}>
          {supported.map(c => <button key={c} style={S.chip} onClick={() => { setCompound(c); generate(c); }}>{c}</button>)}
        </div>
        <label style={{ ...S.label, marginTop:16 }}>{t.structure.customLabel}</label>
        <div style={S.inputRow}>
          <input style={S.input} value={compound} onChange={e => setCompound(e.target.value)}
            placeholder={t.structure.placeholder} onKeyDown={e => e.key === "Enter" && generate()} />
          <MicBtn lang={lang} t={t} onResult={v => { setCompound(v); generate(v); }} />
          <button style={S.primaryBtn} onClick={() => generate()} disabled={loading}>{loading ? t.structure.loading : t.structure.btn}</button>
        </div>
      </div>
      {loading && <div style={S.outputBox}><Spinner text={t.structure.loading} /></div>}
      {imgUrl && !loading && (
        <div style={S.card}>
          <label style={S.label}>{t.structure.rdkitLabel}</label>
          <div style={{ background:"#fff", borderRadius:10, padding:14, display:"inline-block", maxWidth:"100%" }}>
            <img src={imgUrl} alt={compound} style={{ maxWidth:"100%", borderRadius:8, display:"block" }} />
          </div>
          {msg && <p style={{ color:"#94a3b8", fontSize:13, marginTop:8 }}>{msg}</p>}
        </div>
      )}
      {!loading && !imgUrl && msg && <div style={{ ...S.outputBox, color:"#fca5a5" }}>{msg}</div>}
      {!loading && !imgUrl && !msg && <div style={{ ...S.outputBox, color:"#475569" }}>{t.structure.placeholder2}</div>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 4 — ANALYZE PDF
══════════════════════════════════════════════════════════════ */
export function AnalyzeSection({ lang }) {
  const t = T(lang);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("summary");

  const analyze = async () => {
    if (!file) return;
    setLoading(true); setResult(null);
    try { const data = await apiPDFAnalyze(file, lang); setResult(data); }
    catch (e) { setResult({ error: e.message }); }
    setLoading(false);
  };

  return (
    <div style={S.section}>
      <SectionHeader icon="🔬" title={t.analyze.title} sub={t.analyze.sub} badge="PyMuPDF" />
      <div style={S.card}>
        <FileZone file={file} onFile={setFile} accept="image/*,application/pdf" label={t.analyze.dropLabel} />
        {file && <div style={{ marginTop:8, padding:"7px 12px", borderRadius:8, background:"rgba(56,189,248,0.06)", border:"1px solid rgba(56,189,248,0.15)", fontSize:12, color:"#38bdf8" }}>📎 {file.name} · {(file.size/1024).toFixed(1)} KB</div>}
        <button style={{ ...S.primaryBtn, marginTop:14, opacity:(!file||loading)?0.5:1 }}
          onClick={analyze} disabled={!file||loading}>
          {loading ? t.analyze.loading : t.analyze.btn}
        </button>
      </div>
      {loading && <div style={S.outputBox}><Spinner text={t.analyze.loading} /></div>}
      {result && !loading && (
        result.error
          ? <div style={{ ...S.outputBox, color:"#fca5a5" }}>❌ {result.error}</div>
          : <div style={S.card}>
              <div style={{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap" }}>
                {[["summary",t.analyze.summary],["quiz",t.analyze.quiz],["video_script",t.analyze.video]].map(([id,lbl]) => (
                  <button key={id} onClick={() => setTab(id)}
                    style={{ ...S.chip, ...(tab===id ? { background:"rgba(56,189,248,0.18)", borderColor:"#38bdf8", color:"#7dd3fc" } : {}) }}>
                    {lbl}
                  </button>
                ))}
              </div>
              <OutputBox content={result[tab]} loading={false} lang={lang} t={t} />
            </div>
      )}
      {!loading && !result && <div style={{ ...S.outputBox, color:"#475569" }}>{t.analyze.placeholder}</div>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 5 — SHORT NOTES
══════════════════════════════════════════════════════════════ */
export function NotesSection({ lang }) {
  const t = T(lang);
  const [file, setFile] = useState(null);
  const [topic, setTopic] = useState("");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const generate = async (override) => {
    const topicText = (typeof override === "string" ? override : topic).trim();
    setLoading(true); setOut("");
    try {
      if (file && file.type === "application/pdf") {
        const data = await apiPDFAnalyze(file, lang);
        setOut(data.summary || data.error || "");
      } else if (topicText) {
        const prompt = buildPrompt(
          `Create detailed short notes for exam preparation on: ${topicText}.\n## Structure your notes like this:\n- Use ## for each major section heading\n- Use numbered lists (1. 2. 3.) for processes and sequences\n- Use bullet points (- ) for definitions, facts, and properties\n- Include formulas on their own lines\nDo NOT write plain paragraphs.`,
          lang
        );
        const res = await apiPredict(prompt, lang);
        setOut(res);
      } else { setOut("⚠️ " + t.notes.pdfLabel + " / " + t.notes.topicLabel); }
    } catch (e) { setOut("❌ " + e.message); }
    setLoading(false);
  };

  return (
    <div style={S.section}>
      <SectionHeader icon="📝" title={t.notes.title} sub={t.notes.sub} badge="FLAN-T5" />
      <div style={S.card}>
        <label style={S.label}>{t.notes.pdfLabel}</label>
        <FileZone file={file} onFile={setFile} accept="application/pdf" label={t.notes.pdfLabel} />
        <label style={{ ...S.label, marginTop:16 }}>{t.notes.topicLabel}</label>
        <div style={S.inputRow}>
          <input style={S.input} value={topic} onChange={e => setTopic(e.target.value)}
            placeholder={t.notes.placeholder} onKeyDown={e => e.key === "Enter" && generate()} />
          <MicBtn lang={lang} t={t} onResult={v => { setTopic(v); generate(v); }} />
          <button style={S.primaryBtn} onClick={() => generate()} disabled={loading}>{loading ? "…" : t.notes.btn}</button>
        </div>
      </div>
      <OutputBox content={out} loading={loading} lang={lang} t={t} placeholder={t.notes.placeholder2} loadingText={t.notes.loading} />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 6 — VIDEO SCRIPT
══════════════════════════════════════════════════════════════ */
export function VideoSection({ lang }) {
  const t = T(lang);
  const [file, setFile] = useState(null);
  const [topic, setTopic] = useState("");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const generate = async (override) => {
    const topicText = (typeof override === "string" ? override : topic).trim();
    setLoading(true); setOut("");
    try {
      if (file && file.type === "application/pdf") {
        const data = await apiPDFAnalyze(file, lang);
        setOut(data.video_script || data.error || "");
      } else {
        const prompt = buildPrompt(
          `Write a complete, engaging YouTube video script about this chemistry topic: ${topicText || "chemistry basics"}. Include an intro hook, main content with clear explanations and examples, and a conclusion. Format with [INTRO], [MAIN CONTENT], [CONCLUSION] sections.`,
          lang
        );
        const res = await apiPredict(prompt, lang);
        setOut(res);
      }
    } catch (e) { setOut("❌ " + e.message); }
    setLoading(false);
  };

  return (
    <div style={S.section}>
      <SectionHeader icon="🎬" title={t.video.title} sub={t.video.sub} badge="FLAN-T5" />
      <div style={S.card}>
        <label style={S.label}>{t.video.pdfLabel}</label>
        <FileZone file={file} onFile={setFile} accept="application/pdf" label={t.video.pdfLabel} />
        <label style={{ ...S.label, marginTop:16 }}>{t.video.topicLabel}</label>
        <div style={S.inputRow}>
          <input style={S.input} value={topic} onChange={e => setTopic(e.target.value)} placeholder={t.video.placeholder} />
          <MicBtn lang={lang} t={t} onResult={v => { setTopic(v); generate(v); }} />
        </div>
        <button style={{ ...S.primaryBtn, marginTop:14, width:"100%" }} onClick={() => generate()} disabled={loading}>
          {loading ? t.video.loading : t.video.btn}
        </button>
      </div>
      <OutputBox content={out} loading={loading} lang={lang} t={t} placeholder={t.video.placeholder2} loadingText={t.video.loading} />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 7 — QUIZ
══════════════════════════════════════════════════════════════ */
const QUIZ_FORMAT = (count, topic) =>
  `Generate exactly ${count} MCQ questions about: ${topic}.\n\nReturn ONLY a valid JSON array. No explanation, no markdown, no extra text.\n\nFormat:\n[\n  {\n    "question": "What is...?",\n    "options": ["A) option1", "B) option2", "C) option3", "D) option4"],\n    "answer": "A",\n    "explanation": "Because..."\n  }\n]\n\nGenerate ${count} questions now:`;

// Pulls a JSON array of questions out of whatever the model returned
function extractQuizJSON(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  const tryParse = (s) => {
    try { const p = JSON.parse(s); return Array.isArray(p) && p.length > 0 ? p : null; } catch { return null; }
  };
  if (trimmed.startsWith("[")) { const p = tryParse(trimmed); if (p) return p; }
  const block = trimmed.match(/```(?:json)?\s*(\[[\s\S]*?\])\s*```/);
  if (block) { const p = tryParse(block[1]); if (p) return p; }
  const any = trimmed.match(/(\[[\s\S]*\])/);
  if (any) { const p = tryParse(any[1]); if (p) return p; }
  return null;
}

// Makes sure every question has question / options / answer / explanation
function normaliseQuiz(parsed) {
  return parsed.map((q, idx) => ({
    question: q.question || q.q || `Question ${idx + 1}`,
    options: Array.isArray(q.options) ? q.options : ["A","B","C","D"].map(l => `${l}) Option ${l}`),
    answer: String(q.answer || "A").trim().toUpperCase()[0],
    explanation: q.explanation || q.exp || "See your chemistry textbook for details.",
  }));
}

export function QuizSection({ lang }) {
  const t = T(lang);
  const [file, setFile] = useState(null);
  const [topic, setTopic] = useState("");
  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(false);
  const [count, setCount] = useState(5);

  const generateQuiz = async (overrideTopic) => {
    setLoading(true); setQuiz(null);
    const finalTopic = ((typeof overrideTopic === "string" ? overrideTopic : topic) || "general chemistry").trim();
    try {
      let raw = "";
      if (file && file.type === "application/pdf") {
        const data = await apiPDFAnalyze(file, lang);
        raw = data.quiz || "";
      } else {
        try {
          raw = await apiPredict(buildPrompt(QUIZ_FORMAT(count, finalTopic), lang), lang);
        } catch {
          raw = JSON.stringify(getDemoQuiz(finalTopic));
        }
      }
      const parsed = extractQuizJSON(raw);
      setQuiz(parsed ? normaliseQuiz(parsed) : getDemoQuiz(finalTopic));
    } catch {
      setQuiz(getDemoQuiz(finalTopic));
    }
    setLoading(false);
  };

  return (
    <div style={S.section}>
      <SectionHeader icon="🧩" title={t.quiz.title} sub={t.quiz.sub} badge="FLAN-T5" />

      <div style={S.card}>
        <label style={S.label}>{t.quiz.pdfLabel}</label>
        <FileZone file={file} onFile={setFile} accept="application/pdf" label={t.quiz.pdfLabel} />
        <label style={{ ...S.label, marginTop:16 }}>{t.quiz.topicLabel}</label>
        <div style={S.inputRow}>
          <input style={S.input} value={topic} onChange={e => setTopic(e.target.value)} placeholder={t.quiz.placeholder} onKeyDown={e => e.key === "Enter" && generateQuiz()} />
          <select style={S.select} value={count} onChange={e => setCount(Number(e.target.value))}>
            {[3,5,8,10].map(n => <option key={n} value={n}>{n} Q</option>)}
          </select>
          <button style={S.primaryBtn} onClick={() => generateQuiz()} disabled={loading}>{loading ? "…" : t.quiz.btn}</button>
        </div>
      </div>

      <QuizLauncher onSend={(msg) => {
        const topicRaw = msg.replace(/^quiz:\d*:\s*/i, "").replace(/^quiz:\s*/i, "").trim();
        setTopic(topicRaw);
        generateQuiz(topicRaw);
      }} />

      {loading && <div style={S.outputBox}><Spinner text={t.quiz.loading} /></div>}
      {quiz && !loading && <QuizWidget questions={quiz} />}
      {!quiz && !loading && <div style={{ ...S.outputBox, color:"#475569" }}>{t.quiz.placeholder2}</div>}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   SECTION 8 — CHAT
══════════════════════════════════════════════════════════════ */
export function ChatSection({ lang }) {
  const t = T(lang);
  const [messages, setMessages] = useState(() => [{ role:"assistant", content: T(lang).chat.welcome }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatRef = useRef();

  useEffect(() => {
    setMessages([{ role:"assistant", content: T(lang).chat.welcome }]);
  }, [lang]);

  // Scroll to the newest message whenever the list changes
  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const generateChatResponse = async (msg, allMsgs) => {
    const lower = msg.toLowerCase().trim();

    if (lower.startsWith("quiz:")) {
      const countMatch = msg.match(/^quiz:(\d+):/i);
      const count = countMatch ? parseInt(countMatch[1]) : 5;
      const topicRaw = msg.replace(/^quiz:\d*:\s*/i, "").replace(/^quiz:\s*/i, "").trim();
      const topic = topicRaw || "general chemistry";

      let questions;
      try {
        const raw = await apiPredict(QUIZ_FORMAT(count, topic), lang);
        const parsed = extractQuizJSON(raw);
        questions = parsed ? normaliseQuiz(parsed) : getDemoQuiz(topic);
      } catch {
        questions = getDemoQuiz(topic);
      }

      const intro = `## Chemistry Quiz — ${topic}\n\n**${questions.length} questions ready!** Use the interactive quiz widget below.\n\n---`;
      return `${intro}\n\n\`\`\`json:quiz\n${JSON.stringify(questions, null, 2)}\n\`\`\``;
    }

    try {
      const prompt = buildChatPrompt(allMsgs.slice(0, -1), msg, lang);
      return await apiPredict(prompt, lang);
    } catch {
      return generateDemoResponse(msg);
    }
  };

  const send = async (txt) => {
    const msg = typeof txt === "string" ? txt : input;
    if (!msg.trim() || loading) return;
    setInput("");
    const newMsgs = [...messages, { role:"user", content:msg }];
    setMessages(newMsgs);
    setLoading(true);
    try {
      const reply = await generateChatResponse(msg, newMsgs);
      setMessages(m => [...m, { role:"assistant", content:reply }]);
    } catch (e) {
      setMessages(m => [...m, { role:"assistant", content:`❌ Error: ${e.message}` }]);
    }
    setLoading(false);
  };

  const quickAskItems = T(lang).chat.quickAsk;

  return (
    <div style={S.section}>
      <div style={{ ...S.sectionHeader, justifyContent:"space-between" }}>
        <div style={{ display:"flex", gap:13, alignItems:"flex-start" }}>
          <div style={{ width:50, height:50, borderRadius:13, background:"rgba(56,189,248,0.08)", border:"1px solid rgba(56,189,248,0.18)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:24, flexShrink:0 }}>💬</div>
          <div>
            <h2 style={S.sectionTitle}>{t.chat.title}</h2>
            <p style={S.sectionSub}>{t.chat.sub}</p>
          </div>
        </div>
        <button onClick={() => setMessages([{ role:"assistant", content:t.chat.welcome }])}
          style={{ ...S.chip, color:"#fca5a5", borderColor:"rgba(239,68,68,0.3)" }}>{t.chat.clear}</button>
      </div>

      <div style={{ display:"flex", gap:7, flexWrap:"wrap", marginBottom:12 }}>
        {quickAskItems.map(q => <button key={q} style={{ ...S.chip, fontSize:11 }} onClick={() => send(q)}>{q}</button>)}
      </div>

      <div style={{ ...S.card, display:"flex", flexDirection:"column", height:"min(560px, 75vh)", padding:0, overflow:"hidden" }}>
        <div ref={chatRef} style={{ flex:1, overflowY:"auto", padding:"16px 16px 8px", display:"flex", flexDirection:"column", gap:4 }}>
          {messages.map((m, i) => <ChatMessage key={i} role={m.role} content={m.content} />)}
          {loading && (
            <div style={{ display:"flex", gap:10, alignItems:"flex-start" }}>
              <div style={CM.avatar}>⚗</div>
              <div style={{ ...CM.bubble, ...CM.botBubble }}>
                <div style={{ display:"flex", gap:5, padding:"4px 0" }}>
                  {[0,1,2].map(d => <div key={d} style={{ width:7, height:7, borderRadius:"50%", background:"#38bdf8", animation:"bounce 1.2s ease infinite", animationDelay:`${d*0.2}s` }} />)}
                </div>
              </div>
            </div>
          )}
        </div>

        <QuizLauncher onSend={(msg) => send(msg)} />

        <div style={{ padding:"11px 14px", borderTop:"1px solid rgba(255,255,255,0.05)", display:"flex", gap:9 }}>
          <input style={{ ...S.input, flex:1 }} value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && send()} placeholder={t.chat.placeholder} disabled={loading} />
          <MicBtn lang={lang} t={t} onResult={v => { setInput(v); send(v); }} />
          <button style={{ ...S.primaryBtn, padding:"10px 18px" }} onClick={() => send()} disabled={loading||!input.trim()}>{t.chat.send}</button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   OFFLINE SAMPLES (used when the server can't answer)
══════════════════════════════════════════════════════════════ */
function generateDemoResponse(text) {
  const topic = text.replace(/^(what is|explain|describe|define|how does)/i,"").trim() || "chemistry";
  return `## ${topic.charAt(0).toUpperCase()+topic.slice(1,60)}\n\n## Definition\n\nThis is a fundamental concept in chemistry with important real-world applications.\n\n## Key Points\n\n1. **Core principle:** The basic rule that governs this chemical behaviour.\n2. **Mechanism:** Electrons or ions move according to electronegativity differences.\n3. **Example:** A classic demonstration involves mixing acids and bases.\n4. **Application:** Used in industrial processes such as the Haber process.\n5. **Limitation:** Only applies under standard temperature and pressure conditions.\n\n## Step-by-Step Example\n\nStep 1: Identify the reactants and their chemical formulas\nStep 2: Balance the equation by conservation of atoms\nStep 3: Calculate moles using n = m / M\n\n## Key Formula\n\n\`pH = -log[H⁺]\`\n\n## Quick Summary\n\n💡 Remember that stronger acids have lower pH values and fully dissociate in water.`;
}

function getDemoQuiz(topic) {
  const t = (topic || "").toLowerCase();
  const bank = {
    acid: [
      { question:"What is the pH range for acidic solutions?", options:["A) 7 to 14","B) 0 to 7","C) 7 to 10","D) 1 to 5"], answer:"B", explanation:"Acidic solutions have pH less than 7. Pure water is neutral at pH 7." },
      { question:"Which is a strong acid?", options:["A) Acetic acid","B) Carbonic acid","C) Sulfuric acid","D) Citric acid"], answer:"C", explanation:"Sulfuric acid (H₂SO₄) fully dissociates in water — it is a strong acid." },
      { question:"What do acids produce when dissolved in water?", options:["A) OH⁻ ions","B) H⁺ ions","C) Na⁺ ions","D) Cl⁻ ions"], answer:"B", explanation:"Acids donate protons (H⁺ ions) — this is the Arrhenius definition." },
      { question:"Which indicator turns red in acid?", options:["A) Phenolphthalein","B) Methyl orange","C) Bromothymol blue","D) Litmus"], answer:"B", explanation:"Methyl orange turns red in acidic solution (pH < 3.1)." },
      { question:"Acid + Base → ?", options:["A) Only water","B) Only salt","C) Salt and water","D) An oxide"], answer:"C", explanation:"Neutralisation: Acid + Base → Salt + Water." },
    ],
    organic: [
      { question:"General formula for alkanes?", options:["A) CₙH₂ₙ","B) CₙH₂ₙ₋₂","C) CₙH₂ₙ₊₂","D) CₙHₙ"], answer:"C", explanation:"Alkanes are saturated: CₙH₂ₙ₊₂ (e.g. CH₄, C₂H₆)." },
      { question:"Functional group in alcohols?", options:["A) –COOH","B) –OH","C) –CHO","D) –NH₂"], answer:"B", explanation:"Alcohols contain the hydroxyl group (–OH)." },
      { question:"Molecular formula of benzene?", options:["A) C₆H₁₂","B) C₆H₁₄","C) C₆H₆","D) C₆H₈"], answer:"C", explanation:"Benzene is C₆H₆ — an aromatic ring." },
      { question:"Alkenes undergo which type of reaction?", options:["A) Substitution","B) Elimination","C) Addition","D) Hydrolysis"], answer:"C", explanation:"Alkenes have C=C and undergo addition reactions." },
      { question:"IUPAC name of CH₃CH₂OH?", options:["A) Methanol","B) Propanol","C) Ethanol","D) Butanol"], answer:"C", explanation:"2 carbons + OH group = ethanol." },
    ],
    thermo: [
      { question:"Which equation relates free energy to enthalpy and entropy?", options:["A) E = mc²","B) PV = nRT","C) ΔG = ΔH − TΔS","D) ΔS = q/T"], answer:"C", explanation:"Gibbs free energy ΔG = ΔH − TΔS determines spontaneity." },
      { question:"A reaction is spontaneous when ΔG is:", options:["A) Zero","B) Positive","C) Negative","D) Equal to ΔH"], answer:"C", explanation:"Negative ΔG means the process occurs spontaneously at constant T and P." },
      { question:"What is the first law of thermodynamics?", options:["A) Energy cannot be created or destroyed","B) Entropy always increases","C) Heat flows from hot to cold","D) ΔG < 0 for spontaneous reactions"], answer:"A", explanation:"The first law states conservation of energy: ΔU = q + w." },
      { question:"At equilibrium, ΔG equals:", options:["A) ΔH","B) TΔS","C) Zero","D) −nFE°"], answer:"C", explanation:"At equilibrium the system has minimum Gibbs energy, so ΔG = 0." },
      { question:"Hess's Law states that:", options:["A) Reaction rates depend on temperature","B) Enthalpy changes are additive","C) Entropy increases with temperature","D) All reactions are exothermic"], answer:"B", explanation:"Hess's Law: ΔH for an overall reaction = sum of ΔH for each step." },
    ],
    electro: [
      { question:"The Nernst equation calculates:", options:["A) Reaction rate","B) Cell potential at non-standard conditions","C) pH of buffer","D) Molar mass"], answer:"B", explanation:"E = E° − (RT/nF) ln Q gives potential at any concentration." },
      { question:"In a galvanic cell, oxidation occurs at the:", options:["A) Cathode","B) Salt bridge","C) Anode","D) Electrolyte"], answer:"C", explanation:"Oxidation (loss of electrons) always occurs at the anode." },
      { question:"Faraday's constant is approximately:", options:["A) 8.314 J/mol·K","B) 96485 C/mol","C) 6.022×10²³","D) 1.38×10⁻²³ J/K"], answer:"B", explanation:"F = 96485 C per mole of electrons transferred." },
      { question:"Which cell converts electrical energy to chemical energy?", options:["A) Galvanic cell","B) Voltaic cell","C) Electrolytic cell","D) Fuel cell"], answer:"C", explanation:"Electrolytic cells use electrical energy to drive non-spontaneous reactions." },
      { question:"Kohlrausch's Law applies to:", options:["A) Weak acids only","B) Strong electrolytes at infinite dilution","C) Non-electrolytes","D) Gases"], answer:"B", explanation:"Λm = Λ°m − b√C describes strong electrolyte conductance." },
    ],
  };

  for (const [k, v] of Object.entries(bank)) {
    if (t.includes(k) || (k === "thermo" && (t.includes("thermo") || t.includes("gibbs") || t.includes("enthalpy"))) || (k === "electro" && (t.includes("electro") || t.includes("nernst") || t.includes("cell")))) {
      return v;
    }
  }

  return [
    { question:"Chemical formula for water?", options:["A) H₂O₂","B) HO","C) H₂O","D) H₃O"], answer:"C", explanation:"Water is H₂O — two hydrogen atoms bonded to one oxygen." },
    { question:"Avogadro's number is:", options:["A) 6.022×10²¹","B) 6.022×10²³","C) 3.011×10²³","D) 6.022×10²⁵"], answer:"B", explanation:"One mole = 6.022×10²³ particles." },
    { question:"DNA strands are held by:", options:["A) Ionic bonds","B) Covalent bonds","C) Hydrogen bonds","D) Metallic bonds"], answer:"C", explanation:"Hydrogen bonds link complementary base pairs A–T and G–C." },
    { question:"SI unit of amount of substance?", options:["A) Gram","B) Litre","C) Mole","D) Dalton"], answer:"C", explanation:"The mole (mol) is the SI unit for amount of substance." },
    { question:"Gas produced when Zn reacts with HCl?", options:["A) Oxygen","B) Chlorine","C) Carbon dioxide","D) Hydrogen"], answer:"D", explanation:"Zn + 2HCl → ZnCl₂ + H₂↑. Hydrogen gives a squeaky pop." },
  ];
}

/* ══════════════════════════════════════════════════════════════
   STYLE TOKENS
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