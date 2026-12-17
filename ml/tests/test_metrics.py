import pytest

from metrics import ap_at_k, evaluate, hit_at_k, ndcg_at_k, recall_at_k


def test_hand_computed_values():
    recs, rel = [1, 2, 3], {2, 5}
    assert recall_at_k(recs, rel, 3) == pytest.approx(0.5)
    assert ndcg_at_k(recs, rel, 3) == pytest.approx(0.3869, abs=1e-4)
    assert ap_at_k(recs, rel, 3) == pytest.approx(0.25)


def test_perfect_ranking_scores_one():
    recs, rel = [1, 2], {1, 2}
    assert recall_at_k(recs, rel, 2) == 1.0
    assert ndcg_at_k(recs, rel, 2) == pytest.approx(1.0)
    assert ap_at_k(recs, rel, 2) == pytest.approx(1.0)
    assert hit_at_k(recs, rel, 2) == 1.0


def test_no_hits_scores_zero():
    recs, rel = [7, 8, 9], {1}
    assert recall_at_k(recs, rel, 3) == 0.0
    assert ndcg_at_k(recs, rel, 3) == 0.0
    assert ap_at_k(recs, rel, 3) == 0.0
    assert hit_at_k(recs, rel, 3) == 0.0


def test_higher_rank_scores_better_ndcg():
    rel = {1}
    assert ndcg_at_k([1, 9, 8, 7], rel, 4) > ndcg_at_k([9, 8, 7, 1], rel, 4)


def test_hits_beyond_k_are_ignored():
    assert recall_at_k([5, 6, 1], {1}, 2) == 0.0


def test_evaluate_averages_over_users():
    out = evaluate({1: [1, 2], 2: [3, 4]}, {1: {1, 2}, 2: {9}}, k=2)
    assert out["Recall@2"] == pytest.approx(0.5)
    assert out["Hit@2"] == pytest.approx(0.5)
