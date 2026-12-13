import argparse
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F

from split import load_data, DATA
from metrics import evaluate

K = 12


def item_features(fit, items):
    """Item features computed ONLY from the fit rows (no peeking at val/test)."""
    n = len(items)
    prods = (
        pd.read_csv(DATA / "products.csv", dtype={"externalId": str})
        .drop_duplicates("externalId")
        .set_index("externalId")
        .reindex(items)
    )
    cat_idx = prods.category.fillna("unknown").astype("category").cat.codes.values.astype("int64")
    price = np.log1p(prods.price.fillna(prods.price.median()).values.astype("float32"))

    def cnt(t):
        return np.bincount(t.i.values, minlength=n).astype("float32")

    last = fit.date.max()
    c_all = cnt(fit)
    c7 = cnt(fit[fit.date > last - pd.Timedelta(days=7)])
    c14 = cnt(fit[fit.date > last - pd.Timedelta(days=14)])
    num = np.stack([price, np.log1p(c_all), np.log1p(c7), np.log1p(c14)], axis=1)
    num = (num - num.mean(0)) / (num.std(0) + 1e-6)
    return torch.tensor(cat_idx), torch.tensor(num, dtype=torch.float32), int(cat_idx.max()) + 1


class TwoTower(nn.Module):
    def __init__(self, n_users, n_items, dim, content=False, cat_idx=None, num=None, n_cat=0):
        super().__init__()
        self.n_items = n_items
        self.content = content
        self.user_emb = nn.Embedding(n_users, dim)
        self.item_emb = nn.Embedding(n_items, dim)
        nn.init.normal_(self.user_emb.weight, std=0.1)
        nn.init.normal_(self.item_emb.weight, std=0.1)
        if content:
            self.register_buffer("cat_idx", cat_idx)
            self.register_buffer("num", num)
            self.cat_emb = nn.Embedding(n_cat, 16)
            self.mlp = nn.Sequential(
                nn.Linear(dim + 16 + num.shape[1], 128), nn.ReLU(), nn.Linear(128, dim)
            )

    def item_vec(self, idx=None):
        if idx is None:
            idx = torch.arange(self.n_items)
        e = self.item_emb(idx)
        if self.content:
            x = torch.cat([e, self.cat_emb(self.cat_idx[idx]), self.num[idx]], dim=1)
            e = e + self.mlp(x)  # residual: content refines the ID embedding
        return F.normalize(e, dim=-1)

    def user_vec(self, u):
        return F.normalize(self.user_emb(u), dim=-1)


def make_model(fit, n_users, items, args):
    if args.content:
        cat_idx, num, n_cat = item_features(fit, items)
        return TwoTower(n_users, len(items), args.dim, True, cat_idx, num, n_cat)
    return TwoTower(n_users, len(items), args.dim)


def run_epoch(model, opt, u, i, args):
    model.train()
    perm = torch.randperm(len(u))
    total = 0.0
    for s in range(0, len(u), args.bs):
        b = perm[s:s + args.bs]
        if len(b) < 2:
            continue
        ub, ib = u[b], i[b]
        logits = model.user_vec(ub) @ model.item_vec(ib).T / args.temp
        same = ib[:, None] == ib[None, :]
        eye = torch.eye(len(b), dtype=torch.bool)
        logits = logits.masked_fill(same & ~eye, -1e9)  # same item is not a negative
        loss = F.cross_entropy(logits, torch.arange(len(b)))
        opt.zero_grad()
        loss.backward()
        opt.step()
        total += loss.item() * len(b)
    return total / len(u)


@torch.no_grad()
def recommend(model, users, k=K):
    model.eval()
    iv = model.item_vec()
    out = {}
    for s in range(0, len(users), 2048):
        chunk = np.array(users[s:s + 2048], dtype="int64")
        scores = model.user_vec(torch.from_numpy(chunk)) @ iv.T
        top = torch.topk(scores, k, dim=1).indices.numpy()
        for u, r in zip(chunk.tolist(), top):
            out[u] = r.tolist()
    return out


def targets(fit, target):
    """Warm users only (seen in fit), same rule as baselines.py."""
    truth_all = target.groupby("user").i.apply(set).to_dict()
    fit_users = set(fit.user.unique())
    users = sorted(u for u in truth_all if u in fit_users)
    return users, {u: truth_all[u] for u in users}


def log_result(split, name, m, epochs):
    path = Path(__file__).parent / "neural_results.csv"
    row = {"split": split, "model": name, "epochs": epochs}
    row.update({k: round(float(v), 4) for k, v in m.items()})
    df = pd.DataFrame([row])
    df.to_csv(path, mode="a", header=not path.exists(), index=False)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--name", default="twotower-id")
    p.add_argument("--content", action="store_true")
    p.add_argument("--dim", type=int, default=64)
    p.add_argument("--epochs", type=int, default=40)
    p.add_argument("--patience", type=int, default=5)
    p.add_argument("--lr", type=float, default=3e-3)
    p.add_argument("--wd", type=float, default=0.0)
    p.add_argument("--bs", type=int, default=1024)
    p.add_argument("--temp", type=float, default=0.1)
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--test", action="store_true", help="also retrain on train+val and score the TEST set (do this once)")
    args = p.parse_args()

    train, val, test, items = load_data()
    n_users = int(max(train.user.max(), val.user.max(), test.user.max())) + 1
    users_v, truth_v = targets(train, val)
    print(f"model={args.name} content={args.content} | val users: {len(users_v):,}")

    # phase 1: train on TRAIN, choose the best epoch on VALIDATION
    torch.manual_seed(args.seed)
    model = make_model(train, n_users, items, args)
    opt = torch.optim.Adam(model.parameters(), lr=args.lr, weight_decay=args.wd)
    ut, it = torch.tensor(train.user.values), torch.tensor(train.i.values)
    best, best_ep, best_m = -1.0, 0, None
    for ep in range(1, args.epochs + 1):
        loss = run_epoch(model, opt, ut, it, args)
        m = evaluate(recommend(model, users_v), truth_v, K)
        print(f"epoch {ep:2d} | loss {loss:.4f} | Recall@{K} {m[f'Recall@{K}']:.4f} | NDCG@{K} {m[f'NDCG@{K}']:.4f} | Hit@{K} {m[f'Hit@{K}']:.4f}")
        if m[f"Recall@{K}"] > best:
            best, best_ep, best_m = m[f"Recall@{K}"], ep, m
        elif ep - best_ep >= args.patience:
            print("early stop")
            break
    print(f"\nBEST on validation: epoch {best_ep}, Recall@{K} {best:.4f}")
    log_result("val", args.name, best_m, best_ep)

    # phase 2 (once): retrain on TRAIN+VAL for best_ep epochs, score TEST
    if args.test:
        full = pd.concat([train, val])
        users_t, truth_t = targets(full, test)
        torch.manual_seed(args.seed)
        model = make_model(full, n_users, items, args)
        opt = torch.optim.Adam(model.parameters(), lr=args.lr, weight_decay=args.wd)
        uf, itf = torch.tensor(full.user.values), torch.tensor(full.i.values)
        for _ in range(best_ep):
            run_epoch(model, opt, uf, itf, args)
        m = evaluate(recommend(model, users_t), truth_t, K)
        print(f"\nTEST ({len(users_t):,} users): " + " | ".join(f"{k} {v:.4f}" for k, v in m.items()))
        log_result("test", args.name, m, best_ep)


if __name__ == "__main__":
    main()
