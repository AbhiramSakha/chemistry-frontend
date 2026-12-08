import { useState } from "react";
import AuthShell, { Field, PasswordInput, StrengthMeter } from "../components/AuthShell";
import { verifyUser, resetPassword, setCurrentUser } from "../authStore";

const EMAIL_RE = /^\S+@\S+\.\S+$/;

const COPY = {
  login:  { title: "Sign in",        sub: "Welcome back. Pick up where you left off.",          cta: "Sign in" },
  forgot: { title: "Reset password", sub: "Enter your account email and choose a new password.", cta: "Save new password" },
};

export default function Login({ onLoginSuccess, goSignup }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null); // { type: "error" | "success", text }
  const [loading, setLoading] = useState(false);

  const copy = COPY[mode];
  const isForgot = mode === "forgot";

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: undefined }));
    setNotice(null);
  };

  const switchMode = (next) => {
    setMode(next);
    setForm((f) => ({ email: f.email, password: "", confirm: "" }));
    setErrors({});
    setNotice(null);
  };

  const validate = () => {
    const e = {};
    if (!form.email.trim()) e.email = "Enter your email address.";
    else if (!EMAIL_RE.test(form.email.trim())) e.email = "Enter a valid email, like name@college.edu.";

    if (!form.password) e.password = isForgot ? "Choose a new password." : "Enter your password.";
    else if (isForgot && form.password.length < 6) e.password = "Use at least 6 characters.";

    if (isForgot) {
      if (!form.confirm) e.confirm = "Re-enter the new password.";
      else if (form.confirm !== form.password) e.confirm = "Passwords don't match.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (loading || !validate()) return;
    setLoading(true);
    setNotice(null);

    try {
      if (isForgot) {
        const res = await resetPassword(form.email, form.password);
        if (!res.ok) return setNotice({ type: "error", text: res.error });
        setNotice({ type: "success", text: "Password updated. Taking you to sign in…" });
        setTimeout(() => switchMode("login"), 1200);
      } else {
        const res = await verifyUser(form.email, form.password);
        if (!res.ok) return setNotice({ type: "error", text: res.error });
        setCurrentUser(form.email);
        onLoginSuccess();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="au-title">{copy.title}</h1>
      <p className="au-sub">{copy.sub}</p>

      <form onSubmit={submit} noValidate>
        {notice && <div className={`au-note ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</div>}

        <Field label="Email" error={errors.email}>
          <input type="email" value={form.email} onChange={update("email")} placeholder="name@college.edu" autoComplete="username" autoFocus />
        </Field>

        <Field label={isForgot ? "New password" : "Password"} error={errors.password}>
          <PasswordInput
            value={form.password}
            onChange={update("password")}
            placeholder={isForgot ? "At least 6 characters" : "Your password"}
            autoComplete={isForgot ? "new-password" : "current-password"}
          />
        </Field>

        {isForgot && (
          <>
            <StrengthMeter password={form.password} />
            <Field label="Confirm new password" error={errors.confirm}>
              <PasswordInput value={form.confirm} onChange={update("confirm")} placeholder="Repeat the password" autoComplete="new-password" />
            </Field>
          </>
        )}

        {mode === "login" && (
          <div className="au-row">
            <button type="button" className="au-link" onClick={() => switchMode("forgot")}>Forgot password?</button>
          </div>
        )}

        <button type="submit" className="au-btn" disabled={loading}>
          {loading ? <span className="au-spin" aria-label="Please wait" /> : copy.cta}
        </button>
      </form>

      <p className="au-switch">
        {isForgot ? (
          <button type="button" className="au-link" onClick={() => switchMode("login")}>Back to sign in</button>
        ) : (
          <>
            New to ChemBot AI?{" "}
            <button type="button" className="au-link" onClick={goSignup}>Create an account</button>
          </>
        )}
      </p>
    </AuthShell>
  );
}