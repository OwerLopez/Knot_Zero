"""El Laboratorio de estructuras da los mismos números en Python y en el navegador."""
import json
from pathlib import Path

import numpy as np
import pytest

from knotzero.core.fichas import Ficha
from knotzero.core.stats import benjamini_hochberg
from knotzero.core.structure import Pattern, mulberry32, permutation_p, score_structure, search, seed_for

CASES = json.loads((Path(__file__).parent / "fixtures" / "structure_cases.json").read_text(encoding="utf-8"))


def ficha(groups, fid="QU9000#1") -> Ficha:
    flat = [v for g in groups for v in g]
    sizes = np.array([len(g) for g in groups], dtype=np.int64)
    starts = np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int64)
    vals = np.array([np.nan if v is None else float(v) for v in flat])
    return Ficha(ficha_id=fid, quipu_id=fid.split("#")[0], okr_id=None, source="test", values=vals,
                 known=~np.isnan(vals), colors=np.full(len(flat), -1, dtype=np.int32),
                 subsidiaries=np.zeros(len(flat), dtype=np.int32), group_starts=starts, group_sizes=sizes)


def pattern(p: dict) -> Pattern:
    return Pattern(targets=tuple(p["targets"]), scale=p["scale"], sigma=p["sigma"],
                   min_completeness=p["minCompleteness"], total_cord=p["totalCord"], horizon=p["horizon"])


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_parity_with_browser_engine(case):
    f, pat, exp = ficha(case["groups"], case["id"]), pattern(case["pattern"]), case["expected"]
    hit = score_structure(f, pat)
    assert hit["score"] == pytest.approx(exp["score"], abs=1e-12)
    assert hit["window"] == exp["window"]
    assert hit["sums"] == exp["sums"]
    assert hit["partial"] == exp["partial"]
    assert (hit["total"] is None) == (exp["total"] is None)
    if exp["total"]:
        assert hit["total"]["pos"] == exp["total"]["pos"] and hit["total"]["value"] == exp["total"]["value"]
    # mismo generador y misma semilla: el p coincide exactamente
    assert permutation_p(f, pat, hit["score"], case["n_perm"], seed_for(case["id"], case["seed"])) == exp["p"]


def test_generator_matches_reference_values():
    # mulberry32(1): primeros valores conocidos de la implementación de referencia en JavaScript
    r = mulberry32(1)
    assert [r() for _ in range(3)] == pytest.approx([0.6270739406, 0.0027357212, 0.5274470400], abs=1e-10)


def test_absent_is_not_zero_and_proportions_are_scale_free():
    pat = Pattern(targets=(800, 700), sigma=0.1, min_completeness=0.5)
    assert score_structure(ficha([[40, 40], [30, 40]]), pat)["score"] == pytest.approx(1)
    hit = score_structure(ficha([[400, None], [300, 400]]), pat)
    assert hit["sums"][0] == 400 and hit["partial"] == [True, False] and hit["completeness"] == 0.75
    assert score_structure(ficha([[None, None], [None, 400]]), pat) is None


def test_reading_is_left_to_right():
    pat = Pattern(targets=(100, 300), sigma=0.1, min_completeness=0.5)
    assert score_structure(ficha([[300], [100]]), pat)["score"] < 0.01


def test_search_contract_and_bh():
    fichas = [ficha(c["groups"], c["id"]) for c in CASES]
    res = search(fichas, Pattern(targets=(2, 1), sigma=0.3, min_completeness=0.5), n_perm=49, seed=7)
    ps = [e["p"] for e in res["entries"]]
    assert [e["q"] for e in res["entries"]] == pytest.approx(list(benjamini_hochberg(np.array(ps))))
    assert all(1 / 50 <= p <= 1 for p in ps)
    assert res["eligible"] == len(res["entries"]) <= res["examined"]
    with pytest.raises(ValueError):
        search(fichas, Pattern(targets=(5,)))
