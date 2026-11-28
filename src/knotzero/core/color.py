"""Estructura cromática de una ventana, comparada SIN suponer que un color equivale a un servicio.

La guía del modelo pide buscar repeticiones y contrastes entre grupos ("en la reconstrucción
aparecen series de tres") y comparar la secuencia de códigos sin asignar significado fijo a cada
color. Por eso comparamos patrones *hasta un reetiquetado*: la secuencia se canoniza por orden
de primera aparición (W, W:KB, KB, KB → 0, 1, 2, 2), de modo que dos ventanas con la misma
arquitectura de color coinciden aunque usen colores distintos.
"""
from __future__ import annotations

import numpy as np

from knotzero.core.fichas import Ficha


def canonical(seq: list[int]) -> list[int]:
    ids: dict[int, int] = {}
    return [ids.setdefault(c, len(ids)) if c >= 0 else -1 for c in seq]


def runs(seq: list[int]) -> list[tuple[int, int, int]]:
    """Corridas (inicio, largo, color) de colores iguales consecutivos."""
    out, i = [], 0
    while i < len(seq):
        j = i
        while j + 1 < len(seq) and seq[j + 1] == seq[i]:
            j += 1
        out.append((i, j - i + 1, seq[i]))
        i = j + 1
    return out


def _levenshtein(a: list[int], b: list[int]) -> int:
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def group_profile(f: Ficha, groups: list[int]) -> list[list[int]]:
    return [f.colors[f.group_starts[g]: f.group_starts[g] + f.group_sizes[g]].tolist() for g in groups]


def window_pattern(f: Ficha, groups: list[int], c_positions: list[int] | None) -> list[int]:
    """Secuencia canonizada: grupos A1 B1 A2 B2 (separados por -2) y luego el par C."""
    seq: list[int] = []
    for g in group_profile(f, groups):
        seq += g + [-2]
    if c_positions:
        seq += [int(f.colors[p]) for p in c_positions]
    canon_ids: dict[int, int] = {}
    return [c if c < 0 else canon_ids.setdefault(c, len(canon_ids)) for c in seq]


def structure_similarity(f: Ficha, hit: dict, ref: Ficha, ref_hit: dict) -> dict:
    """Similitud (0–1) entre los patrones cromáticos canonizados de la ventana y de Huánuco."""
    a = window_pattern(f, hit["groups"], hit["c_positions"])
    b = window_pattern(ref, ref_hit["groups"], ref_hit["c_positions"])
    sim = 1 - _levenshtein(a, b) / max(len(a), len(b))
    # contraste entre grupos: ¿cambia el color dominante de un grupo al siguiente?
    def dominants(fx: Ficha, groups: list[int]) -> list[int]:
        out = []
        for g in group_profile(fx, groups):
            vals = [c for c in g if c >= 0]
            out.append(int(np.bincount(vals).argmax()) if vals else -1)
        return out
    da, db = dominants(f, hit["groups"]), dominants(ref, ref_hit["groups"])
    contrast_a = [int(x != y) for x, y in zip(da, da[1:], strict=False)]
    contrast_b = [int(x != y) for x, y in zip(db, db[1:], strict=False)]
    start = hit["group_positions"][0][0]
    end = hit["group_positions"][3][1]
    seq = f.colors[start:end + 1].tolist()
    triples = [(start + s, n) for s, n, c in runs(seq) if n == 3 and c >= 0]
    return {
        "pattern_similarity": round(float(sim), 3),
        "group_contrast": contrast_a,
        "reference_group_contrast": contrast_b,
        "contrast_agreement": round(sum(x == y for x, y in zip(contrast_a, contrast_b, strict=False))
                                    / max(len(contrast_b), 1), 3),
        "series_of_three": [{"start": s, "length": n} for s, n in triples],
    }
