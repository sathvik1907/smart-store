from pathlib import Path

import pandas as pd

DATA = Path(__file__).resolve().parents[1] / "data"
prods = pd.read_csv(DATA / "products.csv", dtype={"externalId": str})
arts = pd.read_csv(DATA / "articles.csv.zip", dtype={"article_id": str})
arts["externalId"] = arts.article_id.str.lstrip("0")
a = arts.drop_duplicates("externalId").set_index("externalId")
pop = pd.read_csv(DATA / "interactions.csv", dtype={"externalId": str}).externalId.value_counts()


def clean(s):
    # H&M uses both "Unknown" and "undefined" for missing values; keep one spelling
    return s.fillna("Unknown").replace({"undefined": "Unknown", "Undefined": "Unknown"})


out = pd.DataFrame({"externalId": prods.externalId.drop_duplicates()})
out["productType"] = clean(out.externalId.map(a.product_type_name))
out["colour"] = clean(out.externalId.map(a.perceived_colour_master_name))
out["colourGroup"] = clean(out.externalId.map(a.colour_group_name))
out["popularity"] = out.externalId.map(pop).fillna(0).astype(int)  # only used to order search results
out.to_csv(DATA / "attributes.csv", index=False)

print(f"wrote {len(out):,} rows to {DATA / 'attributes.csv'}")
print("product types:", out.productType.nunique(), "| colours:", out.colour.nunique())
print("unknown type:", int((out.productType == "Unknown").sum()), "| unknown colour:", int((out.colour == "Unknown").sum()))
