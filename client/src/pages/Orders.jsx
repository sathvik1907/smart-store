import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCurrency } from "../context/CurrencyContext";

const PAY_LABEL = { upi: "UPI", card: "Card", cod: "Cash on Delivery" };

export default function Orders() {
  const { token } = useAuth();
  const { formatPrice } = useCurrency();
  const [orders, setOrders] = useState(null);

  useEffect(() => {
    api("/orders/mine", { token }).then(setOrders).catch(() => setOrders([]));
  }, [token]);

  if (!orders) return <p className="text-muted text-sm py-8">Loading...</p>;

  if (!orders.length) {
    return (
      <div className="max-w-md mx-auto my-12 border border-rule bg-paper p-10 text-center space-y-4">
        <p className="text-xs uppercase tracking-[0.2em] text-accent">Account</p>
        <h1 className="font-serif text-3xl text-ink">No orders yet</h1>
        <p className="text-sm text-muted">When you place an order, it will appear here.</p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-block bg-ink text-paper text-xs uppercase tracking-[0.14em] px-6 py-3 hover:bg-accent transition-colors"
          >
            Browse collection
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="py-4 space-y-8">
      <div className="border-b border-rule pb-3 flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-1">Account</p>
          <h1 className="font-serif text-3xl text-ink">Your orders</h1>
        </div>
        <p className="text-xs uppercase tracking-[0.14em] text-muted">
          {orders.length} {orders.length === 1 ? "order" : "orders"}
        </p>
      </div>

      <div className="space-y-6">
        {orders.map((o) => (
          <div key={o._id} className="border border-rule bg-paper p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
              <span className="text-xs uppercase tracking-[0.14em] text-muted">
                {new Date(o.createdAt).toLocaleString()} / #{String(o._id).slice(-6).toUpperCase()}
              </span>
              <span className="text-xs uppercase tracking-[0.14em] bg-sand border border-rule px-2.5 py-1 text-ink">
                {o.status}
              </span>
            </div>

            <ul className="divide-y divide-rule/60 text-sm">
              {o.items.map((i, idx) => (
                <li key={idx} className="py-2 flex items-baseline justify-between gap-4">
                  <span className="text-ink">
                    <span className="text-muted mr-2">{i.qty} x</span>
                    {i.title}{i.size ? ` (Size ${i.size})` : ""}
                  </span>
                  <span className="text-muted shrink-0">{formatPrice(i.price)}</span>
                </li>
              ))}
            </ul>

            {o.shippingAddress?.address && (
              <div className="border-t border-rule/60 pt-3 flex flex-wrap justify-between gap-2 text-xs text-muted">
                <span>
                  Deliver to: <span className="text-ink">{o.shippingAddress.fullName}</span>,{" "}
                  {o.shippingAddress.address}, {o.shippingAddress.city} - {o.shippingAddress.postalCode}
                  {o.shippingAddress.phone ? ` (${o.shippingAddress.phone})` : ""}
                </span>
                {o.paymentMethod && (
                  <span>Payment: <span className="text-ink">{PAY_LABEL[o.paymentMethod] || o.paymentMethod}</span></span>
                )}
              </div>
            )}

            <div className="border-t border-rule pt-3 flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-[0.14em] text-muted">Total</span>
              <span className="font-serif text-xl text-ink">{formatPrice(o.total)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
