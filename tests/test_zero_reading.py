"""Lectura «sin nudos = 0» y regla conjunta de significancia."""
import numpy as np

from knotzero.core.fichas import Ficha
from knotzero.core.zero_reading import apply_zero_reading, classify_counts
from knotzero.pipeline import RunConfig, classify


def _ficha() -> Ficha:
    return Ficha(
        ficha_id="QU9999#1", quipu_id="QU9999", okr_id=None, source="corpus",
        values=np.array([10.0, np.nan, np.nan, np.nan, 5.0]),
        known=np.array([True, False, False, False, True]),
        colors=np.zeros(5, dtype=np.int32), subsidiaries=np.zeros(5, dtype=np.int32),
        group_starts=np.array([0], dtype=np.int64), group_sizes=np.array([5], dtype=np.int64),
        cord_ids=["okr:cord:1", "okr:cord:2", "okr:cord:3", "okr:cord:4", "okr:cord:5"],
    )


def test_only_intact_knotless_cords_become_zero():
    terms = {"okr:cord:2": "K", "okr:cord:3": "B", "okr:cord:4": None}
    g, converted = apply_zero_reading(_ficha(), terms)
    assert converted == 1
    assert g.known.tolist() == [True, True, False, False, True]
    assert g.values[1] == 0.0 and np.isnan(g.values[2]) and np.isnan(g.values[3])
    # la ficha original no se modifica
    assert np.isnan(_ficha().values[1])


def test_known_values_are_never_overwritten():
    terms = {"okr:cord:1": "K"}  # una cuerda con valor no puede figurar como «sin nudos»
    g, converted = apply_zero_reading(_ficha(), terms)
    assert converted == 0 and g.values[0] == 10.0


def test_counts_split_intact_damaged_unknown():
    terms = {"a": "K", "b": "U", "c": "B", "d": "R", "e": None}
    c = classify_counts(terms, set(terms))
    assert (c["intact_zero"], c["damaged_unknown"], c["no_termination_unknown"]) == (2, 2, 1)


def test_group_order_must_also_be_unlikely():
    cfg = RunConfig()
    assert classify(0.80, 0.03, 0.02, 0.95, cfg) == "compatible_fuerte"
    # el orden de las cuerdas es significativo pero el de los grupos no: no es compatible
    assert classify(0.80, 0.03, 0.20, 0.95, cfg) == "parecido_no_significativo"
    assert classify(0.65, 0.03, 0.04, None, cfg) == "compatible"
    assert classify(0.40, 0.001, 0.001, None, cfg) == "no_compatible"
