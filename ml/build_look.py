import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix

from look_rules import allowed_table
from split import DATA, load_data

K = 12
EVAL_K = 8
ART = Path(__file__).parent / "artifacts"


def load_categories(items):
    prods = (pd.read_csv(DATA / "products.csv", dtype={"externalId": str})
             .drop_duplicates("externalId").set_index("externalId").reindex([str(x) for x in items]))
    cats = prods.category.fillna("Unknown").astype(str).tolist()
    names = sorted(set(cats))
    code = {n: i for i, n in enumerate(names)}
    return np.array([code[c] for c in cats], dtype="int64"), names


def basket_scores(fit, n_items, shrink):
    """Cosine co-purchase score between items bought by the same user on the same day."""
    b = fit[["user", "date", "i"]].drop_duplicates()
    bid = b.groupby(["user", "date"]).ngroup().to_numpy()
    B = csr_matrix((np.ones(len(b), dtype=np.float32), (bid, b.i.to_numpy())),
                   shape=(int(bid.max()) + 1, n_items))
    C = (B.T @ B).toarray().astype(np.float32)
    np.fill_diagonal(C, 0.0)
    n = np.asarray(B.sum(axis=0)).ravel().astype(np.float32)
    denom = np.sqrt(np.outer(n, n)) + np.float32(shrink)
    denom[denom == 0] = 1.0
    return C / denom


def fit_look(fit, n_items, cat, allowed, shrink, k=K, pop_days=14):
    S = basket_scores(fit, n_items, shrink)
    S *= allowed[cat[:, None], cat[None, :]]            # keep complementary pairs only
    recent = fit[fit.date > fit.date.max() - pd.Timedelta(days=pop_days)]
    pop = np.bincount(recent.i.to_numpy(), minlength=n_items)
    pop_rank = {}
    for a in range(allowed.shape[0]):
        cand = np.where(allowed[a][cat])[0]
        pop_rank[a] = cand[np.argsort(-pop[cand], kind="stable")][: 2 * k]
    nbrs = []
    for i in range(n_items):
        a = int(cat[i])
        if not allowed[a].any():
            nbrs.append([])
            continue
        row = S[i]
        top = np.argsort(-row, kind="stable")[:k]
        out = [(int(j), True) for j in top if row[j] > 0]
        seen = {j for j, _ in out} | {i}
        for j in pop_rank[a]:
            if len(out) >= k:
                break
            j = int(j)
            if j not in seen:
                out.append((j, False))
                seen.add(j)
        nbrs.append(out)
    return {"nbrs": nbrs, "pop_rank": pop_rank}


def evaluate_look(model, target, cat, allowed, k=EVAL_K):
    baskets = target[["user", "date", "i"]].drop_duplicates().groupby(["user", "date"]).i.apply(list)
    res = {"model": [], "popular": []}
    covered = n = 0
    for items in baskets:
        if len(items) < 2:
            continue
        for a in items:
            truth = {x for x in items if x != a and allowed[cat[a], cat[x]]}
            if not truth:
                continue
            n += 1
            nb = model["nbrs"][a][:k]
            rec = [j for j, _ in nb]
            base = [int(j) for j in model["pop_rank"][int(cat[a])] if int(j) != a][:k]
            covered += any(f for _, f in nb)
            for name, r in (("model", rec), ("popular", base)):
                hits = len(truth & set(r))
                res[name].append((hits > 0, hits / len(truth)))
    if not n:
        return None
    out = {name: (float(np.mean([h for h, _ in v])), float(np.mean([r for _, r in v]))) for name, v in res.items()}
    out["anchors"], out["basket_cover"] = n, covered / n
    return out


def show(label, r):
    if r is None:
        print(f"{label}: no evaluable anchors")
        return
    print(f"{label}: anchors {r['anchors']:,} | basket-backed share {r['basket_cover']:.1%} | "
          f"model Hit@{EVAL_K} {r['model'][0]:.4f} Recall@{EVAL_K} {r['model'][1]:.4f} | "
          f"popular-in-category Hit@{EVAL_K} {r['popular'][0]:.4f} Recall@{EVAL_K} {r['popular'][1]:.4f}")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--eval", action="store_true", help="sweep shrinkage on VALIDATION")
    p.add_argument("--shrink", type=float, help="chosen from the validation table")
    p.add_argument("--test", action="store_true", help="score TEST once")
    p.add_argument("--export", action="store_true", help="fit on all data and write artifacts/look.json")
    args = p.parse_args()

    train, val, test, items = load_data()
    n_items = len(items)
    cat, names = load_categories(items)
    allowed = allowed_table(names)
    counts = np.bincount(cat, minlength=len(names))
    print("categories (items | gets a look row):")
    for i, nm in enumerate(names):
        print(f"  {nm:28s} {counts[i]:5d} | {'yes' if allowed[i].any() else 'no'}")

    if args.eval:
        for s in (0, 2, 5, 10):
            show(f"VALIDATION shrink={s}", evaluate_look(fit_look(train, n_items, cat, allowed, s), val, cat, allowed))

    if (args.test or args.export) and args.shrink is None:
        raise SystemExit("pass --shrink with the best value from the validation table")

    if args.test:
        full = pd.concat([train, val])
        show(f"TEST shrink={args.shrink}", evaluate_look(fit_look(full, n_items, cat, allowed, args.shrink), test, cat, allowed))

    if args.export:
        full = pd.concat([train, val, test])
        model = fit_look(full, n_items, cat, allowed, args.shrink)
        neighbors = {str(items[i]): [[str(items[j]), int(f)] for j, f in nb] for i, nb in enumerate(model["nbrs"]) if nb}
        doc = {"k": K, "shrink": args.shrink, "categories": names, "cat": cat.tolist(), "neighbors": neighbors}
        out = ART / "look.json"
        out.write_text(json.dumps(doc, separators=(",", ":")))
        share = np.mean([f for nb in model["nbrs"] for _, f in nb]) if any(model["nbrs"]) else 0
        print(f"wrote {out} ({out.stat().st_size / 1e6:.1f} MB) | items with a row: {len(neighbors):,} | basket-backed slots: {share:.1%}")


if __name__ == "__main__":
    main()
