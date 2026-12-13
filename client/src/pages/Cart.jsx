import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { sessionId } from "../tracking";

export default function Cart() {
  const { items, setQty, remove, clear, total } = useCart();
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function checkout() {
    if (!user) return navigate("/login", { state: { from: "/cart" } });
    setBusy(true);
    setError("");
    try {
      await api("/orders", {
        method: "POST",
        token,
        body: {
          items: items.map((i) => ({ productId: i.productId, qty: i.qty })),
          sessionId: sessionId(),
        },
      });
      clear();
      navigate("/orders");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!items.length)
    return (
      <p>
        Your cart is empty.{" "}
        <Link to="/" className="underline">
          Keep shopping
        </Link>
      </p>
    );

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Your cart</h1>
      {items.map((i) => (
        <div
          key={i.productId}
          className="bg-white border rounded-lg p-3 flex items-center gap-4"
        >
          <img
            src={i.imageUrl}
            alt=""
            className="w-16 h-20 object-cover rounded bg-gray-100"
          />
          <div className="flex-1">
            <p className="font-medium">{i.title}</p>
            <p className="text-sm text-gray-500">${i.price.toFixed(2)}</p>
          </div>
          <input
            type="number"
            min="1"
            value={i.qty}
            onChange={(e) => setQty(i.productId, Number(e.target.value))}
            className="w-16 border rounded px-2 py-1"
          />
          <button
            onClick={() => remove(i.productId)}
            className="text-red-600 text-sm"
          >
            Remove
          </button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <p className="text-lg font-semibold">Total: ${total.toFixed(2)}</p>
        <button
          onClick={checkout}
          disabled={busy}
          className="bg-black text-white px-5 py-2 rounded disabled:opacity-50"
        >
          {busy ? "Placing order…" : "Place order"}
        </button>
      </div>
      {error && <p className="text-red-600">{error}</p>}
    </div>
  );
}
