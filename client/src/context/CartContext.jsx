import { createContext, useContext, useEffect, useState } from "react";
import { track } from "../tracking";

const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try { return JSON.parse(localStorage.getItem("cart")) || []; } catch { return []; }
  });

  useEffect(() => localStorage.setItem("cart", JSON.stringify(items)), [items]);

  const add = (p, qty = 1) => {
    track("add_to_cart", p._id);
    setItems((prev) => {
      const found = prev.find((i) => i.productId === p._id);
      if (found) return prev.map((i) => (i.productId === p._id ? { ...i, qty: i.qty + qty } : i));
      return [...prev, { productId: p._id, title: p.title, price: p.price, imageUrl: p.imageUrl, qty }];
    });
  };

  const setQty = (id, qty) =>
    setItems((prev) =>
      qty <= 0 ? prev.filter((i) => i.productId !== id) : prev.map((i) => (i.productId === id ? { ...i, qty } : i))
    );

  const remove = (id) => setItems((prev) => prev.filter((i) => i.productId !== id));
  const clear = () => setItems([]);
  const count = items.reduce((s, i) => s + i.qty, 0);
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);

  return (
    <CartContext.Provider value={{ items, add, setQty, remove, clear, count, total }}>
      {children}
    </CartContext.Provider>
  );
}