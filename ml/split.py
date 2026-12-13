from pathlib import Path
import numpy as np
import pandas as pd

DATA = Path(__file__).resolve().parents[1] / "data"


def load_data(test_days=7, val_days=7):
    """Return train, val, test dataframes (time-based) and the item id array.

    Column 'i' is a compact integer item index (0..n_items-1).
    """
    df = pd.read_csv(DATA / "interactions.csv", dtype={"externalId": str}, parse_dates=["date"])
    items = np.sort(df.externalId.unique())
    item2idx = {it: i for i, it in enumerate(items)}
    df["i"] = df.externalId.map(item2idx).astype("int64")

    last = df.date.max()
    test_start = last - pd.Timedelta(days=test_days - 1)
    val_start = test_start - pd.Timedelta(days=val_days)

    train = df[df.date < val_start].copy()
    val = df[(df.date >= val_start) & (df.date < test_start)].copy()
    test = df[df.date >= test_start].copy()
    return train, val, test, items


if __name__ == "__main__":
    train, val, test, items = load_data()
    for name, d in [("train", train), ("val", val), ("test", test)]:
        print(f"{name:5s}: {len(d):>8,} rows | {d.user.nunique():>6,} users | "
              f"{d.date.min().date()} -> {d.date.max().date()}")
    warm = set(test.user) & set(train.user)
    print(f"items: {len(items):,}")
    print(f"test users who also appear in train (warm): {len(warm):,} of {test.user.nunique():,}")
