import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";

export default function Orders() {
  const { token } = useAuth();
  const [orders, setOrders] = useState(null);

  useEffect(() => {
    api("/orders/mine", { token }).then(setOrders).catch(() => setOrders([]));
  }, [token]);

  if (!orders) return <p>Loading…</p>;
  if (!orders.length) return <p>No orders yet.</p>;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Your orders</h1>
      {orders.map((o) => (
        <div key={o._id} className="bg-white border rounded-lg p-4">
          <div className="flex justify-between text-sm text-gray-600">
            <span>{new Date(o.createdAt).toLocaleString()}</span>
            <span className="uppercase">{o.status}</span>
          </div>
          <ul className="my-2 text-sm">
            {o.items.map((i, idx) => (
              <li key={idx}>{i.qty} × {i.title} (${i.price.toFixed(2)})</li>
            ))}
          </ul>
          <p className="font-semibold">Total: ${o.total.toFixed(2)}</p>
        </div>
      ))}
    </div>
  );
}