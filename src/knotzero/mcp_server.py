"""Servidor MCP de KnotZero: expone el motor como herramientas verificables para agentes de IA.

Cualquier cliente compatible con Model Context Protocol (https://modelcontextprotocol.io) puede
consultar fichas, correr QuipuBLAST y pedir un test de permutación. Las herramientas devuelven
números calculados por el motor determinista; el modelo de lenguaje sólo los explica.

Uso:  python -m knotzero.mcp_server        (transporte stdio)
"""
from __future__ import annotations

import json
from functools import lru_cache

try:  # mcp >= 2.0
    from mcp.server.mcpserver import MCPServer as _Server
except ImportError:  # mcp 1.x
    from mcp.server.fastmcp import FastMCP as _Server

from knotzero.config import PATHS
from knotzero.core.blast import QuipuBlast
from knotzero.core.fichas import Ficha, load_fichas
from knotzero.core.motif import derive_motif
from knotzero.core.null import cord_permutation_null, group_permutation_null
from knotzero.data.lakehouse import connect

mcp = _Server("knotzero")


@lru_cache(maxsize=1)
def _state() -> tuple[dict[str, Ficha], QuipuBlast]:
    with connect(read_only=True) as con:
        fichas = load_fichas(con)
    return fichas, QuipuBlast(derive_motif(fichas["QU1001#1"]))


@lru_cache(maxsize=1)
def _results() -> dict:
    return json.loads((PATHS.artifacts / "results.json").read_text(encoding="utf-8"))


def _resolve(ficha_or_quipu: str) -> Ficha:
    fichas, _ = _state()
    key = ficha_or_quipu.strip().upper()
    if key in fichas:
        return fichas[key]
    if f"{key}#1" in fichas:
        return fichas[f"{key}#1"]
    for f in fichas.values():
        if (f.okr_id or "").upper() == key:
            return f
    raise ValueError(f"No existe la ficha {ficha_or_quipu!r} (usa QU0477, QU0477#1 o KH0492)")


@mcp.tool()
def signature() -> dict:
    """Firma de Huánuco derivada de QU1001: intervalos de proporción y sumas de referencia."""
    _, engine = _state()
    return engine.motif.to_dict()


@mcp.tool()
def corpus_summary() -> dict:
    """Resumen del corpus analizado, controles y conteo de estados."""
    r = _results()
    return {"corpus": r["corpus"], "controls": {
        "positive_reference_p": r["controls"]["positive_reference"]["null_cords"]["p_value"],
        "false_positive_rate": r["controls"]["power_analysis"]["false_positive_rate"],
        "power_grid": r["controls"]["power_analysis"]["grid"],
    }}


@mcp.tool()
def top_candidates(n: int = 5) -> list[dict]:
    """Los n mejores candidatos del ranking con su evidencia (sin el detalle de cuerdas)."""
    keep = ("rank", "ficha_id", "quipu_id", "okr_id", "provenance", "status", "score",
            "window_completeness", "p_cords", "q_cords", "e_value", "p_groups", "stability_top5")
    return [{k: c[k] for k in keep} | {"known_sums": c["hit"]["known_sums"]}
            for c in _results()["candidates"][: max(1, min(n, 50))]]


@mcp.tool()
def scan_ficha(ficha: str, top: int = 3) -> dict:
    """Corre QuipuBLAST sobre una ficha (QU…, QU…#n o KH…) y devuelve sus mejores ventanas."""
    f = _resolve(ficha)
    _, engine = _state()
    return {"ficha_id": f.ficha_id, "okr_id": f.okr_id, "n_pendants": f.n, "n_groups": f.k,
            "hits": engine.explain(f, top=max(1, min(top, 10)))}


@mcp.tool()
def permutation_test(ficha: str, n_perm: int = 499, model: str = "cords") -> dict:
    """Test de azar: compara el orden real con n_perm mezclas ('cords' o 'groups')."""
    f = _resolve(ficha)
    _, engine = _state()
    n_perm = max(99, min(n_perm, 4999))
    from knotzero.core.null import NotEvaluable

    fn = group_permutation_null if model == "groups" else cord_permutation_null
    try:
        return fn(engine, f, n_perm=n_perm).summary()
    except NotEvaluable as e:
        return {"status": "no_evaluable", "detail": str(e)}


if __name__ == "__main__":
    mcp.run()
