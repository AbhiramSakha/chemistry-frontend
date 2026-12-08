/* ══════════════════════════════════════════════════════════════
   ChemBot API client
   - one place for every backend call
   - timeouts, cancellation, retry with backoff (free HF Spaces sleep)
   - typed errors with plain-language messages
   - auth header only when a token exists
══════════════════════════════════════════════════════════════ */

export const API_BASE = (
  import.meta.env?.VITE_API_URL || "https://abhi9716-chemistry-backend.hf.space"
).replace(/\/$/, "");

/** Alias so older code that imported `API` keeps working. */
export const API = API_BASE;

/* ── errors ─────────────────────────────────────────────────── */
export class ApiError extends Error {
  /** kind: "network" | "timeout" | "aborted" | "http" | "parse" */
  constructor(kind, message, { status = 0, detail = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.detail = detail;
  }
}

const httpMessage = (status, detail) => {
  if (detail) return detail;
  if (status === 401) return "Your session has expired. Sign in again.";
  if (status === 403) return "You don't have access to this.";
  if (status === 404) return "The server doesn't have that feature yet.";
  if (status === 413) return "That file is too large. Try a smaller one.";
  if (status === 422) return "The server couldn't read that request. Check your input.";
  if (status === 429) return "Too many requests. Wait a moment and try again.";
  if (status >= 500) return "The server had a problem. Try again in a moment.";
  return `Request failed (${status}).`;
};

/* ── auth ───────────────────────────────────────────────────── */
const getToken = () => {
  try { return localStorage.getItem("token"); } catch { return null; }
};

const buildHeaders = (isForm, auth) => {
  const h = {};
  if (!isForm) h["Content-Type"] = "application/json";
  const token = auth ? getToken() : null;
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
};

/* ── core request ───────────────────────────────────────────── */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RETRY_STATUS = new Set([502, 503, 504]);

async function attempt(path, { method, body, isForm, auth, timeout, signal }) {
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeout);
  const onOuterAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener("abort", onOuterAbort, { once: true });
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: buildHeaders(isForm, auth),
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal: ctrl.signal,
    });

    if (!res.ok) {
      let detail = null;
      try {
        const j = await res.json();
        detail = typeof j?.detail === "string" ? j.detail : j?.message || null;
      } catch { /* body wasn't JSON */ }
      if (res.status === 401 && getToken()) window.dispatchEvent(new Event("chem:unauthorized"));
      throw new ApiError("http", httpMessage(res.status, detail), { status: res.status, detail });
    }

    try { return await res.json(); }
    catch { throw new ApiError("parse", "The server sent a reply the app couldn't read."); }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (signal?.aborted) throw new ApiError("aborted", "Request cancelled.");
    if (timedOut) throw new ApiError("timeout", "The server took too long to respond. It may be waking up, so try again.");
    throw new ApiError("network", "Can't reach the server. Check your internet connection.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onOuterAbort);
  }
}

/**
 * request(path, { method, body, form, timeout, retries, signal, auth })
 * - body: plain object (sent as JSON)    - form: FormData (sent as multipart)
 * - retries: extra tries for network errors, timeouts and 502/503/504
 */
export async function request(path, opts = {}) {
  const {
    method = "GET", body, form, timeout = 30000, retries = 0, signal, auth = true,
  } = opts;
  const isForm = form !== undefined;
  let lastErr;

  for (let i = 0; i <= retries; i++) {
    try {
      return await attempt(path, { method, body: isForm ? form : body, isForm, auth, timeout, signal });
    } catch (err) {
      lastErr = err;
      const retryable =
        err.kind === "network" || err.kind === "timeout" ||
        (err.kind === "http" && RETRY_STATUS.has(err.status));
      if (!retryable || i === retries) break;
      await sleep(800 * 2 ** i); // 0.8s, 1.6s, 3.2s…
    }
  }
  throw lastErr;
}

/* ── account (kept from your old api.js) ────────────────────── */
export const login  = (email, password) =>
  request("/login",  { method: "POST", body: { email, password }, auth: false });
export const signup = (email, password) =>
  request("/signup", { method: "POST", body: { email, password }, auth: false });

/* ── chemistry endpoints ────────────────────────────────────── */

/** Server health check used by the sidebar status. Resolves true, or throws ApiError. */
export async function ping({ signal, timeout = 20000 } = {}) {
  await request("/history", { signal, timeout, auth: false });
  return true;
}

/** Generate text with FLAN-T5. Returns the answer string. */
export async function predict(text, language = "en", opts = {}) {
  const data = await request("/predict", {
    method: "POST", body: { text, language }, timeout: 90000, retries: 1, ...opts,
  });
  return data?.output || "";
}

/** Translate text. Never throws: returns the original text if translation fails. */
export async function translate(text, language, opts = {}) {
  if (!language || language === "en" || !text) return text;
  try {
    const data = await request("/translate", {
      method: "POST", body: { text, language }, timeout: 30000, ...opts,
    });
    return data?.output || text;
  } catch { return text; }
}

/** Past queries. Never throws: returns [] on any failure. */
export async function getHistory(opts = {}) {
  try {
    const data = await request("/history", { timeout: 20000, ...opts });
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

/** 2D structure for a compound name. Returns { image_url, message }. */
export const structure = (compound, opts = {}) =>
  request("/structure", { method: "POST", body: { text: compound }, timeout: 45000, ...opts });

/** Analyse a PDF/image. Returns { summary, quiz, video_script } (or { error }). */
export function pdfAnalyze(file, language = "en", opts = {}) {
  const form = new FormData();
  form.append("file", file);
  form.append("language", language);
  return request("/pdf-analyze", { method: "POST", form, timeout: 180000, ...opts });
}

/** Absolute URL for an image path returned by the server. */
export const assetUrl = (path) => (path ? `${API_BASE}${path}` : null);

/* ── old names, so your sections work with no other edits ───── */
export const apiPredict    = predict;
export const apiTranslate  = translate;
export const apiHistory    = getHistory;
export const apiStructure  = structure;
export const apiPDFAnalyze = pdfAnalyze;
export const askModel      = (text) => request("/predict", { method: "POST", body: { text }, timeout: 90000 });