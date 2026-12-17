import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { track } from "../tracking";
import { PLACEHOLDER } from "../placeholder";

// trackCtx = { variant, source } when this card is part of an A/B-tested row
export default function ProductCard({ product, trackCtx }) {
  const { add } = useCart();
  const logClick = () => { if (trackCtx) track("click", product._id, trackCtx); };
  return (
    <div className="bg-white rounded-lg border overflow-hidden flex flex-col">
      <Link to={`/product/${product._id}`} onClick={logClick}>
        <img
          src={product.imageUrl}
          alt={product.title}
          loading="lazy"
          onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER; }}
          className="w-full aspect-[4/5] object-cover bg-gray-100"
        />
      </Link>
      <div className="p-3 flex flex-col gap-1 flex-1">
        <Link to={`/product/${product._id}`} onClick={logClick} className="font-medium text-sm hover:underline line-clamp-2">{product.title}</Link>
        <span className="text-xs text-gray-500">{product.category}</span>
        {product.reason && (
          <span className="text-xs text-indigo-600 line-clamp-2" title={product.reason.text}>{product.reason.text}</span>
        )}
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-semibold">${product.price.toFixed(2)}</span>
          <button onClick={() => { logClick(); add(product); }} className="text-sm bg-black text-white px-3 py-1 rounded">Add</button>
        </div>
      </div>
    </div>
  );
}
