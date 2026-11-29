/** Puerto exacto de `knotzero.data.measured.load_measured` (mismas consultas, mismo contrato). */
import type { Database } from 'sql.js'
import { all, LARGE_URL, OPEN_QUIPU_COMMIT, type Row } from './large.js'

// los nombres de tabla salen de una lista cerrada, nunca de la petición
const NAMESPACES = new Set(['okr', 'as1_as9'])

export function loadMeasured(db: Database, fichaId: string) {
  if (fichaId === 'QU1001#1') return { ficha_id: fichaId, available: false, reason: 'reference_has_no_measurements' }
  const [quipu, record] = fichaId.split('#')
  const rec = Number(record)
  const row = all(db, 'SELECT source, okr_quipu_id, okr_id FROM source_record WHERE quipu_id=? AND record_index=?', [quipu, rec])[0]
  if (!row) return { ficha_id: fichaId, available: false, reason: 'record_missing' }
  const namespace = String(row.source)
  const rawId = row.okr_quipu_id
  if (!NAMESPACES.has(namespace)) return { ficha_id: fichaId, available: false, reason: 'source_missing' }
  const ns = namespace
  const primaries = all(db, `SELECT p.PCORD_ID AS id, p.PCORD_LENGTH AS length, p.FIBER AS fiber_code,
       f.FIBER_DESCR AS fiber, p.TWIST AS twist, p.THICKNESS AS thickness,
       p.ATTACHED_TO_ID AS attached_to
    FROM ${ns}_primary_cord p LEFT JOIN okr_fiber_dc f ON f.FIBER_CD=p.FIBER
    WHERE p.KHIPU_ID=? ORDER BY p.PCORD_ID`, [rawId])
  const cords: (Row & { knot_groups?: unknown[] })[] = all(db, `SELECT c.cord_id AS id, r.CORD_ID AS raw_id, c.parent_cord_id AS parent,
       c.recorded_order AS ordinal, c.okr_level AS level, c.okr_classification AS classification,
       c.color_pattern AS color, r.CORD_LENGTH AS length, r.THICKNESS AS thickness,
       r.PENDANT_FROM AS primary_id, r.ATTACH_POS AS attach, r.CLUSTER_ID AS group_id,
       r.CORD_ORDINAL AS raw_ordinal, r.CLUSTER_ORDINAL AS group_ordinal,
       r.FIBER AS fiber_code, f.FIBER_DESCR AS fiber, r.TWIST AS twist, r.TWIST_ANGLE AS twist_angle
    FROM cord c JOIN ${ns}_cord r ON c.cord_id=?||r.CORD_ID AND r.KHIPU_ID=?
    LEFT JOIN okr_fiber_dc f ON f.FIBER_CD=r.FIBER
    WHERE c.quipu_id=? AND c.record_index=?
    ORDER BY c.okr_level, c.recorded_order, r.CORD_ID`, [`${ns}:cord:`, rawId, quipu, rec])
  const spans = all(db, `SELECT CLUSTER_ID AS id, CORD_ID AS host_id, ORDINAL AS ordinal,
       START_POSITION AS "start", END_POSITION AS "end", BEG_CORD AS first, END_CORD AS last
    FROM ${ns}_cord_cluster WHERE KHIPU_ID=? ORDER BY ORDINAL, CLUSTER_ID`, [rawId])
  const knots = all(db, `SELECT a.cord_id, k.CLUSTER_ID AS cluster_id, g.START_POS AS position, g.END_POS AS end_raw,
       k.KNOT_ID AS id, k.TYPE_CODE AS type, t.TYPE_DESCR AS label, k.NUM_TURNS AS turns,
       k.DIRECTION AS direction, k.AXIS_ORIENTATION AS orientation,
       k.knot_value_type AS value
    FROM accepted_knot a JOIN cord c ON c.cord_id=a.cord_id
    JOIN ${ns}_knot k ON k.KNOT_ID=a.okr_knot_id AND a.cord_id=?||k.CORD_ID
    LEFT JOIN ${ns}_knot_cluster g ON g.CORD_ID=k.CORD_ID AND g.CLUSTER_ID=k.CLUSTER_ID
    LEFT JOIN okr_knot_type_dc t ON t.TYPE_CODE=k.TYPE_CODE
    WHERE a.quipu_id=? AND c.record_index=?
    ORDER BY a.cord_id, g.START_POS, k.CLUSTER_ID, k.KNOT_ORDINAL, k.KNOT_ID`, [`${ns}:cord:`, quipu, rec])
  // agrupa nudos por cuerda y por grupo de nudos, conservando el orden de aparición (como dict en Python)
  const byCord = new Map<string, Map<number, { id: unknown; position: unknown; end_raw: unknown; knots: Row[] }>>()
  for (const k of knots) {
    const { cord_id, cluster_id, position, end_raw, ...item } = k
    const groups = byCord.get(String(cord_id)) ?? new Map()
    byCord.set(String(cord_id), groups)
    const key = cluster_id !== null ? Number(cluster_id) : -(Number(item.id) + 1)
    if (!groups.has(key)) groups.set(key, { id: cluster_id, position, end_raw, knots: [] })
    groups.get(key)!.knots.push(item)
  }
  for (const cord of cords) cord.knot_groups = Array.from(byCord.get(String(cord.id))?.values() ?? [])
  return {
    ficha_id: fichaId, available: cords.length > 0, reason: cords.length ? null : 'no_cords',
    okr_id: row.okr_id, namespace, commit: OPEN_QUIPU_COMMIT, source_url: LARGE_URL,
    primaries, cords, spans,
  }
}

/** QU0477, QU0477#1 o qu0477#2 → QU0477#1 (mismo criterio que la API en Python). */
export function normalizeId(fid: string): string | null {
  const m = decodeURIComponent(fid).toUpperCase().match(/^(QU\d+)(?:#([1-9]\d*))?$/)
  return m ? `${m[1]}#${m[2] ?? 1}` : null
}
