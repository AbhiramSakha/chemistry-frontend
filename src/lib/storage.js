// Safe wrappers: storage can throw (private mode, blocked cookies, quota full).
const make = (name) => ({
  get(key, fallback = null) {
    try {
      const v = window[name].getItem(key);
      return v === null ? fallback : v;
    } catch { return fallback; }
  },
  set(key, value) {
    try { window[name].setItem(key, value); return true; } catch { return false; }
  },
  remove(key) {
    try { window[name].removeItem(key); } catch { /* ignore */ }
  },
  getJSON(key, fallback = null) {
    try {
      const v = window[name].getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  setJSON(key, value) {
    try { window[name].setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
});

export const local = make("localStorage");
export const session = make("sessionStorage");