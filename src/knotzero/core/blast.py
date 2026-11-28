"""QuipuBLAST: búsqueda local de la firma de Huánuco en una ficha.

Analogía con BLAST (Altschul et al., 1990): la "consulta" es la firma de Huánuco, la
"base de datos" son las fichas del corpus, y cada coincidencia lleva un puntaje y una
significancia estimada por permutación (ver `knotzero.core.null`).

Ventana candidata = 4 grupos contiguos [A1][B1][A2][B2] + un par opcional de cuerdas
adyacentes (C1, C2) ubicado poco después de la ventana (como las cuerdas 25–26 de QU1001).

Todo el cálculo está vectorizado sobre un lote de órdenes (B, n): la misma función puntúa
el orden registrado (B=1) y miles de permutaciones del modelo nulo.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass

import numpy as np

from knotzero.core.fichas import Ficha
from knotzero.core.motif import Interval, Motif


@dataclass(frozen=True)
class ScoringParams:
    sigma: float = 0.10            # tolerancia en escala log (10 % fuera del intervalo -> 0.61)
    c_horizon: int = 16            # cuántas posiciones tras la ventana se busca el par C
    w_balance: float = 0.25
    w_head_share: float = 0.20
    w_head_equality: float = 0.15
    w_c_ratio: float = 0.15
    w_c_equality: float = 0.10
    w_color_echo: float = 0.10
    w_subsidiaries: float = 0.05
    min_completeness: float = 0.5  # por debajo: "no evaluable"
    # Resolución: con sumas pequeñas (p. ej. 3+3) una proporción tiene poca precisión
    # (cada unidad mueve el cociente decenas de %). factor = 1 - exp(-total / escala).
    resolution_scale: float = 50.0

    def to_dict(self) -> dict:
        return asdict(self)


COMPONENTS = (
    "balance", "head_share", "head_equality", "c_ratio", "c_equality", "color_echo",
    "subsidiaries",
)


def interval_similarity(x: np.ndarray, iv: Interval, sigma: float) -> np.ndarray:
    """1 dentro del intervalo; decae como gaussiana en log-distancia fuera de él.

    Valores no positivos o NaN (información insuficiente) puntúan 0.
    """
    with np.errstate(divide="ignore", invalid="ignore"):
        lx = np.log(x)
        d = np.where(lx < np.log(iv.lo), np.log(iv.lo) - lx,
                     np.where(lx > np.log(iv.hi), lx - np.log(iv.hi), 0.0))
        s = np.exp(-(d**2) / (2 * sigma**2))
    return np.where(np.isfinite(lx), s, 0.0)


def _safe_div(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    with np.errstate(divide="ignore", invalid="ignore"):
        return np.where(b > 0, a / np.where(b > 0, b, 1), np.nan)


@dataclass
class BatchScores:
    best: np.ndarray        # (B,) mejor puntaje ajustado por completitud
    window: np.ndarray      # (B,) índice de ventana ganadora (-1 si no evaluable)
    pair: np.ndarray        # (B,) desplazamiento del par C (-1 = sin par C)


class QuipuBlast:
    def __init__(self, motif: Motif, params: ScoringParams | None = None) -> None:
        self.motif = motif
        self.p = params or ScoringParams()

    # ------------------------------------------------------------------ núcleo vectorizado
    def _tensors(self, f: Ficha, V: np.ndarray, K: np.ndarray, C: np.ndarray, S: np.ndarray):
        """Calcula componentes para todas las ventanas y pares. V,K,C,S: (B, n)."""
        p, m = self.p, self.motif
        starts, sizes, n = f.group_starts, f.group_sizes, f.n
        k = len(starts)
        W = k - 3
        V0 = np.nan_to_num(V, nan=0.0)               # cota inferior (sólo para sumas)
        Kf = K.astype(np.float64)
        G = np.add.reduceat(V0, starts, axis=1)       # (B, k) suma conocida por grupo
        GK = np.add.reduceat(Kf, starts, axis=1)      # (B, k) cuerdas conocidas por grupo
        SG = np.add.reduceat(S.astype(np.float64), starts, axis=1)

        A1, B1, A2, B2 = G[:, :W], G[:, 1:W + 1], G[:, 2:W + 2], G[:, 3:W + 3]
        X, Y = A1 + B1, A2 + B2
        win_known = GK[:, :W] + GK[:, 1:W + 1] + GK[:, 2:W + 2] + GK[:, 3:W + 3]
        win_n = (sizes[:W] + sizes[1:W + 1] + sizes[2:W + 2] + sizes[3:W + 3]).astype(float)

        head_share = 0.5 * (interval_similarity(_safe_div(A1, X), m.head_share, p.sigma)
                            + interval_similarity(_safe_div(A2, Y), m.head_share, p.sigma))
        head_eq = interval_similarity(_safe_div(A2, A1), m.head_equality, p.sigma)
        subs = (SG[:, 1:W + 1] > 0).astype(float) if m.b1_has_subsidiaries else np.ones_like(X)
        bal0 = interval_similarity(_safe_div(np.minimum(X, Y), np.maximum(X, Y)),
                                   m.balance_without_c, p.sigma)

        # pares C: posiciones j, j+1 en [fin_ventana, fin_ventana + H)
        end = starts[3:W + 3] + sizes[3:W + 3]                       # (W,)
        J = end[:, None] + np.arange(p.c_horizon)[None, :]           # (W, H)
        valid = n > (J + 1)
        Jc = np.minimum(J, n - 2) if n >= 2 else np.zeros_like(J)
        c1, c2 = V0[:, Jc], V0[:, Jc + 1]                            # (B, W, H)
        k1, k2 = Kf[:, Jc], Kf[:, Jc + 1]
        c1 = np.where(k1 > 0, c1, np.nan)
        c2 = np.where(k2 > 0, c2, np.nan)
        Xe, Ye = X[:, :, None], Y[:, :, None]
        c_ratio = 0.5 * (interval_similarity(_safe_div(c1, Xe), m.c_ratio, p.sigma)
                         + interval_similarity(_safe_div(c2, Ye), m.c_ratio, p.sigma))
        c_eq = interval_similarity(_safe_div(c2, c1), m.c_equality, p.sigma)
        t1, t2 = Xe + np.nan_to_num(c1), Ye + np.nan_to_num(c2)
        bal_c = interval_similarity(_safe_div(np.minimum(t1, t2), np.maximum(t1, t2)),
                                    m.balance_with_c, p.sigma)
        a1s = starts[:W]
        a1b = np.where(sizes[:W] >= 2, a1s + 1, a1s)
        col_a = C[:, a1s][:, :, None]
        col_b = np.where(sizes[:W] >= 2, C[:, a1b], -2)[:, :, None]
        if m.color_echo:
            echo = 0.5 * ((C[:, Jc] == col_a) & (col_a >= 0)) \
                 + 0.5 * ((C[:, Jc + 1] == col_b) & (col_b >= 0))
        else:
            echo = np.ones_like(c1)
        return dict(
            head_share=head_share, head_eq=head_eq, subs=subs, bal0=bal0, bal_c=bal_c,
            c_ratio=c_ratio, c_eq=c_eq, echo=echo.astype(float), valid=valid,
            win_known=win_known, win_n=win_n, k1=k1, k2=k2, J=J, X=X, Y=Y,
            A1=A1, B1=B1, A2=A2, B2=B2, c1=c1, c2=c2,
        )

    def _combine(self, t: dict):
        p = self.p
        core = (p.w_head_share * t["head_share"] + p.w_head_equality * t["head_eq"]
                + p.w_subsidiaries * t["subs"])                                  # (B, W)
        score0 = core + p.w_balance * t["bal0"]
        compl0 = t["win_known"] / t["win_n"]
        res0 = 1.0 - np.exp(-(t["X"] + t["Y"]) / p.resolution_scale)
        rank0 = score0 * compl0 * res0
        score_c = (core[:, :, None] + p.w_balance * t["bal_c"] + p.w_c_ratio * t["c_ratio"]
                   + p.w_c_equality * t["c_eq"] + p.w_color_echo * t["echo"])    # (B, W, H)
        compl_c = (t["win_known"][:, :, None] + t["k1"] + t["k2"]) / (t["win_n"][:, None] + 2)
        total_c = (t["X"] + t["Y"])[:, :, None] + np.nan_to_num(t["c1"]) + np.nan_to_num(t["c2"])
        res_c = 1.0 - np.exp(-total_c / p.resolution_scale)
        rank_c = np.where(t["valid"][None], score_c * compl_c * res_c, -np.inf)
        # Sólo compiten las ventanas ELEGIBLES (completitud mínima): una ventana muy incompleta
        # nunca desplaza a otra evaluable de la misma ficha.
        rank0 = np.where(compl0 >= p.min_completeness, rank0, -np.inf)
        rank_c = np.where(compl_c >= p.min_completeness, rank_c, -np.inf)
        t["res0"], t["res_c"] = res0, res_c
        return score0, compl0, rank0, score_c, compl_c, rank_c

    def score_batch(self, f: Ficha, order: np.ndarray | None = None) -> BatchScores:
        """Mejor puntaje por fila para un lote de órdenes `order` (B, n) de índices."""
        if order is None:
            order = np.arange(f.n)[None, :]
        B = order.shape[0]
        if f.k < 4:
            return BatchScores(np.full(B, np.nan), np.full(B, -1), np.full(B, -1))
        t = self._tensors(f, f.values[order], f.known[order], f.colors[order],
                          f.subsidiaries[order])
        _, _, rank0, _, _, rank_c = self._combine(t)
        best_pair_val = rank_c.max(axis=2)
        best_pair_idx = rank_c.argmax(axis=2)
        use_c = best_pair_val > rank0
        per_window = np.where(use_c, best_pair_val, rank0)                       # (B, W)
        w = per_window.argmax(axis=1)
        rows = np.arange(B)
        best = per_window[rows, w]
        none = ~np.isfinite(best)  # ninguna ventana elegible en esa fila
        return BatchScores(
            best=np.where(none, np.nan, best),
            window=np.where(none, -1, w),
            pair=np.where(none | ~use_c[rows, w], -1, best_pair_idx[rows, w]),
        )

    # ------------------------------------------------------------------ explicación (B=1)
    def explain(self, f: Ficha, top: int = 3) -> list[dict]:
        """Detalle legible de las mejores ventanas en el orden registrado."""
        if f.k < 4:
            return []
        order = np.arange(f.n)[None, :]
        t = self._tensors(f, f.values[order], f.known[order], f.colors[order],
                          f.subsidiaries[order])
        score0, compl0, rank0, score_c, compl_c, rank_c = self._combine(t)
        bp = rank_c[0].argmax(axis=1)
        W = rank0.shape[1]
        wi = np.arange(W)
        use_c = rank_c[0, wi, bp] > rank0[0]
        per_window = np.where(use_c, rank_c[0, wi, bp], rank0[0])
        hits = []
        for w in np.argsort(-per_window)[:top]:
            if not np.isfinite(per_window[w]):
                break  # el resto de ventanas no es elegible
            h = int(bp[w]) if use_c[w] else -1
            gs = [int(g) for g in range(w, w + 4)]
            cords = [
                (int(f.group_starts[g]), int(f.group_starts[g] + f.group_sizes[g] - 1))
                for g in gs
            ]
            comp = {
                "head_share": float(t["head_share"][0, w]),
                "head_equality": float(t["head_eq"][0, w]),
                "subsidiaries": float(t["subs"][0, w]),
                "balance": float(t["bal_c"][0, w, h] if h >= 0 else t["bal0"][0, w]),
                "c_ratio": float(t["c_ratio"][0, w, h]) if h >= 0 else 0.0,
                "c_equality": float(t["c_eq"][0, w, h]) if h >= 0 else 0.0,
                "color_echo": float(t["echo"][0, w, h]) if h >= 0 else 0.0,
            }
            missing = [
                int(i) for a, b in cords for i in range(a, b + 1) if not f.known[i]
            ]
            c_pos = None
            if h >= 0:
                j = int(t["J"][w, h])
                c_pos = [j, j + 1]
                missing += [i for i in c_pos if not f.known[i]]
            sums = {k: _num(t[k][0, w]) for k in ("A1", "B1", "A2", "B2")}
            sums["C1"] = _num(t["c1"][0, w, h]) if h >= 0 else None
            sums["C2"] = _num(t["c2"][0, w, h]) if h >= 0 else None
            hits.append(
                {
                    "window": int(w),
                    "groups": gs,
                    "group_positions": cords,
                    "c_positions": c_pos,
                    "raw_score": float(score_c[0, w, h] if h >= 0 else score0[0, w]),
                    "completeness": float(compl_c[0, w, h] if h >= 0 else compl0[0, w]),
                    "resolution": float(t["res_c"][0, w, h] if h >= 0 else t["res0"][0, w]),
                    "score": float(per_window[w]),
                    "components": comp,
                    "known_sums": sums,
                    "sums_are_lower_bounds": bool(missing),
                    "missing_positions": sorted(set(missing)),
                }
            )
        return hits


def _num(x) -> float | None:
    x = float(x)
    return None if np.isnan(x) else x
