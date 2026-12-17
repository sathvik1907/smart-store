import pytest

from split import DATA, load_data

pytestmark = pytest.mark.skipif(
    not (DATA / "interactions.csv").exists(), reason="data/interactions.csv not available"
)


@pytest.fixture(scope="module")
def parts():
    return load_data()


def test_time_split_has_no_overlap(parts):
    train, val, test, _ = parts
    assert train.date.max() < val.date.min()
    assert val.date.max() < test.date.min()


def test_all_splits_non_empty(parts):
    train, val, test, _ = parts
    assert len(train) > 0 and len(val) > 0 and len(test) > 0


def test_item_indices_in_range(parts):
    train, val, test, items = parts
    for d in (train, val, test):
        assert d.i.min() >= 0
        assert d.i.max() < len(items)
