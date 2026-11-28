"""Orquestación con Dagster: el pipeline como grafo de assets con linaje visible.

    dagster dev -f orchestration/definitions.py     ->  http://localhost:3000

bronze_sources -> lakehouse_gold -> quipublast_results -> reports
                                 \\-> quipu2vec_galaxy
"""
from __future__ import annotations

from dagster import Definitions, MaterializeResult, MetadataValue, asset


@asset(group_name="bronze", description="Fuentes oficiales descargadas con manifiesto SHA-256.")
def bronze_sources() -> MaterializeResult:
    from knotzero.data.ingest import ingest

    m = ingest()
    return MaterializeResult(metadata={
        "fuentes": len(m["sources"]),
        "manifiesto": MetadataValue.json({s["key"]: s["sha256"][:12] for s in m["sources"]}),
    })


@asset(deps=[bronze_sources], group_name="lakehouse",
       description="Capas silver/gold en DuckDB, validadas con contratos Pandera.")
def lakehouse_gold() -> MaterializeResult:
    from knotzero.data.lakehouse import build_all

    return MaterializeResult(metadata={k: int(v) for k, v in build_all().items()})


@asset(deps=[lakehouse_gold], group_name="analisis",
       description="QuipuBLAST + nulos por permutación + controles + estabilidad.")
def quipublast_results() -> MaterializeResult:
    from knotzero.pipeline import run

    r = run()
    top = r["candidates"][:5]
    return MaterializeResult(metadata={
        "evaluadas": r["corpus"]["fichas_evaluables"],
        "estados": MetadataValue.json(r["corpus"]["status_counts"]),
        "top5": MetadataValue.md("\n".join(
            f"{c['rank']}. {c['quipu_id']} {c['okr_id']} — {c['score']:.3f} ({c['status']})" for c in top)),
    })


@asset(deps=[quipublast_results], group_name="analisis", description="README y Uso del corpus.")
def reports() -> None:
    from knotzero.report import write_reports

    write_reports()


@asset(deps=[lakehouse_gold, quipublast_results], group_name="ml",
       description="Quipu2Vec en GPU: MLflow + LanceDB + galaxia 3D.")
def quipu2vec_galaxy() -> MaterializeResult:
    from knotzero.ml.quipu2vec import run

    g = run()
    return MaterializeResult(metadata={k: float(v) for k, v in g["meta"]["final"].items()})


defs = Definitions(assets=[bronze_sources, lakehouse_gold, quipublast_results, reports, quipu2vec_galaxy])
