import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useCurrency } from "../context/CurrencyContext";
import { sessionId } from "../tracking";
import { PLACEHOLDER } from "../placeholder";

const PAYMENT_OPTIONS = [
  { id: "upi", label: "UPI (GPay / PhonePe / Paytm)" },
  { id: "card", label: "Credit / Debit Card" },
  { id: "cod", label: "Cash on Delivery" },
];

export default function Cart() {
  const { items, setQty, remove, clear, total } = useCart();
  const { user, token } = useAuth();
  const { formatPrice } = useCurrency();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [shipping, setShipping] = useState({
    fullName: user?.name || "",
    phone: "",
    address: "",
    city: "",
    postalCode: "",
  });

  const itemCount = items.reduce((s, i) => s + i.qty, 0);
  const setField = (k) => (e) => setShipping((prev) => ({ ...prev, [k]: e.target.value }));

  async function checkout(e) {
    e.preventDefault();
    if (!user) return navigate("/login", { state: { from: "/cart" } });
    if (!shipping.fullName.trim() || !shipping.address.trim() || !shipping.city.trim() || !shipping.postalCode.trim()) {
      return setError("Please fill in your full name, street address, city, and postal code.");
    }
    setBusy(true);
    setError("");
    try {
      await api("/orders", {
        method: "POST",
        token,
        body: {
          items: items.map((i) => ({ productId: i.productId, qty: i.qty, size: i.size })),
          shippingAddress: shipping,
          paymentMethod,
          sessionId: sessionId(),
        },
      });
      clear();
      navigate("/orders");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!items.length) {
    return (
      <div className="max-w-md mx-auto my-12 border border-rule bg-paper p-10 text-center space-y-4">
        <p className="text-xs uppercase tracking-[0.2em] text-accent">Shopping bag</p>
        <h1 className="font-serif text-3xl text-ink">Your bag is empty</h1>
        <p className="text-sm text-muted">Explore the collection to add pieces to your bag.</p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-block bg-ink text-paper text-xs uppercase tracking-[0.14em] px-6 py-3 hover:bg-accent transition-colors"
          >
            Continue shopping
          </Link>
        </div>
      </div>
    );
  }

  const label = "block text-xs uppercase tracking-[0.12em] text-muted mb-1";
  const input = "w-full bg-transparent border-b border-rule py-1.5 text-sm text-ink placeholder:text-muted/60 focus:border-ink outline-none";

  return (
    <div className="py-4 space-y-8">
      <div className="border-b border-rule pb-3 flex items-end justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-1">Checkout</p>
          <h1 className="font-serif text-3xl text-ink">Shopping bag</h1>
        </div>
        <p className="text-xs uppercase tracking-[0.14em] text-muted">
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </p>
      </div>

      <div className="grid lg:grid-cols-[1fr_380px] gap-10 items-start">
        <div className="divide-y divide-rule border-b border-rule">
          {items.map((i) => {
            const lineKey = `${i.productId}-${i.size || ""}`;
            return (
              <div key={lineKey} className="py-5 flex items-start sm:items-center gap-5">
                <Link
                  to={`/product/${i.productId}`}
                  className="block w-20 shrink-0 bg-sand border border-rule/70 overflow-hidden"
                >
                  <img
                    src={i.imageUrl}
                    alt={i.title}
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER; }}
                    className="w-full aspect-[4/5] object-cover"
                  />
                </Link>

                <div className="flex-1 min-w-0 space-y-1">
                  <Link
                    to={`/product/${i.productId}`}
                    className="font-serif text-lg text-ink hover:underline underline-offset-4 block"
                  >
                    {i.title}
                  </Link>
                  <p className="text-sm text-muted">
                    {formatPrice(i.price)}
                    {i.size && <span className="ml-2 text-xs uppercase tracking-[0.12em]">/ Size {i.size}</span>}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label htmlFor={`qty-${lineKey}`} className="text-xs uppercase tracking-[0.12em] text-muted">
                      Qty
                    </label>
                    <input
                      id={`qty-${lineKey}`}
                      type="number"
                      min="1"
                      value={i.qty}
                      onChange={(e) => setQty(i.productId, Number(e.target.value), i.size || "")}
                      className="w-16 bg-transparent border border-rule px-2 py-1 text-sm text-center focus:border-ink outline-none"
                    />
                  </div>
                  <button
                    onClick={() => remove(i.productId, i.size || "")}
                    className="text-xs uppercase tracking-[0.14em] text-muted border-b border-transparent hover:text-red-700 hover:border-red-700 pb-0.5 transition-colors"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form onSubmit={checkout} className="border border-rule bg-paper p-6 space-y-6">
          <h2 className="font-serif text-xl text-ink border-b border-rule pb-3">Order summary</h2>

          {user && (
            <div className="space-y-4">
              <p className="text-xs uppercase tracking-[0.16em] text-accent">Delivery details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ship-name" className={label}>Full name</label>
                  <input id="ship-name" className={input} value={shipping.fullName} onChange={setField("fullName")} placeholder="Recipient name" required />
                </div>
                <div>
                  <label htmlFor="ship-phone" className={label}>Phone</label>
                  <input id="ship-phone" className={input} value={shipping.phone} onChange={setField("phone")} placeholder="Optional" />
                </div>
              </div>
              <div>
                <label htmlFor="ship-addr" className={label}>Street address</label>
                <input id="ship-addr" className={input} value={shipping.address} onChange={setField("address")} placeholder="House / flat, street, locality" required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ship-city" className={label}>City</label>
                  <input id="ship-city" className={input} value={shipping.city} onChange={setField("city")} placeholder="City" required />
                </div>
                <div>
                  <label htmlFor="ship-pin" className={label}>Postal code</label>
                  <input id="ship-pin" className={input} value={shipping.postalCode} onChange={setField("postalCode")} placeholder="PIN / ZIP" required />
                </div>
              </div>

              <div className="pt-2 space-y-2">
                <p className="text-xs uppercase tracking-[0.16em] text-accent">Payment method</p>
                <div className="space-y-1.5">
                  {PAYMENT_OPTIONS.map((opt) => (
                    <label key={opt.id} className="flex items-center gap-2.5 text-sm text-ink cursor-pointer">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={opt.id}
                        checked={paymentMethod === opt.id}
                        onChange={() => setPaymentMethod(opt.id)}
                        className="accent-ink"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="border-t border-rule pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-muted">
              <span>Subtotal</span>
              <span>{formatPrice(total)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>Shipping</span>
              <span>Complimentary</span>
            </div>
          </div>

          <div className="border-t border-rule pt-4 flex justify-between items-baseline">
            <span className="text-xs uppercase tracking-[0.14em] text-muted">Total</span>
            <span className="font-serif text-2xl text-ink">{formatPrice(total)}</span>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-ink text-paper text-xs uppercase tracking-[0.14em] py-3.5 hover:bg-accent transition-colors disabled:opacity-50"
          >
            {busy ? "Placing order..." : user ? "Place order" : "Log in to checkout"}
          </button>
          {error && <p className="text-red-700 text-sm">{error}</p>}
        </form>
      </div>
    </div>
  );
}
