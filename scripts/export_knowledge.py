"""Exporta la base de conocimiento del asistente para la función serverless (`web/api/_lib`).

Incluye los fragmentos de `knotzero.ai.knowledge.build_chunks` (presentación oficial de Rojas,
método, referencias y la ficha de hechos de cada candidato generada desde results.json), excepto
el OCR completo de Murra (1983): ese texto protegido no se publica en el repositorio. Los hechos
de Murra que usa el sitio, con su página, se agregan desde `web/src/lib/history.ts` en el paso
`npm run knowledge` (scripts/export-knowledge.ts).
"""
from __future__ import annotations

import json
import sys

from knotzero.ai.knowledge import build_chunks
from knotzero.config import PATHS


def main() -> int:
    chunks = [c for c in build_chunks() if not c.id.startswith("murra:")]
    out = PATHS.root / "web" / "api" / "_lib" / "knowledge.base.json"
    out.write_text(json.dumps([c.__dict__ for c in chunks], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(chunks)} fragmentos -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
