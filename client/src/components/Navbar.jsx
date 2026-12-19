import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  function submit(e) {
    e.preventDefault();
    const t = q.trim();
    if (t) navigate(`/search?q=${encodeURIComponent(t)}`);
  }

  return (
    <nav className="bg-white border-b sticky top-0 z-10">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-5">
        <Link to="/" className="font-bold text-lg">SmartStore</Link>
        <form onSubmit={submit} className="flex-1 max-w-md">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder='Try "black trousers under $50"'
            className="w-full border rounded px-3 py-1 text-sm"
          />
        </form>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <Link to="/visual" className="hover:underline">Search by photo</Link>
          {user?.role === "admin" && <Link to="/admin" className="hover:underline">Admin</Link>}
          {user?.role === "admin" && <Link to="/admin/analytics" className="hover:underline">Analytics</Link>}
          {user && <Link to="/orders" className="hover:underline">Orders</Link>}
          <Link to="/cart" className="hover:underline">Cart ({count})</Link>
          {user ? (
            <button onClick={logout} className="text-red-600 hover:underline">Logout ({user.name})</button>
          ) : (
            <>
              <Link to="/login" className="hover:underline">Login</Link>
              <Link to="/register" className="bg-black text-white px-3 py-1 rounded">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
