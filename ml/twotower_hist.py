import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F

from split import load_data
from metrics import evaluate
from twotower import targets, K

DAY0 = pd.Timestamp("2020-01-01")


def day_numbers(dates):
    return (dates - DAY0).dt.days.values.astype("int64")


def build_hist(fit, n_users, L):
    """Per user: the most recent L items (H, id+1, 0=padding) and their day numbers (D)."""
    d = fit.sort_values("date", kind="stable")
    rank = d.groupby("user").cumcount(ascending=False).values  # 0 = most recent
    keep = rank < L
    d, pos = d[keep], rank[keep]
    H = np.zeros((n_users, L), dtype="int64")
    D = np.zeros((n_users, L), dtype="int64")
    H[d.user.values, L - 1 - pos] = d.i.values + 1
    D[d.user.values, L - 1 - pos] = day_numbers(d.date)
    return torch.from_numpy(H), torch.from_numpy(D)


class HistTower(nn.Module):
    def __init__(self, n_items, dim, H, D, tie=False):
        super().__init__()
        self.n_items = n_items
        self.tie = tie
        self.item_emb = nn.Embedding(n_items, dim)
        self.hist_emb = nn.Embedding(n_items + 1, dim, padding_idx=0)
        nn.init.normal_(self.item_emb.weight, std=0.1)
        nn.init.normal_(self.hist_emb.weight, std=0.1)
        with torch.no_grad():
            self.hist_emb.weight[0].zero_()
        self.register_buffer("H", H)
        self.register_buffer("D", D)

    def item_vec(self, idx=None):
        if idx is None:
            idx = torch.arange(self.n_items)
        return F.normalize(self.item_emb(idx), dim=-1)

    def user_vec(self, u, exclude=None, before=None):
        h = self.H[u]
        mask = h > 0
        if before is not None:  # training: only items bought strictly before the target day
            mask = mask & (self.D[u] < before[:, None])
        if exclude is not None:  # and never the target item itself
            mask = mask & (h != (exclude + 1)[:, None])
        base = self.item_emb(h.clamp(min=1) - 1) if self.tie else self.hist_emb(h)
        e = base * mask.unsqueeze(-1)
        cnt = mask.sum(1)
        v = e.sum(1) / cnt.clamp(min=1).unsqueeze(-1)
        return F.normalize(v, dim=-1), cnt


def run_epoch(model, opt, u, i, t, args):
    model.train()
    perm = torch.randperm(len(u))
    total, n = 0.0, 0
    for s in range(0, len(u), args.bs):
        b = perm[s:s + args.bs]
        ub, ib, tb = u[b], i[b], t[b]
        uv, cnt = model.user_vec(ub, exclude=None if args.keep_repeats else ib, before=tb)
        keep = cnt > 0
        if keep.sum() < 2:
            continue
        uv, ib = uv[keep], ib[keep]
        logits = uv @ model.item_vec(ib).T / args.temp
        same = ib[:, None] == ib[None, :]
        eye = torch.eye(len(ib), dtype=torch.bool)
        logits = logits.masked_fill(same & ~eye, -1e9)
        loss = F.cross_entropy(logits, torch.arange(len(ib)))
        opt.zero_grad()
        loss.backward()
        opt.step()
        total += loss.item() * len(ib)
        n += len(ib)
    return total / max(n, 1)


@torch.no_grad()
def recommend(model, users, k=K):
    model.eval()
    iv = model.item_vec()
    out = {}
    for s in range(0, len(users), 2048):
        chunk = torch.tensor(users[s:s + 2048], dtype=torch.long)
        uv, _ = model.user_vec(chunk)  # evaluation uses the user's FULL history
        top = torch.topk(uv @ iv.T, k, dim=1).indices.numpy()
        for u, r in zip(chunk.tolist(), top):
            out[u] = r.tolist()
    return out


def train_once(fit, n_users, n_items, args, seed, val=None, epochs=None):
    """With `val`: train with early stopping. With `epochs`: train exactly that many."""
    torch.manual_seed(seed)
    H, D = build_hist(fit, n_users, args.maxlen)
    model = HistTower(n_items, args.dim, H, D, tie=args.tie)
    opt = torch.optim.Adam(model.parameters(), lr=args.lr, weight_decay=args.wd)
    u, i = torch.tensor(fit.user.values), torch.tensor(fit.i.values)
    t = torch.tensor(day_numbers(fit.date))
    if epochs is not None:
        for _ in range(epochs):
            run_epoch(model, opt, u, i, t, args)
        return model, epochs, None
    users_v, truth_v = val
    best_r, best_ep, best_m = -1.0, 0, None
    for ep in range(1, args.epochs + 1):
        loss = run_epoch(model, opt, u, i, t, args)
        m = evaluate(recommend(model, users_v), truth_v, K)
        r = m[f"Recall@{K}"]
        if args.verbose:
            print(f"  epoch {ep:2d} | loss {loss:.4f} | Recall@{K} {r:.4f} | NDCG@{K} {m[f'NDCG@{K}']:.4f}")
        if r > best_r:
            best_r, best_ep, best_m = r, ep, m
        elif ep - best_ep >= args.patience:
            break
    return model, best_ep, best_m


def summarize(ms, key):
    v = np.array([m[key] for m in ms])
    return v.mean(), v.std()


def export(model, full, items, best_ep, args):
    out = Path(__file__).parent / "artifacts"
    out.mkdir(exist_ok=True)
    with torch.no_grad():
        iv = model.item_vec().numpy().astype("float32")
        hv = (np.vstack([np.zeros((1, iv.shape[1]), "float32"), model.item_emb.weight.numpy()])
              if model.tie else model.hist_emb.weight.numpy()).astype("float32")  # row 0 = padding
    np.save(out / "item_vectors.npy", iv)
    np.save(out / "hist_embeddings.npy", hv)
    (out / "items.json").write_text(json.dumps([str(x) for x in items]))

    last = full.date.max()
    recent = full[full.date > last - pd.Timedelta(days=14)]
    pop = np.argsort(-np.bincount(recent.i.values, minlength=len(items)), kind="stable")[:100]
    (out / "popular.json").write_text(json.dumps([int(x) for x in pop]))

    meta = {"dim": args.dim, "n_items": len(items), "maxlen": args.maxlen, "epochs": best_ep,
            "temp": args.temp, "trained_through": str(last.date()), "k": K}
    (out / "meta.json").write_text(json.dumps(meta, indent=2))

    # parity check: a numpy-only scorer (what FastAPI will use) must match PyTorch
    rng = np.random.default_rng(0)
    cand = np.where((model.H > 0).sum(1).numpy() > 0)[0]
    users = rng.choice(cand, size=min(300, len(cand)), replace=False).tolist()
    torch_recs = recommend(model, users)
    same = 0
    for u in users:
        hist = model.H[u].numpy()
        hist = hist[hist > 0]
        v = hv[hist].mean(0)
        v = v / max(np.linalg.norm(v), 1e-12)
        top = np.argsort(-(iv @ v), kind="stable")[:K].tolist()
        same += top == torch_recs[u]
    print(f"Saved artifacts to {out}")
    print(f"numpy vs torch parity: {same}/{len(users)} identical top-{K} lists")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--name", default="hist")
    p.add_argument("--dim", type=int, default=64)
    p.add_argument("--temp", type=float, default=0.1)
    p.add_argument("--wd", type=float, default=0.0)
    p.add_argument("--lr", type=float, default=3e-3)
    p.add_argument("--bs", type=int, default=1024)
    p.add_argument("--maxlen", type=int, default=50)
    p.add_argument("--epochs", type=int, default=40)
    p.add_argument("--patience", type=int, default=5)
    p.add_argument("--seeds", type=int, default=2)
    p.add_argument("--verbose", action="store_true")
    p.add_argument("--keep-repeats", action="store_true", help="do not hide earlier purchases of the target item")
    p.add_argument("--tie", action="store_true", help="share one embedding table for history and targets")
    p.add_argument("--test", action="store_true", help="score TEST (final config only, once)")
    p.add_argument("--export", action="store_true", help="train on all data and save serving artifacts")
    args = p.parse_args()

    train, val, test, items = load_data()
    n_users = int(max(train.user.max(), val.user.max(), test.user.max())) + 1
    n_items = len(items)
    users_v, truth_v = targets(train, val)
    print(f"{args.name}: dim={args.dim} temp={args.temp} wd={args.wd} seeds={args.seeds} | val users {len(users_v):,}")

    ms, eps = [], []
    for seed in range(args.seeds):
        _, best_ep, m = train_once(train, n_users, n_items, args, seed, val=(users_v, truth_v))
        ms.append(m)
        eps.append(best_ep)
        print(f"seed {seed}: best epoch {best_ep} | Recall@{K} {m[f'Recall@{K}']:.4f} | NDCG@{K} {m[f'NDCG@{K}']:.4f}")
    r_m, r_s = summarize(ms, f"Recall@{K}")
    n_m, n_s = summarize(ms, f"NDCG@{K}")
    ep = int(round(np.mean(eps)))
    print(f"VALIDATION: Recall@{K} {r_m:.4f} +/- {r_s:.4f} | NDCG@{K} {n_m:.4f} +/- {n_s:.4f} | epochs {ep}")

    row = {"name": args.name, "dim": args.dim, "temp": args.temp, "wd": args.wd, "seeds": args.seeds,
           "epochs": ep, "recall_mean": round(r_m, 4), "recall_std": round(r_s, 4),
           "ndcg_mean": round(n_m, 4), "ndcg_std": round(n_s, 4)}
    path = Path(__file__).parent / "tuning_results.csv"
    pd.DataFrame([row]).to_csv(path, mode="a", header=not path.exists(), index=False)

    if args.test:
        full = pd.concat([train, val])
        users_t, truth_t = targets(full, test)
        tms = []
        for seed in range(args.seeds):
            model, _, _ = train_once(full, n_users, n_items, args, seed, epochs=ep)
            tms.append(evaluate(recommend(model, users_t), truth_t, K))
        print(f"\nTEST ({len(users_t):,} users, {args.seeds} seeds):")
        for key in tms[0]:
            mean, std = summarize(tms, key)
            print(f"  {key}: {mean:.4f} +/- {std:.4f}")

    if args.export:
        full = pd.concat([train, val, test])
        model, _, _ = train_once(full, n_users, n_items, args, 0, epochs=ep)
        export(model, full, items, ep, args)


if __name__ == "__main__":
    main()
