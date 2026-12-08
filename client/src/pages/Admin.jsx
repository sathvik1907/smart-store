import { useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";

const empty = { title: "", category: "", price: "", imageUrl: "", description: "" };

export default function Admin() {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState("");

  const load = () => api("/products?limit=20").then((d) => setItems(d.items));
  useEffect(() => { load(); }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function create(e) {
    e.preventDefault();
    setError("");
    try {
      await api("/products", { method: "POST", token, body: { ...form, price: Number(form.price) } });
      setForm(empty);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(id) {
    if (!window.confirm("Delete this product?")) return;
    await api(`/products/${id}`, { method: "DELETE", token });
    load();
  }

  const input = "border rounded px-2 py-1 w-full text-sm";
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Admin: products</h1>
      <form onSubmit={create} className="bg-white border rounded-lg p-4 grid sm:grid-cols-2 gap-3">
        <input className={input} placeholder="Title" value={form.title} onChange={set("title")} required />
        <input className={input} placeholder="Category" value={form.category} onChange={set("category")} />
        <input className={input} type="number" step="0.01" placeholder="Price" value={form.price} onChange={set("price")} required />
        <input className={input} placeholder="Image URL" value={form.imageUrl} onChange={set("imageUrl")} />
        <textarea className={`${input} sm:col-span-2`} placeholder="Description" value={form.description} onChange={set("description")} />
        <button className="bg-black text-white px-4 py-2 rounded sm:col-span-2">Add product</button>
        {error && <p className="text-red-600 text-sm sm:col-span-2">{error}</p>}
      </form>
      <div className="bg-white border rounded-lg divide-y">
        {items.map((p) => (
          <div key={p._id} className="flex items-center justify-between p-3 text-sm">
            <span>{p.title} <span className="text-gray-500">· {p.category} · ${p.price.toFixed(2)}</span></span>
            <button onClick={() => remove(p._id)} className="text-red-600">Delete</button>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-500">Showing the 20 newest products.</p>
    </div>
  );
}