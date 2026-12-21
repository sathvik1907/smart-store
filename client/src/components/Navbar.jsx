import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useCurrency } from "../context/CurrencyContext";

const link = ({ isActive }) =>
  "text-xs uppercase tracking-[0.12em] py-1 border-b transition-colors whitespace-nowrap " +
  (isActive ? "border-ink text-ink font-medium" : "border-transparent text-muted hover:text-ink");

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const { code, setCode, currencies, formatPrice } = useCurrency();
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  function submit(e) {
    e.preventDefault();
    const t = q.trim();
    if (t) navigate(`/search?q=${encodeURIComponent(t)}`);
  }

  return (
    <header className="sticky top-0 z-20 bg-paper/95 backdrop-blur border-b border-rule">
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Link to="/" className="font-serif text-2xl tracking-[0.2em] uppercase text-ink shrink-0">SmartStore</Link>

        <form onSubmit={submit} role="search" className="relative order-3 lg:order-none w-full lg:w-auto lg:flex-1 lg:min-w-[200px] lg:max-w-xs">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-muted"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="square" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search, e.g. "trousers under ${formatPrice(50)}"`}
            aria-label="Search products"
            className="w-full bg-transparent border-b border-rule pl-6 py-1.5 text-sm placeholder:text-muted focus:border-ink outline-none"
          />
        </form>

        <nav className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="Main">
          <select
            value={code}
            onChange={(e) => setCode(e.target.value)}
            aria-label="Select currency"
            className="bg-transparent border border-rule px-2 py-1 text-xs uppercase tracking-[0.1em] text-ink focus:border-ink outline-none cursor-pointer"
          >
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>{c.label}</option>
            ))}
          </select>

          <NavLink to="/visual" className={link}>Photo search</NavLink>
          {user?.role === "admin" && <NavLink to="/admin" end className={link}>Admin</NavLink>}
          {user?.role === "admin" && <NavLink to="/admin/analytics" className={link}>Analytics</NavLink>}
          {user && <NavLink to="/orders" className={link}>Orders</NavLink>}
          <NavLink to="/cart" className={link}>Cart{count > 0 ? ` (${count})` : ""}</NavLink>
          {user ? (
            <button onClick={logout} className="text-xs uppercase tracking-[0.12em] py-1 text-muted hover:text-ink whitespace-nowrap">
              Log out ({user.name})
            </button>
          ) : (
            <>
              <NavLink to="/login" className={link}>Log in</NavLink>
              <Link to="/register" className="text-xs uppercase tracking-[0.12em] bg-ink text-paper px-4 py-2 hover:bg-accent transition-colors whitespace-nowrap">
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
