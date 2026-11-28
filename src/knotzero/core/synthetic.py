"""Gemelos sintéticos de Huánuco: inferencia basada en simulación (Cranmer et al., 2020).

Insertamos una copia de la ficha de referencia (re-escalada, con ruido multiplicativo y
valores borrados) dentro de fichas reales del corpus, y medimos si QuipuBLAST la recupera
con significancia. Así estimamos la POTENCIA del método (cuánto ruido y cuántos faltantes
tolera) y su tasa de falsos positivos, antes de interpretar el corpus real.
"""
from __future__ import annotations

from dataclasses import replace

import numpy as np

from knotzero.core.blast import QuipuBlast
from knotzero.core.fichas import Ficha
from knotzero.core.null import cord_permutation_null


def make_twin(
    ref: Ficha, host: Ficha, rng: np.random.Generator, noise: float, missing: float
) -> tuple[Ficha, tuple[int, int]]:
    """Inserta un gemelo de `ref` en `host` en un límite de grupo aleatorio."""
    scale = 10 ** rng.uniform(-1.0, 1.0)
    vals = ref.values * scale * np.exp(rng.normal(0.0, noise, ref.n))
    vals = np.maximum(1.0, np.round(vals))
    known = rng.random(ref.n) >= missing
    vals = np.where(known, vals, np.nan)
    # colores: se reasignan a colores del anfitrión preservando igualdades del original
    palette = np.unique(host.colors[host.colors >= 0])
    uniq = np.unique(ref.colors)
    if palette.size >= uniq.size:
        mapping = dict(zip(uniq.tolist(), rng.choice(palette, uniq.size, replace=False).tolist(),
                           strict=True))
    else:
        mapping = {c: c for c in uniq.tolist()}
    colors = np.array([mapping[c] for c in ref.colors], dtype=np.int32)

    g = int(rng.integers(0, host.k + 1))
    at = int(host.group_starts[g]) if g < host.k else host.n
    ins = slice(at, at + ref.n)

    def splice(a: np.ndarray, b: np.ndarray) -> np.ndarray:
        return np.concatenate([a[:at], b, a[at:]])

    sizes = np.concatenate([host.group_sizes[:g], ref.group_sizes, host.group_sizes[g:]])
    twin = replace(
        host,
        ficha_id=f"{host.ficha_id}+twin",
        values=splice(host.values, vals),
        known=splice(host.known, known),
        colors=splice(host.colors, colors),
        subsidiaries=splice(host.subsidiaries, ref.subsidiaries),
        group_sizes=sizes.astype(np.int64),
        group_starts=np.r_[0, np.cumsum(sizes)[:-1]].astype(np.int64),
    )
    return twin, (ins.start, ins.stop - 1)


def power_analysis(
    engine: QuipuBlast,
    ref: Ficha,
    hosts: list[Ficha],
    noises=(0.0, 0.05, 0.10, 0.20),
    missings=(0.0, 0.10, 0.25),
    n_hosts: int = 40,
    n_perm: int = 199,
    alpha: float = 0.05,
    seed: int = 7,
) -> dict:
    rng = np.random.default_rng(seed)
    grid = []
    for noise in noises:
        for missing in missings:
            hits = located = 0
            sample = rng.choice(len(hosts), size=min(n_hosts, len(hosts)), replace=False)
            for i in sample:
                twin, (a, b) = make_twin(ref, hosts[i], rng, noise, missing)
                res = engine.score_batch(twin)
                w = int(res.window[0])
                start = int(twin.group_starts[w]) if w >= 0 else -1
                inside = a <= start <= b
                nr = cord_permutation_null(engine, twin, n_perm=n_perm, seed=seed)
                located += inside
                hits += inside and nr.p_value <= alpha
            n = len(sample)
            grid.append({"noise": noise, "missing": missing, "n": n,
                         "located": located / n, "recall": hits / n})
    # tasa de falsos positivos: fichas reales sin gemelo, re-mezcladas
    fp = 0
    sample = rng.choice(len(hosts), size=min(n_hosts, len(hosts)), replace=False)
    for i in sample:
        h = hosts[i]
        order = rng.permutation(h.n)
        shuffled = replace(h, values=h.values[order], known=h.known[order],
                           colors=h.colors[order], subsidiaries=h.subsidiaries[order])
        fp += cord_permutation_null(engine, shuffled, n_perm=n_perm, seed=seed).p_value <= alpha
    return {"grid": grid, "false_positive_rate": fp / len(sample), "alpha": alpha,
            "n_perm": n_perm, "n_hosts": int(min(n_hosts, len(hosts)))}
