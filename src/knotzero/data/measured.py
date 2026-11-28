"""Measured geometry and preservation metadata from pinned Open Quipu Large."""

from __future__ import annotations

import sqlite3
from collections import defaultdict
from contextlib import closing
from functools import lru_cache

from knotzero.config import PATHS
from knotzero.data.sources import BY_KEY, OPEN_QUIPU_COMMIT

# Source table names are selected from the curated namespace, never from a request.
_NAMESPACES = {"okr", "as1_as9"}


@lru_cache(maxsize=32)
def load_measured(ficha_id: str) -> dict:
    if ficha_id == "QU1001#1":
        return {"ficha_id": ficha_id, "available": False, "reason": "reference_has_no_measurements"}
    quipu, _, record = ficha_id.partition("#")
    path = PATHS.raw / "open_quipu/large/quipus.sqlite"
    with closing(sqlite3.connect(f"{path.as_uri()}?mode=ro", uri=True)) as db:
        db.row_factory = sqlite3.Row
        row = db.execute(
            "SELECT source, okr_quipu_id, okr_id FROM source_record WHERE quipu_id=? AND record_index=?",
            (quipu, int(record)),
        ).fetchone()
        if row is None:
            return {"ficha_id": ficha_id, "available": False, "reason": "record_missing"}
        namespace, raw_id, okr_id = row
        if namespace not in _NAMESPACES:
            return {"ficha_id": ficha_id, "available": False, "reason": "source_missing"}

        primaries = [dict(r) for r in db.execute(
            f"""SELECT p.PCORD_ID AS id, p.PCORD_LENGTH AS length, p.FIBER AS fiber_code,
                       f.FIBER_DESCR AS fiber, p.TWIST AS twist, p.THICKNESS AS thickness,
                       p.ATTACHED_TO_ID AS attached_to
                FROM {namespace}_primary_cord p LEFT JOIN okr_fiber_dc f ON f.FIBER_CD=p.FIBER
                WHERE p.KHIPU_ID=? ORDER BY p.PCORD_ID""",
            (raw_id,),
        )]
        cords = [dict(r) for r in db.execute(
            f"""SELECT c.cord_id AS id, r.CORD_ID AS raw_id, c.parent_cord_id AS parent,
                       c.recorded_order AS ordinal, c.okr_level AS level, c.okr_classification AS classification,
                       c.color_pattern AS color, r.CORD_LENGTH AS length, r.THICKNESS AS thickness,
                       r.PENDANT_FROM AS primary_id, r.ATTACH_POS AS attach, r.CLUSTER_ID AS group_id,
                       r.CORD_ORDINAL AS raw_ordinal, r.CLUSTER_ORDINAL AS group_ordinal,
                       r.FIBER AS fiber_code, f.FIBER_DESCR AS fiber, r.TWIST AS twist, r.TWIST_ANGLE AS twist_angle
                FROM cord c JOIN {namespace}_cord r ON c.cord_id=?||r.CORD_ID AND r.KHIPU_ID=?
                LEFT JOIN okr_fiber_dc f ON f.FIBER_CD=r.FIBER
                WHERE c.quipu_id=? AND c.record_index=?
                ORDER BY c.okr_level, c.recorded_order, r.CORD_ID""",
            (f"{namespace}:cord:", raw_id, quipu, int(record)),
        )]
        spans = [dict(r) for r in db.execute(
            f"""SELECT CLUSTER_ID AS id, CORD_ID AS host_id, ORDINAL AS ordinal,
                       START_POSITION AS \"start\", END_POSITION AS \"end\", BEG_CORD AS first, END_CORD AS last
                FROM {namespace}_cord_cluster WHERE KHIPU_ID=? ORDER BY ORDINAL, CLUSTER_ID""",
            (raw_id,),
        )]
        knots = db.execute(
            f"""SELECT a.cord_id, k.CLUSTER_ID AS cluster_id, g.START_POS AS position, g.END_POS AS end_raw,
                       k.KNOT_ID AS id, k.TYPE_CODE AS type, t.TYPE_DESCR AS label, k.NUM_TURNS AS turns,
                       k.DIRECTION AS direction, k.AXIS_ORIENTATION AS orientation,
                       k.knot_value_type AS value
                FROM accepted_knot a JOIN cord c ON c.cord_id=a.cord_id
                JOIN {namespace}_knot k ON k.KNOT_ID=a.okr_knot_id AND a.cord_id=?||k.CORD_ID
                LEFT JOIN {namespace}_knot_cluster g ON g.CORD_ID=k.CORD_ID AND g.CLUSTER_ID=k.CLUSTER_ID
                LEFT JOIN okr_knot_type_dc t ON t.TYPE_CODE=k.TYPE_CODE
                WHERE a.quipu_id=? AND c.record_index=?
                ORDER BY a.cord_id, g.START_POS, k.CLUSTER_ID, k.KNOT_ORDINAL, k.KNOT_ID""",
            (f"{namespace}:cord:", quipu, int(record)),
        )
        by_cord: dict = defaultdict(dict)
        for row in knots:
            item = dict(row)
            groups = by_cord[item.pop("cord_id")]
            group_id = item.pop("cluster_id")
            key = group_id if group_id is not None else -(int(item["id"]) + 1)
            position, end = item.pop("position"), item.pop("end_raw")
            group = groups.setdefault(key, {"id": group_id, "position": position, "end_raw": end, "knots": []})
            group["knots"].append(item)
        for cord in cords:
            cord["knot_groups"] = list(by_cord[cord["id"]].values())
        return {
            "ficha_id": ficha_id, "available": bool(cords), "reason": None if cords else "no_cords",
            "okr_id": okr_id, "namespace": namespace, "commit": OPEN_QUIPU_COMMIT, "source_url": BY_KEY["large"].url,
            "primaries": primaries, "cords": cords, "spans": spans,
        }
