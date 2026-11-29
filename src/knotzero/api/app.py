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
import logging
import re
import sqlite3
from functools import lru_cache

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from knotzero import __version__
from knotzero.config import PATHS

log = logging.getLogger(__name__)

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


class ChatTurn(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., max_length=4000)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=600)
    ficha_id: str | None = None
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)


class StructureRequest(BaseModel):
    targets: list[float] = Field(..., min_length=2, max_length=8)
    scale: str = Field("proportion", pattern="^(proportion|absolute)$")
    sigma: float = Field(0.15, gt=0, le=2)
    min_completeness: float = Field(0.8, gt=0, le=1)
    total_cord: bool = False
    horizon: int = Field(3, ge=1, le=20)
    n_perm: int = Field(999, ge=99, le=4999)
    seed: int | None = None  # por defecto, la semilla de la corrida publicada (la misma que usa la web)
    exclude: str | None = None
    limit: int = Field(50, ge=1, le=600)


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


@app.post("/api/structure")
def structure(req: StructureRequest) -> dict:
    """Laboratorio de estructuras: mismo contrato y mismos números que el motor del navegador."""
    from knotzero.core.structure import Pattern, search

    fichas, _ = _engine()
    pat = Pattern(targets=tuple(req.targets), scale=req.scale, sigma=req.sigma,
                  min_completeness=req.min_completeness, total_cord=req.total_cord, horizon=req.horizon)
    if err := pat.error():
        raise HTTPException(422, err)
    corpus = [f for fid, f in fichas.items() if fid != "QU1001#1"]
    seed = req.seed if req.seed is not None else int(_results()["meta"]["config"]["seed"])
    res = search(corpus, pat, n_perm=req.n_perm, seed=seed, exclude=req.exclude)
    res["entries"] = res["entries"][: req.limit]
    return res


@app.post("/api/ask")
def ask(req: AskRequest) -> dict:
    from knotzero.ai.assistant import get_assistant

    try:
        history = [turn.model_dump() for turn in req.history]
        return get_assistant().ask(req.question, req.ficha_id, history).to_dict()
    except Exception as e:  # errores del proveedor no deben tumbar la demo
        raise HTTPException(502, f"asistente no disponible: {e}") from e



def _normalized_id(fid: str) -> str:
    match = re.fullmatch(r"(QU\d+)(?:#([1-9]\d*))?", fid.upper())
    if not match:
        raise HTTPException(404, "Identificador de ficha inválido.")
    return f"{match[1]}#{match[2] or 1}"


def _candidate(fid: str) -> tuple[dict, dict]:
    fid = _normalized_id(fid)
    results = _results()
    record = next((c for c in results["candidates"] if c["ficha_id"] == fid), None)
    if record is None:
        raise HTTPException(404, "La ficha carece de un resultado evaluable en esta corrida.")
    return record, results


@app.get("/api/fichas/{fid}/measured")
def measured(fid: str) -> dict:
    from knotzero.data.measured import load_measured

    try:
        return load_measured(_normalized_id(fid))
    except sqlite3.Error as error:
        log.warning("No se pudo leer Large: %s", error)
        raise HTTPException(503, "Edición Large no disponible en el servidor.") from error


@app.post("/api/fichas/{fid}/reading")
def reading(fid: str) -> dict:
    from knotzero.ai.reading import generate_reading

    candidate, results = _candidate(fid)
    try:
        return generate_reading(candidate, results["meta"]["generated_at"])
    except (FileNotFoundError, ValueError, RuntimeError) as error:
        raise HTTPException(503, str(error)) from error
    except Exception as error:
        log.warning("Falló la lectura etnohistórica: %s", error)
        raise HTTPException(502, "El proveedor no pudo generar una lectura citada.") from error


@app.get("/api/fichas/{fid}/evidence.pdf")
def evidence_pdf(fid: str) -> Response:
    from knotzero.data.measured import load_measured
    from knotzero.evidence import candidate_pdf

    candidate, results = _candidate(fid)
    path = PATHS.web_data / "nulls.json"
    nulls = json.loads(path.read_text(encoding="utf-8")).get(candidate["ficha_id"]) if path.exists() else None
    try:
        measurements = load_measured(candidate["ficha_id"])
    except sqlite3.Error:
        measurements = None
    pdf = candidate_pdf(candidate, results, nulls, measurements)
    filename = "knotzero-" + candidate["ficha_id"].replace("#", "-") + ".pdf"
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{filename}"'})


_dist = PATHS.root / "web" / "dist"
if _dist.exists():
    app.mount("/", StaticFiles(directory=_dist, html=True), name="web")
