"""Especificidad: ¿el candidato se parece a HUÁNUCO o a cualquier estructura contable?

Un quipu con bloques muy regulares podría puntuar alto contra casi cualquier firma. Para
medirlo construimos *motivos señuelo* con la misma gramática que Huánuco —cuatro grupos
contiguos [A1][B1][A2][B2] seguidos de un par de cuerdas (C1, C2)— pero tomados de ventanas
reales elegidas al azar en OTRAS fichas del corpus. Si el candidato encaja con Huánuco mejor
que con casi todos los señuelos, la coincidencia es específica del modelo etnohistórico.

especificidad = fracción de señuelos contra los que el candidato puntúa MENOS que contra Huánuco.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from knotzero.core.blast import QuipuBlast, ScoringParams
from knotzero.core.fichas import Ficha
from knotzero.core.motif import Motif, motif_from_values


@dataclass(frozen=True)
class Decoy:
    motif: Motif
    source_ficha: str
    window: int


def sample_decoys(fichas: list[Ficha], n: int, seed: int) -> list[Decoy]:
    """Ventanas reales completas (6 sumas > 0) tomadas al azar del corpus."""
    rng = np.random.default_rng(seed)
    pool = [f for f in fichas if f.k >= 5]
    decoys: list[Decoy] = []
    tries = 0
    while len(decoys) < n and tries < n * 200:
        tries += 1
        f = pool[int(rng.integers(len(pool)))]
        w = int(rng.integers(0, f.k - 3))
        gs = range(w, w + 4)
        sums = []
        ok = True
        for g in gs:
            a, size = f.group_starts[g], f.group_sizes[g]
            vals = f.values[a:a + size]
            if np.isnan(vals).any() or vals.sum() <= 0:
                ok = False
                break
            sums.append(float(vals.sum()))
        end = int(f.group_starts[w + 3] + f.group_sizes[w + 3])
        if not ok or end + 1 >= f.n:
            continue
        c1, c2 = f.values[end], f.values[end + 1]
        if not (np.isfinite(c1) and np.isfinite(c2) and c1 > 0 and c2 > 0):
            continue
        a1s = int(f.group_starts[w])
        echo = (f.colors[end] == f.colors[a1s] and f.group_sizes[w] > 1
                and f.colors[end + 1] == f.colors[a1s + 1] and f.colors[end] >= 0)
        b1 = w + 1
        b1_subs = f.subsidiaries[f.group_starts[b1]:f.group_starts[b1] + f.group_sizes[b1]].sum() > 0
        decoys.append(Decoy(motif_from_values(*sums, float(c1), float(c2), bool(echo), bool(b1_subs)),
                            f.ficha_id, w))
    return decoys


def specificity(f: Ficha, huanuco_score: float, decoys: list[Decoy], params: ScoringParams) -> dict:
    scores = []
    for d in decoys:
        if d.source_ficha.split("#")[0] == f.quipu_id:  # nunca contra sí mismo
            continue
        s = float(QuipuBlast(d.motif, params).score_batch(f).best[0])
        scores.append(s if np.isfinite(s) else 0.0)
    arr = np.array(scores)
    return {
        "specificity": float((arr < huanuco_score).mean()) if arr.size else None,
        "decoys": int(arr.size),
        "decoy_median": float(np.median(arr)) if arr.size else None,
        "decoy_q90": float(np.quantile(arr, 0.9)) if arr.size else None,
    }
