import numpy as np

UPPER, LOWER, FULL = "Garment Upper body", "Garment Lower body", "Garment Full body"
SHOES, ACC, BAGS = "Shoes", "Accessories", "Bags"

# category -> categories that complete a look with it. Categories not listed get no recommendations.
COMPLEMENT = {
    UPPER: [LOWER, SHOES, ACC, BAGS],
    LOWER: [UPPER, SHOES, ACC, BAGS],
    FULL: [SHOES, ACC, BAGS],
    SHOES: [UPPER, LOWER, FULL],
    ACC: [UPPER, LOWER, FULL],
    BAGS: [UPPER, LOWER, FULL],
}


def allowed_table(names):
    """allowed[a, b] is True when category b completes a look with category a."""
    idx = {n: i for i, n in enumerate(names)}
    t = np.zeros((len(names), len(names)), dtype=bool)
    for a, bs in COMPLEMENT.items():
        if a in idx:
            for b in bs:
                if b in idx:
                    t[idx[a], idx[b]] = True
    return t
