"""Modelos nulos por permutación (pregunta 3: ¿regularidad o coincidencia?).

* `cords`  (oficial, bases del reto): se mezclan las cuerdas dentro de cada ficha; cada cuerda
  conserva juntos su valor, color y subsidiarias; los tamaños de grupo quedan fijos.
* `groups` (adicional, más exigente): se mezcla el ORDEN de los grupos manteniendo intacto el
  contenido de cada grupo. Responde si importa la posición de los bloques, no sólo sus sumas.

p-valor con corrección de Phipson & Smyth (2010): p = (1 + b) / (N + 1), nunca cero.
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, replace

import numpy as np

from knotzero.core.blast import QuipuBlast
from knotzero.core.fichas import Ficha

_MAX_ELEMS = 4_000_000  # tope de memoria por lote (B * W * H)


def seed_for(ficha_id: str, base_seed: int) -> int:
    digest = hashlib.sha256(f"{base_seed}:{ficha_id}".encode()).hexdigest()
    return int(digest[:8], 16)


@dataclass
class NullResult:
    observed: float
    null_scores: np.ndarray
    p_value: float
    model: str

    @property
    def n_perm(self) -> int:
        return int(self.null_scores.shape[0])

    def summary(self, bins: int = 20) -> dict:
        ns = self.null_scores[np.isfinite(self.null_scores)]
        hist, edges = np.histogram(ns, bins=bins, range=(0.0, 1.0))
        return {
            "model": self.model,
            "observed": self.observed,
            "p_value": self.p_value,
            "n_perm": self.n_perm,
            "null_mean": float(ns.mean()) if ns.size else None,
            "null_q95": float(np.quantile(ns, 0.95)) if ns.size else None,
            "null_q99": float(np.quantile(ns, 0.99)) if ns.size else None,
            "hist": hist.tolist(),
            "edges": [round(e, 3) for e in edges.tolist()],
        }


def _p_value(observed: float, null: np.ndarray) -> float:
    b = int(np.sum(np.nan_to_num(null, nan=-np.inf) >= observed - 1e-12))
    return (1 + b) / (null.shape[0] + 1)


class NotEvaluable(ValueError):
    """La ficha no tiene ninguna ventana elegible: no corresponde calcular un p-valor."""


def _observed(engine: QuipuBlast, f: Ficha) -> float:
    observed = float(engine.score_batch(f).best[0])
    if not np.isfinite(observed):
        raise NotEvaluable(f"{f.ficha_id}: sin ventana elegible (≥4 grupos y completitud mínima)")
    return observed


def cord_permutation_null(
    engine: QuipuBlast, f: Ficha, n_perm: int = 999, seed: int = 20261128
) -> NullResult:
    observed = _observed(engine, f)
    rng = np.random.default_rng(seed_for(f.ficha_id, seed))
    W = max(f.k - 3, 1)
    batch = max(1, min(n_perm, _MAX_ELEMS // (W * engine.p.c_horizon)))
    scores = []
    done = 0
    while done < n_perm:
        b = min(batch, n_perm - done)
        order = np.argsort(rng.random((b, f.n)), axis=1)
        scores.append(engine.score_batch(f, order).best)
        done += b
    null = np.concatenate(scores)
    return NullResult(observed, null, _p_value(observed, null), "cords")


def group_permutation_null(
    engine: QuipuBlast, f: Ficha, n_perm: int = 999, seed: int = 20261128
) -> NullResult:
    observed = _observed(engine, f)
    rng = np.random.default_rng(seed_for(f.ficha_id, seed + 1))
    null = np.empty(n_perm)
    for i in range(n_perm):
        perm = rng.permutation(f.k)
        idx = np.concatenate(
            [np.arange(f.group_starts[g], f.group_starts[g] + f.group_sizes[g]) for g in perm]
        )
        sizes = f.group_sizes[perm]
        g = replace(
            f,
            values=f.values[idx], known=f.known[idx], colors=f.colors[idx],
            subsidiaries=f.subsidiaries[idx], group_sizes=sizes,
            group_starts=np.r_[0, np.cumsum(sizes)[:-1]].astype(np.int64),
        )
        null[i] = engine.score_batch(g).best[0]
    return NullResult(observed, null, _p_value(observed, null), "groups")
