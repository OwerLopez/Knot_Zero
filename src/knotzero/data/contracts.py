"""Contratos de datos (Pandera) para la capa gold.

Si un contrato falla, el pipeline se detiene: preferimos no producir resultados a producir
resultados sobre datos que violan la semántica del reto (p. ej. un ausente leído como cero).
"""
from __future__ import annotations

import duckdb
import pandera.pandas as pa
from pandera.pandas import Check, Column, DataFrameSchema

PENDANT = DataFrameSchema(
    {
        "ficha_id": Column(str),
        "cord_id": Column(str, unique=True),
        "position": Column(int, Check.ge(0)),
        "group_idx": Column(int, Check.ge(0)),
        "value": Column(float, Check.ge(0), nullable=True),
        "value_known": Column(bool),
        "n_subsidiaries": Column(int, Check.ge(0)),
    },
    checks=[
        # ausente != cero: si el valor es desconocido, debe ser NULL (nunca 0 implícito)
        Check(lambda df: (df["value"].isna() == ~df["value_known"]).all(),
              error="value_known debe coincidir con value no nulo"),
    ],
    coerce=True,
)

CORD_GROUP = DataFrameSchema(
    {
        "ficha_id": Column(str),
        "group_idx": Column(int, Check.ge(0)),
        "n_cords": Column(int, Check.gt(0)),
        "n_known": Column(int, Check.ge(0)),
        "known_sum": Column(float, Check.ge(0)),
    },
    checks=[
        Check(lambda df: (df["n_known"] <= df["n_cords"]).all(), error="n_known <= n_cords"),
        Check(lambda df: (df["has_missing"] == (df["n_known"] < df["n_cords"])).all(),
              error="has_missing coherente con n_known"),
    ],
    coerce=True,
)


def validate_gold(con: duckdb.DuckDBPyConnection) -> None:
    PENDANT.validate(con.execute("SELECT * FROM gold.pendant").df(), lazy=True)
    CORD_GROUP.validate(con.execute("SELECT * FROM gold.cord_group").df(), lazy=True)
    # posiciones únicas y contiguas por ficha
    bad = con.execute(
        """
        SELECT COUNT(*) FROM (
            SELECT ficha_id, COUNT(*) n, MAX(position) mx, COUNT(DISTINCT position) d
            FROM gold.pendant GROUP BY 1
        ) WHERE n <> d OR mx <> n - 1
        """
    ).fetchone()[0]
    if bad:
        raise pa.errors.SchemaError(None, None, f"{bad} fichas con posiciones no contiguas")
    # todo valor registrado con nudos debe coincidir con la suma de sus nudos (edición Large)
    has_check = con.execute(
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='gold' AND table_name='knot_check'"
    ).fetchone()[0]
    if has_check:
        mism = con.execute("SELECT COUNT(*) FROM gold.knot_check WHERE status = 'discrepancia'").fetchone()[0]
        if mism:
            raise pa.errors.SchemaError(None, None, f"{mism} colgantes con valor distinto a la suma de sus nudos")
