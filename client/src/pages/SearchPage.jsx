import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import ProductCard from "../components/ProductCard";

function Chip({ children }) {
  return (
    <span className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full px-2 py-1">
      {children}
    </span>
  );
}

function priceLabel(p) {
  if (p.minPrice != null && p.maxPrice != null) return `$${p.minPrice} to $${p.maxPrice}`;
  if (p.maxPrice != null) return `Under $${p.maxPrice}`;
  if (p.minPrice != null) return `Over $${p.minPrice}`;
  return null;
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get("q") || "";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    if (!q) return;
    api(`/search?q=${encodeURIComponent(q)}`).then(setData).catch((e) => setError(e.message));
  }, [q]);

  if (!q) return <p>Type a search in the bar above.</p>;
  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <p>Searching...</p>;

  const p = data.parsed;
  const price = priceLabel(p);
  const understood = [...p.types, ...p.colours, ...p.categories];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Results for "{data.query}"</h1>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {understood.length > 0 || price ? <span className="text-gray-500">Understood:</span> : null}
        {p.types.map((x) => <Chip key={"t" + x}>Type: {x}</Chip>)}
        {p.colours.map((x) => <Chip key={"c" + x}>Colour: {x}</Chip>)}
        {p.categories.map((x) => <Chip key={"g" + x}>Category: {x}</Chip>)}
        {price && <Chip>{price}</Chip>}
      </div>
      {p.terms.length > 0 && (
        <p className="text-sm text-gray-500">
          Also ranking by words: {p.terms.join(", ")} (these re-order results, they do not filter them)
        </p>
      )}
      {p.ignored.length > 0 && (
        <p className="text-sm text-amber-700">Ignored numbers: {p.ignored.join(", ")} (add "under" or "over" to use them as a price)</p>
      )}
      {data.relaxed.includes("price") && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
          Nothing matched that price, so these results ignore the price limit.
        </p>
      )}
      {data.items.length === 0 ? (
        <p>No products matched.</p>
      ) : (
        <>
          <p className="text-sm text-gray-600">{data.total} matching products, showing {data.items.length}</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {data.items.map((item) => <ProductCard key={item._id} product={item} />)}
          </div>
        </>
      )}
    </div>
  );
}
