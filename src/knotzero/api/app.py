"""API REST de KnotZero (FastAPI).

  GET  /api/health                      estado y capacidades
  GET  /api/candidates?limit=10         ranking
  GET  /api/fichas/{id}/scan?top=3      QuipuBLAST en vivo sobre una ficha
  POST /api/fichas/{id}/permutation     test de azar en vivo {n_perm, model}
  POST /api/ask                         asistente CRAG + guardia numérica {question, ficha_id?}

Si existe `web/dist`, también sirve la web (un solo proceso para la demo).
Uso:  uvicorn knotzero.api.app:app --port 8000
"""
from __future__ import annotations

import json
from functools import lru_cache

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from knotzero import __version__
from knotzero.config import PATHS

app = FastAPI(title="KnotZero API", version=__version__)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["*"])


@lru_cache(maxsize=1)
def _results() -> dict:
    return json.loads((PATHS.artifacts / "results.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _engine():
    from knotzero.core.blast import QuipuBlast
    from knotzero.core.fichas import load_fichas
    from knotzero.core.motif import derive_motif
    from knotzero.data.lakehouse import connect

    with connect(read_only=True) as con:
        fichas = load_fichas(con)
    return fichas, QuipuBlast(derive_motif(fichas["QU1001#1"]))


def _ficha(fid: str):
    fichas, engine = _engine()
    key = fid.upper() if "#" in fid else f"{fid.upper()}#1"
    if key not in fichas:
        raise HTTPException(404, f"ficha {fid} no encontrada")
    return fichas[key], engine


class PermutationRequest(BaseModel):
    n_perm: int = Field(499, ge=99, le=4999)
    model: str = Field("cords", pattern="^(cords|groups)$")


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=600)
    ficha_id: str | None = None


@app.get("/api/health")
def health() -> dict:
    import os

    from knotzero.ai.assistant import load_env

    load_env()
    return {"version": __version__, "results": (PATHS.artifacts / "results.json").exists(),
            "lakehouse": PATHS.lakehouse.exists(), "assistant": bool(os.environ.get("GEMINI_API_KEY"))}


@app.get("/api/candidates")
def candidates(limit: int = Query(10, ge=1, le=100)) -> list[dict]:
    return _results()["candidates"][:limit]


@app.get("/api/fichas/{fid}/scan")
def scan(fid: str, top: int = Query(3, ge=1, le=10)) -> dict:
    f, engine = _ficha(fid)
    return {"ficha_id": f.ficha_id, "hits": engine.explain(f, top=top)}


@app.post("/api/fichas/{fid}/permutation")
def permutation(fid: str, req: PermutationRequest) -> dict:
    from knotzero.core.null import NotEvaluable, cord_permutation_null, group_permutation_null

    f, engine = _ficha(fid)
    fn = group_permutation_null if req.model == "groups" else cord_permutation_null
    try:
        return fn(engine, f, n_perm=req.n_perm).summary()
    except NotEvaluable as e:
        raise HTTPException(422, {"status": "no_evaluable", "detail": str(e)}) from e


@app.post("/api/ask")
def ask(req: AskRequest) -> dict:
    from knotzero.ai.assistant import get_assistant

    try:
        return get_assistant().ask(req.question, req.ficha_id).to_dict()
    except Exception as e:  # errores del proveedor no deben tumbar la demo
        raise HTTPException(502, f"asistente no disponible: {e}") from e


_dist = PATHS.root / "web" / "dist"
if _dist.exists():
    app.mount("/", StaticFiles(directory=_dist, html=True), name="web")
