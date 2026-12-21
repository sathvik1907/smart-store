import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { useCurrency } from "../context/CurrencyContext";
import { track } from "../tracking";
import { PLACEHOLDER } from "../placeholder";

// trackCtx = { variant, source } when this card is part of an A/B-tested row
export default function ProductCard({ product, trackCtx }) {
  const { add } = useCart();
  const { formatPrice } = useCurrency();
  const [added, setAdded] = useState(false);

  const logClick = () => { if (trackCtx) track("click", product._id, trackCtx); };
  const handleAdd = () => {
    logClick();
    add(product);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <article className="group flex flex-col h-full">
      <Link
        to={`/product/${product._id}`}
        onClick={logClick}
        className="block bg-sand border border-rule/70 overflow-hidden"
      >
        <img
          src={product.imageUrl}
          alt={product.title}
          loading="lazy"
          onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER; }}
          className="w-full aspect-[4/5] object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </Link>
      <div className="pt-3 flex flex-col gap-1 flex-1">
        <p className="text-xs uppercase tracking-[0.14em] text-muted">{product.category}</p>
        <Link
          to={`/product/${product._id}`}
          onClick={logClick}
          className="font-serif text-[17px] leading-snug text-ink hover:underline underline-offset-4 line-clamp-2"
        >
          {product.title}
        </Link>
        {product.reviewCount > 0 && (
          <p className="text-xs text-muted flex items-center gap-1">
            <span className="text-accent" aria-hidden="true">{"\u2605"}</span>
            <span className="text-ink font-medium">{Number(product.avgRating).toFixed(1)}</span>
            <span>({product.reviewCount})</span>
          </p>
        )}
        {product.reason && (
          <p className="font-serif italic text-[13px] leading-snug text-accent line-clamp-2" title={product.reason.text}>
            {product.reason.text}
          </p>
        )}
        <div className="mt-auto pt-3 flex items-baseline justify-between">
          <span className="text-sm">{formatPrice(product.price)}</span>
          <button
            onClick={handleAdd}
            className={
              "text-xs uppercase tracking-[0.14em] border-b pb-0.5 transition-colors " +
              (added
                ? "text-accent border-accent font-medium"
                : "text-ink border-ink hover:text-accent hover:border-accent")
            }
          >
            {added ? "Added" : "Add to cart"}
          </button>
        </div>
      </div>
    </article>
  );
}
