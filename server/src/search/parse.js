// Rule-based query parser. No LLM: a fixed grammar plus a vocabulary built from the catalog itself.

const STOP = new Set([
  "a", "an", "the", "for", "in", "of", "on", "with", "and", "or", "to", "me", "my", "some", "any",
  "show", "find", "get", "i", "want", "need", "looking", "look", "please", "that", "are", "is", "its",
  "it", "something", "like", "good", "best", "nice",
]);

// rewrites applied before parsing; a rewrite only helps if the target exists in the catalog vocabulary
const SYNONYMS = [
  [/\bt[\s-]?shirts?\b|\btshirts?\b|\btees?\b/g, "t-shirt"],
  [/\bpants\b|\bslacks\b|\bchinos?\b/g, "trousers"],
  [/\bjumpers?\b|\bpullovers?\b/g, "sweater"],
  [/\btanks?(?:\s+tops?)?\b/g, "vest top"],
  [/\btrainers?\b/g, "sneakers"],
  [/\bgray\b/g, "grey"],
  [/\bnavy\b/g, "blue"],
  [/\b(?:purple|lilac|violet)\b/g, "lilac purple"],
  [/\bkhaki\b(?!\s+green)/g, "khaki green"],
];

const NUM = String.raw`\$?\s*(\d+(?:\.\d{1,2})?)\s*(?:\$|usd|dollars?|bucks)?`;
const RANGE = new RegExp(String.raw`\b(?:between|from)\s+${NUM}\s*(?:and|to|-)\s*${NUM}`, "g");
const DASH = /\$\s*(\d+(?:\.\d{1,2})?)\s*-\s*\$?\s*(\d+(?:\.\d{1,2})?)/g;
const MAX = new RegExp(String.raw`(?:\b(?:under|below|less than|cheaper than|max(?:imum)?|up to|within|no more than|at most)\b|<=?)\s*${NUM}`, "g");
const MIN = new RegExp(String.raw`(?:\b(?:over|above|more than|at least|min(?:imum)?|greater than|from)\b|>=?)\s*${NUM}`, "g");

export const norm = (s) =>
  String(s).toLowerCase().replace(/[^a-z0-9-]+/g, " ").replace(/(^|\s)-+|-+(\s|$)/g, " ").replace(/\s+/g, " ").trim();

function variants(word) {
  const out = new Set([word]);
  if (word.endsWith("ies")) out.add(word.slice(0, -3) + "y");
  else if (/(ses|xes|ches|shes)$/.test(word)) out.add(word.slice(0, -2));
  else if (word.endsWith("s") && !word.endsWith("ss")) out.add(word.slice(0, -1));
  if (/[^aeiou]y$/.test(word)) out.add(word.slice(0, -1) + "ies");
  else if (/(s|x|ch|sh)$/.test(word)) out.add(word + "es");
  else out.add(word + "s");
  return out;
}

const KIND_FIELD = { type: "types", colour: "colours", category: "categories" };
const BAD = new Set(["unknown", "undefined", ""]);

export function buildVocab({ types = [], colours = [], categories = [] }) {
  const map = new Map(); // key -> { kind, values: [...] }
  let maxN = 1;
  const add = (kind, value, phrase) => {
    const base = norm(phrase);
    if (!base) return;
    const words = base.split(" ");
    const last = words.pop();
    for (const v of variants(last)) {
      const key = [...words, v].join(" ");
      const e = map.get(key);
      if (!e) map.set(key, { kind, values: [value] });
      // catalog values that differ only by singular/plural ("Earring", "Earrings") share a key: keep both
      else if (e.kind === kind && !e.values.includes(value)) e.values.push(value);
      // a key shared by different kinds keeps the first kind added (types, then colours, then categories)
    }
    maxN = Math.max(maxN, base.split(" ").length);
  };
  const clean = (arr) => [...new Set(arr.filter((v) => typeof v === "string" && !BAD.has(v.trim().toLowerCase())))];
  for (const [kind, list] of [["type", types], ["colour", colours], ["category", categories]]) {
    const vals = clean(list);
    for (const v of vals) add(kind, v, v);
    // "Leggings/Tights" can be asked for as either word, unless that word is already something else
    for (const v of vals) if (v.includes("/")) for (const part of v.split("/")) add(kind, v, part);
  }
  return { map, maxN };
}

export function parseQuery(query, vocab) {
  let s = " " + String(query).toLowerCase() + " ";
  for (const [re, to] of SYNONYMS) s = s.replace(re, ` ${to} `);

  let minPrice = null;
  let maxPrice = null;
  const setMin = (x) => { if (minPrice === null) minPrice = x; };
  const setMax = (x) => { if (maxPrice === null) maxPrice = x; };
  const both = (_m, a, b) => {
    const x = parseFloat(a), y = parseFloat(b);
    setMin(Math.min(x, y));
    setMax(Math.max(x, y));
    return " ";
  };
  s = s.replace(RANGE, both);
  s = s.replace(DASH, both);
  s = s.replace(MAX, (_m, a) => { setMax(parseFloat(a)); return " "; });
  s = s.replace(MIN, (_m, a) => { setMin(parseFloat(a)); return " "; });

  const out = { types: [], colours: [], categories: [], minPrice, maxPrice, terms: [], ignored: [] };
  const tokens = norm(s).split(" ").filter(Boolean);
  let i = 0;
  while (i < tokens.length) {
    let hit = null;
    for (let n = Math.min(vocab.maxN, tokens.length - i); n >= 1; n--) {
      const e = vocab.map.get(tokens.slice(i, i + n).join(" "));
      if (e) { hit = { e, n }; break; }
    }
    if (hit) {
      const list = out[KIND_FIELD[hit.e.kind]];
      for (const v of hit.e.values) if (!list.includes(v)) list.push(v);
      i += hit.n;
      continue;
    }
    const t = tokens[i++];
    if (/^\d+(\.\d+)?$/.test(t)) out.ignored.push(t);
    else if (!STOP.has(t) && !out.terms.includes(t)) out.terms.push(t);
  }
  return out;
}
