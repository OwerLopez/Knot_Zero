"""Reproducible PDF evidence record for a scored candidate."""

from __future__ import annotations

from functools import lru_cache
from html import escape
from io import BytesIO
from pathlib import Path

import reportlab
from reportlab.graphics.shapes import Drawing, Line, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from knotzero.data.lakehouse import connect
from knotzero.data.sources import BY_KEY, OPEN_QUIPU_COMMIT

_ROLES = ("A1", "B1", "C1", "A2", "B2", "C2")
_ACCENT = colors.HexColor("#13675D")
_INK = colors.HexColor("#172724")
_LINE = colors.HexColor("#DAE4E1")
_BARS = ("#A3621B", "#D28C3F", "#C3A050", "#286F87", "#398874", "#C3A050")


_FONT = "EvidenceSans"
_BOLD = "EvidenceSans-Bold"


@lru_cache(maxsize=1)
def _register_fonts() -> None:
    font_dir = Path(reportlab.__file__).parent / "fonts"
    pdfmetrics.registerFont(TTFont(_FONT, str(font_dir / "Vera.ttf")))
    pdfmetrics.registerFont(TTFont(_BOLD, str(font_dir / "VeraBd.ttf")))
    pdfmetrics.registerFontFamily(_FONT, normal=_FONT, bold=_BOLD)


def _number(value, decimals=4) -> str:
    if value is None:
        return "Sin dato"
    return f"{value:.{decimals}f}".rstrip("0").rstrip(".").replace(".", ",") if decimals else str(int(value))


def _bounds(hit: dict) -> dict:
    out = dict(zip(("A1", "B1", "A2", "B2"), hit["group_positions"], strict=True))
    if hit["c_positions"]:
        for key, i in zip(("C1", "C2"), hit["c_positions"], strict=True):
            out[key] = [i, i]
    return out


def _value(hit: dict, role: str) -> str:
    value = hit["known_sums"][role]
    if value is None:
        return "Sin dato"
    a, b = _bounds(hit)[role]
    prefix = "≥ " if any(a <= i <= b for i in hit["missing_positions"]) else ""
    return prefix + _number(value, 2)


def _alignment(reference: dict, hit: dict, label: str) -> Drawing:
    drawing = Drawing(485, 105)
    maximum = max(1, *(h["known_sums"][role] or 0 for h in (reference, hit) for role in _ROLES))
    for i, (role, shade) in enumerate(zip(_ROLES, _BARS, strict=True)):
        x = 81 + i * 67
        color = colors.HexColor(shade)
        drawing.add(String(x, 91, role, fontName=_BOLD, fontSize=10, fillColor=_INK))
        drawing.add(Line(x + 25, 40, x + 25, 61, strokeColor=color, strokeWidth=0.6))
        for data, y in ((reference, 73), (hit, 26)):
            value = data["known_sums"][role]
            drawing.add(String(x, y, _value(data, role), fontName=_FONT, fontSize=8, fillColor=_INK))
            drawing.add(Rect(x, y - 9, 60, 4, fillColor=_LINE, strokeColor=None))
            if value:
                drawing.add(Rect(x, y - 9, 60 * value / maximum, 4, fillColor=color, strokeColor=None))
    drawing.add(String(0, 73, "Huánuco", fontName=_BOLD, fontSize=9, fillColor=_INK))
    drawing.add(String(0, 26, label, fontName=_BOLD, fontSize=9, fillColor=_INK))
    return drawing


def candidate_pdf(candidate: dict, results: dict, nulls: dict | None, measured: dict | None) -> bytes:
    _register_fonts()
    sink = BytesIO()
    title = "Evidencia arqueológica · " + candidate["quipu_id"]
    doc = SimpleDocTemplate(sink, pagesize=A4, leftMargin=48, rightMargin=48, topMargin=44, bottomMargin=44,
                            title=title, author="KnotZero")
    styles = getSampleStyleSheet()
    styles["Title"].fontName = styles["Heading2"].fontName = _BOLD
    styles["Title"].textColor = _INK
    styles["Heading2"].textColor = _ACCENT
    body = ParagraphStyle("KnotZeroBody", parent=styles["BodyText"], fontName=_FONT, leading=15, textColor=_INK)
    small = ParagraphStyle("KnotZeroSmall", parent=body, fontSize=9, leading=12)
    hit = candidate["hit"]
    label = candidate["quipu_id"] + " / " + (candidate["okr_id"] or "KH sin registrar")
    reference = results["controls"]["positive_reference"]["hit"]

    def paragraph(s: str, style=body) -> Paragraph:
        return Paragraph(s, style)

    def table(rows: list[list], widths: list[int]) -> Table:
        result = Table(rows, colWidths=widths, repeatRows=1, hAlign="LEFT")
        result.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), _ACCENT), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), _BOLD), ("ROWBACKGROUNDS", (0, 1), (-1, -1),
                                                                  [colors.white, colors.HexColor("#F3F7F5")]),
            ("FONTNAME", (0, 1), (-1, -1), _FONT), ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ]))
        return result

    story = [
        paragraph("KNOTZERO / QUIPUBLAST", small), paragraph("Ficha de evidencia", styles["Title"]),
        paragraph(f"<b>{escape(label)}</b> · rango {candidate['rank']} · "
                  f"{escape(candidate['status'].replace('_', ' '))}"),
        paragraph(f"Procedencia registrada: {escape(candidate.get('provenance') or 'sin dato')}<br/>"
                  f"Museo o colección: {escape(candidate.get('museum') or 'sin dato')}"),
        paragraph("Alineamiento con Huánuco", styles["Heading2"]), _alignment(reference, hit, candidate["quipu_id"]),
    ]
    positions = _bounds(hit)
    values = [["Rol", "Huánuco", "Candidato", "Posiciones de la ficha"]]
    for role in _ROLES:
        idx = positions.get(role)
        location = "Sin dato"
        if idx is not None:
            location = str(idx[0] + 1) if idx[0] == idx[1] else f"{idx[0] + 1} a {idx[1] + 1}"
        values.append([role, _value(reference, role), _value(hit, role), location])
    story.extend([
        table(values, [62, 98, 125, 190]),
        paragraph("Las posiciones comienzan en uno. ≥ indica una suma parcial con valores desconocidos.", small),
        paragraph("Pruebas de azar", styles["Heading2"]),
    ])
    trials = [["Modelo nulo", "Mezclas", "p", "q BH"]]
    if nulls:
        for key, name in (("cords", "Permutación de cuerdas"), ("groups", "Permutación de grupos")):
            summary = nulls[key]
            trials.append([name, str(summary["n_perm"]),
                           _number(candidate[f"p_{key}"]), _number(candidate[f"q_{key}"])])
    else:
        trials.append(["Detalle de la corrida no disponible", "—", "—", "—"])
    story.extend([
        table(trials, [205, 85, 85, 100]),
        paragraph(f"Puntaje {_number(candidate['score'])} · completitud {_number(hit['completeness'] * 100, 1)} % · "
                  f"E-value del corpus {_number(candidate['e_value'])} · estabilidad top 5 "
                  f"{_number(candidate['stability_top5'] * 100, 1)} %."),
        paragraph("Nudos cotejados y medidas", styles["Heading2"]),
    ])
    check = candidate.get("knot_verification")
    if check:
        story.append(paragraph(
            f"{check['verificado']} de {check['cords']} cuerdas en la ventana concuerdan con la suma de nudos "
            f"aceptados en Large. Sin nudos aceptados: {check['sin_nudos_aceptados']}. "
            f"Sin valor: {check['sin_valor']}. "
            f"Discrepancias: {check['discrepancia']}."))
    if measured and measured["available"]:
        cords = measured["cords"]
        lengths = sum((c["length"] or 0) > 0 for c in cords)
        groups = sum(g["position"] is not None for c in cords for g in c["knot_groups"])
        story.append(paragraph(f"Ficha completa en Large: {lengths}/{len(cords)} cuerdas con longitud positiva y "
                               f"{groups} grupos de nudos con posición registrada."))
    story.extend([
        paragraph("Alcance y fuentes", styles["Heading2"]),
        paragraph("La coincidencia describe la estructura cuantitativa. La atribución de contenido o género requiere "
                  "contexto arqueológico y contraste documental."),
        Spacer(1, 4),
        paragraph(f'Corrida {escape(results["meta"]["generated_at"])}. Open Quipu, edición Large, '
                  f'<link href="{BY_KEY["large"].url}" color="#13675D">descargar SQLite</link>, revisión '
                  f'{OPEN_QUIPU_COMMIT[:12]}. '
                  '<link href="https://doi.org/10.5281/zenodo.18025748" color="#13675D">OKR 2.1.0</link> · '
                  f'<link href="{BY_KEY["huanuco_presentation"].url}" color="#13675D">Modelo de Rojas</link> · '
                  f'<link href="{BY_KEY["murra_1983"].url}" color="#13675D">Murra, Chungará 10</link>.', small),
    ])


    with connect(read_only=True) as db:
        exists = db.execute("""SELECT COUNT(*) FROM information_schema.tables
                                WHERE table_schema='gold' AND table_name='knot_check'""").fetchone()[0]
        verification = (
            db.execute("""SELECT cord_id, status, knot_value FROM gold.knot_check WHERE ficha_id=?""",
                       (candidate["ficha_id"],)).fetchall() if exists else []
        )
        cords = db.execute("""SELECT position, cord_id, recorded_order, value, color FROM gold.pendant
                              WHERE ficha_id=? ORDER BY position""", (candidate["ficha_id"],)).fetchall()
    checks = {cord_id: (status, value) for cord_id, status, value in verification}
    roles_by_position = {pos: role for role, (lo, hi) in positions.items() for pos in range(lo, hi + 1)}
    if cords and roles_by_position:
        measurements = {c["id"]: c for c in measured.get("cords", [])} if measured else {}
        cord_rows = [["Rol", "Pos.", "ID de cuerda", "Valor", "Nudos", "Largo", "Cotejo"]]
        for pos, cord_id, _ordinal, value, _color in cords:
            if pos not in roles_by_position:
                continue
            status, knot_value = checks.get(cord_id, ("sin cotejo", None))
            length = measurements.get(cord_id, {}).get("length")
            cord_rows.append([roles_by_position[pos], str(pos + 1), paragraph(escape(cord_id), small),
                              _number(value, 2), _number(knot_value, 2),
                              _number(length, 2) + " cm" if length and length > 0 else "—",
                              paragraph(escape(status.replace("_", " ")), small)])
        story.extend([PageBreak(), paragraph("Registro cuerda por cuerda", styles["Heading2"]),
                      paragraph("La posición se refiere al orden analítico de la ficha. El valor de nudos se coteja "
                                "con la suma registrada por Open Quipu Large.", small), Spacer(1, 8),
                      table(cord_rows, [35, 39, 127, 49, 52, 63, 110])])

    def footer(canvas, document):
        canvas.setFont(_FONT, 8)
        canvas.setFillColor(_ACCENT)
        canvas.drawString(48, 25, "KnotZero · " + label)
        canvas.drawRightString(A4[0] - 48, 25, f"Página {document.page}")

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return sink.getvalue()
