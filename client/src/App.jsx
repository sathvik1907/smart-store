import { useEffect } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import { CurrencyProvider } from "./context/CurrencyContext";
import { useAuth } from "./context/AuthContext";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import ProductDetail from "./pages/ProductDetail";
import Cart from "./pages/Cart";
import SearchPage from "./pages/SearchPage";
import VisualSearch from "./pages/VisualSearch";
import AuthPage from "./pages/AuthPage";
import Orders from "./pages/Orders";
import Admin from "./pages/Admin";
import Analytics from "./pages/Analytics";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="max-w-md mx-auto my-14 border border-rule bg-paper p-10 text-center space-y-4">
      <p className="text-xs uppercase tracking-[0.2em] text-accent">404</p>
      <h1 className="font-serif text-3xl text-ink">Page not found</h1>
      <p className="text-sm text-muted">The page you are looking for does not exist or has been moved.</p>
      <div className="pt-2">
        <Link
          to="/"
          className="inline-block bg-ink text-paper text-xs uppercase tracking-[0.14em] px-6 py-3 hover:bg-accent transition-colors"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  const { user } = useAuth();

  return (
    <CurrencyProvider>
      <ScrollToTop />
      <div className="min-h-screen flex flex-col bg-paper text-ink">
        <Navbar />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/visual" element={<VisualSearch />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/orders" element={<ProtectedRoute><Orders /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute admin><Admin /></ProtectedRoute>} />
            <Route path="/admin/analytics" element={<ProtectedRoute admin><Analytics /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <footer className="mt-20 border-t border-rule bg-paper text-ink">
          <div className="max-w-6xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-4 gap-10">
            <div className="md:col-span-2 space-y-3">
              <Link to="/" className="font-serif text-xl tracking-[0.2em] uppercase text-ink">
                SmartStore
              </Link>
              <p className="text-sm text-muted max-w-sm leading-relaxed">
                Curated everyday wardrobe essentials with personalized discovery and visual search.
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.14em] text-ink font-medium">Shop</p>
              <ul className="space-y-2 text-sm text-muted">
                <li><a href="/#shop" className="hover:text-ink transition-colors">All products</a></li>
                <li><Link to="/visual" className="hover:text-ink transition-colors">Search by photo</Link></li>
                <li><Link to="/cart" className="hover:text-ink transition-colors">Shopping bag</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <p className="text-xs uppercase tracking-[0.14em] text-ink font-medium">Account</p>
              <ul className="space-y-2 text-sm text-muted">
                <li><Link to="/orders" className="hover:text-ink transition-colors">Orders</Link></li>
                {user?.role === "admin" && (
                  <>
                    <li><Link to="/admin" className="hover:text-ink transition-colors">Admin dashboard</Link></li>
                    <li><Link to="/admin/analytics" className="hover:text-ink transition-colors">Analytics</Link></li>
                  </>
                )}
                {!user && (
                  <>
                    <li><Link to="/login" className="hover:text-ink transition-colors">Log in</Link></li>
                    <li><Link to="/register" className="hover:text-ink transition-colors">Create account</Link></li>
                  </>
                )}
              </ul>
            </div>
          </div>

          <div className="border-t border-rule">
            <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-muted">
              <p>&copy; {new Date().getFullYear()} SmartStore</p>
              <p>
                Demo catalog sourced from the H&amp;M Personalized Fashion Recommendations dataset (Kaggle). Not affiliated with H&amp;M.
              </p>
            </div>
          </div>
        </footer>
      </div>
    </CurrencyProvider>
  );
}
