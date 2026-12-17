import json
from pathlib import Path

import pytest

from look_rules import COMPLEMENT

ART = Path(__file__).resolve().parents[1] / "artifacts"
pytestmark = pytest.mark.skipif(
    not (ART / "look.json").exists() or not (ART / "items.json").exists(), reason="look artifact missing"
)


@pytest.fixture(scope="module")
def look():
    doc = json.loads((ART / "look.json").read_text())
    items = json.loads((ART / "items.json").read_text())
    return doc, items, {x: i for i, x in enumerate(items)}


def test_neighbors_are_complementary_distinct_and_exclude_self(look):
    doc, _, idx = look
    names, cat = doc["categories"], doc["cat"]
    assert doc["neighbors"]
    for ext, rows in doc["neighbors"].items():
        a = names[cat[idx[ext]]]
        got = [r[0] for r in rows]
        assert ext not in got
        assert len(set(got)) == len(got)
        assert len(rows) <= doc["k"]
        for other, flag in rows:
            assert names[cat[idx[other]]] in COMPLEMENT[a]
            assert flag in (0, 1)


def test_categories_without_a_rule_have_no_row(look):
    doc, items, idx = look
    names, cat = doc["categories"], doc["cat"]
    for ext in items:
        if names[cat[idx[ext]]] not in COMPLEMENT:
            assert ext not in doc["neighbors"]


def test_service_endpoint(look):
    from fastapi.testclient import TestClient
    import service
    doc, _, _ = look
    ext = next(iter(doc["neighbors"]))
    c = TestClient(service.app)
    body = c.get(f"/look/{ext}", params={"k": 4}).json()
    assert 1 <= len(body["items"]) <= 4
    assert len(body["sources"]) == len(body["items"])
    assert set(body["sources"]) <= {"basket", "popular"}
    assert ext not in body["items"]
    assert c.get("/look/not-an-item").status_code == 404
