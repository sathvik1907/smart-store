import { createContext, useContext, useEffect, useState } from "react";
import { api } from "../api";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem("token"));

  function logout() {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
  }

  // restore the session on page refresh
  useEffect(() => {
    if (!token) { setUser(null); setLoading(false); return; }
    api("/auth/me", { token })
      .then((d) => setUser(d.user))
      .catch(logout)
      .finally(() => setLoading(false));
  }, [token]);

  async function authenticate(path, body) {
    const d = await api(path, { method: "POST", body });
    localStorage.setItem("token", d.token);
    setToken(d.token);
    setUser(d.user);
    return d.user;
  }

  const login = (email, password) => authenticate("/auth/login", { email, password });
  const register = (name, email, password) => authenticate("/auth/register", { name, email, password });

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}