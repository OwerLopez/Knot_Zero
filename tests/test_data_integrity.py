"""Pruebas sobre los DATOS REALES y los RESULTADOS (se omiten si no se corrió `knotzero all`).

Blindaje: reproducen el ejemplo de la guía oficial (KH0002), la ficha de Huánuco y verifican
que cada número publicado en el ranking se puede recalcular desde el lakehouse.
"""
import json

import numpy as np
import pytest

from knotzero.config import PATHS

pytestmark = pytest.mark.skipif(not PATHS.lakehouse.exists(), reason="requiere `knotzero all`")


@pytest.fixture(scope="module")
def con():
    from knotzero.data.lakehouse import connect

    with connect(read_only=True) as c:
        yield c


@pytest.fixture(scope="module")
def results():
    path = PATHS.artifacts / "results.json"
    if not path.exists():
        pytest.skip("requiere `knotzero analyze`")
    return json.loads(path.read_text(encoding="utf-8"))


# --- guía oficial "Cómo reconstruir un quipu" (QU0001 / KH0002) -------------------------------
def test_guide_example_kh0002_cord_counts(con):
    rows = con.execute(
        "SELECT level, COUNT(*) FROM silver.cord WHERE quipu_id='QU0001' AND record_index=1 GROUP BY 1"
    ).fetchall()
    assert dict(rows) == {1: 14, 2: 16, 3: 1}  # "31 cuerdas: 14 de nivel 1, 16 de nivel 2 y 1 de nivel 3"


def test_guide_example_kh0002_top_cords_and_children(con):
    tops = con.execute(
        "SELECT recorded_order FROM silver.cord WHERE quipu_id='QU0001' AND level=1 "
        "AND okr_classification='T' ORDER BY 1"
    ).fetchall()
    assert [r[0] for r in tops] == [7, 14]  # "#7 y #14 tienen clasificación T"
    c2 = con.execute(
        "SELECT cord_id, value FROM silver.cord WHERE quipu_id='QU0001' AND level=1 AND recorded_order=2"
    ).fetchone()
    assert c2[1] == 39
    kids = con.execute(
        "SELECT recorded_order, value FROM silver.cord WHERE parent_cord_id=? ORDER BY recorded_order", [c2[0]]
    ).fetchall()
    assert kids == [(1, 2), (2, 1)]  # "hijas con orden local #1 y #2 y valores 2 y 1"


def test_guide_example_kh0002_group_spacing(con):
    rows = con.execute(
        "SELECT first_position, last_position, spacing_after_cm FROM gold.cord_group "
        "WHERE ficha_id='QU0001#1' ORDER BY group_idx"
    ).fetchall()
    assert [(a + 1, b + 1) for a, b, _ in rows] == [(1, 6), (7, 7), (8, 13), (14, 14)]
    assert [s for _, _, s in rows] == [0.0, 6.5, 0.0, 40.0]  # ceros registrados se conservan


# --- ficha de Huánuco ----------------------------------------------------------------------------
def test_huanuco_reference_matches_official_sheet(con):
    rows = con.execute(
        "SELECT group_idx, known_sum, n_cords FROM gold.cord_group WHERE ficha_id='QU1001#1' ORDER BY 1"
    ).fetchall()
    assert [r[1] for r in rows] == [800, 700, 800, 580, 148, 500, 500]
    assert [r[2] for r in rows] == [2, 4, 6, 9, 3, 1, 1]
    subs = con.execute(
        "SELECT value FROM silver.cord WHERE quipu_id='QU1001' AND level=2 ORDER BY value"
    ).fetchall()
    assert [s[0] for s in subs] == [10, 20]  # 3.1 y 4.1, fuera de los subtotales


# --- calidad de datos ----------------------------------------------------------------------------
def test_values_agree_with_knots(con):
    counts = dict(con.execute("SELECT status, COUNT(*) FROM gold.knot_check GROUP BY 1").fetchall())
    assert counts.get("discrepancia", 0) == 0
    assert counts["verificado"] == 24_802
    assert counts.get("sin_nudos_aceptados", 0) == 0


def test_missing_values_are_never_zero(con):
    zero_unknown = con.execute(
        "SELECT COUNT(*) FROM gold.pendant WHERE NOT value_known AND value IS NOT NULL"
    ).fetchone()[0]
    assert zero_unknown == 0


# --- resultados publicados ----------------------------------------------------------------------
def test_ranking_is_consistent(results):
    cands = results["candidates"]
    assert [c["rank"] for c in cands] == list(range(1, len(cands) + 1))
    assert all(c["quipu_id"] != "QU1001" for c in cands)  # la referencia no compite
    for c in cands:
        assert 0 < c["p_cords"] <= 1 and 0 < c["p_groups"] <= 1
        assert c["q_cords"] >= c["p_cords"] - 1e-12
    assert results["candidates"][0]["status"] == "compatible_fuerte"


def test_published_sums_are_recomputable(con, results):
    """Cada suma del top 10 se recalcula desde gold.pendant (nadie la escribió a mano)."""
    for c in results["candidates"][:10]:
        vals = con.execute(
            "SELECT position, value FROM gold.pendant WHERE ficha_id=? ORDER BY position", [c["ficha_id"]]
        ).fetchall()
        v = np.array([np.nan if x is None else x for _, x in vals], dtype=float)
        h = c["hit"]
        for role, (a, b) in zip(("A1", "B1", "A2", "B2"), h["group_positions"], strict=True):
            assert np.nansum(v[a:b + 1]) == pytest.approx(h["known_sums"][role])
        if h["c_positions"]:
            for role, p in zip(("C1", "C2"), h["c_positions"], strict=True):
                expected = None if np.isnan(v[p]) else v[p]
                assert h["known_sums"][role] == (pytest.approx(expected) if expected is not None else None)


def test_corpus_level_null_beats_chance(results):
    cn = results["corpus_null"]["0.60"]
    assert cn["real"] > cn["null_max"]
