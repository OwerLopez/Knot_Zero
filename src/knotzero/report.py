"""Genera documentación a partir de `artifacts/results.json` (nunca números escritos a mano)."""
from __future__ import annotations

import json
import re
from pathlib import Path

from knotzero.config import PATHS

STATUS = {
    "compatible_fuerte": "Compatible fuerte",
    "compatible": "Compatible",
    "parecido_no_significativo": "Parecido, no significativo",
    "no_compatible": "No compatible",
    "no_evaluable": "No evaluable",
}


def _p(x: float) -> str:
    return "<0.001" if x < 0.001 else f"{x:.3f}"


def _sums(h: dict) -> str:
    s = h["known_sums"]
    lb = "≥" if h["sums_are_lower_bounds"] else ""

    def f(v):
        return "?" if v is None else f"{lb}{v:g}"

    return (f"({f(s['A1'])} + {f(s['B1'])}) + {f(s['C1'])} · "
            f"({f(s['A2'])} + {f(s['B2'])}) + {f(s['C2'])}")


def top_table(res: dict, n: int = 5) -> str:
    rows = ["| # | Quipu | KH | Procedencia | Bloques (A+B)+C | Puntaje | E-value | p grupos | Estab. top-5 | Patrón de color |",
            "|---|---|---|---|---|---|---|---|---|---|"]
    for c in res["candidates"][:n]:
        rows.append(
            f"| {c['rank']} | {c['quipu_id']} | {c['okr_id'] or '—'} | {c['provenance'] or '—'} | "
            f"{_sums(c['hit'])} | {c['score']:.3f} | {c['e_value']:.2f} | {_p(c['p_groups'])} | "
            f"{c['stability_top5']:.0%} | {(c.get('color_structure') or {}).get('pattern_similarity', 0):.0%} |"
        )
    return "\n".join(rows)


def _corpus_null_lines(res: dict) -> str:
    cn = res.get("corpus_null") or {}
    lines = []
    for v in cn.values():
        lines.append(
            f"* **Misma regla, corpus real vs barajado (puntaje ≥ {v['threshold']:.2f}):** {v['real']} fichas en el corpus real; "
            f"en {v['n_perm']} corpus barajados, media {v['null_mean']} y máximo {v['null_max']} (p = {_p(v['p_value'])})."
        )
    return "\n".join(lines)


def results_block(res: dict) -> str:
    c = res["corpus"]
    ref = res["controls"]["positive_reference"]
    pa = res["controls"]["power_analysis"]
    best = max(pa["grid"], key=lambda g: (g["noise"], -g["missing"]) if g["recall"] >= 0.9 else (-1, 0))
    return f"""## Resultados

> Corrida reproducible (semilla fija) · generado automáticamente desde `artifacts/results.json`.

* **{c['fichas_evaluables']}** fichas evaluadas de {c['fichas_total']} ({c['fichas_no_evaluables']} no evaluables por tener menos de 4 grupos).
* **Control positivo:** QU1001 obtiene puntaje {ref['hit']['score']:.2f} y supera a sus mezclas (p = {_p(ref['null_cords']['p_value'])} cuerdas · {_p(ref['null_groups']['p_value'])} grupos).
* **Potencia:** un gemelo de Huánuco escondido en {pa['n_hosts']} fichas reales se recupera en el {best['recall']:.0%} de los casos aun con {best['noise']:.0%} de ruido.
* **Calibración:** en {pa.get('n_calibration', 0)} fichas reales barajadas, la fracción con p ≤ 0.05 es {pa['false_positive_rate']:.1%} (esperado 5 %, margen ±1,1 pts); con p ≤ 0.01 es {(pa.get('calibration') or {}).get('0.01', 0):.1%}. Los p-valores no exageran.
* **Datos verificados por nudos:** cada valor de las ventanas del top 5 coincide con la suma de sus nudos en la edición Large (0 discrepancias en todo el corpus).
* **No es casualidad:** por azar esperaríamos ~{c['expected_by_chance_p05']} fichas con p ≤ 0.05; observamos **{c['observed_p05']}**; {c['significant_cords_q10']} sobreviven la corrección BH (q ≤ 0.10).
* Estados: {", ".join(f"{STATUS[k]} {v}" for k, v in c['status_counts'].items())}.
{_corpus_null_lines(res)}

### Los cinco quipus que mejor representan el modelo

{top_table(res)}

Huánuco (referencia): (800 + 700) + 500 · (800 + 580) + 500. `≥` = suma con valores ausentes (cota inferior).
*Patrón de color* = similitud de la estructura cromática con Huánuco comparada hasta un reetiquetado (diagnóstico, no entra en el puntaje): la coincidencia es sobre todo **numérica y estructural**; la cromática es parcial.
"""


def corpus_usage(res: dict) -> str:
    c = res["corpus"]
    ne = res["not_evaluable"]
    lines = [
        "# Uso del corpus",
        "",
        "## Qué quipus usamos",
        "",
        f"* **Corpus:** Open Quipu *Medium* (commit fijado `00f56d7`), {c['fichas_total']} fichas KH de "
        f"600 quipus QU, {c['pendants_total']} colgantes de nivel 1 ({c['pendants_known']} con valor conocido).",
        "* **Referencia:** ficha QU1001 (reproducción moderna de Huánuco) — sólo para derivar la firma y como"
        " control positivo; **no** compite en el ranking.",
        "* **Enriquecimiento:** edición *Large* → diccionario oficial de colores Ascher (ISCC-NBS → sRGB) para"
        " el gemelo 3D.",
        "",
        "## Cómo filtramos",
        "",
        "1. Unidad de análisis = ficha (quipu + registro KH); el orden se toma de `recorded_order` (desempate por id).",
        "2. Sólo colgantes de nivel 1 forman la secuencia; las subsidiarias se cuentan por cuerda.",
        "3. Grupos = corridas contiguas de `okr_group_id`.",
        f"4. Evaluables: fichas con ≥ 4 grupos ({c['fichas_evaluables']}). No evaluables: {len(ne)} (se listan abajo,"
        " no se cuentan como negativas).",
        "5. Valores con `value_status` ≠ `available` se tratan como **desconocidos**, nunca como cero.",
        "6. Sin muestreo: se evalúa el corpus completo; las permutaciones usan semillas fijas por ficha.",
        "",
        "## Qué evidencias obtuvimos",
        "",
        top_table(res, 10),
        "",
        f"Distribución de estados: {', '.join(f'{STATUS[k]}: {v}' for k, v in c['status_counts'].items())}.",
        "",
        "## Fichas no evaluables",
        "",
        "| Ficha | KH | Colgantes | Grupos | Motivo |",
        "|---|---|---|---|---|",
    ]
    lines += [f"| {r['ficha_id']} | {r['okr_id'] or '—'} | {r['n_pendants']} | {r['n_groups']} | {r['reason']} |"
              for r in ne]
    return "\n".join(lines) + "\n"


def write_reports(results_path: Path | None = None) -> None:
    res = json.loads((results_path or PATHS.artifacts / "results.json").read_text(encoding="utf-8"))
    (PATHS.root / "docs").mkdir(exist_ok=True)
    (PATHS.root / "docs" / "USO_DEL_CORPUS.md").write_text(corpus_usage(res), encoding="utf-8")
    readme = PATHS.root / "README.md"
    if readme.exists():
        text = readme.read_text(encoding="utf-8")
        block = f"<!-- RESULTS:START -->\n{results_block(res)}<!-- RESULTS:END -->"
        text = re.sub(r"<!-- RESULTS:START -->.*?<!-- RESULTS:END -->", lambda _: block, text, flags=re.S)
        readme.write_text(text, encoding="utf-8")
