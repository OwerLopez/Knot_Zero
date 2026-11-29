"""Pre-genera las lecturas etnohistóricas citadas de todas las fichas evaluables.

Cada lectura pasa el mismo contrato que el endpoint en vivo (`knotzero.ai.reading._validate`):
una pregunta de investigación sin cifras que cita una página de Rojas y otra de Murra. El archivo
resultante (`web/public/data/readings.json`) sólo guarda el texto generado y los localizadores de
las páginas citadas, nunca el texto de las fuentes. Así la web publicada no depende de un servidor.

Uso: python scripts/precompute_readings.py   (reanuda si el archivo ya existe)
"""
from __future__ import annotations

import json
import sys
import time

from knotzero.ai.reading import generate_reading
from knotzero.config import PATHS

OUT = PATHS.web_data / "readings.json"


def main() -> int:
    res = json.loads((PATHS.artifacts / "results.json").read_text(encoding="utf-8"))
    run = res["meta"]["generated_at"]
    done = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    if done.get("run") != run:
        done = {"run": run, "readings": {}, "failed": {}}
    todo = [c for c in res["candidates"] if c["ficha_id"] not in done["readings"]]
    print(f"{len(todo)} lecturas por generar", flush=True)
    for i, c in enumerate(todo, 1):
        for attempt in range(4):
            try:
                out = generate_reading(c, run)
                done["readings"][c["ficha_id"]] = out
                done["failed"].pop(c["ficha_id"], None)
                break
            except Exception as error:  # cuota o contrato: reintento con espera creciente
                done["failed"][c["ficha_id"]] = str(error)[:200]
                time.sleep(4 * (attempt + 1))
        if i % 10 == 0 or i == len(todo):
            OUT.write_text(json.dumps(done, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            print(f"{i}/{len(todo)} · fallidas {len(done['failed'])}", flush=True)
    OUT.write_text(json.dumps(done, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return 0 if not done["failed"] else 1


if __name__ == "__main__":
    sys.exit(main())
