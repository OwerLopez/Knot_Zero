"""Las herramientas MCP responden con datos del motor (se omiten sin datos locales)."""
import pytest

from knotzero.config import PATHS

pytestmark = pytest.mark.skipif(
    not PATHS.lakehouse.exists() or not (PATHS.artifacts / "results.json").exists(),
    reason="requiere `knotzero all`",
)


def test_mcp_tools_roundtrip():
    from knotzero import mcp_server as m

    sig = m.signature()
    assert sig["reference"]["block_state"] == 2000
    top = m.top_candidates(3)
    assert [t["rank"] for t in top] == [1, 2, 3]
    scan = m.scan_ficha("QU1001", top=1)
    assert scan["hits"][0]["raw_score"] == pytest.approx(1.0, abs=1e-6)
    by_kh = m.scan_ficha(top[0]["okr_id"], top=1)
    assert by_kh["ficha_id"] == top[0]["ficha_id"]
    perm = m.permutation_test("QU1001", n_perm=99)
    assert perm["p_value"] <= 0.02
