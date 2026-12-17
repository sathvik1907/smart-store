import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { sessionId, track } from "../tracking";
import { useAuth } from "../context/AuthContext";
import ProductCard from "./ProductCard";

// experiment=true: log impressions/clicks tagged with the A/B arm
export default function RecRow({ title, path, experiment = false }) {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const logged = useRef(null);

  useEffect(() => {
    setData(null);
    const sep = path.includes("?") ? "&" : "?";
    api(`${path}${sep}sessionId=${sessionId()}`, { token })
      .then(setData)
      .catch(() => setData({ items: [] }));
  }, [path, token]);

  const ctx =
    experiment && data?.arm && data.arm !== "fallback"
      ? { variant: data.arm, source: data.warm ? "home-warm" : "home-cold" }
      : undefined;

  useEffect(() => {
    if (!ctx || !data.items.length) return;
    const key = data.arm + ":" + data.items.map((p) => p._id).join(",");
    if (logged.current === key) return; // StrictMode runs effects twice in dev
    logged.current = key;
    track("impression", null, { productIds: data.items.slice(0, 8).map((p) => p._id), ...ctx });
  }, [data]); // eslint-disable-line

  if (!data || !data.items.length) return null;
  return (
    <section className="mb-8">
      <h2 className="text-lg font-bold mb-3">{title}</h2>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {data.items.slice(0, 8).map((p) => <div key={p._id} className="w-44 shrink-0"><ProductCard product={p} trackCtx={ctx} /></div>)}
      </div>
    </section>
  );
}

