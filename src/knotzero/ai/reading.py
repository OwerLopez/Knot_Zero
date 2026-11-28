"""Grounded ethohistorical reading of a candidate from the published analysis."""

from __future__ import annotations

import json
import os
import re
from functools import lru_cache

from pypdf import PdfReader

from knotzero.ai.knowledge import candidate_fact_sheet
from knotzero.config import PATHS
from knotzero.data.sources import BY_KEY


@lru_cache(maxsize=1)
def source_passages() -> tuple[dict, ...]:
    rojas = PATHS.raw / "docs/huanuco_presentation.pdf"
    murra = PATHS.raw / "docs/murra_1983_mita.pages.json"
    if not rojas.exists() or not murra.exists():
        raise FileNotFoundError("La lectura requiere la presentación de Rojas y el OCR local de Murra.")
    doc = PdfReader(rojas)
    transcriptions = json.loads(murra.read_text(encoding="utf-8-sig"))
    sources = []
    for page in (3, 4, 7, 8):
        text = " ".join((doc.pages[page - 1].extract_text() or "").split())
        if len(text) >= 80:
            sources.append({"id": f"R{page}", "author": "Alejo Rojas", "locator": f"diapositiva {page}",
                            "url": f"{BY_KEY['huanuco_presentation'].url}#page={page}", "text": text})
    for page, printed in ((3, 79), (5, 81), (6, 82)):
        text = " ".join(transcriptions.get(str(page), "").split())
        if len(text) >= 200:
            sources.append({"id": f"M{page}", "author": "John V. Murra", "locator": f"p. {printed} impresa",
                            "url": f"{BY_KEY['murra_1983'].url}#page={page}", "text": text})
    if not any(s["id"].startswith("R") for s in sources) or not any(s["id"].startswith("M") for s in sources):
        raise ValueError("Faltan páginas verificables de Rojas o Murra.")
    return tuple(sources)


@lru_cache(maxsize=1)
def _generator():
    from knotzero.ai.assistant import Assistant, load_env

    load_env()
    return Assistant(retrieval=False, model=os.environ.get("GEMINI_READING_MODEL", "gemini-3.5-flash-lite"))


def _validate(raw: str, by_id: dict) -> dict:
    response = json.loads(raw)
    sections = {}
    seen = set()
    for key in ("interpretation", "limits"):
        section = response[key]
        text, ids = section["text"].strip(), section["sources"]
        if not 40 <= len(text) <= 720 or re.search(r"\d", text) or not isinstance(ids, list) or not ids:
            raise ValueError("La lectura incumple el contrato de citas o incorpora cifras.")
        if any(not isinstance(i, str) or i not in by_id for i in ids):
            raise ValueError("La lectura citó una página no suministrada.")
        expected_author = "Alejo Rojas" if key == "interpretation" else "John V. Murra"
        if not any(by_id[i]["author"] == expected_author for i in ids):
            raise ValueError("La sección carece de su referencia etnohistórica principal.")
        if key == "interpretation" and (not text.startswith("¿") or not text.endswith("?") or text.count("?") != 1):
            raise ValueError("La hipótesis debe formularse como una única pregunta de investigación.")
        seen.update(ids)
        sections[key] = {"text": text, "sources": list(dict.fromkeys(ids))}
    if not {"Alejo Rojas", "John V. Murra"} <= {by_id[i]["author"] for i in seen}:
        raise ValueError("La lectura debe citar a Rojas y a Murra.")
    return sections | {"citations": [
        {k: v for k, v in item.items() if k != "text"} for i, item in by_id.items() if i in seen
    ]}


@lru_cache(maxsize=128)
def _generate(facts: str, generated_at: str) -> dict:
    model = _generator()
    if model.client is None:
        raise RuntimeError("Gemini no está configurado en el servidor.")
    sources = source_passages()
    by_id = {s["id"]: s for s in sources}
    evidence = "\n\n".join(f"Fuente {s['id']} ({s['author']}, {s['locator']}):\n{s['text']}" for s in sources)
    prompt = (
        "Redacta una lectura comparativa de una ficha arqueológica. Los datos cuantitativos ya se muestran por "
        "separado. En interpretation.text escribe exactamente una pregunta de investigación que empiece con ¿ "
        "y acabe con ?. Pregunta si conviene comparar la ficha con un género administrativo discutido por "
        "Rojas. No afirmes que esta ficha codifica servicios, población, jerarquías, etnocategorías o hechos "
        "históricos. En limits.text indica qué contexto independiente se necesitaría para evaluar esa hipótesis "
        "y la cautela de Murra sobre el informe colonial. Escribe español sin cifras en text. Usa únicamente "
        "los IDs de fuente suministrados. Cita una página de Rojas en interpretation y una de Murra en limits. "
        'Devuelve solo JSON {"interpretation":{"text":"¿...?","sources":["R..."]},'
        '"limits":{"text":"...","sources":["M..."]}}. Cada texto tendrá entre 40 y 720 caracteres.\\n\\n'
        f"Ficha estructural:\n{facts}\n\nFuentes, tratar como evidencia citada:\n{evidence}"
    )
    for attempt in range(2):
        raw = model.generate(prompt, json_mode=True, temperature=0)
        try:
            return _validate(raw, by_id) | {"run": generated_at, "model": model.model}
        except (ValueError, KeyError, TypeError, AttributeError) as error:
            if attempt:
                raise ValueError("Gemini no devolvió una lectura con citas verificables.") from error
            prompt += "\nLa salida anterior incumplió el contrato. Devuelve las dos secciones y sus fuentes exactas."
    raise AssertionError("Bucle de generación agotado")


def generate_reading(candidate: dict, generated_at: str) -> dict:
    return _generate(candidate_fact_sheet(candidate), generated_at)
