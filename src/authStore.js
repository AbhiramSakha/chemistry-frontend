// Client-side account store (localStorage). Passwords are now stored as
// SHA-256 hashes; accounts created with the old plain-text format still work
// and are upgraded automatically the first time they sign in.

const USERS_KEY = "chem-users";
const CURRENT_KEY = "chem-current-user";

const read = () => {
  try {
    const v = JSON.parse(localStorage.getItem(USERS_KEY));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
const write = (users) => localStorage.setItem(USERS_KEY, JSON.stringify(users));
const norm = (email) => String(email || "").trim().toLowerCase();

async function digest(password) {
  if (!window.crypto?.subtle) return password; // very old / non-secure context
  const bytes = new TextEncoder().encode("chembot:" + password);
  const buf = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function registerUser(email, password) {
  const users = read();
  if (users.some((u) => norm(u.email) === norm(email))) {
    return { ok: false, error: "This email is already registered. Sign in instead." };
  }
  users.push({ email: norm(email), hash: await digest(password) });
  write(users);
  return { ok: true };
}

export async function verifyUser(email, password) {
  const users = read();
  const idx = users.findIndex((u) => norm(u.email) === norm(email));
  if (idx === -1) return { ok: false, error: "No account found for this email." };

  const user = users[idx];
  const hash = await digest(password);
  const matches = user.hash ? user.hash === hash : user.password === password;
  if (!matches) return { ok: false, error: "Incorrect password. Try again or reset it." };

  if (!user.hash) {
    // upgrade legacy plain-text account
    users[idx] = { email: norm(user.email), hash };
    write(users);
  }
  return { ok: true };
}

export async function resetPassword(email, newPassword) {
  const users = read();
  const idx = users.findIndex((u) => norm(u.email) === norm(email));
  if (idx === -1) return { ok: false, error: "No account found for this email." };
  users[idx] = { email: norm(users[idx].email), hash: await digest(newPassword) };
  write(users);
  return { ok: true };
}

export const setCurrentUser = (email) => localStorage.setItem(CURRENT_KEY, norm(email));
export const getCurrentUser = () => localStorage.getItem(CURRENT_KEY) || "";
export const clearCurrentUser = () => localStorage.removeItem(CURRENT_KEY);