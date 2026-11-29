"""Pre-genera las lecturas etnohistóricas citadas de todas las fichas evaluables.

Cada lectura pasa el mismo contrato que el endpoint en vivo (`knotzero.ai.reading._validate`):
una pregunta de investigación sin cifras que cita una página de Rojas y otra de Murra. El archivo
resultante (`web/public/data/readings.json`) sólo guarda el texto generado y los localizadores de
las páginas citadas, nunca el texto de las fuentes. Así la web publicada no depende de un servidor.

Uso: python scripts/precompute_readings.py   (reanuda si el archivo ya existe)
"""
from __future__ import annotations

import json
import time
from argparse import ArgumentParser
from collections.abc import Callable, Iterator
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from tempfile import NamedTemporaryFile

from knotzero.ai.reading import generate_local_batch, generate_reading
from knotzero.config import PATHS

OUT = PATHS.web_data / "readings.json"
LocalCompletion = Callable[[list[str]], list[str]]


def checkpoint(done: dict) -> None:
    with NamedTemporaryFile(mode="w", dir=OUT.parent, encoding="utf-8", suffix=".tmp", delete=False) as temporary:
        path = Path(temporary.name)
        json.dump(done, temporary, ensure_ascii=False, separators=(",", ":"))
    try:
        path.replace(OUT)
    finally:
        path.unlink(missing_ok=True)


def read(candidate: dict, run: str) -> tuple[dict | None, str]:
    for attempt in range(4):
        try:
            return generate_reading(candidate, run), ""
        except Exception as error:
            reason = str(error)[:200]
            if attempt < 3:
                time.sleep(4 * (attempt + 1))
    return None, reason


def cloud_readings(todo: list[dict], run: str, workers: int) -> Iterator[tuple[str, dict | None, str]]:
    with ProcessPoolExecutor(max_workers=workers) as pool:
        tasks = {pool.submit(read, candidate, run): candidate["ficha_id"] for candidate in todo}
        for task in as_completed(tasks):
            yield tasks[task], *task.result()


def local_model(name: str) -> LocalCompletion:
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    if not torch.cuda.is_available():
        raise RuntimeError("La generación local requiere PyTorch con CUDA.")
    tokenizer = AutoTokenizer.from_pretrained(name, padding_side="left")
    quantization = BitsAndBytesConfig(
        load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.float16,
    )
    model = AutoModelForCausalLM.from_pretrained(
        name, device_map={"": 0}, quantization_config=quantization, dtype=torch.float16,
    ).eval()

    @torch.inference_mode()
    def complete(prompts: list[str]) -> list[str]:
        system = (
            "Genera preguntas críticas de investigación en español. Devuelve sólo JSON válido. "
            "La pregunta debe conectar un rasgo estructural presente en la ficha con una comparación con "
            "el protocolo de Rojas. Evita repetir la instrucción como pregunta. Explica en límites qué evidencia "
            "independiente haría falta y menciona la cautela de Murra sobre la lectura de las etnocategorías "
            "con el testimonio colonial. No atribuyas contenido a esta ficha."
        )
        chats = [[{"role": "system", "content": system}, {"role": "user", "content": p}] for p in prompts]
        formatted = tokenizer.apply_chat_template(chats, add_generation_prompt=True, tokenize=False)
        encoded = tokenizer(formatted, padding=True, return_tensors="pt", add_special_tokens=False).to(model.device)
        output = model.generate(**encoded, max_new_tokens=300, do_sample=False)
        responses = tokenizer.batch_decode(output[:, encoded["input_ids"].shape[1]:], skip_special_tokens=True)
        return [answer.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                for answer in responses]

    return complete


def local_readings(todo: list[dict], run: str, name: str) -> Iterator[tuple[str, dict | None, str]]:
    complete = local_model(name)
    batch_size = 8
    for offset in range(0, len(todo), batch_size):
        yield from generate_local_batch(todo[offset:offset + batch_size], run, name, complete)


def main(workers: int = 1, model_name: str | None = None) -> int:
    res = json.loads((PATHS.web_data / "results.json").read_text(encoding="utf-8"))
    run = res["meta"]["generated_at"]
    done = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    if done.get("run") != run:
        done = {"run": run, "readings": {}, "failed": {}}
    todo = [c for c in res["candidates"] if c["ficha_id"] not in done["readings"]]
    print(f"{len(todo)} lecturas por generar", flush=True)
    if not todo:
        return 0
    stream = local_readings(todo, run, model_name) if model_name else cloud_readings(todo, run, workers)
    for i, (key, reading, reason) in enumerate(stream, 1):
        if reading is None:
            done["failed"][key] = reason
        else:
            done["readings"][key] = reading
            done["failed"].pop(key, None)
        checkpoint(done)
        if i % 10 == 0 or i == len(todo):
            print(f"{i}/{len(todo)} · fallidas {len(done['failed'])}", flush=True)
    return 0 if not done["failed"] else 1


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=1, help="Procesos de generación simultáneos.")
    parser.add_argument("--local-model", help="Modelo Transformers para generar sin Gemini, con CUDA.")
    args = parser.parse_args()
    if args.workers < 1:
        parser.error("--workers debe ser positivo")
    if args.local_model and args.workers != 1:
        parser.error("La generación local usa un solo proceso.")
    raise SystemExit(main(args.workers, args.local_model))
