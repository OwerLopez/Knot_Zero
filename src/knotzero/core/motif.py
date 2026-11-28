"""Firma de Huánuco derivada de la ficha de referencia QU1001 (no se escribe a mano).

Según la guía del modelo (bases del reto):
  tramo estatal = cuerdas 1–2 (A1) + 3–6 (B1) + 25 (C1)  -> 800 + 700 + 500 = 2000
  tramo local   = cuerdas 7–12 (A2) + 13–21 (B2) + 26 (C2) -> 800 + 580 + 500 = 1880

La firma se expresa en PROPORCIONES (invariante a escala) con intervalos objetivo que
contienen tanto la hipótesis (bloques de 2000/2000) como lo que realmente registra la
ficha (2000/1880): no forzamos los datos a coincidir.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass

import numpy as np

from knotzero.core.fichas import Ficha

# roles del modelo en la ficha de referencia (índices 0-based de grupo / posición)
REF_BLOCK_GROUPS = (0, 1, 2, 3)        # A1, B1, A2, B2
REF_C_POSITIONS = (24, 25)             # cuerdas 25 y 26


@dataclass(frozen=True)
class Interval:
    lo: float
    hi: float

    def as_tuple(self) -> tuple[float, float]:
        return (self.lo, self.hi)


@dataclass(frozen=True)
class Motif:
    """Objetivos de proporción de la firma (todos adimensionales)."""

    head_share: Interval      # A/(A+B) en cada bloque
    head_equality: Interval   # A2/A1
    balance_with_c: Interval  # min(total)/max(total) de los dos bloques con C
    balance_without_c: Interval
    c_ratio: Interval         # C/(A+B)
    c_equality: Interval      # C2/C1
    color_echo: bool          # colores de C1,C2 repiten los de las 2 primeras cuerdas de A1
    b1_has_subsidiaries: bool
    reference: dict           # sumas absolutas de la referencia (sólo para reportar)

    def to_dict(self) -> dict:
        return asdict(self)


def _iv(a: float, b: float, include: float | None = None) -> Interval:
    lo, hi = min(a, b), max(a, b)
    if include is not None:
        lo, hi = min(lo, include), max(hi, include)
    return Interval(round(lo, 6), round(hi, 6))


def motif_from_values(a1: float, b1: float, a2: float, b2: float, c1: float, c2: float,
                      color_echo: bool, b1_has_subsidiaries: bool) -> Motif:
    """Construye una firma desde seis sumas (sirve para Huánuco y para motivos señuelo)."""
    x, y = a1 + b1, a2 + b2
    t1, t2 = x + c1, y + c2
    return Motif(
        head_share=_iv(a1 / x, a2 / y),
        head_equality=_iv(a2 / a1, a2 / a1),
        balance_with_c=_iv(min(t1, t2) / max(t1, t2), 1.0),
        balance_without_c=_iv(min(x, y) / max(x, y), 1.0),
        c_ratio=_iv(c1 / x, c2 / y),
        c_equality=_iv(c2 / c1, c2 / c1),
        color_echo=bool(color_echo),
        b1_has_subsidiaries=bool(b1_has_subsidiaries),
        reference={"A1": a1, "B1": b1, "A2": a2, "B2": b2, "C1": c1, "C2": c2,
                   "block_state": t1, "block_local": t2},
    )


def derive_motif(ref: Ficha) -> Motif:
    g = {}
    for name, gi in zip(("A1", "B1", "A2", "B2"), REF_BLOCK_GROUPS, strict=True):
        s, n = ref.group_starts[gi], ref.group_sizes[gi]
        vals = ref.values[s : s + n]
        if np.isnan(vals).any():
            raise ValueError("La ficha de referencia debe estar completa")
        g[name] = float(vals.sum())
    c1, c2 = (float(ref.values[p]) for p in REF_C_POSITIONS)
    x, y = g["A1"] + g["B1"], g["A2"] + g["B2"]
    t1, t2 = x + c1, y + c2
    a1_start = ref.group_starts[REF_BLOCK_GROUPS[0]]
    echo = (
        ref.colors[REF_C_POSITIONS[0]] == ref.colors[a1_start]
        and ref.colors[REF_C_POSITIONS[1]] == ref.colors[a1_start + 1]
    )
    b1 = REF_BLOCK_GROUPS[1]
    b1_subs = ref.subsidiaries[ref.group_starts[b1] : ref.group_starts[b1] + ref.group_sizes[b1]]
    return Motif(
        head_share=_iv(g["A1"] / x, g["A2"] / y),
        head_equality=_iv(g["A2"] / g["A1"], g["A2"] / g["A1"]),
        # hipótesis: bloques iguales (1.0); registro: 1880/2000 -> intervalo [0.94, 1]
        balance_with_c=_iv(min(t1, t2) / max(t1, t2), 1.0),
        balance_without_c=_iv(min(x, y) / max(x, y), 1.0),
        c_ratio=_iv(c1 / x, c2 / y),
        c_equality=_iv(c2 / c1, c2 / c1),
        color_echo=bool(echo),
        b1_has_subsidiaries=bool(b1_subs.sum() > 0),
        reference={**g, "C1": c1, "C2": c2, "block_state": t1, "block_local": t2},
    )
