import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCurrency } from "../context/CurrencyContext";

const pct = (x) => (x * 100).toFixed(1) + "%";

function AbTable({ title, data }) {
  return (
    <div className="border border-rule bg-paper p-6 space-y-4 overflow-x-auto">
      <h2 className="font-serif text-xl text-ink">{title}</h2>
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="text-left text-xs uppercase tracking-[0.12em] text-muted border-b border-rule">
            <th className="pb-2.5 pr-4 font-medium">Arm</th>
            <th className="pb-2.5 pr-4 font-medium">Sessions</th>
            <th className="pb-2.5 pr-4 font-medium">With a click</th>
            <th className="pb-2.5 pr-4 font-medium">Session CTR</th>
            <th className="pb-2.5 pr-4 font-medium">Impressions</th>
            <th className="pb-2.5 font-medium">Clicks</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule/60 tabular-nums">
          {["neural", "popular"].map((a) => (
            <tr key={a}>
              <td className="py-3 pr-4 font-medium uppercase text-xs tracking-[0.12em] text-ink">{a}</td>
              <td className="py-3 pr-4 text-ink">{data[a].sessions}</td>
              <td className="py-3 pr-4 text-ink">{data[a].clickedSessions}</td>
              <td className="py-3 pr-4 font-medium text-accent">{pct(data[a].sessionCtr)}</td>
              <td className="py-3 pr-4 text-muted">{data[a].impressions}</td>
              <td className="py-3 text-muted">{data[a].clicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Analytics() {
  const { token } = useAuth();
  const { formatPrice } = useCurrency();
  const [tab, setTab] = useState("demand");
  const [mode, setMode] = useState("real");
  const [ab, setAb] = useState(null);
  const [demand, setDemand] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setError("");
    api("/events/demand", { token })
      .then(setDemand)
      .catch((e) => setError(e.message));
  }, [token]);

  useEffect(() => {
    setAb(null);
    api(`/events/ab?mode=${mode}`, { token })
      .then(setAb)
      .catch((e) => setError(e.message));
  }, [mode, token]);

  const c = ab?.comparison;
  const minSessions = ab ? Math.min(ab.warm.neural.sessions, ab.warm.popular.sessions) : 0;
  let verdict = "Not enough data yet.";
  if (c && minSessions >= 30) {
    verdict = c.p < 0.05
      ? `Statistically significant difference (p = ${c.p.toFixed(3)}).`
      : `No significant difference (p = ${c.p.toFixed(3)}). Either there is no effect or the sample is too small to see it.`;
  }

  const tabBtn = (active) =>
    "text-xs uppercase tracking-[0.14em] pb-2.5 border-b-2 transition-colors " +
    (active ? "border-ink text-ink font-medium" : "border-transparent text-muted hover:text-ink");

  return (
    <div className="py-4 space-y-8">
      <div className="border-b border-rule pb-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-1">Insights &amp; experiments</p>
          <h1 className="font-serif text-3xl text-ink">Store analytics</h1>
        </div>

        <div className="flex items-center gap-6">
          <button type="button" onClick={() => setTab("demand")} className={tabBtn(tab === "demand")}>
            Product demand
          </button>
          <button type="button" onClick={() => setTab("ab")} className={tabBtn(tab === "ab")}>
            A/B test
          </button>
        </div>
      </div>

      {error && <p className="text-red-700 text-sm">{error}</p>}

      {tab === "demand" ? (
        !demand ? (
          <p className="text-muted text-sm">Loading demand data...</p>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="border border-rule bg-paper p-5">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Total product views</p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">{demand.summary.totalViews}</p>
              </div>
              <div className="border border-rule bg-paper p-5">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Active orders</p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">{demand.summary.totalOrders}</p>
              </div>
              <div className="border border-rule bg-paper p-5">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Gross revenue</p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">{formatPrice(demand.summary.totalRevenue)}</p>
              </div>
            </div>

            <div className="border border-rule bg-paper p-6 space-y-4 overflow-x-auto">
              <h2 className="font-serif text-xl text-ink">Most ordered products</h2>
              {demand.topOrdered.length === 0 ? (
                <p className="text-sm text-muted">No completed orders yet.</p>
              ) : (
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-[0.12em] text-muted border-b border-rule">
                      <th className="pb-2.5 pr-4 font-medium">Product</th>
                      <th className="pb-2.5 pr-4 font-medium">Category</th>
                      <th className="pb-2.5 pr-4 font-medium">Units sold</th>
                      <th className="pb-2.5 pr-4 font-medium">Orders</th>
                      <th className="pb-2.5 pr-4 font-medium">Rating</th>
                      <th className="pb-2.5 font-medium">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule/60 tabular-nums">
                    {demand.topOrdered.map((r) => (
                      <tr key={r._id}>
                        <td className="py-3 pr-4">
                          <Link to={`/product/${r._id}`} className="text-ink font-medium hover:underline underline-offset-4">
                            {r.title}
                          </Link>
                        </td>
                        <td className="py-3 pr-4 text-muted">{r.category}</td>
                        <td className="py-3 pr-4 text-ink font-medium">{r.unitsSold}</td>
                        <td className="py-3 pr-4 text-muted">{r.orders}</td>
                        <td className="py-3 pr-4 text-muted">
                          {r.reviewCount > 0 ? `${Number(r.avgRating).toFixed(1)} (${r.reviewCount})` : "-"}
                        </td>
                        <td className="py-3 text-accent font-medium">{formatPrice(r.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="border border-rule bg-paper p-6 space-y-4 overflow-x-auto">
              <h2 className="font-serif text-xl text-ink">Most viewed products (highest browsing interest)</h2>
              {demand.topViewed.length === 0 ? (
                <p className="text-sm text-muted">No product views recorded yet.</p>
              ) : (
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-[0.12em] text-muted border-b border-rule">
                      <th className="pb-2.5 pr-4 font-medium">Product</th>
                      <th className="pb-2.5 pr-4 font-medium">Category</th>
                      <th className="pb-2.5 pr-4 font-medium">Views</th>
                      <th className="pb-2.5 pr-4 font-medium">Unique sessions</th>
                      <th className="pb-2.5 pr-4 font-medium">Rating</th>
                      <th className="pb-2.5 font-medium">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule/60 tabular-nums">
                    {demand.topViewed.map((r) => (
                      <tr key={r._id}>
                        <td className="py-3 pr-4">
                          <Link to={`/product/${r._id}`} className="text-ink font-medium hover:underline underline-offset-4">
                            {r.title}
                          </Link>
                        </td>
                        <td className="py-3 pr-4 text-muted">{r.category}</td>
                        <td className="py-3 pr-4 text-ink font-medium">{r.views}</td>
                        <td className="py-3 pr-4 text-muted">{r.uniqueSessions}</td>
                        <td className="py-3 pr-4 text-muted">
                          {r.reviewCount > 0 ? `${Number(r.avgRating).toFixed(1)} (${r.reviewCount})` : "-"}
                        </td>
                        <td className="py-3 text-muted">{formatPrice(r.price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif text-xl text-ink">Neural vs popularity recommender</h2>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              aria-label="Traffic mode"
              className="bg-transparent border border-rule px-3 py-2 text-xs uppercase tracking-[0.14em] text-ink focus:border-ink outline-none"
            >
              <option value="real">Real traffic</option>
              <option value="sim">Simulated traffic</option>
            </select>
          </div>

          {mode === "sim" && (
            <p className="bg-amber-50/70 border border-amber-700/30 text-amber-900 text-sm p-4 leading-relaxed">
              SIMULATED: recommendations come from the real model, but clicks are generated from an assumed user model.
              This demonstrates the pipeline and is not evidence that the model works.
            </p>
          )}

          {!ab ? (
            <p className="text-muted text-sm">Loading A/B metrics...</p>
          ) : (
            <>
              <AbTable title="Warm sessions (had history, the comparison that matters)" data={ab.warm} />
              {c && (
                <div className="border border-rule bg-sand/50 p-6 text-sm space-y-2">
                  <p className="text-xs uppercase tracking-[0.14em] text-accent">Statistical comparison</p>
                  <p className="text-ink">
                    Difference in session CTR (neural - popular):{" "}
                    <strong className="font-semibold">{(c.diff * 100).toFixed(2)} pts</strong>{" "}
                    <span className="text-muted">
                      (95% CI {(c.lo * 100).toFixed(2)} to {(c.hi * 100).toFixed(2)})
                    </span>
                  </p>
                  <p className="text-ink">{verdict}</p>
                  <p className="text-xs text-muted pt-1">
                    Unit of analysis is the session, because impressions within a session are not independent.
                  </p>
                </div>
              )}
              <AbTable title="Cold sessions (no history: both arms show popular items, so they cannot differ)" data={ab.cold} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
