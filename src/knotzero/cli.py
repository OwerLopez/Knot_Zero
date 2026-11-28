"""CLI: `knotzero ingest | build | analyze | all`."""
from __future__ import annotations

import argparse
import json
import logging
import sys


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="knotzero", description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_ing = sub.add_parser("ingest", help="descarga las fuentes oficiales (bronze)")
    p_ing.add_argument("--no-optional", action="store_true")
    p_ing.add_argument("--force", action="store_true")
    sub.add_parser("build", help="construye el lakehouse silver/gold y valida contratos")
    sub.add_parser("report", help="regenera README (resultados) y docs/USO_DEL_CORPUS.md")
    p_an = sub.add_parser("analyze", help="QuipuBLAST + nulos + controles")
    p_an.add_argument("--n-perm", type=int, default=4_999)
    p_an.add_argument("--stability-runs", type=int, default=200)
    p_emb = sub.add_parser("embed", help="entrena Quipu2Vec (GPU si hay) y exporta la galaxia 3D")
    p_emb.add_argument("--epochs", type=int, default=60)
    sub.add_parser("vision", help="lee la foto oficial de la réplica de Huánuco (prototipo)")
    sub.add_parser("ocr", help="transcribe con Gemini el PDF escaneado de Murra (1983) para el asistente")
    p_all = sub.add_parser("all", help="ingest + build + analyze")
    p_all.add_argument("--n-perm", type=int, default=4_999)
    parser.add_argument("-v", "--verbose", action="store_true")
    args = parser.parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    from knotzero.data.ingest import ingest
    from knotzero.data.lakehouse import build_all

    if args.cmd in ("ingest", "all"):
        ingest(include_optional=not getattr(args, "no_optional", False),
               force=getattr(args, "force", False))
    if args.cmd in ("build", "all"):
        print(json.dumps(build_all(), indent=2))
    if args.cmd in ("analyze", "all"):
        from knotzero.pipeline import RunConfig, run

        cfg = RunConfig(n_perm=args.n_perm,
                        stability_runs=getattr(args, "stability_runs", 200))
        res = run(cfg)
        print(json.dumps(res["corpus"], indent=2, ensure_ascii=False))
        for c in res["candidates"][:6]:
            print(f'{c["rank"]:>2} {c["ficha_id"]:<10} {c["okr_id"] or "":<7} '
                  f'score={c["score"]:.3f} p={c["p_cords"]:.3f} q={c["q_cords"]:.3f} '
                  f'p_grp={c["p_groups"]:.3f} estab={c["stability_top5"]:.2f} {c["status"]}')
    if args.cmd == "embed":
        from knotzero.ml.quipu2vec import TrainConfig
        from knotzero.ml.quipu2vec import run as run_embed

        g = run_embed(TrainConfig(epochs=args.epochs))
        print(json.dumps(g["meta"]["final"], indent=2))
        for n in g["neighbors_of_reference"][:8]:
            print(f'  {n["ficha_id"]:<10} sim={n["sim"]:.3f} rank_quipublast={n["rank"]}')
    if args.cmd == "ocr":
        from knotzero.ai.ocr import ocr_pdf

        pages = ocr_pdf()
        print(f"{len(pages)} páginas transcritas")
    if args.cmd == "vision":
        from knotzero.vision.reader import run_huanuco

        r = run_huanuco()
        c = r["comparison"]
        print(f'cuerdas detectadas {r["detected_strands"]} / registro {r["record_strands"]}; '
              f'colores {c["matched"]}/{c["compared"]} ({c["accuracy"]:.0%}, {c["orientation"]})')
    if args.cmd in ("analyze", "all", "report"):
        from knotzero.report import write_reports

        write_reports()
    return 0


if __name__ == "__main__":
    sys.exit(main())
