import { createContext, useContext, useEffect, useState } from "react";
import { track } from "../tracking";

const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

const isOneSize = (p) => {
  const cat = String(p?.category || "").toLowerCase();
  return cat.includes("accessor") || cat.includes("bag") || cat.includes("cosmetic") || cat.includes("stationery");
};

export const getSizesForProduct = (p) => (isOneSize(p) ? ["One Size"] : ["XS", "S", "M", "L", "XL"]);
export const defaultSizeForProduct = (p) => (isOneSize(p) ? "One Size" : "M");

const sameLine = (item, id, size) => item.productId === id && (item.size || "") === (size || "");

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try { return JSON.parse(localStorage.getItem("cart")) || []; } catch { return []; }
  });

  useEffect(() => localStorage.setItem("cart", JSON.stringify(items)), [items]);

  const add = (p, qty = 1, size) => {
    const chosenSize = size || defaultSizeForProduct(p);
    track("add_to_cart", p._id);
    setItems((prev) => {
      const found = prev.find((i) => sameLine(i, p._id, chosenSize));
      if (found) {
        return prev.map((i) => (sameLine(i, p._id, chosenSize) ? { ...i, qty: i.qty + qty } : i));
      }
      return [...prev, { productId: p._id, title: p.title, price: p.price, imageUrl: p.imageUrl, size: chosenSize, qty }];
    });
  };

  const setQty = (id, qty, size = "") =>
    setItems((prev) =>
      qty <= 0
        ? prev.filter((i) => !sameLine(i, id, size))
        : prev.map((i) => (sameLine(i, id, size) ? { ...i, qty } : i))
    );

  const remove = (id, size = "") => setItems((prev) => prev.filter((i) => !sameLine(i, id, size)));
  const clear = () => setItems([]);
  const count = items.reduce((s, i) => s + i.qty, 0);
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);

  return (
    <CartContext.Provider value={{ items, add, setQty, remove, clear, count, total }}>
      {children}
    </CartContext.Provider>
  );
}
