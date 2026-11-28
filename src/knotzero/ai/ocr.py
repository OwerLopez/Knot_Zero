"""Transcripción (OCR) con Gemini de fuentes escaneadas sin capa de texto (p. ej. Murra 1983).

El PDF de Chungará es una imagen por página: sin OCR el asistente no puede citarlo. La
transcripción se guarda por página en `data/raw/docs/<nombre>.pages.json` y la base de
conocimiento la usa con su número de página para citar con precisión.
"""
from __future__ import annotations

import json
import logging
import os

from knotzero.ai.assistant import load_env
from knotzero.config import PATHS

log = logging.getLogger(__name__)

PROMPT = ("Transcribe fielmente el texto de esta página en español, sin resumir ni traducir. "
          "Conserva cifras, nombres propios y notas al pie. Si hay tablas, transcríbelas fila por fila.")


def ocr_pdf(name: str = "murra_1983_mita.pdf", model: str | None = None) -> dict[int, str]:
    load_env()
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("Falta GEMINI_API_KEY en .env")
    from google import genai
    from google.genai import types
    from pypdf import PdfReader, PdfWriter

    src = PATHS.raw / "docs" / name
    out = src.with_suffix(".pages.json")
    done: dict[str, str] = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}
    client = genai.Client(api_key=key)
    reader = PdfReader(str(src))
    for i, page in enumerate(reader.pages, 1):
        if str(i) in done:
            continue
        w = PdfWriter()
        w.add_page(page)
        tmp = PATHS.data / "ocr_page.pdf"
        with open(tmp, "wb") as f:
            w.write(f)
        resp = client.models.generate_content(
            model=model or os.environ.get("GEMINI_MODEL", "gemini-2.5-flash"),
            contents=[types.Part.from_bytes(data=tmp.read_bytes(), mime_type="application/pdf"), PROMPT],
        )
        done[str(i)] = (resp.text or "").strip()
        out.write_text(json.dumps(done, ensure_ascii=False, indent=1), encoding="utf-8")
        log.info("OCR p. %d: %d caracteres", i, len(done[str(i)]))
    return {int(k): v for k, v in done.items()}
