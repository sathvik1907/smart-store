import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useCurrency } from "../context/CurrencyContext";
import ProductCard from "../components/ProductCard";

function Chip({ children }) {
  return (
    <span className="text-xs uppercase tracking-[0.12em] bg-sand text-ink border border-rule px-2.5 py-1">
      {children}
    </span>
  );
}

function priceLabel(p, formatPrice) {
  if (p.minPrice != null && p.maxPrice != null) return `${formatPrice(p.minPrice)} to ${formatPrice(p.maxPrice)}`;
  if (p.maxPrice != null) return `Under ${formatPrice(p.maxPrice)}`;
  if (p.minPrice != null) return `Over ${formatPrice(p.minPrice)}`;
  return null;
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const { currency, formatPrice } = useCurrency();
  const q = params.get("q") || "";
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    if (!q) return;
    api(`/search?q=${encodeURIComponent(q)}&rate=${currency.rate}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [q, currency.rate]);

  if (!q) return <p className="text-muted text-sm py-8">Type a search in the bar above.</p>;
  if (error) return <p className="text-red-700 text-sm py-8">{error}</p>;
  if (!data) return <p className="text-muted text-sm py-8">Searching...</p>;

  const p = data.parsed;
  const price = priceLabel(p, formatPrice);
  const understood = [...p.types, ...p.colours, ...p.categories];

  return (
    <div className="py-4 space-y-6">
      <div className="border-b border-rule pb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-accent mb-1">Search results</p>
          <h1 className="font-serif text-3xl text-ink">Results for "{data.query}"</h1>
        </div>
        {data.items.length > 0 && (
          <p className="text-xs uppercase tracking-[0.14em] text-muted">
            Showing {data.items.length} of {data.total}
          </p>
        )}
      </div>

      {(understood.length > 0 || price) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-[0.14em] text-muted mr-1">Understood:</span>
          {p.types.map((x) => <Chip key={"t" + x}>Type: {x}</Chip>)}
          {p.colours.map((x) => <Chip key={"c" + x}>Colour: {x}</Chip>)}
          {p.categories.map((x) => <Chip key={"g" + x}>Category: {x}</Chip>)}
          {price && <Chip>{price}</Chip>}
        </div>
      )}

      {p.terms.length > 0 && (
        <p className="text-sm text-muted">
          Also ranking by words: <span className="text-ink">{p.terms.join(", ")}</span> (these re-order results, they do not filter them)
        </p>
      )}

      {p.ignored.length > 0 && (
        <p className="text-sm text-amber-900">
          Ignored numbers: {p.ignored.join(", ")} (add "under" or "over" to use them as a price)
        </p>
      )}

      {data.relaxed.includes("price") && (
        <p className="text-sm text-amber-900 bg-amber-50/70 border border-amber-700/30 p-3">
          Nothing matched that price, so these results ignore the price limit.
        </p>
      )}

      {data.items.length === 0 ? (
        <p className="text-muted text-sm py-4">No products matched.</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10 pt-2">
          {data.items.map((item) => <ProductCard key={item._id} product={item} />)}
        </div>
      )}
    </div>
  );
}
