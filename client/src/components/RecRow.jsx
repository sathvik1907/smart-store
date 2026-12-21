import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { sessionId, track } from "../tracking";
import { useAuth } from "../context/AuthContext";
import ProductCard from "./ProductCard";

function Skeleton() {
  return (
    <div className="flex gap-5 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="w-48 shrink-0 animate-pulse">
          <div className="aspect-[4/5] bg-sand" />
          <div className="h-3 bg-sand mt-3 w-3/4" />
          <div className="h-3 bg-sand mt-2 w-1/2" />
        </div>
      ))}
    </div>
  );
}

// experiment=true: log impressions/clicks tagged with the A/B arm
export default function RecRow({ title, path, experiment = false }) {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const logged = useRef(null);
  const scroller = useRef(null);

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

  const nudge = (dir) => scroller.current?.scrollBy({ left: dir * 420, behavior: "smooth" });

  if (data && !data.items.length) return null;
  return (
    <section className="mb-14">
      <div className="border-b border-rule pb-2 mb-5 flex items-end justify-between gap-4">
        <h2 className="font-serif text-2xl">{title}</h2>
        {data && data.items.length > 4 && (
          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => nudge(-1)}
              aria-label={`Scroll ${title} left`}
              className="w-8 h-8 border border-rule text-ink hover:border-ink hover:bg-sand transition-colors text-xs"
            >
              &larr;
            </button>
            <button
              type="button"
              onClick={() => nudge(1)}
              aria-label={`Scroll ${title} right`}
              className="w-8 h-8 border border-rule text-ink hover:border-ink hover:bg-sand transition-colors text-xs"
            >
              &rarr;
            </button>
          </div>
        )}
      </div>
      {!data ? (
        <Skeleton />
      ) : (
        <div ref={scroller} className="flex gap-5 overflow-x-auto pb-3 scroll-smooth">
          {data.items.slice(0, 8).map((p) => (
            <div key={p._id} className="w-48 shrink-0">
              <ProductCard product={p} trackCtx={ctx} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
