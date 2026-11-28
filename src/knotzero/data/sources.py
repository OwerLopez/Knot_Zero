"""Catálogo de fuentes oficiales del reto (fijadas a un commit inmutable de Open Quipu).

Los archivos NO se versionan en el repositorio (bases del reto, sección 8): se descargan
con `knotzero ingest` y se registra su SHA-256 para trazabilidad.
"""
from __future__ import annotations

from dataclasses import dataclass

OPEN_QUIPU_COMMIT = "00f56d77fd021ead55177dd046c34340638c2609"
OPEN_QUIPU = f"https://raw.githubusercontent.com/open-quipu/quipus/{OPEN_QUIPU_COMMIT}"
HACKATHON = "https://hackatonquipu.com/recursos"


@dataclass(frozen=True)
class Source:
    key: str
    url: str
    path: str
    description: str
    required: bool = True


SOURCES: tuple[Source, ...] = (
    Source(
        "medium",
        f"{OPEN_QUIPU}/medium/quipus.sqlite",
        "open_quipu/medium/quipus.sqlite",
        "Corpus Medium: 600 fichas, 52 706 cuerdas con subsidiarias y espaciado.",
    ),
    Source(
        "large",
        f"{OPEN_QUIPU}/large/quipus.sqlite",
        "open_quipu/large/quipus.sqlite",
        "Corpus Large: Medium + tablas originales OKR (nudos, colores, medidas).",
        required=False,
    ),
    Source(
        "huanuco",
        f"{HACKATHON}/huanuco/quipus.sqlite",
        "huanuco/quipus.sqlite",
        "Ficha de referencia QU1001 (reproducción moderna del Quipu de Huánuco).",
    ),
    Source(
        "huanuco_spacing",
        f"{HACKATHON}/huanuco/model_group_spacing.csv",
        "huanuco/model_group_spacing.csv",
        "Grupos del modelo de Huánuco (primera/última cuerda y espaciado ilustrativo).",
    ),
    Source(
        "huanuco_presentation",
        f"{HACKATHON}/huanuco/presentation.pdf",
        "docs/huanuco_presentation.pdf",
        "Presentación 'Quipu Huánuco' de Alejo Rojas (protocolo de 1549).",
        required=False,
    ),
    Source(
        "murra_1983",
        "https://www.chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf",
        "docs/murra_1983_mita.pdf",
        "Murra (1983), La mit'a al Tawantinsuyu: prestaciones de los grupos étnicos. Chungará 10.",
        required=False,
    ),
    Source(
        "visita_1549",
        "https://worldhistorycommons.org/report-general-inspection-chupaychu",
        "docs/visita_1549_chupaychu.html",
        "Extracto (en inglés) de la visita general de 1549 a los chupaychu, enlazado en la guía.",
        required=False,
    ),
    Source(
        "reconstruction_guide",
        f"{HACKATHON}/guia-reconstruir-un-quipu.pdf",
        "docs/guia_reconstruir_quipu.pdf",
        "Guía oficial para reconstruir un quipu desde SQLite.",
        required=False,
    ),
)

BY_KEY = {s.key: s for s in SOURCES}
