import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  return (
    <nav className="bg-white border-b sticky top-0 z-10">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-5">
        <Link to="/" className="font-bold text-lg">SmartStore</Link>
        <div className="ml-auto flex items-center gap-4 text-sm">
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