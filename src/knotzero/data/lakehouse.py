"""Lakehouse DuckDB en capas (bronze -> silver -> gold) con contratos de datos.

bronze: copia fiel de las fuentes oficiales (SQLite adjuntos en solo lectura).
silver: tipos y semántica corregidos (ausente != 0), corpus + referencia unificados.
gold:   tablas analíticas (colgantes, grupos con sumas por intervalo, fichas).
"""
from __future__ import annotations

import logging
from importlib import resources
from pathlib import Path

import duckdb

from knotzero.config import PATHS
from knotzero.data.contracts import validate_gold

log = logging.getLogger(__name__)

GOLD_TABLES = ("pendant", "cord_group", "ficha")


def _sql(name: str) -> str:
    return resources.files("knotzero.data.sql").joinpath(name).read_text(encoding="utf-8")


def connect(path: Path | None = None, read_only: bool = False) -> duckdb.DuckDBPyConnection:
    path = path or PATHS.lakehouse
    path.parent.mkdir(parents=True, exist_ok=True)
    return duckdb.connect(str(path), read_only=read_only)


def build_bronze(con: duckdb.DuckDBPyConnection) -> None:
    medium = PATHS.raw / "open_quipu/medium/quipus.sqlite"
    huanuco = PATHS.raw / "huanuco/quipus.sqlite"
    for p in (medium, huanuco):
        if not p.exists():
            raise FileNotFoundError(f"Falta {p}. Ejecuta primero: knotzero ingest")
    con.execute("INSTALL sqlite; LOAD sqlite;")
    con.execute(f"ATTACH '{medium.as_posix()}' AS src_medium (TYPE sqlite, READ_ONLY)")
    con.execute(f"ATTACH '{huanuco.as_posix()}' AS src_huanuco (TYPE sqlite, READ_ONLY)")
    con.execute("CREATE SCHEMA IF NOT EXISTS bronze")
    con.execute("CREATE OR REPLACE TABLE bronze.medium_cord AS SELECT * FROM src_medium.cord")
    con.execute("CREATE OR REPLACE TABLE bronze.medium_quipu AS SELECT * FROM src_medium.quipu")
    con.execute("CREATE OR REPLACE TABLE bronze.huanuco_cord AS SELECT * FROM src_huanuco.cord")
    con.execute("CREATE OR REPLACE TABLE bronze.huanuco_quipu AS SELECT * FROM src_huanuco.quipu")
    con.execute(
        "CREATE OR REPLACE TABLE bronze.huanuco_model_group AS "
        "SELECT * FROM src_huanuco.model_group_spacing"
    )
    con.execute("DETACH src_medium; DETACH src_huanuco;")
    large = PATHS.raw / "open_quipu/large/quipus.sqlite"
    if large.exists():  # opcional: enriquecimiento con el diccionario oficial de colores Ascher
        con.execute(f"ATTACH '{large.as_posix()}' AS src_large (TYPE sqlite, READ_ONLY)")
        con.execute(
            "CREATE OR REPLACE TABLE bronze.large_ascher_color AS "
            "SELECT * FROM src_large.okr_ascher_color_dc"
        )
        # valor de cada cuerda recalculado desde sus nudos aceptados (verificación independiente)
        con.execute(
            """
            CREATE OR REPLACE TABLE bronze.large_knot_value AS
            WITH source_knots AS (
                SELECT 'okr:cord:' || CORD_ID AS cord_id, KNOT_ID, knot_value_type
                FROM src_large.okr_knot
                UNION ALL
                SELECT 'as1_as9:cord:' || CORD_ID AS cord_id, KNOT_ID, knot_value_type
                FROM src_large.as1_as9_knot
            )
            SELECT a.cord_id, SUM(k.knot_value_type) AS knot_value, COUNT(*) AS n_knots
            FROM src_large.accepted_knot AS a
            JOIN source_knots AS k ON k.KNOT_ID = a.okr_knot_id AND k.cord_id = a.cord_id
            GROUP BY a.cord_id
            """
        )
        con.execute("DETACH src_large")


def build_color_dictionary(con: duckdb.DuckDBPyConnection) -> None:
    """gold.ascher_color: código Ascher -> descripción ISCC-NBS y color sRGB hexadecimal."""
    exists = con.execute(
        "SELECT COUNT(*) FROM information_schema.tables "
        "WHERE table_schema='bronze' AND table_name='large_ascher_color'"
    ).fetchone()[0]
    if not exists:
        return
    con.execute(
        """
        CREATE OR REPLACE TABLE gold.ascher_color AS
        SELECT TRIM(AS_COLOR_CD) AS code,
               COLOR_DESCR      AS description,
               ISCC_NBS_NUM     AS iscc_nbs,
               '#' || printf('%02x%02x%02x',
                   CAST(round(R_DEC * 255) AS INT),
                   CAST(round(G_DEC * 255) AS INT),
                   CAST(round(B_DEC * 255) AS INT)) AS hex
        FROM bronze.large_ascher_color
        """
    )


def build_silver(con: duckdb.DuckDBPyConnection) -> None:
    con.execute("CREATE SCHEMA IF NOT EXISTS silver")
    con.execute(_sql("silver.sql"))


def build_gold(con: duckdb.DuckDBPyConnection) -> None:
    con.execute("CREATE SCHEMA IF NOT EXISTS gold")
    con.execute(_sql("gold.sql"))


def export_parquet(con: duckdb.DuckDBPyConnection) -> list[Path]:
    PATHS.parquet.mkdir(parents=True, exist_ok=True)
    out = []
    for t in GOLD_TABLES:
        dest = PATHS.parquet / f"gold_{t}.parquet"
        con.execute(f"COPY gold.{t} TO '{dest.as_posix()}' (FORMAT parquet, COMPRESSION zstd)")
        out.append(dest)
    return out


def build_knot_check(con: duckdb.DuckDBPyConnection) -> None:
    """gold.knot_check: ¿el valor registrado coincide con la suma de sus nudos (edición Large)?"""
    exists = con.execute(
        "SELECT COUNT(*) FROM information_schema.tables "
        "WHERE table_schema='bronze' AND table_name='large_knot_value'"
    ).fetchone()[0]
    if not exists:
        return
    con.execute(
        """
        CREATE OR REPLACE TABLE gold.knot_check AS
        SELECT p.ficha_id, p.cord_id, p.position, p.value, k.knot_value, k.n_knots,
               CASE WHEN NOT p.value_known THEN 'sin_valor'
                    WHEN k.knot_value IS NULL THEN 'sin_nudos_aceptados'
                    WHEN k.knot_value = p.value THEN 'verificado'
                    ELSE 'discrepancia' END AS status
        FROM gold.pendant AS p
        LEFT JOIN bronze.large_knot_value AS k USING (cord_id)
        WHERE p.source = 'corpus'
        """
    )


def export_color_dictionary(con: duckdb.DuckDBPyConnection) -> Path | None:
    """Diccionario de colores (derivado, sin cuerdas) para que la web pinte colores reales."""
    try:
        rows = con.execute("SELECT code, description, hex FROM gold.ascher_color ORDER BY code").df()
    except duckdb.CatalogException:
        return None
    dest = PATHS.web_data / "colors.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(rows.to_json(orient="records", force_ascii=False), encoding="utf-8")
    return dest


def build_all() -> dict[str, int]:
    """Reconstruye el lakehouse completo y valida los contratos de la capa gold."""
    with connect() as con:
        build_bronze(con)
        build_silver(con)
        build_gold(con)
        build_color_dictionary(con)
        build_knot_check(con)
        validate_gold(con)
        export_parquet(con)
        export_color_dictionary(con)
        counts = {
            f"gold.{t}": con.execute(f"SELECT COUNT(*) FROM gold.{t}").fetchone()[0]
            for t in GOLD_TABLES
        }
    log.info("lakehouse listo: %s", counts)
    return counts
