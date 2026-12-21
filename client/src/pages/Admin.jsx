import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCurrency } from "../context/CurrencyContext";

const empty = { title: "", category: "", price: "", imageUrl: "", description: "" };
const STATUSES = ["placed", "paid", "shipped", "delivered", "cancelled"];
const PAY_LABEL = { upi: "UPI", card: "Card", cod: "Cash on Delivery" };

export default function Admin() {
  const { token } = useAuth();
  const { formatPrice } = useCurrency();
  const [tab, setTab] = useState("orders");
  const [items, setItems] = useState([]);
  const [searchQ, setSearchQ] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [orders, setOrders] = useState(null);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");
  const [orderError, setOrderError] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  const loadProducts = (q = searchQ) => {
    const params = new URLSearchParams({ limit: 20 });
    if (q.trim()) params.set("q", q.trim());
    return api(`/products?${params}`).then((d) => setItems(d.items));
  };

  const loadOrders = () =>
    api("/orders", { token })
      .then((d) => { setOrders(d); setOrderError(""); })
      .catch((e) => { setOrders([]); setOrderError(e.message); });

  useEffect(() => {
    loadProducts("");
    loadOrders();
  }, [token]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function saveProduct(e) {
    e.preventDefault();
    setError("");
    const body = { ...form, price: Number(form.price) };
    try {
      if (editingId) {
        await api(`/products/${editingId}`, { method: "PUT", token, body });
      } else {
        await api("/products", { method: "POST", token, body });
      }
      setForm(empty);
      setEditingId(null);
      loadProducts();
    } catch (err) {
      setError(err.message);
    }
  }

  function startEdit(p) {
    setEditingId(p._id);
    setForm({
      title: p.title || "",
      category: p.category || "",
      price: String(p.price ?? ""),
      imageUrl: p.imageUrl || "",
      description: p.description || "",
    });
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(empty);
    setError("");
  }

  async function remove(id) {
    if (!window.confirm("Delete this product?")) return;
    await api(`/products/${id}`, { method: "DELETE", token });
    if (editingId === id) cancelEdit();
    loadProducts();
  }

  async function updateStatus(orderId, status) {
    setUpdatingId(orderId);
    setOrderError("");
    try {
      const updated = await api(`/orders/${orderId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      setOrders((prev) => prev.map((o) => (o._id === orderId ? updated : o)));
    } catch (err) {
      setOrderError(err.message);
    } finally {
      setUpdatingId("");
    }
  }

  const totalRevenue = (orders || [])
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.total || 0), 0);

  const label = "block text-xs uppercase tracking-[0.14em] text-muted mb-1";
  const input = "w-full bg-transparent border-b border-rule py-1.5 text-sm text-ink placeholder:text-muted/60 focus:border-ink outline-none";
  const tabBtn = (active) =>
    "text-xs uppercase tracking-[0.14em] pb-2.5 border-b-2 transition-colors " +
    (active ? "border-ink text-ink font-medium" : "border-transparent text-muted hover:text-ink");

  return (
    <div className="py-4 space-y-8">
      <div className="border-b border-rule pb-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-1">Store management</p>
          <h1 className="font-serif text-3xl text-ink">Admin dashboard</h1>
        </div>

        <div className="flex items-center gap-6">
          <button type="button" onClick={() => setTab("orders")} className={tabBtn(tab === "orders")}>
            Customer orders{orders ? ` (${orders.length})` : ""}
          </button>
          <button type="button" onClick={() => setTab("products")} className={tabBtn(tab === "products")}>
            Products
          </button>
        </div>
      </div>

      {tab === "orders" ? (
        <div className="space-y-6">
          {orderError && <p className="text-red-700 text-sm">{orderError}</p>}

          {!orders ? (
            <p className="text-muted text-sm">Loading orders...</p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div className="border border-rule bg-paper p-5">
                  <p className="text-xs uppercase tracking-[0.14em] text-muted">Total orders</p>
                  <p className="font-serif text-2xl text-ink mt-1">{orders.length}</p>
                </div>
                <div className="border border-rule bg-paper p-5">
                  <p className="text-xs uppercase tracking-[0.14em] text-muted">Pending fulfillment</p>
                  <p className="font-serif text-2xl text-ink mt-1">
                    {orders.filter((o) => o.status === "placed" || o.status === "paid").length}
                  </p>
                </div>
                <div className="border border-rule bg-paper p-5 col-span-2 sm:col-span-1">
                  <p className="text-xs uppercase tracking-[0.14em] text-muted">Revenue (excl. cancelled)</p>
                  <p className="font-serif text-2xl text-ink mt-1">{formatPrice(totalRevenue)}</p>
                </div>
              </div>

              {orders.length === 0 ? (
                <p className="text-muted text-sm py-6">No customer orders have been placed yet.</p>
              ) : (
                <div className="space-y-5">
                  {orders.map((o) => (
                    <div key={o._id} className="border border-rule bg-paper p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3">
                        <div className="space-y-0.5">
                          <p className="text-sm font-medium text-ink">
                            {o.user?.name || "Unknown customer"}
                            {o.user?.email && <span className="text-muted font-normal"> ({o.user.email})</span>}
                          </p>
                          <p className="text-xs uppercase tracking-[0.12em] text-muted">
                            {new Date(o.createdAt).toLocaleString()} / #{String(o._id).slice(-6).toUpperCase()}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <label htmlFor={`st-${o._id}`} className="text-xs uppercase tracking-[0.12em] text-muted">
                            Status
                          </label>
                          <select
                            id={`st-${o._id}`}
                            value={o.status}
                            disabled={updatingId === o._id}
                            onChange={(e) => updateStatus(o._id, e.target.value)}
                            className="bg-sand border border-rule px-2.5 py-1 text-xs uppercase tracking-[0.12em] text-ink focus:border-ink outline-none disabled:opacity-50"
                          >
                            {STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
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
                            Ship to: <span className="text-ink">{o.shippingAddress.fullName}</span>,{" "}
                            {o.shippingAddress.address}, {o.shippingAddress.city} - {o.shippingAddress.postalCode}
                            {o.shippingAddress.phone ? ` (${o.shippingAddress.phone})` : ""}
                          </span>
                          {o.paymentMethod && (
                            <span>Payment: <span className="text-ink">{PAY_LABEL[o.paymentMethod] || o.paymentMethod}</span></span>
                          )}
                        </div>
                      )}

                      <div className="border-t border-rule pt-3 flex items-baseline justify-between">
                        <span className="text-xs uppercase tracking-[0.14em] text-muted">Order total</span>
                        <span className="font-serif text-xl text-ink">{formatPrice(o.total)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-10">
          <form onSubmit={saveProduct} className="border border-rule bg-paper p-6 grid sm:grid-cols-2 gap-6">
            <div className="sm:col-span-2 flex items-center justify-between border-b border-rule pb-2">
              <p className="text-xs uppercase tracking-[0.16em] text-accent">
                {editingId ? "Edit product" : "Add new product"}
              </p>
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="text-xs uppercase tracking-[0.14em] text-muted hover:text-ink border-b border-muted"
                >
                  Cancel edit
                </button>
              )}
            </div>
            <div>
              <label htmlFor="adm-title" className={label}>Title</label>
              <input id="adm-title" className={input} placeholder="Product title" value={form.title} onChange={set("title")} required />
            </div>
            <div>
              <label htmlFor="adm-cat" className={label}>Category</label>
              <input id="adm-cat" className={input} placeholder="e.g. Garment Upper body" value={form.category} onChange={set("category")} />
            </div>
            <div>
              <label htmlFor="adm-price" className={label}>Price (USD base)</label>
              <input id="adm-price" className={input} type="number" step="0.01" placeholder="0.00" value={form.price} onChange={set("price")} required />
            </div>
            <div>
              <label htmlFor="adm-img" className={label}>Image URL</label>
              <input id="adm-img" className={input} placeholder="https://..." value={form.imageUrl} onChange={set("imageUrl")} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="adm-desc" className={label}>Description</label>
              <textarea id="adm-desc" rows="3" className={`${input} resize-y`} placeholder="Short description" value={form.description} onChange={set("description")} />
            </div>
            <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-2">
              <button className="bg-ink text-paper text-xs uppercase tracking-[0.14em] px-6 py-3 hover:bg-accent transition-colors">
                {editingId ? "Save changes" : "Add product"}
              </button>
              {error && <p className="text-red-700 text-sm">{error}</p>}
            </div>
          </form>

          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-serif text-xl text-ink">Catalog entries</h2>
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Showing up to 20 matching items</p>
              </div>
              <form
                onSubmit={(e) => { e.preventDefault(); loadProducts(searchQ); }}
                className="flex items-center gap-2"
              >
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search catalog..."
                  className="bg-transparent border-b border-rule py-1 text-sm text-ink placeholder:text-muted focus:border-ink outline-none w-48"
                />
                <button className="border border-ink px-3 py-1 text-xs uppercase tracking-[0.14em] hover:bg-ink hover:text-paper transition-colors">
                  Find
                </button>
                {searchQ && (
                  <button
                    type="button"
                    onClick={() => { setSearchQ(""); loadProducts(""); }}
                    className="text-xs uppercase tracking-[0.14em] text-muted hover:text-ink"
                  >
                    Reset
                  </button>
                )}
              </form>
            </div>

            <div className="border border-rule bg-paper divide-y divide-rule">
              {items.length === 0 ? (
                <p className="p-5 text-sm text-muted">No products found.</p>
              ) : (
                items.map((p) => (
                  <div key={p._id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
                    <div className="min-w-0">
                      <span className="font-medium text-ink">{p.title}</span>
                      <span className="text-muted"> / {p.category} / {formatPrice(p.price)}</span>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <button
                        onClick={() => startEdit(p)}
                        className="text-xs uppercase tracking-[0.14em] text-muted border-b border-transparent hover:text-ink hover:border-ink pb-0.5 transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => remove(p._id)}
                        className="text-xs uppercase tracking-[0.14em] text-muted border-b border-transparent hover:text-red-700 hover:border-red-700 pb-0.5 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
