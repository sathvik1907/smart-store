from pathlib import Path
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix

from split import load_data
from metrics import evaluate

K = 12
train, val, test, items = load_data()
N_USERS = int(max(train.user.max(), val.user.max(), test.user.max())) + 1
N_ITEMS = len(items)


def popularity(fit, days=None):
    """Top-K most bought items, optionally only in the last `days` days of the fit data."""
    t = fit
    if days:
        t = t[t.date >= t.date.max() - pd.Timedelta(days=days - 1)]
    counts = np.bincount(t.i.values, minlength=N_ITEMS)
    return [int(x) for x in np.argsort(-counts, kind="stable")[:K]]


def build_item_sim(fit):
    """User-item matrix X and cosine item-item similarity S from co-purchases."""
    X = csr_matrix(
        (np.ones(len(fit), dtype=np.float32), (fit.user.values, fit.i.values)),
        shape=(N_USERS, N_ITEMS),
    )
    X.data[:] = 1.0                                  # binarise repeat purchases
    C = (X.T @ X).toarray().astype(np.float32)       # co-purchase counts
    n = np.asarray(X.sum(axis=0)).ravel().astype(np.float32)
    denom = np.sqrt(np.outer(n, n))
    denom[denom == 0] = 1.0
    S = C / denom                                    # cosine similarity
    np.fill_diagonal(S, 0.0)                         # an item should not recommend itself
    return X, S


def recommend_itemknn(users, X, S, fallback, k=K, batch=1000):
    out = {}
    for s in range(0, len(users), batch):
        b = np.asarray(users[s:s + batch])
        scores = X[b] @ S                            # (batch, n_items)
        part = np.argpartition(-scores, k, axis=1)[:, :k]
        ps = np.take_along_axis(scores, part, 1)
        order = np.argsort(-ps, axis=1)
        top = np.take_along_axis(part, order, 1)
        tops = np.take_along_axis(scores, top, 1)
        for row, u in enumerate(b):
            recs = [int(it) for it, sc in zip(top[row], tops[row]) if sc > 0]
            for it in fallback:                      # pad with popular items if needed
                if len(recs) >= k:
                    break
                if it not in recs:
                    recs.append(int(it))
            out[int(u)] = recs
    return out


def run_all(fit, target, label):
    truth_all = target.groupby("user").i.apply(set).to_dict()
    fit_users = set(fit.user.unique())
    users = sorted(u for u in truth_all if u in fit_users)   # warm users only
    truth = {u: truth_all[u] for u in users}
    print(f"\n[{label}] fit rows: {len(fit):,} | evaluated users: {len(users):,}")

    pop_all = popularity(fit)
    pop_7 = popularity(fit, 7)
    pop_14 = popularity(fit, 14)
    X, S = build_item_sim(fit)

    results = {
        "Popularity (all-time)": evaluate({u: pop_all for u in users}, truth, K),
        "Popularity (last 7 days)": evaluate({u: pop_7 for u in users}, truth, K),
        "Popularity (last 14 days)": evaluate({u: pop_14 for u in users}, truth, K),
        "Item-item bought-together": evaluate(recommend_itemknn(users, X, S, pop_7), truth, K),
    }
    table = pd.DataFrame(results).T
    print(table.round(4).to_string())
    return table


if __name__ == "__main__":
    # 1) compare models on validation (fit on train only)
    run_all(train, val, "VALIDATION")

    # 2) final numbers on test (fit on train + val, since val is now in the past)
    final = run_all(pd.concat([train, val]), test, "TEST")
    out = Path(__file__).parent / "baseline_results.csv"
    final.round(4).to_csv(out)
    print(f"\nSaved {out.name}")
