import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { PLACEHOLDER } from "../placeholder";
import { useCurrency } from "../context/CurrencyContext";
import ProductCard from "../components/ProductCard";
import RecRow from "../components/RecRow";

const EMPTY = { q: "", category: "", minPrice: "", maxPrice: "", sort: "newest", page: 1 };

function pickHeroGarments(items = []) {
  const garments = items.filter((p) => {
    const cat = (p.category || "").toLowerCase();
    return cat.includes("garment") && !cat.includes("accessor");
  });
  const pool = garments.length >= 3 ? garments : items;
  return pool.slice(0, 3);
}

function Hero() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    api("/products?limit=24")
      .then((d) => setItems(pickHeroGarments(d.items)))
      .catch(() => {});
  }, []);
  const img = (p) => ({
    src: p.imageUrl,
    alt: p.title,
    onError: (e) => { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER; },
  });
  return (
    <section className="grid md:grid-cols-[1.1fr_1fr] gap-8 md:gap-14 items-center pt-4 pb-16 mb-14 border-b border-rule">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-accent mb-4">Everyday essentials</p>
        <h1 className="font-serif text-4xl md:text-6xl leading-[1.05] mb-5">Pieces chosen for the way you shop.</h1>
        <p className="text-muted max-w-md mb-7 leading-relaxed">
          Browse 6,000 H&amp;M items. Recommendations learn from what you view and buy, and you can search with words or with a photo.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="#shop" className="bg-ink text-paper text-xs uppercase tracking-[0.14em] px-6 py-3 hover:bg-accent transition-colors">Shop all</a>
          <Link to="/visual" className="border border-ink text-xs uppercase tracking-[0.14em] px-6 py-3 hover:bg-ink hover:text-paper transition-colors">
            Search by photo
          </Link>
        </div>
      </div>
      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Link to={`/product/${items[0]._id}`} className="group relative block bg-sand border border-rule/70 row-span-2 overflow-hidden">
            <img {...img(items[0])} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          </Link>
          {items.slice(1, 3).map((p) => (
            <Link key={p._id} to={`/product/${p._id}`} className="group block bg-sand border border-rule/70 overflow-hidden">
              <img {...img(p)} className="w-full aspect-[4/5] object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { currency, toBase } = useCurrency();
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState(EMPTY);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/products/categories").then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ limit: 12 });
    Object.entries(filters).forEach(([k, v]) => {
      if (v === "") return;
      if (k === "minPrice" || k === "maxPrice") params.set(k, toBase(v));
      else params.set(k, v);
    });
    setLoading(true);
    api(`/products?${params}`)
      .then((d) => { setData(d); setError(""); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [filters, toBase]);

  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const go = (page) => { setFilters((f) => ({ ...f, page })); document.getElementById("shop")?.scrollIntoView(); };
  const field = "bg-transparent border-b border-rule py-1.5 text-sm w-full focus:border-ink outline-none";
  const label = "block text-xs uppercase tracking-[0.14em] text-muted mb-1";
  const pageBtn = "border border-ink px-4 py-2 transition-colors hover:bg-ink hover:text-paper disabled:opacity-30 disabled:pointer-events-none";

  return (
    <>
      <Hero />
      <RecRow title="Recommended for you" path="/recommendations" experiment />

      <section id="shop" className="scroll-mt-24">
        <div className="border-b border-rule pb-2 mb-5 flex items-end justify-between">
          <h2 className="font-serif text-2xl">The collection</h2>
          <p className="text-xs text-muted">{data.total} products</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-x-6 gap-y-4 mb-8 items-end">
          <form className="col-span-2" onSubmit={(e) => { e.preventDefault(); update({ q: search }); }}>
            <label className={label} htmlFor="f-search">Search</label>
            <input id="f-search" className={field} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. shirt" />
          </form>
          <div>
            <label className={label} htmlFor="f-cat">Category</label>
            <select id="f-cat" className={field} value={filters.category} onChange={(e) => update({ category: e.target.value })}>
              <option value="">All</option>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="f-min">Min ({currency.symbol})</label>
            <input id="f-min" type="number" className={field} value={filters.minPrice} onChange={(e) => update({ minPrice: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="f-max">Max ({currency.symbol})</label>
            <input id="f-max" type="number" className={field} value={filters.maxPrice} onChange={(e) => update({ maxPrice: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="f-sort">Sort</label>
            <select id="f-sort" className={field} value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
              <option value="newest">Newest</option>
              <option value="priceAsc">Price: low to high</option>
              <option value="priceDesc">Price: high to low</option>
            </select>
          </div>
        </div>
        <button
          className="text-xs uppercase tracking-[0.14em] border-b border-muted text-muted hover:text-ink hover:border-ink mb-8"
          onClick={() => { setSearch(""); setFilters(EMPTY); }}
        >
          Clear filters
        </button>

        {error && <p className="text-red-700 mb-4">{error}</p>}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[4/5] bg-sand" />
                <div className="h-3 bg-sand mt-3 w-3/4" />
                <div className="h-3 bg-sand mt-2 w-1/2" />
              </div>
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <p className="text-muted">No products match these filters.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10">
            {data.items.map((p) => <ProductCard key={p._id} product={p} />)}
          </div>
        )}

        <nav className="flex items-center justify-center gap-6 mt-12 text-xs uppercase tracking-[0.14em]" aria-label="Pagination">
          <button disabled={filters.page <= 1} onClick={() => go(filters.page - 1)} className={pageBtn}>
            Previous
          </button>
          <span className="text-muted">Page {data.page || 1} of {data.pages || 1}</span>
          <button disabled={filters.page >= data.pages} onClick={() => go(filters.page + 1)} className={pageBtn}>
            Next
          </button>
        </nav>
      </section>
    </>
  );
}
