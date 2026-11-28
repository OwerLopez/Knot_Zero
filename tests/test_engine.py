"""Pruebas del motor con fichas sintéticas (no requieren descargar el corpus)."""
from __future__ import annotations

import numpy as np
import pytest

from knotzero.core.blast import QuipuBlast, interval_similarity
from knotzero.core.fichas import Ficha
from knotzero.core.motif import Interval, derive_motif
from knotzero.core.null import cord_permutation_null
from knotzero.core.stats import benjamini_hochberg

# Ficha de Huánuco QU1001 transcrita de la ficha oficial (28 cuerdas, 26 colgantes)
HUANUCO_VALUES = [400, 400, 150, 150, 200, 200, 120, 60, 120, 60, 400, 40, 240, 40, 40, 40,
                  60, 40, 40, 40, 40, 68, 40, 40, 500, 500]
HUANUCO_COLORS = ["W", "W:KB", "KB", "KB", "W", "W", "AB", "AB", "AB", "AB", "W", "W", "AB",
                  "W", "W", "W", "W", "AB", "W", "W", "W", "BL", "GG", "GG", "W", "W:KB"]
HUANUCO_GROUP_SIZES = [2, 4, 6, 9, 3, 1, 1]


def make_ficha(values, colors, sizes, subs=None, fid="T#1") -> Ficha:
    vocab: dict[str, int] = {}
    vals = np.array([np.nan if v is None else v for v in values], dtype=float)
    sizes = np.array(sizes, dtype=np.int64)
    return Ficha(
        ficha_id=fid, quipu_id=fid.split("#")[0], okr_id=None, source="test",
        values=vals, known=~np.isnan(vals),
        colors=np.array([vocab.setdefault(c, len(vocab)) for c in colors], dtype=np.int32),
        subsidiaries=np.array(subs if subs is not None else [0] * len(values), dtype=np.int32),
        group_sizes=sizes, group_starts=np.r_[0, np.cumsum(sizes)[:-1]].astype(np.int64),
    )


@pytest.fixture(scope="module")
def huanuco() -> Ficha:
    subs = [0] * 26
    subs[2] = subs[3] = 1  # subsidiarias 3.1 y 4.1
    return make_ficha(HUANUCO_VALUES, HUANUCO_COLORS, HUANUCO_GROUP_SIZES, subs, "QU1001#1")


@pytest.fixture(scope="module")
def engine(huanuco) -> QuipuBlast:
    return QuipuBlast(derive_motif(huanuco))


def test_motif_reproduces_model_totals(huanuco):
    m = derive_motif(huanuco)
    assert m.reference["block_state"] == 2000
    assert m.reference["block_local"] == 1880  # asimetría real: no se fuerza a 2000
    assert m.balance_with_c.lo == pytest.approx(0.94)
    assert m.color_echo and m.b1_has_subsidiaries


def test_reference_is_found_perfectly(engine, huanuco):
    hit = engine.explain(huanuco, top=1)[0]
    assert hit["groups"] == [0, 1, 2, 3]
    assert hit["c_positions"] == [24, 25]
    assert hit["raw_score"] == pytest.approx(1.0, abs=1e-6)


def test_scale_invariance(engine, huanuco):
    scaled = make_ficha([v * 7 for v in HUANUCO_VALUES], HUANUCO_COLORS, HUANUCO_GROUP_SIZES,
                        list(huanuco.subsidiaries))
    a = engine.explain(huanuco, 1)[0]["raw_score"]
    b = engine.explain(scaled, 1)[0]["raw_score"]
    assert a == pytest.approx(b)


def test_missing_is_not_zero(engine):
    """Un valor ausente reduce la completitud y marca la suma como cota inferior."""
    vals: list[int | None] = list(HUANUCO_VALUES)
    vals[3] = None
    f = make_ficha(vals, HUANUCO_COLORS, HUANUCO_GROUP_SIZES)
    hit = engine.explain(f, 1)[0]
    assert hit["completeness"] < 1.0
    assert hit["sums_are_lower_bounds"] is True
    assert 3 in hit["missing_positions"]


def test_interval_similarity_shape():
    iv = Interval(0.9, 1.0)
    s = interval_similarity(np.array([0.95, 1.0, 0.9 * np.exp(-0.1), np.nan, 0.0]), iv, 0.1)
    assert s[0] == 1 and s[1] == 1
    assert s[2] == pytest.approx(np.exp(-0.5))
    assert s[3] == 0 and s[4] == 0


def test_reference_beats_its_shuffles(engine, huanuco):
    nr = cord_permutation_null(engine, huanuco, n_perm=199, seed=1)
    assert nr.p_value <= 0.01
    assert nr.p_value > 0  # Phipson & Smyth: nunca cero


def test_benjamini_hochberg_known_values():
    p = np.array([0.01, 0.04, 0.03, 0.20])
    q = benjamini_hochberg(p)
    np.testing.assert_allclose(q, [0.04, 0.0533333, 0.0533333, 0.20], rtol=1e-5)
    assert np.all(q >= p)
