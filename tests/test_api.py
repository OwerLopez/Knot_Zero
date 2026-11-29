"""Pruebas de la API (se omiten si aún no se corrió el pipeline local)."""
from io import BytesIO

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



def test_non_evaluable_ficha_has_no_permutation_p_value(client):
    response = client.post("/api/fichas/QU0002/permutation", json={"n_perm": 99})
    assert response.status_code == 422
    assert response.json()["detail"]["status"] == "no_evaluable"


def test_measured_record_keeps_official_lengths_and_spans(client):
    response = client.get("/api/fichas/QU0477%231/measured")
    assert response.status_code == 200
    record = response.json()
    c = record["cords"][0]
    span = next(span for span in record["spans"] if span["id"] == c["group_id"])
    assert record["okr_id"] == "KH0492"
    assert record["primaries"][0]["length"] == 94
    assert len(record["cords"]) == 176
    assert c["attach"] == 0 and (span["start"], span["end"]) == (4.5, 5)
    assert sum(g["position"] is not None for c in record["cords"] for g in c["knot_groups"]) == 306


def test_replica_is_not_assigned_physical_measurements(client):
    response = client.get("/api/fichas/QU1001/measured")
    assert response.status_code == 200
    assert response.json() == {
        "ficha_id": "QU1001#1", "available": False, "reason": "reference_has_no_measurements",
    }


def test_evidence_pdf_reports_observed_window_and_candidate_identity(client):
    from pypdf import PdfReader

    response = client.get("/api/fichas/QU0477%231/evidence.pdf")
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    doc = PdfReader(BytesIO(response.content))
    text = "\n".join(page.extract_text() for page in doc.pages)
    assert "QU0477 / KH0492" in text and "Incahuasi" in text
    assert "okr:cord:3052488" in text and "Permutación de cuerdas" in text
    assert response.headers["content-disposition"] == 'attachment; filename="knotzero-QU0477-1.pdf"'


def test_ask_forwards_conversation_history(client, monkeypatch):
    """El chat flotante envía el historial; la API lo valida y lo pasa al asistente."""
    from knotzero.ai import assistant as mod

    seen = {}

    class Fake:
        def ask(self, question, ficha_id=None, history=None):
            seen.update(question=question, ficha_id=ficha_id, history=history)
            return mod.Answer(question, "ok", [], {"ok": True, "checked": 0}, [], None)

    monkeypatch.setattr(mod, "get_assistant", lambda: Fake())
    body = {"question": "¿Y el segundo bloque?", "ficha_id": "QU0477#1",
            "history": [{"role": "user", "content": "Explica el bloque 1"},
                        {"role": "assistant", "content": "El bloque 1 es (944 + 681) + 518."}]}
    r = client.post("/api/ask", json=body)
    assert r.status_code == 200 and r.json()["answer"] == "ok"
    assert seen["history"][1] == {"role": "assistant", "content": "El bloque 1 es (944 + 681) + 518."}
    bad = client.post("/api/ask", json={**body, "history": [{"role": "system", "content": "x"}]})
    assert bad.status_code == 422


def test_structure_search_query_by_example(client):
    # el patrón de bloques de la ficha de Huánuco, buscado en el corpus (sin la referencia)
    r = client.post("/api/structure", json={"targets": [800, 700, 800, 580], "n_perm": 99, "limit": 10})
    assert r.status_code == 200
    body = r.json()
    assert body["eligible"] >= len(body["entries"]) > 0
    assert all(e["ficha_id"] != "QU1001#1" for e in body["entries"])
    scores = [e["score"] for e in body["entries"]]
    assert scores == sorted(scores, reverse=True)
    assert all(1 / 100 <= e["p"] <= e["q"] + 1e-12 <= 1 + 1e-12 for e in body["entries"])  # BH: q ≥ p
    from knotzero.api.app import _results
    assert body["seed"] == _results()["meta"]["config"]["seed"]  # misma semilla que la web
    assert client.post("/api/structure", json={"targets": [800]}).status_code == 422
