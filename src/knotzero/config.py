"""Rutas y parámetros globales. Todo configurable por variables de entorno."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _path(env: str, default: Path) -> Path:
    value = os.environ.get(env)
    return Path(value).resolve() if value else default


@dataclass(frozen=True)
class Paths:
    root: Path = ROOT
    data: Path = field(default_factory=lambda: _path("KNOTZERO_DATA_DIR", ROOT / "data"))
    artifacts: Path = field(default_factory=lambda: _path("KNOTZERO_ARTIFACTS_DIR", ROOT / "artifacts"))

    @property
    def raw(self) -> Path:
        return self.data / "raw"

    @property
    def lakehouse(self) -> Path:
        return self.data / "lakehouse" / "knotzero.duckdb"

    @property
    def parquet(self) -> Path:
        return self.data / "lakehouse" / "parquet"

    @property
    def web_data(self) -> Path:
        return self.root / "web" / "public" / "data"


PATHS = Paths()
