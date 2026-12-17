import RecRow from "../components/RecRow";
import { useEffect, useState } from "react";
import { api } from "../api";
import ProductCard from "../components/ProductCard";

export default function Home() {
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState({ q: "", category: "", minPrice: "", maxPrice: "", sort: "newest", page: 1 });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/products/categories").then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ limit: 12 });
    Object.entries(filters).forEach(([k, v]) => v !== "" && params.set(k, v));
    setLoading(true);
    api(`/products?${params}`)
      .then((d) => { setData(d); setError(""); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filters]);

  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const input = "border rounded px-2 py-1 w-full text-sm";

  return (
    <>
    <RecRow title="Recommended for you" path="/recommendations" experiment />
    <div className="grid md:grid-cols-[220px_1fr] gap-6">
      <aside className="space-y-4 bg-white border rounded-lg p-4 h-fit">
        <form onSubmit={(e) => { e.preventDefault(); update({ q: search }); }}>
          <label className="text-xs font-medium">Search</label>
          <input className={input} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. shirt" />
        </form>
        <div>
          <label className="text-xs font-medium">Category</label>
          <select className={input} value={filters.category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="flex gap-2">
          <div>
            <label className="text-xs font-medium">Min $</label>
            <input type="number" className={input} value={filters.minPrice} onChange={(e) => update({ minPrice: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium">Max $</label>
            <input type="number" className={input} value={filters.maxPrice} onChange={(e) => update({ maxPrice: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium">Sort</label>
          <select className={input} value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
            <option value="newest">Newest</option>
            <option value="priceAsc">Price: low to high</option>
            <option value="priceDesc">Price: high to low</option>
          </select>
        </div>
        <button
          className="text-sm text-gray-600 underline"
          onClick={() => { setSearch(""); setFilters({ q: "", category: "", minPrice: "", maxPrice: "", sort: "newest", page: 1 }); }}
        >
          Clear filters
        </button>
      </aside>

      <section>
        <p className="text-sm text-gray-600 mb-3">{data.total} products</p>
        {error && <p className="text-red-600">{error}</p>}
        {loading ? (
          <p>Loading…</p>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {data.items.map((p) => <ProductCard key={p._id} product={p} />)}
          </div>
        )}
        <div className="flex items-center justify-center gap-4 mt-6">
          <button disabled={filters.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} className="px-3 py-1 border rounded disabled:opacity-40">Prev</button>
          <span className="text-sm">Page {data.page || 1} of {data.pages || 1}</span>
          <button disabled={filters.page >= data.pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} className="px-3 py-1 border rounded disabled:opacity-40">Next</button>
        </div>
      </section>
    </div>
    </>
  );
}