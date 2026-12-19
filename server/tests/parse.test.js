import test from "node:test";
import assert from "node:assert/strict";
import { buildVocab, parseQuery } from "../src/search/parse.js";

const vocab = buildVocab({
  types: ["Trousers", "Dress", "T-shirt", "Sweater", "Shirt", "Vest top", "Hat/brim", "Unknown"],
  colours: ["Black", "White", "Blue", "Beige", "Khaki green", "Lilac Purple", "Grey", "Undefined"],
  categories: ["Shoes", "Accessories"],
});
const p = (q) => parseQuery(q, vocab);

test("type, colour and a maximum price", () => {
  const r = p("black trousers under $50");
  assert.deepEqual(r.types, ["Trousers"]);
  assert.deepEqual(r.colours, ["Black"]);
  assert.equal(r.maxPrice, 50);
  assert.equal(r.minPrice, null);
  assert.deepEqual(r.terms, []);
});

test("words the catalog cannot filter on become ranking terms", () => {
  const r = p("white shirts for summer");
  assert.deepEqual(r.types, ["Shirt"]);
  assert.deepEqual(r.colours, ["White"]);
  assert.deepEqual(r.terms, ["summer"]);
});

test("price ranges", () => {
  let r = p("Dresses between $20 and $40");
  assert.deepEqual(r.types, ["Dress"]);
  assert.equal(r.minPrice, 20);
  assert.equal(r.maxPrice, 40);
  r = p("dress $20-$40");
  assert.equal(r.minPrice, 20);
  assert.equal(r.maxPrice, 40);
  r = p("from $30 to $60 dress");
  assert.equal(r.minPrice, 30);
  assert.equal(r.maxPrice, 60);
});

test("min and max phrases", () => {
  assert.equal(p("pants over $60").minPrice, 60);
  assert.equal(p("dress below 30 dollars").maxPrice, 30);
  assert.equal(p("dress < 30").maxPrice, 30);
  assert.equal(p("trouser under 50.5 dollars").maxPrice, 50.5);
  const r = p("dress under 50 over 20");
  assert.equal(r.minPrice, 20);
  assert.equal(r.maxPrice, 50);
});

test("synonyms map onto catalog values", () => {
  assert.deepEqual(p("pants").types, ["Trousers"]);
  assert.deepEqual(p("gray t shirt").colours, ["Grey"]);
  assert.deepEqual(p("gray t shirt").types, ["T-shirt"]);
  assert.deepEqual(p("tank top").types, ["Vest top"]);
  assert.deepEqual(p("navy dress").colours, ["Blue"]);
  assert.deepEqual(p("purple dress").colours, ["Lilac Purple"]);
});

test("multi-word values and plurals", () => {
  const r = p("khaki sweaters up to 45");
  assert.deepEqual(r.colours, ["Khaki green"]);
  assert.deepEqual(r.types, ["Sweater"]);
  assert.equal(r.maxPrice, 45);
  assert.deepEqual(p("Lilac Purple dresses").colours, ["Lilac Purple"]);
  assert.deepEqual(p("hats").types, ["Hat/brim"]);
});

test("several values of one field are treated as OR", () => {
  assert.deepEqual(p("black or white dress").colours, ["Black", "White"]);
  assert.deepEqual(p("shirts and trousers").types, ["Shirt", "Trousers"]);
});

test("categories", () => {
  const r = p("shoes under 40");
  assert.deepEqual(r.categories, ["Shoes"]);
  assert.equal(r.maxPrice, 40);
});

test("matching is case-insensitive", () => {
  const r = p("BLACK Trousers UNDER 50");
  assert.deepEqual(r.types, ["Trousers"]);
  assert.deepEqual(r.colours, ["Black"]);
  assert.equal(r.maxPrice, 50);
});

test("a bare number is reported as ignored, not guessed", () => {
  const r = p("shirt $50");
  assert.deepEqual(r.types, ["Shirt"]);
  assert.equal(r.maxPrice, null);
  assert.deepEqual(r.ignored, ["50"]);
});

test("no false matches on look-alike words", () => {
  assert.deepEqual(p("dressing gown").types, []);
  assert.deepEqual(p("dressing gown").terms, ["dressing", "gown"]);
  assert.deepEqual(p("t-shirt").types, ["T-shirt"]); // not "Shirt"
});

test("placeholder values are never in the vocabulary", () => {
  const r = p("unknown undefined");
  assert.deepEqual(r.types, []);
  assert.deepEqual(r.colours, []);
  assert.deepEqual(r.terms, ["unknown", "undefined"]);
});

test("empty input", () => {
  const r = p("");
  assert.deepEqual([r.types, r.colours, r.categories, r.terms, r.ignored], [[], [], [], [], []]);
  assert.equal(r.minPrice, null);
  assert.equal(r.maxPrice, null);
});

test("singular and plural catalog values that collide are both matched", () => {
  const v = buildVocab({ types: ["Earring", "Earrings", "Flat shoe", "Flat shoes", "Dress"], colours: [], categories: [] });
  const r = parseQuery("earrings under 50", v);
  assert.deepEqual([...r.types].sort(), ["Earring", "Earrings"]);
  assert.deepEqual([...parseQuery("flat shoes", v).types].sort(), ["Flat shoe", "Flat shoes"]);
  assert.deepEqual(parseQuery("dresses", v).types, ["Dress"]);
});
