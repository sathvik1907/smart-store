import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (isRegister) await register(form.name, form.email, form.password);
      else await login(form.email, form.password);
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const label = "block text-xs uppercase tracking-[0.14em] text-muted mb-1.5";
  const input = "w-full bg-transparent border-b border-rule py-2 text-sm text-ink placeholder:text-muted/60 focus:border-ink outline-none";

  return (
    <form onSubmit={submit} className="max-w-md mx-auto my-8 bg-paper border border-rule p-8 space-y-6">
      <div className="space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-accent">Account</p>
        <h1 className="font-serif text-3xl text-ink">{isRegister ? "Create account" : "Log in"}</h1>
      </div>

      <div className="space-y-5">
        {isRegister && (
          <div>
            <label htmlFor="auth-name" className={label}>Name</label>
            <input id="auth-name" className={input} placeholder="Your name" value={form.name} onChange={set("name")} required />
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className={label}>Email</label>
          <input id="auth-email" className={input} type="email" placeholder="you@example.com" value={form.email} onChange={set("email")} required />
        </div>
        <div>
          <label htmlFor="auth-password" className={label}>Password</label>
          <input id="auth-password" className={input} type="password" placeholder="6+ characters" value={form.password} onChange={set("password")} required />
        </div>
      </div>

      {error && <p className="text-red-700 text-sm">{error}</p>}

      <button
        disabled={busy}
        className="w-full bg-ink text-paper text-xs uppercase tracking-[0.14em] py-3 hover:bg-accent transition-colors disabled:opacity-50"
      >
        {busy ? "Please wait..." : isRegister ? "Sign up" : "Log in"}
      </button>

      <p className="text-xs text-muted text-center">
        {isRegister ? (
          <>Have an account? <Link to="/login" state={location.state} className="text-ink border-b border-ink pb-0.5 hover:text-accent hover:border-accent">Log in</Link></>
        ) : (
          <>New here? <Link to="/register" state={location.state} className="text-ink border-b border-ink pb-0.5 hover:text-accent hover:border-accent">Sign up</Link></>
        )}
      </p>
    </form>
  );
}
