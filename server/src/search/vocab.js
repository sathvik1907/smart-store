import Product from "../models/Product.js";
import { buildVocab } from "./parse.js";

let cache = null;

// The vocabulary is built from the products currently in the database.
export async function getVocab() {
  if (cache && Date.now() - cache.at < cache.ttl) return cache.vocab;
  const [types, colours, categories] = await Promise.all([
    Product.distinct("productType"),
    Product.distinct("colour"),
    Product.distinct("category"),
  ]);
  // an empty vocabulary (attributes not loaded yet) is only cached briefly
  cache = { at: Date.now(), ttl: types.length ? 10 * 60 * 1000 : 10 * 1000, vocab: buildVocab({ types, colours, categories }) };
  return cache.vocab;
}
