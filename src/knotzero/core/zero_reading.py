"""Lectura alternativa «sin nudos = 0», conciliada con la regla oficial «un campo vacío no es cero».

* Las bases del reto y la guía de datos piden no contar como cero un valor vacío.
* Alejo Rojas, autor del modelo, respondió en el canal oficial (28-nov-2026) que una colgante
  sin nudos vale 0.

Ambas reglas se concilian con un dato físico de la edición Large: cómo termina la cuerda
(`okr_cord.TERMINATION`). Una colgante con `value_status = 'no_knots'` cuenta como **cero
registrado** sólo si su extremo está intacto (anudado K, sin terminar U, doblado D o envuelto TT).
Si está rota (B), cortada (C) o deshilachada (R) los nudos pudieron perderse: sigue siendo
**desconocida**. Sin dato de terminación también queda desconocida.

La lectura oficial sigue siendo la principal; esta lectura se publica como análisis de
sensibilidad, con el mismo motor, los mismos umbrales y nulos propios.
"""
from __future__ import annotations

import sqlite3
from dataclasses import replace
from pathlib import Path

import numpy as np

from knotzero.core.blast import QuipuBlast
from knotzero.core.fichas import Ficha
from knotzero.core.null import cord_permutation_null, group_permutation_null
from knotzero.core.stats import benjamini_hochberg

INTACT = {"K": "anudado", "U": "sin terminar", "D": "doblado", "TT": "envuelto (canutito)"}
DAMAGED = {"B": "roto", "C": "cortado", "R": "deshilachado"}
NAMESPACES = ("okr", "as1_as9")


def knotless_terminations(large_sqlite: Path) -> dict[str, str | None]:
    """cord_id -> código de terminación, para cada colgante de nivel 1 sin nudos."""
    with sqlite3.connect(f"file:{large_sqlite.as_posix()}?mode=ro", uri=True) as con:
        knotless = [r[0] for r in con.execute(
            "SELECT cord_id FROM cord WHERE okr_level = 1 AND value_status = 'no_knots'")]
        raw = {ns: dict(con.execute(f"SELECT CAST(CORD_ID AS TEXT), TERMINATION FROM {ns}_cord"))
               for ns in NAMESPACES}
    out: dict[str, str | None] = {}
    for cord_id in knotless:
        ns, _, num = cord_id.partition(":cord:")
        term = raw.get(ns, {}).get(num)
        out[cord_id] = (term or "").strip() or None
    return out


def apply_zero_reading(f: Ficha, terminations: dict[str, str | None]) -> tuple[Ficha, int]:
    """Copia de la ficha con las colgantes sin nudos de extremo intacto convertidas en 0."""
    idx = [i for i, cid in enumerate(f.cord_ids)
           if not f.known[i] and terminations.get(cid) in INTACT]
    if not idx:
        return f, 0
    values, known = f.values.copy(), f.known.copy()
    values[idx], known[idx] = 0.0, True
    return replace(f, values=values, known=known), len(idx)


def classify_counts(terminations: dict[str, str | None], cord_ids: set[str]) -> dict:
    terms = [terminations[c] for c in cord_ids if c in terminations]
    return {
        "knotless_total": len(terms),
        "intact_zero": sum(t in INTACT for t in terms),
        "damaged_unknown": sum(t in DAMAGED for t in terms),
        "no_termination_unknown": sum(t is None or (t not in INTACT and t not in DAMAGED) for t in terms),
        "by_termination": {t or "sin dato": terms.count(t) for t in sorted(set(terms), key=lambda x: x or "")},
    }


def sensitivity(engine: QuipuBlast, scanned: list[Ficha], official: list[dict],
                terminations: dict[str, str | None], classify, cfg) -> dict:
    """Ranking completo bajo la lectura «sin nudos = 0» y comparación con el oficial."""
    rows = []
    for f in scanned:
        g, converted = apply_zero_reading(f, terminations)
        hits = engine.explain(g, top=1)
        if not hits:
            continue
        # mismo presupuesto de mezclas que la lectura oficial: la comparación es justa
        nc = cord_permutation_null(engine, g, cfg.n_perm, cfg.seed)
        ng = group_permutation_null(engine, g, cfg.n_perm_groups, cfg.seed)
        rows.append({"f": g, "hit": hits[0], "pc": nc.p_value, "pg": ng.p_value, "converted": converted})
    q = benjamini_hochberg(np.array([r["pc"] for r in rows])) if rows else np.array([])
    for r, qc in zip(rows, q, strict=True):
        r["qc"] = float(qc)
        # sin prueba de señuelos en esta lectura: el máximo estado posible es «compatible»
        r["status"] = classify(r["hit"]["score"], r["qc"], r["pg"], None, cfg)
    order = {"compatible_fuerte": 0, "compatible": 1, "parecido_no_significativo": 2, "no_compatible": 3}
    rows.sort(key=lambda r: (order[r["status"]], -r["hit"]["score"], r["pc"]))
    rank_b = {r["f"].ficha_id: i for i, r in enumerate(rows, 1)}
    rank_a = {c["ficha_id"]: c["rank"] for c in official}
    score_a = {c["ficha_id"]: c["score"] for c in official}

    def row(r: dict, i: int) -> dict:
        s = r["hit"]["known_sums"]
        fid = r["f"].ficha_id
        return {"rank": i, "ficha_id": fid, "quipu_id": r["f"].quipu_id, "okr_id": r["f"].okr_id,
                "provenance": r["f"].meta.get("provenance"), "score": r["hit"]["score"],
                "completeness": r["hit"]["completeness"], "p_cords": r["pc"], "q_cords": r["qc"],
                "p_groups": r["pg"], "status": r["status"], "converted_cords": r["converted"],
                "sums": s, "official_rank": rank_a.get(fid), "official_score": score_a.get(fid)}

    top_a = [c["ficha_id"] for c in official[:5]]
    top_b = [r["f"].ficha_id for r in rows[:5]]
    all_ids = {cid for f in scanned for cid in f.cord_ids}
    return {
        "rule": "no_knots con extremo intacto (K, U, D, TT) = 0; roto (B), cortado (C), "
                "deshilachado (R) o sin dato = desconocido",
        "n_perm": cfg.n_perm,
        "n_perm_groups": cfg.n_perm_groups,
        "counts": classify_counts(terminations, all_ids),
        "evaluable_official": len(official),
        "evaluable_zero": len(rows),
        "top5_overlap": len(set(top_a) & set(top_b)),
        "official_top5": [{"ficha_id": fid, "quipu_id": fid.split("#")[0], "official_rank": rank_a[fid],
                           "zero_rank": rank_b.get(fid), "official_score": score_a[fid],
                           "zero_score": next((r["hit"]["score"] for r in rows if r["f"].ficha_id == fid), None)}
                          for fid in top_a],
        "top10": [row(r, i) for i, r in enumerate(rows[:10], 1)],
        "status_counts": {s: sum(r["status"] == s for r in rows) for s in order},
    }
