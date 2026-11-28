"""Carga de fichas desde la capa gold a arreglos NumPy listos para el motor."""
from __future__ import annotations

from dataclasses import dataclass, field

import duckdb
import numpy as np

UNKNOWN_COLOR = -1


@dataclass
class Ficha:
    """Colgantes de una ficha en el orden registrado.

    `values` usa NaN para valores ausentes: jamás se convierte en 0 fuera de las sumas
    de cota inferior, y siempre se reporta junto con `known`.
    """

    ficha_id: str
    quipu_id: str
    okr_id: str | None
    source: str
    values: np.ndarray            # (n,) float64, NaN = desconocido
    known: np.ndarray             # (n,) bool
    colors: np.ndarray            # (n,) int32, -1 = sin color
    subsidiaries: np.ndarray      # (n,) int32
    group_starts: np.ndarray      # (k,) int64
    group_sizes: np.ndarray       # (k,) int64
    cord_ids: list[str] = field(default_factory=list)
    color_names: list[str | None] = field(default_factory=list)
    meta: dict = field(default_factory=dict)

    @property
    def n(self) -> int:
        return int(self.values.shape[0])

    @property
    def k(self) -> int:
        return int(self.group_starts.shape[0])


class ColorCodec:
    """Codifica patrones de color Ascher (p. ej. 'W', 'AB', 'W:KB') a enteros estables."""

    def __init__(self) -> None:
        self._ids: dict[str, int] = {}

    def encode(self, color: str | None) -> int:
        if not color:
            return UNKNOWN_COLOR
        return self._ids.setdefault(color, len(self._ids))

    @property
    def vocabulary(self) -> dict[str, int]:
        return dict(self._ids)


def load_fichas(
    con: duckdb.DuckDBPyConnection, codec: ColorCodec | None = None
) -> dict[str, Ficha]:
    codec = codec or ColorCodec()
    meta = {
        r["ficha_id"]: r
        for r in con.execute("SELECT * FROM gold.ficha").df().to_dict("records")
    }
    df = con.execute(
        """
        SELECT ficha_id, cord_id, position, group_idx, value, value_known, color, n_subsidiaries
        FROM gold.pendant ORDER BY ficha_id, position
        """
    ).df()
    out: dict[str, Ficha] = {}
    for ficha_id, g in df.groupby("ficha_id", sort=False):
        gidx = g["group_idx"].to_numpy()
        starts = np.flatnonzero(np.r_[True, gidx[1:] != gidx[:-1]])
        sizes = np.diff(np.r_[starts, len(gidx)])
        m = {k: (None if isinstance(v, float) and v != v else v) for k, v in meta[ficha_id].items()}
        out[ficha_id] = Ficha(
            ficha_id=ficha_id,
            quipu_id=m["quipu_id"],
            okr_id=m.get("okr_id"),
            source=m["source"],
            values=g["value"].to_numpy(dtype=np.float64, na_value=np.nan),
            known=g["value_known"].to_numpy(dtype=bool),
            colors=np.array([codec.encode(c) for c in g["color"]], dtype=np.int32),
            subsidiaries=g["n_subsidiaries"].to_numpy(dtype=np.int32),
            group_starts=starts.astype(np.int64),
            group_sizes=sizes.astype(np.int64),
            cord_ids=g["cord_id"].tolist(),
            color_names=[c if isinstance(c, str) else None for c in g["color"]],
            meta=m,  # NaN de pandas -> None (JSON válido)
        )
    return out
