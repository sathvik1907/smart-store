import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext";

export default function ProductCard({ product }) {
  const { add } = useCart();
  return (
    <div className="bg-white rounded-lg border overflow-hidden flex flex-col">
      <Link to={`/product/${product._id}`}>
        <img src={product.imageUrl} alt={product.title} loading="lazy" className="w-full aspect-[4/5] object-cover bg-gray-100" />
      </Link>
      <div className="p-3 flex flex-col gap-1 flex-1">
        <Link to={`/product/${product._id}`} className="font-medium text-sm hover:underline line-clamp-2">{product.title}</Link>
        <span className="text-xs text-gray-500">{product.category}</span>
        <div className="mt-auto flex items-center justify-between pt-2">
          <span className="font-semibold">${product.price.toFixed(2)}</span>
          <button onClick={() => add(product)} className="text-sm bg-black text-white px-3 py-1 rounded">Add</button>
        </div>
      </div>
    </div>
  );
}