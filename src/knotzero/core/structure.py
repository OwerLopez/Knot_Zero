"""Laboratorio de estructuras: búsqueda de patrones de grupos definidos por quien consulta.

Puerto exacto de `web/src/lib/structure.ts` (mismo puntaje, misma ventana, mismas sumas y,
gracias a un generador mulberry32 idéntico, los mismos p de permutación). La prueba
`tests/test_structure.py` lo verifica contra casos compartidos con la prueba del navegador.

Reglas (iguales a la lectura oficial):
* ausente ≠ 0: las sumas usan sólo valores conocidos (cota inferior) y el puntaje se
  multiplica por la completitud de la ventana; bajo el mínimo la ventana no es elegible;
* lectura desde la izquierda (A. Rojas): las ventanas no se invierten;
* nulo propio por ficha: se barajan las cuerdas (los grupos conservan su tamaño);
  p = (1 + #mezclas ≥ observado) / (1 + N); q = Benjamini–Hochberg.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from knotzero.core.fichas import Ficha
from knotzero.core.stats import benjamini_hochberg

K_MIN, K_MAX = 2, 8
MASK = 0xFFFFFFFF


@dataclass(frozen=True)
class Pattern:
    targets: tuple[float, ...]
    scale: str = "proportion"          # 'proportion' | 'absolute'
    sigma: float = 0.15
    min_completeness: float = 0.8
    total_cord: bool = False
    horizon: int = 3

    def error(self) -> str | None:
        if not (K_MIN <= len(self.targets) <= K_MAX):
            return f"El patrón debe tener entre {K_MIN} y {K_MAX} grupos."
        if any(not (math.isfinite(t) and t > 0) for t in self.targets):
            return "Cada grupo necesita una suma positiva."
        if self.scale not in ("proportion", "absolute"):
            return "Escala desconocida."
        if not self.sigma > 0:
            return "La tolerancia debe ser positiva."
        if not (0 < self.min_completeness <= 1):
            return "La completitud mínima debe estar entre 0 y 100 %."
        if self.total_cord and self.horizon < 1:
            return "El horizonte del total debe ser un entero ≥ 1."
        return None


def sim(observed: float, expected: float, sigma: float) -> float:
    if not (observed > 0) or not (expected > 0) or not math.isfinite(observed):
        return 0.0
    d = math.log(observed / expected)
    return math.exp(-(d * d) / (2 * sigma * sigma))


def score_structure(f: Ficha, pat: Pattern, order: np.ndarray | None = None) -> dict | None:
    k = len(pat.targets)
    g = f.k
    if g < k:
        return None
    vals = f.values if order is None else f.values[order]
    known = f.known if order is None else f.known[order]
    starts, sizes = f.group_starts, f.group_sizes
    G = np.zeros(g)
    GK = np.zeros(g)
    for gi in range(g):
        s, n = int(starts[gi]), int(sizes[gi])
        kn = known[s:s + n]
        G[gi] = float(vals[s:s + n][kn].sum())
        GK[gi] = int(kn.sum())
    t_sum = float(sum(pat.targets))
    best = None
    for w in range(g - k + 1):
        kn_w = float(GK[w:w + k].sum())
        size_w = float(sizes[w:w + k].sum())
        w_sum = float(G[w:w + k].sum())
        completeness = kn_w / size_w
        if completeness < pat.min_completeness:
            continue
        if pat.scale == "proportion":
            sims = [sim(G[w + d] / w_sum, pat.targets[d] / t_sum, pat.sigma) if w_sum > 0 else 0.0
                    for d in range(k)]
        else:
            sims = [sim(G[w + d], pat.targets[d], pat.sigma) for d in range(k)]
        profile = sum(sims) / k
        total = None
        if pat.total_cord:
            end = int(starts[w + k - 1] + sizes[w + k - 1])
            for h in range(pat.horizon):
                j = end + h
                if j >= f.n:
                    break
                if not known[j]:
                    continue
                s = sim(float(vals[j]), w_sum, pat.sigma)
                if total is None or s > total["sim"]:
                    total = {"pos": j, "value": float(vals[j]), "sim": s}
        raw = (profile * k + (total["sim"] if total else 0.0)) / (k + 1) if pat.total_cord else profile
        score = raw * completeness
        if best is None or score > best["score"] + 1e-15:
            best = {
                "score": score, "profile": profile, "completeness": completeness, "window": w,
                "group_positions": [[int(starts[w + d]), int(starts[w + d] + sizes[w + d] - 1)] for d in range(k)],
                "sums": [float(G[w + d]) for d in range(k)],
                "partial": [bool(GK[w + d] < sizes[w + d]) for d in range(k)],
                "sims": sims, "total": total,
            }
    return best


def _imul(a: int, b: int) -> int:
    return (a * b) & MASK


def mulberry32(seed: int):
    """Mismo generador que el navegador (bit a bit)."""
    state = seed & MASK

    def rand() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & MASK
        t = state
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & MASK
        return ((t ^ (t >> 14)) & MASK) / 4294967296

    return rand


def seed_for(ficha_id: str, seed: int) -> int:
    """Semilla FNV-1a por ficha, idéntica a `seedFor` del navegador."""
    h = (2166136261 ^ seed) & MASK
    for ch in ficha_id:
        h ^= ord(ch)
        h = _imul(h, 16777619)
    return h


def _orders(n: int, n_perm: int, seed: int) -> np.ndarray:
    """Las mismas mezclas Fisher–Yates que el navegador, en una matriz (n_perm × n)."""
    rand = mulberry32(seed)
    out = np.empty((n_perm, n), dtype=np.int64)
    base = list(range(n))
    for s in range(n_perm):
        order = base.copy()
        for i in range(n - 1, 0, -1):
            j = int(rand() * (i + 1))
            order[i], order[j] = order[j], order[i]
        out[s] = order
    return out


def _batch_best(f: Ficha, pat: Pattern, orders: np.ndarray) -> np.ndarray:
    """Mejor puntaje de cada mezcla (vectorizado; mismas reglas que `score_structure`)."""
    k, g = len(pat.targets), f.k
    m = orders.shape[0]
    if g < k:
        return np.full(m, -np.inf)
    vals = np.where(f.known, f.values, 0.0)[orders]
    known = f.known[orders]
    starts = f.group_starts
    G = np.add.reduceat(vals, starts, axis=1)
    GK = np.add.reduceat(known.astype(np.int64), starts, axis=1)
    targets = np.asarray(pat.targets, dtype=float)
    tshare = targets / targets.sum()
    two_s2 = 2 * pat.sigma * pat.sigma
    best = np.full(m, -np.inf)

    def vsim(obs: np.ndarray, exp) -> np.ndarray:
        with np.errstate(divide="ignore", invalid="ignore"):
            d = np.log(obs / exp)
            out = np.exp(-(d * d) / two_s2)
        return np.where((obs > 0) & np.isfinite(obs), out, 0.0)

    for w in range(g - k + 1):
        size_w = float(f.group_sizes[w:w + k].sum())
        compl = GK[:, w:w + k].sum(axis=1) / size_w
        win = G[:, w:w + k]
        wsum = win.sum(axis=1)
        if pat.scale == "proportion":
            with np.errstate(divide="ignore", invalid="ignore"):
                share = win / wsum[:, None]
            sims = np.where(wsum[:, None] > 0, vsim(share, tshare), 0.0)
        else:
            sims = vsim(win, targets)
        profile = sims.sum(axis=1) / k
        if pat.total_cord:
            end = int(starts[w + k - 1] + f.group_sizes[w + k - 1])
            tot = np.zeros(m)
            for h in range(pat.horizon):
                j = end + h
                if j >= f.n:
                    break
                sj = np.where(known[:, j], vsim(np.where(known[:, j], vals[:, j], np.nan), wsum), 0.0)
                tot = np.maximum(tot, sj)
            raw = (profile * k + tot) / (k + 1)
        else:
            raw = profile
        score = np.where(compl >= pat.min_completeness, raw * compl, -np.inf)
        best = np.maximum(best, score)
    return best


def permutation_p(f: Ficha, pat: Pattern, observed: float, n_perm: int, seed: int) -> float:
    best = _batch_best(f, pat, _orders(f.n, n_perm, seed))
    exceed = int(np.sum(best >= observed - 1e-12))
    return (1 + exceed) / (1 + n_perm)


def search(fichas: list[Ficha], pat: Pattern, n_perm: int = 999, seed: int = 2026,
           exclude: str | None = None) -> dict:
    """Ranking completo del patrón con p y q por ficha (mismo contrato que el navegador)."""
    err = pat.error()
    if err:
        raise ValueError(err)
    rows = []
    for f in fichas:
        if f.ficha_id == exclude:
            continue
        hit = score_structure(f, pat)
        if hit:
            rows.append((f, hit))
    rows.sort(key=lambda r: (-r[1]["score"], r[0].ficha_id))
    ps = [permutation_p(f, pat, hit["score"], n_perm, seed_for(f.ficha_id, seed)) for f, hit in rows]
    qs = benjamini_hochberg(np.array(ps)) if ps else np.array([])
    entries = [{"ficha_id": f.ficha_id, "quipu_id": f.quipu_id, **hit, "p": p, "q": float(q)}
               for (f, hit), p, q in zip(rows, ps, qs, strict=True)]
    return {
        "pattern": {"targets": list(pat.targets), "scale": pat.scale, "sigma": pat.sigma,
                    "min_completeness": pat.min_completeness, "total_cord": pat.total_cord,
                    "horizon": pat.horizon},
        "n_perm": n_perm, "seed": seed, "examined": len(fichas) - (1 if exclude else 0),
        "eligible": len(entries),
        "observed_p05": sum(p <= 0.05 for p in ps),
        "expected_p05": round(0.05 * len(ps), 1),
        "significant_q10": int(sum(q <= 0.10 for q in qs)),
        "entries": entries,
    }
