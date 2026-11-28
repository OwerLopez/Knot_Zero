"""Quipu Vision (prototipo): de la foto de un quipu a su secuencia de cuerdas y colores.

Caso de prueba: la foto oficial de la réplica del Quipu de Huánuco (presentación de A. Rojas,
diapositiva 5). Pasos:
  1. Fondo estimado con la mediana del borde; distancia de color en espacio CIELAB.
  2. Líneas de barrido perpendiculares a las cuerdas: cada tramo que se aparta del fondo es
     una cuerda. Se usa la cuenta más frecuente entre varias líneas (robusto a cruces).
  3. Color de cada cuerda = mediana Lab del tramo; agrupamiento k-means.
  4. Comparación con el registro digital: como la iluminación altera el color absoluto,
     comparamos la ESTRUCTURA cromática (qué cuerdas comparten color) con una asignación
     óptima clúster -> color Ascher (algoritmo húngaro) en ambas orientaciones.

No reemplaza la lectura experta: estima conteo y patrón de color para acelerar el registro.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import linear_sum_assignment
from sklearn.cluster import KMeans


@dataclass
class Strand:
    index: int
    center: float
    width: int
    lab: tuple[float, float, float]
    rgb: tuple[int, int, int]
    cluster: int = -1


def _lab(img_bgr: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)


def detect_strands(img_bgr: np.ndarray, axis: int = 1, lines: np.ndarray | None = None,
                   band: int = 6, min_width: int = 3, threshold: float = 28.0) -> tuple[list[Strand], dict]:
    """Detecta cuerdas cruzando líneas de barrido.

    axis=1: las cuerdas corren en horizontal (se barre en columnas x fijas).
    """
    lab = _lab(img_bgr)
    h, w = lab.shape[:2]
    border = np.concatenate([lab[:10].reshape(-1, 3), lab[-10:].reshape(-1, 3),
                             lab[:, :10].reshape(-1, 3), lab[:, -10:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    if lines is None:
        lines = np.linspace(0.55, 0.75, 9) * (w if axis == 1 else h)
    per_line = []
    for x in lines.astype(int):
        prof = lab[:, x - band:x + band].mean(axis=1) if axis == 1 else lab[x - band:x + band, :].mean(axis=0)
        dist = np.linalg.norm(prof - bg, axis=1)
        dist = np.convolve(dist, np.ones(3) / 3, mode="same")
        on = dist > threshold
        runs, start = [], None
        for i, v in enumerate(np.r_[on, False]):
            if v and start is None:
                start = i
            elif not v and start is not None:
                if i - start >= min_width:
                    runs.append((start, i))
                start = None
        per_line.append((x, runs, prof))
    counts = [len(r) for _, r, _ in per_line]
    mode = max(set(counts), key=counts.count)
    x, runs, prof = next(p for p in per_line if len(p[1]) == mode)
    strands = []
    for i, (a, b) in enumerate(runs):
        c = np.median(prof[a:b], axis=0)
        bgr = cv2.cvtColor(np.uint8([[c]]), cv2.COLOR_LAB2BGR)[0, 0]
        strands.append(Strand(i, (a + b) / 2, b - a, tuple(map(float, c)), (int(bgr[2]), int(bgr[1]), int(bgr[0]))))
    return strands, {"scanline": int(x), "counts_per_line": counts, "mode": mode, "background_lab": bg.tolist()}


def cluster_colors(strands: list[Strand], k: int, seed: int = 0) -> None:
    X = np.array([s.lab for s in strands])
    X[:, 0] *= 0.6  # menos peso a la luminosidad (sombras)
    labels = KMeans(n_clusters=k, n_init=20, random_state=seed).fit_predict(X)
    for s, lab in zip(strands, labels, strict=True):
        s.cluster = int(lab)


def classify_ascher(lab: tuple[float, float, float]) -> str:
    """Clasificación por reglas en CIELAB (OpenCV: L 0-255, a/b centrados en 128).

    Más robusta a la iluminación que el color absoluto: usa croma y tono, no el RGB exacto.
    """
    L, a, b = lab[0], lab[1] - 128, lab[2] - 128
    chroma = (a * a + b * b) ** 0.5
    if chroma < 7 and L > 140:
        return "W"
    if b < -6 and b < a:
        return "BL"
    if a < -3:
        return "GG"
    return "AB" if L > 135 else "KB"


def _equivalent(pred: str, rec: str) -> bool:
    """Un torzal W:KB se ve blanco o marrón según dónde cruce la línea de barrido."""
    return pred == rec or (rec == "W:KB" and pred in ("W", "KB", "AB"))


def align(pred: list[str], rec: list[str], gap: float = -1.0) -> tuple[int, list[tuple[int, int]]]:
    """Needleman–Wunsch: alinea la secuencia leída con la registrada tolerando cuerdas extra o perdidas."""
    n, m = len(pred), len(rec)
    S = np.zeros((n + 1, m + 1))
    S[:, 0] = np.arange(n + 1) * gap
    S[0, :] = np.arange(m + 1) * gap
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            S[i, j] = max(S[i - 1, j - 1] + (1 if _equivalent(pred[i - 1], rec[j - 1]) else -1),
                          S[i - 1, j] + gap, S[i, j - 1] + gap)
    i, j, pairs, matches = n, m, [], 0
    while i > 0 and j > 0:
        diag = S[i - 1, j - 1] + (1 if _equivalent(pred[i - 1], rec[j - 1]) else -1)
        if S[i, j] == diag:
            pairs.append((i - 1, j - 1))
            matches += _equivalent(pred[i - 1], rec[j - 1])
            i, j = i - 1, j - 1
        elif S[i, j] == S[i - 1, j] + gap:
            i -= 1
        else:
            j -= 1
    return matches, pairs[::-1]


def compare_by_rules(strands: list[Strand], record_colors: list[str]) -> dict:
    pred = [classify_ascher(s.lab) for s in strands]
    best = None
    for orientation, seq in (("directa", record_colors), ("invertida", record_colors[::-1])):
        matches, pairs = align(pred, seq)
        cand = {"method": "reglas CIELAB + alineamiento NW", "orientation": orientation, "matched": matches,
                "compared": len(seq), "accuracy": matches / len(seq), "predicted": pred, "record": seq,
                "pairs": pairs}
        if best is None or cand["accuracy"] > best["accuracy"]:
            best = cand
    return best


def compare_with_record(strands: list[Strand], record_colors: list[str]) -> dict:
    """Compara estructura cromática (clústeres) con la secuencia de colores registrada."""
    best = None
    for orientation, seq in (("directa", record_colors), ("invertida", record_colors[::-1])):
        n = min(len(seq), len(strands))
        names = sorted(set(seq))
        clusters = sorted({s.cluster for s in strands})
        M = np.zeros((len(clusters), len(names)))
        for s, c in zip(strands[:n], seq[:n], strict=True):
            M[clusters.index(s.cluster), names.index(c)] += 1
        r, cidx = linear_sum_assignment(-M)
        mapping = {clusters[i]: names[j] for i, j in zip(r, cidx, strict=True)}
        predicted = [mapping.get(s.cluster, "?") for s in strands]
        agree = sum(p == c for p, c in zip(predicted[:n], seq[:n], strict=True))
        cand = {"orientation": orientation, "matched": agree, "compared": n,
                "accuracy": agree / n if n else 0.0, "mapping": {str(k): v for k, v in mapping.items()},
                "predicted": predicted, "record": seq}
        if best is None or cand["accuracy"] > best["accuracy"]:
            best = cand
    return best


def read_quipu(image: Path, record_colors: list[str], out_dir: Path | None = None) -> dict:
    img = cv2.imread(str(image))
    if img is None:
        raise FileNotFoundError(image)
    strands, diag = detect_strands(img)
    k = len(set(record_colors))
    cluster_colors(strands, k)
    cmp_k = compare_with_record(strands, record_colors)
    cmp_r = compare_by_rules(strands, record_colors)
    cmp = cmp_r if cmp_r["accuracy"] >= cmp_k["accuracy"] else cmp_k
    result = {
        "image": image.name,
        "size": list(img.shape[:2][::-1]),
        "detected_strands": len(strands),
        "record_strands": len(record_colors),
        "diagnostics": diag,
        "strands": [s.__dict__ for s in strands],
        "comparison": cmp,
        "comparison_kmeans": {k: v for k, v in cmp_k.items() if k != "predicted"},
    }
    if out_dir:
        out_dir.mkdir(parents=True, exist_ok=True)
        vis = img.copy()
        x = diag["scanline"]
        cv2.line(vis, (x, 0), (x, vis.shape[0]), (63, 208, 244), 1)
        for s, name in zip(strands, cmp["predicted"], strict=True):
            y = int(s.center)
            cv2.circle(vis, (x, y), 5, (63, 208, 244), -1)
            cv2.putText(vis, f"{s.index + 1}:{name}", (x + 8, y + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.38,
                        (255, 255, 255), 1, cv2.LINE_AA)
        cv2.imwrite(str(out_dir / f"{image.stem}_annotated.jpg"), vis)
        (out_dir / f"{image.stem}_reading.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
    return result


def run_huanuco() -> dict:
    """Lee la foto oficial de la réplica (diapositiva 5) y la compara con QU1001."""
    from pypdf import PdfReader

    from knotzero.config import PATHS
    from knotzero.data.lakehouse import connect

    pdf = PATHS.raw / "docs/huanuco_presentation.pdf"
    out = PATHS.data / "vision"
    out.mkdir(parents=True, exist_ok=True)
    img_path = out / "huanuco_replica.jpg"
    if not img_path.exists():
        page = PdfReader(str(pdf)).pages[4]
        img_path.write_bytes(max(page.images, key=lambda im: len(im.data)).data)
    with connect(read_only=True) as con:
        rows = con.execute(
            "SELECT cord_id, level, color, parent_cord_id FROM silver.cord "
            "WHERE quipu_id = 'QU1001' ORDER BY recorded_order, cord_seq"
        ).fetchall()
    subs = {r[3]: r[2] for r in rows if r[1] == 2}
    seq: list[str] = []
    for cid, level, color, _ in rows:
        if level == 1:
            seq.append(color)
            if cid in subs:
                seq.append(subs[cid])  # la subsidiaria cuelga junto a su cuerda madre
    result = read_quipu(img_path, seq, out)
    web = PATHS.web_data / "vision.json"
    web.write_text(json.dumps({k: v for k, v in result.items() if k != "diagnostics"} |
                              {"source": "Rojas, Quipu Huánuco (presentación oficial), diapositiva 5"},
                              ensure_ascii=False), encoding="utf-8")
    vis_dir = PATHS.root / "web" / "public" / "vision"   # local, no versionado
    vis_dir.mkdir(parents=True, exist_ok=True)
    (vis_dir / "huanuco_annotated.jpg").write_bytes((out / "huanuco_replica_annotated.jpg").read_bytes())
    return result
