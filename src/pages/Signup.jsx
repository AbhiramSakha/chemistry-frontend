import { useState } from "react";
import AuthShell, { Field, PasswordInput, StrengthMeter } from "../components/AuthShell";
import { registerUser } from "../authStore";

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export default function Signup({ goLogin }) {
  const [form, setForm] = useState({ email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((x) => ({ ...x, [key]: undefined }));
    setNotice(null);
  };

  const validate = () => {
    const e = {};
    if (!form.email.trim()) e.email = "Enter your email address.";
    else if (!EMAIL_RE.test(form.email.trim())) e.email = "Enter a valid email, like name@college.edu.";

    if (!form.password) e.password = "Choose a password.";
    else if (form.password.length < 6) e.password = "Use at least 6 characters.";

    if (!form.confirm) e.confirm = "Re-enter your password.";
    else if (form.confirm !== form.password) e.confirm = "Passwords don't match.";

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (loading || !validate()) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await registerUser(form.email, form.password);
      if (!res.ok) return setNotice({ type: "error", text: res.error });
      setNotice({ type: "success", text: "Account created. Taking you to sign in…" });
      setTimeout(goLogin, 1200);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="au-title">Create your account</h1>
      <p className="au-sub">Free for students. Your chats and quizzes stay linked to this email.</p>

      <form onSubmit={submit} noValidate>
        {notice && <div className={`au-note ${notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</div>}

        <Field label="Email" error={errors.email}>
          <input type="email" value={form.email} onChange={update("email")} placeholder="name@college.edu" autoComplete="username" autoFocus />
        </Field>

        <Field label="Password" error={errors.password}>
          <PasswordInput value={form.password} onChange={update("password")} placeholder="At least 6 characters" autoComplete="new-password" />
        </Field>
        <StrengthMeter password={form.password} />

        <Field label="Confirm password" error={errors.confirm}>
          <PasswordInput value={form.confirm} onChange={update("confirm")} placeholder="Repeat your password" autoComplete="new-password" />
        </Field>

        <button type="submit" className="au-btn" disabled={loading}>
          {loading ? <span className="au-spin" aria-label="Please wait" /> : "Create account"}
        </button>
      </form>

      <p className="au-switch">
        Already have an account?{" "}
        <button type="button" className="au-link" onClick={goLogin}>Sign in</button>
      </p>
    </AuthShell>
  );
}