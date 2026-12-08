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

  const input = "border rounded px-3 py-2 w-full";
  return (
    <form onSubmit={submit} className="max-w-sm mx-auto bg-white border rounded-lg p-6 space-y-3">
      <h1 className="text-xl font-bold">{isRegister ? "Create account" : "Login"}</h1>
      {isRegister && <input className={input} placeholder="Name" value={form.name} onChange={set("name")} required />}
      <input className={input} type="email" placeholder="Email" value={form.email} onChange={set("email")} required />
      <input className={input} type="password" placeholder="Password (6+ characters)" value={form.password} onChange={set("password")} required />
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <button disabled={busy} className="bg-black text-white w-full py-2 rounded disabled:opacity-50">
        {busy ? "Please wait…" : isRegister ? "Sign up" : "Login"}
      </button>
      <p className="text-sm text-center">
        {isRegister ? <>Have an account? <Link to="/login" className="underline">Login</Link></> : <>New here? <Link to="/register" className="underline">Sign up</Link></>}
      </p>
    </form>
  );
}