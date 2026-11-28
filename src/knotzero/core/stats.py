"""Corrección por comparaciones múltiples y E-values."""
from __future__ import annotations

import numpy as np


def benjamini_hochberg(p: np.ndarray) -> np.ndarray:
    """q-valores de Benjamini & Hochberg (1995), monótonos y acotados en [0, 1]."""
    p = np.asarray(p, dtype=float)
    m = p.size
    if m == 0:
        return p
    order = np.argsort(p)
    ranked = p[order] * m / np.arange(1, m + 1)
    q = np.minimum.accumulate(ranked[::-1])[::-1]
    out = np.empty(m)
    out[order] = np.clip(q, 0, 1)
    return out


def e_values(p: np.ndarray) -> np.ndarray:
    """Número esperado de fichas con un puntaje igual o mejor sólo por azar (p * m).

    Es la lectura de un E-value de BLAST: E = 0.05 significa que en todo el corpus
    esperaríamos 0.05 coincidencias así de buenas por pura casualidad.
    """
    p = np.asarray(p, dtype=float)
    return p * p.size
