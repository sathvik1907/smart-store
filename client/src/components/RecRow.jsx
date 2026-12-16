import { useEffect, useState } from "react";
import { api } from "../api";
import { sessionId } from "../tracking";
import { useAuth } from "../context/AuthContext";
import ProductCard from "./ProductCard";

export default function RecRow({ title, path }) {
  const { token } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    setData(null);
    const sep = path.includes("?") ? "&" : "?";
    api(`${path}${sep}sessionId=${sessionId()}`, { token })
      .then(setData)
      .catch(() => setData({ items: [] }));
  }, [path, token]);

  if (!data || !data.items.length) return null;
  return (
    <section className="mb-8">
      <h2 className="text-lg font-bold mb-3">{title}</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {data.items.slice(0, 8).map((p) => <ProductCard key={p._id} product={p} />)}
      </div>
    </section>
  );
}
