import numpy as np


def recall_at_k(recs, rel, k):
    return len(set(recs[:k]) & rel) / len(rel)


def hit_at_k(recs, rel, k):
    return 1.0 if set(recs[:k]) & rel else 0.0


def ndcg_at_k(recs, rel, k):
    dcg = sum(1.0 / np.log2(r + 2) for r, it in enumerate(recs[:k]) if it in rel)
    idcg = sum(1.0 / np.log2(r + 2) for r in range(min(len(rel), k)))
    return dcg / idcg


def ap_at_k(recs, rel, k):
    hits, score = 0, 0.0
    for r, it in enumerate(recs[:k]):
        if it in rel:
            hits += 1
            score += hits / (r + 1)
    return score / min(len(rel), k)


def evaluate(recs_by_user, truth_by_user, k=12):
    """recs_by_user: {user: ranked list of item idx}; truth_by_user: {user: set of item idx}."""
    rows = []
    for u, recs in recs_by_user.items():
        rel = truth_by_user[u]
        recs = list(recs)
        rows.append((
            recall_at_k(recs, rel, k),
            ndcg_at_k(recs, rel, k),
            ap_at_k(recs, rel, k),
            hit_at_k(recs, rel, k),
        ))
    m = np.mean(rows, axis=0)
    return {f"Recall@{k}": m[0], f"NDCG@{k}": m[1], f"MAP@{k}": m[2], f"Hit@{k}": m[3]}


if __name__ == "__main__":
    # sanity check with hand-computed values
    recs, rel = [1, 2, 3], {2, 5}
    print("recall", round(recall_at_k(recs, rel, 3), 4), "(expected 0.5)")
    print("ndcg  ", round(ndcg_at_k(recs, rel, 3), 4), "(expected 0.3869)")
    print("ap    ", round(ap_at_k(recs, rel, 3), 4), "(expected 0.25)")
