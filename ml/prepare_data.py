from pathlib import Path
import numpy as np
import pandas as pd

DATA = Path(__file__).resolve().parents[1] / "data"
SINCE = "2020-07-01"        # keep only recent purchases (data ends 2020-09-22)
N_USERS = 30_000
N_ITEMS = 6_000
MIN_USER_INTERACTIONS = 3
rng = np.random.default_rng(42)


def find(name):
    for p in (DATA / name, DATA / f"{name}.zip"):
        if p.exists():
            return p
    raise SystemExit(f"Missing {name} in {DATA}")


print("Reading articles...")
arts = pd.read_csv(find("articles.csv"))

print("Reading transactions in chunks (this takes a few minutes)...")
parts = []
for ch in pd.read_csv(
    find("transactions_train.csv"),
    usecols=["t_dat", "customer_id", "article_id", "price"],
    chunksize=2_000_000,
):
    ch = ch[ch.t_dat >= SINCE]
    if len(ch):
        parts.append(ch)
tx = pd.concat(parts, ignore_index=True)
print(f"Transactions since {SINCE}: {len(tx):,}")

# compact integer ids instead of 64-char hashes
tx["user"] = tx.customer_id.factorize()[0]
tx = tx.drop(columns="customer_id")

# sample users who have enough history
counts = tx.groupby("user").size()
eligible = counts[counts >= MIN_USER_INTERACTIONS].index.to_numpy()
chosen = rng.choice(eligible, size=min(N_USERS, len(eligible)), replace=False)
tx = tx[tx.user.isin(chosen)]

# keep the most popular items, then drop users who fell below the minimum
top_items = tx.article_id.value_counts().head(N_ITEMS).index
tx = tx[tx.article_id.isin(top_items)]
counts = tx.groupby("user").size()
tx = tx[tx.user.isin(counts[counts >= MIN_USER_INTERACTIONS].index)].copy()
tx["user"] = tx.user.factorize()[0]

# products table (matches the columns seed.js expects)
mean_price = tx.groupby("article_id").price.mean()
items = tx.article_id.unique()
a = arts[arts.article_id.isin(items)].copy()
a["externalId"] = a.article_id.astype(str)
a["title"] = a.prod_name.str.title() + " - " + a.colour_group_name
a["category"] = a.product_group_name
# H&M prices are anonymised/normalised, so scale them to look like dollars
a["price"] = (a.article_id.map(mean_price) * 1000).round(2).clip(lower=1)
a["description"] = a.detail_desc.fillna("")
a["imageUrl"] = "https://picsum.photos/seed/" + a.externalId + "/400/500"  # real images come later
a[["externalId", "title", "category", "price", "description", "imageUrl"]].to_csv(
    DATA / "products.csv", index=False
)

# interactions table for the recommenders
inter = tx.rename(columns={"t_dat": "date"})
inter["externalId"] = inter.article_id.astype(str)
inter = inter.sort_values("date")[["user", "externalId", "date"]]
inter.to_csv(DATA / "interactions.csv", index=False)

n_u, n_i, n_r = inter.user.nunique(), inter.externalId.nunique(), len(inter)
print(f"products.csv: {len(a):,} products")
print(f"interactions.csv: {n_r:,} rows, {n_u:,} users, {n_i:,} items")
print(f"Density: {n_r / (n_u * n_i):.4%}")
