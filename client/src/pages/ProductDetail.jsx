import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";
import { useCart } from "../context/CartContext";

export default function ProductDetail() {
  const { id } = useParams();
  const { add } = useCart();
  const [p, setP] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/products/${id}`).then(setP).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!p) return <p>Loading…</p>;

  return (
    <div className="grid md:grid-cols-2 gap-8 bg-white border rounded-lg p-6">
      <img src={p.imageUrl} alt={p.title} className="w-full rounded bg-gray-100" />
      <div className="space-y-3">
        <p className="text-sm text-gray-500">{p.category}</p>
        <h1 className="text-2xl font-bold">{p.title}</h1>
        <p className="text-xl font-semibold">${p.price.toFixed(2)}</p>
        <p className="text-gray-700">{p.description}</p>
        <button onClick={() => add(p)} className="bg-black text-white px-5 py-2 rounded">Add to cart</button>
      </div>
    </div>
  );
}