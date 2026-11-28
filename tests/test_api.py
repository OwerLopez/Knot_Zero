"""Pruebas de la API (se omiten si aún no se corrió el pipeline local)."""
import pytest

from knotzero.config import PATHS

pytestmark = pytest.mark.skipif(
    not (PATHS.artifacts / "results.json").exists() or not PATHS.lakehouse.exists(),
    reason="requiere `knotzero all` (datos locales)",
)


@pytest.fixture(scope="module")
def client():
    from fastapi.testclient import TestClient

    from knotzero.api.app import app

    return TestClient(app)


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["results"] is True


def test_candidates_are_ranked(client):
    c = client.get("/api/candidates?limit=5").json()
    assert [x["rank"] for x in c] == [1, 2, 3, 4, 5]


def test_live_scan_finds_reference(client):
    hit = client.get("/api/fichas/QU1001/scan?top=1").json()["hits"][0]
    assert hit["groups"] == [0, 1, 2, 3] and hit["raw_score"] > 0.999


def test_unknown_ficha_is_404(client):
    assert client.get("/api/fichas/QU9999/scan").status_code == 404
