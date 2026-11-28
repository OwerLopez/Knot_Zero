"""Capa BRONZE: descarga idempotente de fuentes oficiales + manifiesto con SHA-256."""
from __future__ import annotations

import hashlib
import json
import logging
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

from knotzero.config import PATHS
from knotzero.data.sources import SOURCES, Source

log = logging.getLogger(__name__)
_CHUNK = 1 << 20


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(_CHUNK):
            h.update(chunk)
    return h.hexdigest()


def _download(src: Source, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(src.url, headers={"User-Agent": "knotzero-ingest/0.1"})
    with urllib.request.urlopen(req, timeout=120) as resp, open(tmp, "wb") as out:
        while chunk := resp.read(_CHUNK):
            out.write(chunk)
    tmp.replace(dest)  # escritura atómica: nunca queda un archivo a medias


def ingest(include_optional: bool = True, force: bool = False) -> dict:
    """Descarga las fuentes que falten y escribe `data/raw/manifest.json`."""
    manifest: dict = {"generated_at": datetime.now(UTC).isoformat(), "sources": []}
    for src in SOURCES:
        if not (src.required or include_optional):
            continue
        dest = PATHS.raw / src.path
        if force or not dest.exists() or dest.stat().st_size == 0:
            log.info("descargando %s <- %s", src.key, src.url)
            try:
                _download(src, dest)
            except OSError as e:  # urllib.error.URLError hereda de OSError
                if src.required:
                    raise
                log.warning("fuente opcional no disponible (%s): %s", src.key, e)
                manifest.setdefault("skipped", []).append({"key": src.key, "url": src.url, "error": str(e)})
                continue
        manifest["sources"].append(
            {
                "key": src.key,
                "url": src.url,
                "path": str(dest.relative_to(PATHS.data)).replace("\\", "/"),
                "bytes": dest.stat().st_size,
                "sha256": sha256(dest),
                "description": src.description,
            }
        )
    out = PATHS.raw / "manifest.json"
    out.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    return manifest
