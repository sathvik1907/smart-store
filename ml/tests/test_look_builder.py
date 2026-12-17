import numpy as np
import pandas as pd
import pytest

pytest.importorskip("scipy")
from build_look import fit_look  # noqa: E402
from look_rules import allowed_table  # noqa: E402

NAMES = ["Garment Lower body", "Garment Upper body"]
CAT = np.array([1, 0, 0, 1])  # items: 0 upper, 1 lower, 2 lower, 3 upper


def _fit():
    d = pd.Timestamp("2020-09-01")
    rows = [(0, 0, d), (0, 1, d), (1, 0, d), (1, 1, d), (2, 3, d), (2, 2, d)]
    return pd.DataFrame(rows, columns=["user", "i", "date"])


def test_look_uses_co_purchases_and_only_complementary_categories():
    model = fit_look(_fit(), 4, CAT, allowed_table(NAMES), shrink=0, k=2)
    nb = model["nbrs"][0]
    assert nb[0] == (1, True)                      # bought together twice
    assert all(j in (1, 2) for j, _ in nb)         # lower body only for an upper-body item
    assert 0 not in [j for j, _ in nb]             # never itself
    assert nb[1] == (2, False)                     # padded from recent popularity, flagged as such


def test_shrinkage_lowers_scores_but_keeps_the_order_of_better_supported_pairs():
    d = pd.Timestamp("2020-09-01")
    rows = [(0, 0, d), (0, 1, d), (1, 0, d), (1, 1, d), (2, 0, d), (2, 2, d)]
    fit = pd.DataFrame(rows, columns=["user", "i", "date"])
    model = fit_look(fit, 4, CAT, allowed_table(NAMES), shrink=5, k=2)
    assert model["nbrs"][0][0][0] == 1             # item 1 (2 co-purchases) beats item 2 (1)
