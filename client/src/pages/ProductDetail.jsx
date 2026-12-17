import RecRow from "../components/RecRow";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useCart } from "../context/CartContext";
import { track } from "../tracking";
import { PLACEHOLDER } from "../placeholder";

export default function ProductDetail() {
  const { id } = useParams();
  const { add } = useCart();
  const [p, setP] = useState(null);
  const [error, setError] = useState("");

  // existing effect: load the product
  useEffect(() => {
    api(`/products/${id}`).then(setP).catch((e) => setError(e.message));
  }, [id]);

  // NEW: log one view per product visit (the ref stops React StrictMode from double-counting in dev)
  const lastTracked = useRef(null);
  useEffect(() => {
    if (lastTracked.current === id) return;
    lastTracked.current = id;
    track("view", id, { source: "detail" });
  }, [id]);

  // early returns come AFTER all hooks
  if (error) return <p className="text-red-600">{error}</p>;
  if (!p) return <p>Loading…</p>;

  return (
    <>
    <div className="grid md:grid-cols-2 gap-8 bg-white border rounded-lg p-6">
      <img src={p.imageUrl} alt={p.title} onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER; }} className="w-full rounded bg-gray-100" />
      <div className="space-y-3">
        <p className="text-sm text-gray-500">{p.category}</p>
        <h1 className="text-2xl font-bold">{p.title}</h1>
        <p className="text-xl font-semibold">${p.price.toFixed(2)}</p>
        <p className="text-gray-700">{p.description}</p>
        <button onClick={() => add(p)} className="bg-black text-white px-5 py-2 rounded">Add to cart</button>
      </div>
    </div>
    <div className="mt-8"><RecRow title="More like this" path={`/products/${id}/similar`} /></div>
    <div className="mt-8"><RecRow title="Complete the look" path={`/products/${id}/look`} /></div>
    </>
  );
}