import pandas as pd
import pytest

from split import DATA

pytestmark = pytest.mark.skipif(
    not (DATA / "attributes.csv").exists() or not (DATA / "products.csv").exists(),
    reason="attributes.csv not generated",
)


def _load():
    a = pd.read_csv(DATA / "attributes.csv", dtype={"externalId": str})
    p = pd.read_csv(DATA / "products.csv", dtype={"externalId": str})
    return a, p


def test_attributes_cover_every_product_once():
    a, p = _load()
    assert a.externalId.is_unique
    assert set(a.externalId) == set(p.externalId)


def test_most_products_have_a_known_type_and_colour():
    a, _ = _load()
    assert (a.productType != "Unknown").mean() >= 0.98
    assert (a.colour != "Unknown").mean() >= 0.95


def test_missing_colours_use_one_spelling():
    a, _ = _load()
    assert not a.colour.str.lower().eq("undefined").any()
