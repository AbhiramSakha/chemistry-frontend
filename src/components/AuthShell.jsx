import { cloneElement, useId, useState } from "react";
import img1 from "../assets/auth/chem1.jpg";
import img2 from "../assets/auth/chem2.jpg";
import img3 from "../assets/auth/chem3.jpg";
import img4 from "../assets/auth/chem4.jpg";
import img5 from "../assets/auth/chem5.jpg";
import "../auth.css";

const COL_A = [img1, img2, img3, img4, img5];
const COL_B = [img4, img5, img1, img2, img3];

const DEVELOPERS = [
  "Sakha Abhiram",
  "Tamada Srivalli",
  "Vantakula Manikanta",
  "Dulam Shanmuka M S Vishnu Vardhan",
  "Samanthula Avinash",
];

export function AtomLogo({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="1.6" aria-hidden="true">
      <circle cx="12" cy="12" r="2.3" fill="#38bdf8" stroke="none" />
      <ellipse cx="12" cy="12" rx="10" ry="4" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)" />
    </svg>
  );
}

/* Label + input + error wrapper. The child receives id / aria props. */
export function Field({ label, error, hint, children }) {
  const id = useId();
  return (
    <div className={`au-field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, {
        id,
        "aria-invalid": error ? "true" : undefined,
        "aria-describedby": error ? `${id}-err` : undefined,
      })}
      {error ? (
        <p className="au-err" id={`${id}-err`} role="alert">{error}</p>
      ) : hint ? (
        <p className="au-hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="au-pw">
      <input {...props} type={show ? "text" : "password"} />
      <button type="button" className="au-eye" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}>
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function passwordScore(pw) {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 6) s++;
  if (pw.length >= 10) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return Math.max(1, s);
}

export function StrengthMeter({ password }) {
  if (!password) return null;
  const score = passwordScore(password);
  const label = ["", "Weak", "Fair", "Good", "Strong"][score];
  return (
    <div className={`au-meter s${score}`} aria-live="polite">
      <div className="au-bars">{[1, 2, 3, 4].map((n) => <span key={n} className={n <= score ? "on" : ""} />)}</div>
      <span>{label}</span>
    </div>
  );
}

export default function AuthShell({ children }) {
  return (
    <div className="au-page">
      <main className="au-formside">
        <header className="au-brand">
          <AtomLogo />
          <div>
            <strong>ChemBot AI</strong>
            <span>KIET Group of Institutions</span>
          </div>
        </header>

        <div className="au-formwrap">{children}</div>

        <p className="au-legal">For educational use. Always verify AI-generated answers.</p>
      </main>

      <aside className="au-showcase">
        <div className="au-marquee" aria-hidden="true">
          <div className="au-col up">
            {[...COL_A, ...COL_A].map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}
          </div>
          <div className="au-col down">
            {[...COL_B, ...COL_B].map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}
          </div>
        </div>

        <div className="au-overlay">
          <h2>Chemistry answers you can follow, step by step.</h2>
          <p>
            Ask a question, balance an equation, draw a structure, or turn a PDF
            into notes and a quiz. Available in 11 languages.
          </p>

          <dl className="au-credits">
            <div>
              <dt>Partners</dt>
              <dd>KIET Group of Institutions, JNTU Kakinada</dd>
            </div>
            <div>
              <dt>Developed by</dt>
              <dd>{DEVELOPERS.join(", ")}</dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
}