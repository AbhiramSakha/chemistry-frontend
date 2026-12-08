// Data and helpers used by DashboardSections.jsx and Dashboard.jsx
// The two big blocks live in their own files: ./uiText.js and ./formulaDb.js

import UI_TEXT_DATA from "./uiText";
import FORMULA_DB_DATA from "./formulaDb";

export const UI_TEXT = UI_TEXT_DATA || {};
export const FORMULA_DB = FORMULA_DB_DATA || {};

/* ══════════ LANGUAGE PROMPT BUILDER ══════════ */
export const LANG_NAMES = {
  en: "English", te: "Telugu", hi: "Hindi", ta: "Tamil",
  kn: "Kannada", fr: "French", de: "German", es: "Spanish",
  zh: "Chinese", ja: "Japanese", ar: "Arabic",
};

export function buildPrompt(userQuery, language) {
  const langName = LANG_NAMES[language] || "English";
  if (language === "en") return userQuery;
  const prefix = `IMPORTANT: You must respond entirely in ${langName} language. Do not use English in your response.\n\n`;
  const suffix = `\n\nRemember: Your complete response must be in ${langName} only.`;
  return prefix + userQuery + suffix;
}

export function buildChatPrompt(messages, newMessage, language) {
  const langName = LANG_NAMES[language] || "English";
  const context = messages.slice(-6).map((m) =>
    `${m.role === "user" ? "Student" : "AI"}: ${m.content}`
  ).join("\n");
  if (language === "en") {
    return `You are a chemistry expert tutor. Always format your responses using numbered steps or bullet points. Use ## for section headings. Never write plain paragraphs.\n${context}\nStudent: ${newMessage}\nAI:`;
  }
  return `You are a chemistry expert tutor. You MUST respond entirely in ${langName} language. Never respond in English.\n\nConversation:\n${context}\nStudent: ${newMessage}\nAI (respond in ${langName} only):`;
}

/* ══════════ UI TEXT WITH SAFE FALLBACKS ══════════ */
/* English defaults so the app never crashes if a key or language is missing */
export const DEFAULT_UI_TEXT = {
  appName: "ChemBot AI",
  appSub: "Chemistry tutor",
  langLabel: "Language",
  history: "History",
  signOut: "Sign out",
  nav: {
    ask: "Ask", formula: "Formulas", structure: "Structure", analyze: "Analyze",
    notes: "Notes", video: "Video", quiz: "Quiz", chat: "Chat",
  },
  sidebar: { nav: "Tools", recent: "Recent", noHistory: "No questions yet" },
  footer: { brand: "ChemBot AI", location: "KIET, Kakinada", model: "Powered by FLAN-T5" },
  voice: { start: "Start speaking", stop: "Stop", speak: "Read aloud" },
  ask: {
    title: "Ask Chemistry", sub: "Get a clear, step-by-step answer to any chemistry question.",
    label: "Your question", placeholder: "e.g. Explain Le Chatelier's principle",
    placeholder2: "Your answer will appear here.", loading: "Thinking…", btn: "Get answer",
    hint: "Ctrl + Enter to send",
    emailError: "That looks like an email address. Please ask a chemistry question.",
    numberError: "Please ask a full chemistry question, not just a number.",
    emptyError: "Please ask a chemistry-related question.",
  },
  formula: {
    title: "Formulas", sub: "Look up formulas, equations and molecular weights.",
    label: "Pick a topic", customLabel: "Or type your own", placeholder: "e.g. Gibbs free energy",
    placeholder2: "Formulas will appear here.", btn: "Find", loading: "Finding formulas…",
  },
  structure: {
    title: "Structure Drawing", sub: "Draw the 2D structure of a compound.",
    label: "Pick a compound", customLabel: "Or type a name", placeholder: "e.g. aspirin",
    placeholder2: "The structure will appear here.", btn: "Draw", loading: "Drawing…",
    rdkitLabel: "2D structure",
  },
  analyze: {
    title: "Analyze PDF / Image", sub: "Upload a file to get a summary, quiz and video script.",
    dropLabel: "Click or drop a PDF or image here", btn: "Analyze", loading: "Analyzing…",
    summary: "Summary", quiz: "Quiz", video: "Video script",
    placeholder: "Results will appear here.",
  },
  notes: {
    title: "Short Notes", sub: "Exam-ready notes from a PDF or a topic.",
    pdfLabel: "Upload a PDF (optional)", topicLabel: "Or enter a topic", placeholder: "e.g. Chemical bonding",
    placeholder2: "Your notes will appear here.", btn: "Make notes", loading: "Writing notes…",
  },
  video: {
    title: "Video Script", sub: "Turn a PDF or topic into a YouTube-style script.",
    pdfLabel: "Upload a PDF (optional)", topicLabel: "Or enter a topic", placeholder: "e.g. Periodic trends",
    placeholder2: "Your script will appear here.", btn: "Write script", loading: "Writing script…",
  },
  quiz: {
    title: "Quiz", sub: "Practice with multiple-choice questions.",
    pdfLabel: "Upload a PDF (optional)", topicLabel: "Or enter a topic", placeholder: "e.g. Acids and bases",
    placeholder2: "Your quiz will appear here.", btn: "Generate quiz", loading: "Building quiz…",
  },
  chat: {
    title: "Chat Tutor", sub: "Ask follow-up questions in a conversation.",
    welcome: "## Hi! 👋\n\nI'm your chemistry tutor. Ask me anything, or generate a quiz below.",
    quickAsk: ["What is pH?", "Explain covalent bonds", "Balance H2 + O2 → H2O"],
    clear: "Clear chat", placeholder: "Type your question…", send: "Send",
  },
  terms: {
    title: "Welcome to ChemBot AI",
    sub: "Please review before continuing",
    powered: "Powered by",
    model: "FLAN-T5",
    features: "Features",
    featureList: ["Ask chemistry questions", "Draw structures", "Quizzes and notes"],
    policy: "Policy",
    policyList: ["For learning only", "Check important answers"],
    agree: "I agree to the terms",
    enter: "Enter",
  },
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

function merge(base, over) {
  if (!isObj(over)) return base;
  const out = { ...base };
  for (const k of Object.keys(over)) {
    out[k] = isObj(base[k]) && isObj(over[k]) ? merge(base[k], over[k]) : (over[k] ?? base[k]);
  }
  return out;
}

const cache = {};

/** Always returns a complete object: defaults ← English ← chosen language */
export const T = (lang) =>
  (cache[lang] ??= merge(merge(DEFAULT_UI_TEXT, UI_TEXT.en), UI_TEXT[lang]));

/* ══════════ LANGUAGES ══════════ */
export const LANGUAGES = [
  { code: "en", label: "🇺🇸 English" },
  { code: "te", label: "🇮🇳 Telugu" },
  { code: "hi", label: "🇮🇳 Hindi" },
  { code: "ta", label: "🇮🇳 Tamil" },
  { code: "kn", label: "🇮🇳 Kannada" },
  { code: "fr", label: "🇫🇷 French" },
  { code: "de", label: "🇩🇪 German" },
  { code: "es", label: "🇪🇸 Spanish" },
  { code: "zh", label: "🇨🇳 Chinese" },
  { code: "ja", label: "🇯🇵 Japanese" },
  { code: "ar", label: "🇸🇦 Arabic" },
];

export const VOICE_LANG = {
  en: "en-US", te: "te-IN", hi: "hi-IN", ta: "ta-IN", kn: "kn-IN", fr: "fr-FR",
  de: "de-DE", es: "es-ES", zh: "zh-CN", ja: "ja-JP", ar: "ar-SA",
};

/* ══════════ CHEMISTRY KEYWORD CHECK ══════════ */
export const CHEM_KW_EN = [...new Set([
  "atom", "molecule", "reaction", "acid", "base", "salt", "compound", "element", "periodic", "bond",
  "ionic", "covalent", "organic", "inorganic", "oxidation", "reduction", "ph", "formula", "molar", "mass",
  "equation", "balance", "electron", "proton", "neutron", "chemical", "enzyme", "drug", "solution",
  "catalyst", "thermodynamics", "kinetics", "structure", "polymer", "isotope", "enthalpy", "entropy",
  "stoichiometry", "valence", "orbital", "benzene", "methane", "ethanol", "water", "ammonia", "hydrogen",
  "oxygen", "carbon", "nitrogen", "sulfur", "phosphorus", "chlorine", "sodium", "potassium", "calcium",
  "iron", "copper", "molarity", "molality", "titration", "buffer", "equilibrium", "hybridization",
  "chatelier", "le chatelier", "electrolysis", "electrochemistry", "electrolyte", "nuclear", "radioactive",
  "isomer", "functional group", "alkane", "alkene", "alkyne", "ester", "ether", "ketone", "aldehyde",
  "carboxylic", "amine", "amide", "aromatic", "aliphatic", "coordination", "ligand", "complex",
  "oxidation state", "reduction potential", "galvanic", "voltaic", "electrolytic", "ph scale",
  "buffer solution", "henderson", "nernst", "gibbs", "hess", "avogadro", "dalton", "bohr", "quantum",
  "vsepr", "dipole", "polarity", "intermolecular", "hydrogen bond", "van der waals", "ionic bond",
  "covalent bond", "metallic bond",
])];

export const isChemistryQuery = (text, lang) => {
  if (lang !== "en") return true;
  const lower = (text || "").toLowerCase().trim();
  return CHEM_KW_EN.some((k) => lower.includes(k));
};