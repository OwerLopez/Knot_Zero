"""Pipeline de análisis de punta a punta: firma -> escaneo -> nulos -> ranking -> controles.

Produce `artifacts/results.json` (completo) y los JSON livianos que consume la web.
"""
from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from pathlib import Path

import numpy as np

from knotzero import __version__
from knotzero.config import PATHS
from knotzero.core.blast import QuipuBlast, ScoringParams
from knotzero.core.color import structure_similarity
from knotzero.core.fichas import ColorCodec, Ficha, load_fichas
from knotzero.core.motif import derive_motif
from knotzero.core.null import cord_permutation_null, group_permutation_null
from knotzero.core.specificity import sample_decoys, specificity
from knotzero.core.stats import benjamini_hochberg
from knotzero.core.synthetic import power_analysis
from knotzero.data.lakehouse import connect

log = logging.getLogger(__name__)
REFERENCE_ID = "QU1001#1"


@dataclass(frozen=True)
class RunConfig:
    # Presupuesto FIJO e igual para todas las fichas (sin refinamiento dependiente del resultado):
    n_perm: int = 4_999            # mezcla de cuerdas (p mínimo = 0.0002)
    n_perm_groups: int = 999       # mezcla de grupos
    n_perm_power: int = 199        # potencia con gemelos sintéticos
    n_perm_calibration: int = 999  # calibración en fichas barajadas
    n_decoys: int = 300            # motivos señuelo para la especificidad
    stability_runs: int = 200
    strong_score: float = 0.75
    compatible_score: float = 0.60
    q_threshold: float = 0.10
    # «El orden mayor es más determinante» (A. Rojas, 28-nov-2026): el orden de los grupos
    # completos también debe ser improbable por azar. Con 4-8 grupos por ficha el nulo de grupos
    # tiene poca resolución y ningún q de grupos sobrevive BH; por eso se exige su p sin corregir,
    # en conjunción con el q (corregido) del nulo de cuerdas: la regla conjunta es más estricta.
    p_groups_threshold: float = 0.05
    specificity_threshold: float = 0.90
    seed: int = 20261128
    params: ScoringParams = ScoringParams()


def classify(score: float, q_cords: float, p_groups: float, spec: float | None, cfg: RunConfig) -> str:
    """Estado de una ficha EVALUABLE (las no evaluables se listan aparte, sin p-valor).

    significativa: q del nulo de cuerdas ≤ 0.10 Y p del nulo de grupos ≤ 0.05 (el orden de las
                   cuerdas y el orden mayor de los grupos son improbables por azar).
    compatible_fuerte: parecida (puntaje), significativa y ESPECÍFICA de Huánuco (supera a
                       ≥ 90 % de los motivos señuelo).
    """
    significant = q_cords <= cfg.q_threshold and p_groups <= cfg.p_groups_threshold
    specific = spec is not None and spec >= cfg.specificity_threshold
    if score >= cfg.strong_score and significant and specific:
        return "compatible_fuerte"
    if score >= cfg.compatible_score and significant:
        return "compatible"
    if score >= cfg.compatible_score:
        return "parecido_no_significativo"
    return "no_compatible"


def stability(engine: QuipuBlast, fichas: list[Ficha], runs: int, seed: int,
              top: int = 5) -> dict[str, float]:
    """Frecuencia con la que cada ficha queda en el top-`top` bajo parámetros perturbados.

    Perturbamos la tolerancia sigma y los pesos (Dirichlet centrado en los pesos base):
    un candidato robusto no depende de una elección arbitraria de parámetros.
    """
    rng = np.random.default_rng(seed)
    base = engine.p
    names = ["w_balance", "w_head_share", "w_head_equality", "w_c_ratio", "w_c_equality",
             "w_color_echo", "w_subsidiaries"]
    w0 = np.array([getattr(base, n) for n in names])
    counts: dict[str, int] = {}
    for _ in range(runs):
        w = rng.dirichlet(w0 * 50)
        p = replace(base, sigma=float(rng.choice([0.07, 0.10, 0.15])),
                    **{n: float(x) for n, x in zip(names, w, strict=True)})
        e = QuipuBlast(engine.motif, p)
        scores = [(float(e.score_batch(f).best[0]), f.ficha_id) for f in fichas]
        for _, fid in sorted((s for s in scores if s[0] == s[0]), reverse=True)[:top]:
            counts[fid] = counts.get(fid, 0) + 1
    return {k: v / runs for k, v in counts.items()}


def run(cfg: RunConfig | None = None, out_dir: Path | None = None) -> dict:
    cfg = cfg or RunConfig()
    out_dir = out_dir or PATHS.artifacts
    t0 = time.perf_counter()
    codec = ColorCodec()
    with connect(read_only=True) as con:
        fichas = load_fichas(con, codec)
        try:
            knot_status = dict(con.execute("SELECT cord_id, status FROM gold.knot_check").fetchall())
        except Exception:  # sin edición Large: no hay verificación por nudos
            knot_status = {}
        inventory_entries = int(con.execute(
            "SELECT COUNT(*) FROM silver.quipu WHERE source = 'corpus'").fetchone()[0])
        ref_groups = [list(map(int, r)) for r in con.execute(
            "SELECT first_order, last_order FROM bronze.huanuco_model_group ORDER BY model_group"
        ).fetchall()]
    ref = fichas[REFERENCE_ID]
    motif = derive_motif(ref)
    engine = QuipuBlast(motif, cfg.params)

    corpus = [f for f in fichas.values() if f.source == "corpus"]
    scanned = [f for f in corpus if f.k >= 4]
    rows, ineligible = [], []
    for f in scanned:
        hits = engine.explain(f, top=1)
        if not hits:  # ninguna ventana alcanza la completitud mínima
            ineligible.append(f)
            continue
        nc = cord_permutation_null(engine, f, cfg.n_perm, cfg.seed)
        ng = group_permutation_null(engine, f, cfg.n_perm_groups, cfg.seed)
        rows.append({"ficha": f, "hit": hits[0], "null_cords": nc, "null_groups": ng})
    evaluable = [r["ficha"] for r in rows]
    log.info("fichas: %d corpus, %d escaneadas (>=4 grupos), %d evaluables", len(corpus), len(scanned),
             len(evaluable))

    p_c = np.array([r["null_cords"].p_value for r in rows])
    p_g = np.array([r["null_groups"].p_value for r in rows])
    q_c, q_g = benjamini_hochberg(p_c), benjamini_hochberg(p_g)
    e_c = corpus_e_values(rows)

    stab = stability(engine, evaluable, cfg.stability_runs, cfg.seed)
    ref_hit = engine.explain(ref, top=1)[0]
    corpus_null = corpus_match_counts(rows, cfg.n_perm)

    decoys = sample_decoys(evaluable, cfg.n_decoys, cfg.seed)
    spec = {r["ficha"].ficha_id: specificity(r["ficha"], r["hit"]["score"], decoys, cfg.params)
            for r in rows if r["hit"]["score"] >= cfg.compatible_score}

    candidates = []
    for r, pc, pg, qc, qg, ec in zip(rows, p_c, p_g, q_c, q_g, e_c, strict=True):
        f, hit = r["ficha"], r["hit"]
        candidates.append(
            {
                "ficha_id": f.ficha_id,
                "quipu_id": f.quipu_id,
                "okr_id": f.okr_id,
                "alias": f.meta.get("alias"),
                "provenance": f.meta.get("provenance"),
                "museum": f.meta.get("museum"),
                "n_pendants": f.n,
                "n_groups": f.k,
                "ficha_completeness": f.meta.get("completeness"),
                "score": hit["score"],
                "raw_score": hit["raw_score"],
                "window_completeness": hit["completeness"],
                "p_cords": float(pc), "q_cords": float(qc), "e_value": float(ec),
                "p_groups": float(pg), "q_groups": float(qg),
                "stability_top5": stab.get(f.ficha_id, 0.0),
                "specificity": spec.get(f.ficha_id),
                "status": classify(hit["score"], qc, pg, (spec.get(f.ficha_id) or {}).get("specificity"), cfg),
                "color_structure": structure_similarity(f, hit, ref, ref_hit),
                "order_quality": {"repeats": int(f.meta.get("order_repeats") or 0),
                                  "gaps": int(f.meta.get("order_gaps") or 0)},
                "groups_with_spacing": int(f.meta.get("groups_with_spacing") or 0),
                "knot_verification": _knot_verification(f, hit, knot_status),
                "hit": hit,
            }
        )
    order = {"compatible_fuerte": 0, "compatible": 1, "parecido_no_significativo": 2,
             "no_compatible": 3}
    candidates.sort(key=lambda c: (order[c["status"]], -c["score"], c["p_cords"]))
    for i, c in enumerate(candidates, 1):
        c["rank"] = i

    not_eval = [
        {"ficha_id": f.ficha_id, "quipu_id": f.quipu_id, "okr_id": f.okr_id,
         "n_pendants": f.n, "n_groups": f.k, "reason": "menos de 4 grupos de colgantes"}
        for f in corpus if f.k < 4
    ] + [
        {"ficha_id": f.ficha_id, "quipu_id": f.quipu_id, "okr_id": f.okr_id, "n_pendants": f.n,
         "n_groups": f.k, "reason": f"ninguna ventana con completitud ≥ {cfg.params.min_completeness:.0%}"}
        for f in ineligible
    ]

    zero = None
    large = PATHS.raw / "open_quipu/large/quipus.sqlite"
    if large.exists():
        from knotzero.core.zero_reading import knotless_terminations, sensitivity
        zero = sensitivity(engine, scanned, candidates, knotless_terminations(large), classify, cfg)
        log.info("lectura «sin nudos = 0»: %d evaluables, top-5 compartido %d/5",
                 zero["evaluable_zero"], zero["top5_overlap"])

    ref_nc = cord_permutation_null(engine, ref, cfg.n_perm, cfg.seed)
    ref_ng = group_permutation_null(engine, ref, cfg.n_perm_groups, cfg.seed)
    hosts = [f for f in evaluable if f.n <= 400]
    power = power_analysis(engine, ref, hosts, n_perm=cfg.n_perm_power, seed=cfg.seed,
                           n_perm_calibration=cfg.n_perm_calibration)

    nulls = {
        r["ficha"].ficha_id: {"cords": r["null_cords"].summary(),
                              "groups": r["null_groups"].summary()}
        for r in rows
    }
    nulls[REFERENCE_ID] = {"cords": ref_nc.summary(), "groups": ref_ng.summary()}
    status_counts: dict[str, int] = {}
    for c in candidates:
        status_counts[c["status"]] = status_counts.get(c["status"], 0) + 1
    status_counts["no_evaluable"] = len(not_eval)

    results = {
        "meta": {
            "tool": "KnotZero / QuipuBLAST",
            "version": __version__,
            "generated_at": datetime.now(UTC).isoformat(),
            "runtime_s": round(time.perf_counter() - t0, 2),
            "config": {**{k: v for k, v in cfg.__dict__.items() if k != "params"},
                       "params": cfg.params.to_dict()},
        },
        "motif": motif.to_dict(),
        "corpus": {
            "inventory_entries": inventory_entries,
            "fichas_total": len(corpus),
            "quipus_total": len({f.quipu_id for f in corpus}),
            "fichas_escaneadas": len(scanned),
            "fichas_evaluables": len(evaluable),
            "fichas_no_evaluables": len(not_eval),
            "pendants_total": int(sum(f.n for f in corpus)),
            "pendants_known": int(sum(int(f.known.sum()) for f in corpus)),
            "status_counts": status_counts,
            "significant_cords_q10": int((q_c <= 0.10).sum()),
            "expected_by_chance_p05": round(0.05 * len(rows), 1),
            "n_perm_cords": cfg.n_perm,
            "n_perm_groups": cfg.n_perm_groups,
            "significant_groups_q10": int((q_g <= 0.10).sum()),
            "observed_p05": int((p_c <= 0.05).sum()),
            "order_repeats_fichas": int(sum(1 for f in corpus if (f.meta.get("order_repeats") or 0) > 0)),
            "order_gaps_fichas": int(sum(1 for f in corpus if (f.meta.get("order_gaps") or 0) > 0)),
        },
        "corpus_null": corpus_null,
        "controls": {
            "positive_reference": {
                "ficha_id": REFERENCE_ID, "hit": ref_hit,
                "null_cords": ref_nc.summary(), "null_groups": ref_ng.summary(),
            },
            "power_analysis": power,
        },
        "candidates": candidates,
        "zero_reading": zero,
        "not_evaluable": not_eval,
        "colors": codec.vocabulary,
        "reference_groups": ref_groups,
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=1),
                                          encoding="utf-8")
    _export_web(results, nulls, candidates)
    log.info("listo en %.1fs", time.perf_counter() - t0)
    return results


def _knot_verification(f: Ficha, hit: dict, knot_status: dict[str, str]) -> dict:
    """Cuántos valores de la ventana coinciden con la suma de sus nudos (edición Large)."""
    pos = [i for a, b in hit["group_positions"] for i in range(a, b + 1)] + list(hit["c_positions"] or [])
    counts = {"verificado": 0, "sin_nudos_aceptados": 0, "sin_valor": 0, "discrepancia": 0}
    for i in pos:
        st = knot_status.get(f.cord_ids[i])
        if st:
            counts[st] += 1
    return counts | {"cords": len(pos)}


def corpus_e_values(rows: list[dict]) -> np.ndarray:
    """E-value por ficha: coincidencias esperadas en TODO el corpus con un puntaje ≥ al observado.

    E(s) = Σ_j P_j(T_j ≥ s), estimando cada P_j con el nulo de la propia ficha j: las fichas
    tienen distribuciones nulas distintas, así que no basta con multiplicar un p por m.
    """
    M = np.stack([np.nan_to_num(r["null_cords"].null_scores, nan=-np.inf) for r in rows])  # (m, N)
    srt = np.sort(M, axis=1)
    n = M.shape[1]
    out = np.empty(len(rows))
    for i, r in enumerate(rows):
        s = r["hit"]["score"] - 1e-12
        exceed = n - np.array([np.searchsorted(row, s, side="left") for row in srt])
        out[i] = max(float((exceed / n).sum()), 1.0 / n)  # cota inferior: resolución del muestreo
    return out


def corpus_match_counts(rows: list[dict], n_perm: int, thresholds=(0.60, 0.75)) -> dict:
    """Pregunta 3 de la guía: ¿cuántas coincidencias con el orden original y cuántas al mezclar?

    Para cada mezcla k se aplica LA MISMA REGLA (puntaje ≥ umbral) a la k-ésima permutación de
    cada ficha y se cuentan las fichas que la cumplen; eso da la distribución del número de
    coincidencias en un "corpus barajado", que se compara con el corpus real.
    """
    M = np.stack([r["null_cords"].null_scores[:n_perm] for r in rows])        # (fichas, n_perm)
    real_scores = np.array([r["hit"]["score"] for r in rows])
    out = {}
    for t in thresholds:
        real = int((real_scores >= t).sum())
        counts = (t <= M).sum(axis=0)
        out[f"{t:.2f}"] = {
            "threshold": t,
            "real": real,
            "null_mean": round(float(counts.mean()), 2),
            "null_q95": float(np.quantile(counts, 0.95)),
            "null_max": int(counts.max()),
            "p_value": (1 + int((counts >= real).sum())) / (n_perm + 1),
            "null_counts_hist": np.bincount(counts).tolist(),
            "n_perm": n_perm,
        }
    return out


def _export_web(results: dict, nulls: dict, candidates: list) -> None:
    """JSON livianos para la web: sólo RESULTADOS DERIVADOS (puntajes, sumas, nulos).

    Las cuerdas no se exportan: la web las lee en tiempo de ejecución desde las fuentes
    oficiales (Open Quipu y hackatonquipu.com), así el repositorio no redistribuye el corpus.
    """
    web = PATHS.web_data
    web.mkdir(parents=True, exist_ok=True)
    summary = {k: v for k, v in results.items() if k != "candidates"}
    summary["candidates"] = candidates
    (web / "results.json").write_text(json.dumps(summary, ensure_ascii=False), encoding="utf-8")
    (web / "nulls.json").write_text(json.dumps(nulls, ensure_ascii=False), encoding="utf-8")
    sync_galaxy_status(web / "galaxy.json", candidates)


def sync_galaxy_status(path: Path, candidates: list) -> int:
    """Actualiza estado, puntaje y puesto de cada punto de la galaxia Quipu2Vec con esta corrida.

    Los embeddings no dependen del ranking: si cambia la regla de clasificación basta con
    sincronizar las etiquetas, sin reentrenar. Devuelve cuántos puntos cambiaron.
    """
    if not path.exists():
        return 0
    galaxy = json.loads(path.read_text(encoding="utf-8"))
    by_id = {c["ficha_id"]: c for c in candidates}
    changed = 0
    for pt in galaxy["points"]:
        c = by_id.get(pt["ficha_id"])
        new = ((c["status"], c["score"], c["rank"]) if c else
               ("referencia" if pt["status"] == "referencia" else "no_evaluable", None, None))
        if (pt["status"], pt["score"], pt["rank"]) != new:
            pt["status"], pt["score"], pt["rank"] = new
            changed += 1
    for n in galaxy.get("neighbors_of_reference", []):
        c = by_id.get(n["ficha_id"])
        n["rank"] = c["rank"] if c else None
    agreement = galaxy.get("meta", {}).get("agreement_with_quipublast")
    if agreement:  # el solapamiento depende de los puestos: se recalcula con esta corrida
        near = sorted((pt for pt in galaxy["points"] if pt["status"] != "referencia"),
                      key=lambda pt: -pt["sim_ref"])[:25]
        agreement["top25_overlap"] = sum(1 for pt in near if pt["rank"] is not None and pt["rank"] <= 25)
    path.write_text(json.dumps(galaxy, ensure_ascii=False, allow_nan=False), encoding="utf-8")
    return changed
