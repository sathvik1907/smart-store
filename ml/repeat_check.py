from split import load_data
train, val, test, items = load_data()
seen = set(zip(train.user, train.i))
warm = val[val.user.isin(set(train.user))]
rep = sum((u, i) in seen for u, i in zip(warm.user, warm.i))
print(f"warm val purchases: {len(warm):,} | already bought in train: {rep:,} ({rep/len(warm):.1%})")
