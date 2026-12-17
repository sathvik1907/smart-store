import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";

const pct = (x) => (x * 100).toFixed(1) + "%";

function Table({ title, data }) {
  return (
    <div className="bg-white border rounded-lg p-4">
      <h2 className="font-semibold mb-2">{title}</h2>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-gray-500">
          <th>Arm</th><th>Sessions</th><th>With a click</th><th>Session CTR</th><th>Impressions</th><th>Clicks</th>
        </tr></thead>
        <tbody>
          {["neural", "popular"].map((a) => (
            <tr key={a} className="border-t">
              <td className="py-1 font-medium">{a}</td>
              <td>{data[a].sessions}</td>
              <td>{data[a].clickedSessions}</td>
              <td>{pct(data[a].sessionCtr)}</td>
              <td>{data[a].impressions}</td>
              <td>{data[a].clicks}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Analytics() {
  const { token } = useAuth();
  const [mode, setMode] = useState("real");
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setD(null);
    api(`/events/ab?mode=${mode}`, { token }).then(setD).catch((e) => setError(e.message));
  }, [mode, token]);

  const c = d?.comparison;
  const minSessions = d ? Math.min(d.warm.neural.sessions, d.warm.popular.sessions) : 0;
  let verdict = "Not enough data yet.";
  if (c && minSessions >= 30) {
    verdict = c.p < 0.05
      ? `Statistically significant difference (p = ${c.p.toFixed(3)}).`
      : `No significant difference (p = ${c.p.toFixed(3)}). Either there is no effect or the sample is too small to see it.`;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">A/B test: neural vs popularity</h1>
        <select value={mode} onChange={(e) => setMode(e.target.value)} className="border rounded px-2 py-1 text-sm">
          <option value="real">Real traffic</option>
          <option value="sim">Simulated traffic</option>
        </select>
      </div>
      {mode === "sim" && (
        <p className="bg-amber-50 border border-amber-300 text-amber-900 text-sm rounded p-3">
          SIMULATED: recommendations come from the real model, but clicks are generated from an assumed user model.
          This demonstrates the pipeline and is not evidence that the model works.
        </p>
      )}
      {error && <p className="text-red-600">{error}</p>}
      {!d ? <p>Loading...</p> : (
        <>
          <Table title="Warm sessions (had history, the comparison that matters)" data={d.warm} />
          {c && (
            <div className="bg-white border rounded-lg p-4 text-sm space-y-1">
              <p>Difference in session CTR (neural - popular): <b>{(c.diff * 100).toFixed(2)} pts</b>{" "}
                (95% CI {(c.lo * 100).toFixed(2)} to {(c.hi * 100).toFixed(2)})</p>
              <p>{verdict}</p>
              <p className="text-gray-500">Unit of analysis is the session, because impressions within a session are not independent.</p>
            </div>
          )}
          <Table title="Cold sessions (no history: both arms show popular items, so they cannot differ)" data={d.cold} />
        </>
      )}
    </div>
  );
}
