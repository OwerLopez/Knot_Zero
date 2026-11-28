"""Base de conocimiento para el asistente: documentos oficiales troceados con su cita exacta.

Fuentes: presentación de A. Rojas (PDF oficial), método y referencias de KnotZero, y una ficha
estructurada por candidato generada desde `artifacts/results.json` (números del motor).
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass

from knotzero.config import PATHS


@dataclass(frozen=True)
class Chunk:
    id: str
    source: str        # nombre legible de la fuente
    locator: str       # página / sección
    text: str
    url: str | None = None


def _split(text: str, size: int = 900, overlap: int = 150) -> list[str]:
    text = re.sub(r"[ \t]+", " ", text).strip()
    if len(text) <= size:
        return [text] if text else []
    out, i = [], 0
    while i < len(text):
        out.append(text[i:i + size])
        i += size - overlap
    return out


def _pdf_chunks(path, source: str, url: str) -> list[Chunk]:
    from pypdf import PdfReader

    chunks = []
    for p, page in enumerate(PdfReader(str(path)).pages, 1):
        for j, piece in enumerate(_split(page.extract_text() or "")):
            chunks.append(Chunk(f"{source}:p{p}:{j}", source, f"p. {p}", piece, url))
    return chunks


def _md_chunks(path, source: str) -> list[Chunk]:
    text = path.read_text(encoding="utf-8")
    chunks = []
    for sec in re.split(r"\n(?=#{1,3} )", text):
        title = sec.splitlines()[0].lstrip("# ").strip() if sec.strip() else ""
        for j, piece in enumerate(_split(sec)):
            chunks.append(Chunk(f"{source}:{title}:{j}", source, title, piece))
    return chunks


def candidate_fact_sheet(c: dict) -> str:
    """Ficha de hechos de un candidato: TODO número aquí viene del motor."""
    h = c["hit"]
    s = h["known_sums"]
    comp = ", ".join(f"{k}={v:.2f}" for k, v in h["components"].items())
    return (
        f"Candidato #{c['rank']} {c['quipu_id']} ({c['okr_id']}), procedencia {c.get('provenance') or 'desconocida'}, "
        f"museo {c.get('museum') or 'desconocido'}. Estado: {c['status']}. "
        f"Bloque 1 = ({s['A1']} + {s['B1']}) + {s['C1']}; bloque 2 = ({s['A2']} + {s['B2']}) + {s['C2']}. "
        f"Sumas con valores ausentes (cotas inferiores): {h['sums_are_lower_bounds']}. "
        f"Puntaje ajustado {c['score']:.3f}, completitud {c['window_completeness']:.2f}, "
        f"p (mezcla de cuerdas) {c['p_cords']:.3f}, q BH {c['q_cords']:.3f}, E-value {c['e_value']:.2f}, "
        f"p (mezcla de grupos) {c['p_groups']:.3f}, estabilidad top-5 {c['stability_top5']:.2f}. "
        f"Componentes: {comp}. Colgantes {c['n_pendants']}, grupos {c['n_groups']}. "
        f"Posiciones de grupos (0-based): {h['group_positions']}; cuerdas C: {h['c_positions']}."
    )


def build_chunks() -> list[Chunk]:
    chunks: list[Chunk] = []
    pres = PATHS.raw / "docs/huanuco_presentation.pdf"
    if pres.exists():
        chunks += _pdf_chunks(pres, "Rojas, Quipu Huánuco (presentación oficial)",
                              "https://hackatonquipu.com/recursos/huanuco/presentation.pdf")
    murra_pages = PATHS.raw / "docs/murra_1983_mita.pages.json"  # PDF escaneado: requiere OCR
    if murra_pages.exists():
        src = "Murra (1983), La mit'a al Tawantinsuyu, Chungará 10"
        url = "https://www.chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf"
        pages = json.loads(murra_pages.read_text(encoding="utf-8"))
        for page, text in sorted(pages.items(), key=lambda kv: int(kv[0])):
            for j, piece in enumerate(_split(text)):
                chunks.append(Chunk(f"murra:p{page}:{j}", src, f"p. {page}", piece, url))
    for name, src in (("METODO.md", "KnotZero, Método"), ("REFERENCIAS.md", "KnotZero, Referencias")):
        p = PATHS.root / "docs" / name
        if p.exists():
            chunks += _md_chunks(p, src)
    res = PATHS.artifacts / "results.json"
    if res.exists():
        r = json.loads(res.read_text(encoding="utf-8"))
        for c in r["candidates"][:40]:
            chunks.append(Chunk(f"motor:{c['ficha_id']}", "Motor QuipuBLAST (resultados)", c["ficha_id"],
                                candidate_fact_sheet(c)))
        m = r["motif"]["reference"]
        chunks.append(Chunk("motor:firma", "Motor QuipuBLAST (firma)", "QU1001",
                            "Firma de Huánuco derivada de QU1001: " + ", ".join(f"{k}={v:g}" for k, v in m.items())))
        cs = r["corpus"]
        chunks.append(Chunk("motor:corpus", "Motor QuipuBLAST (corpus)", "resumen",
                            "Resumen del corpus: " + json.dumps(cs, ensure_ascii=False)))
    return chunks
