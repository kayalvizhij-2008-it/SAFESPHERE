import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock, Mail, ShieldCheck, ArrowRight, AlertCircle } from "lucide-react";
import { useAuth, ROLE_LABEL } from "../context/AuthContext";
import { Spinner } from "../components/ui";

const DEMO_ACCOUNTS = [
  { email: "ravi@safesphere.ai", name: "Ravi Kumar", role: "safety_officer" },
  { email: "priya@safesphere.ai", name: "Priya Sharma", role: "ehs_manager" },
  { email: "arjun@safesphere.ai", name: "Arjun Mehta", role: "plant_manager" },
];
const DEMO_PASSWORD = "SafeSphere@2026";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("ravi@safesphere.ai");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate("/app/command", { replace: true });
    } catch (err: any) {
      setError(err?.message || "Sign-in failed. Check your email and password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-bg" style={{ backgroundImage: "url(/images/industrial/hero-plant.jpg)" }} aria-hidden="true" />
      <div className="login-veil" aria-hidden="true" />
      <div className="login-wrap">
        <div className="login-brand">
          <span className="grid place-items-center w-11 h-11 rounded-[13px] border border-gold/45 bg-gradient-to-br from-gold/25 to-amber/5 shadow-glow">
            <ShieldCheck size={22} className="text-gold" />
          </span>
          <div>
            <div className="font-display font-bold text-xl tracking-tight">SafeSphere <span className="text-gold">AI</span></div>
            <div className="text-[10px] tracking-[0.2em] uppercase text-silver">Industrial Safety Intelligence</div>
          </div>
        </div>

        <div className="login-card glass-strong">
          <div className="eyebrow mb-2">Secure access</div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Sign in to the control room</h1>
          <p className="text-sm text-silver mt-2">
            Use your SafeSphere account to open the safety dashboards, video analysis and reports.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="login-label">Email</label>
              <div className="login-field">
                <Mail size={15} className="text-silver" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@safesphere.ai"
                  aria-invalid={!!error}
                />
              </div>
            </div>
            <div>
              <label htmlFor="login-password" className="login-label">Password</label>
              <div className="login-field">
                <Lock size={15} className="text-silver" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  aria-invalid={!!error}
                />
              </div>
            </div>
            {error && (
              <div className="login-error" role="alert">
                <AlertCircle size={15} /> {error}
              </div>
            )}
            <button type="submit" className="btn btn-gold w-full h-11 justify-center" disabled={busy}>
              {busy ? <Spinner /> : <ArrowRight size={16} />}
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="login-divider"><span>Seeded demonstration accounts</span></div>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                className="login-account"
                onClick={() => { setEmail(a.email); setPassword(DEMO_PASSWORD); setError(""); }}
              >
                <span className="min-w-0 text-left">
                  <span className="block text-sm text-ivory truncate">{a.name}</span>
                  <span className="block text-[11px] text-silver truncate">{ROLE_LABEL[a.role] || a.role} · {a.email}</span>
                </span>
                <span className="text-[10px] tracking-wider uppercase text-gold">Use</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-silver/80 mt-3 leading-relaxed">
            These accounts use seed data for demonstration. The initial password is set with <code>SAFESPHERE_DEMO_PASSWORD</code>.
          </p>
        </div>

        <div className="text-center text-xs text-silver mt-5">
          <Link to="/" className="hover:text-gold transition-colors">← Back to overview</Link>
        </div>
      </div>
    </div>
  );
}
