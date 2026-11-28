/**
 * Carga de cuerdas EN TIEMPO DE EJECUCIÓN desde las fuentes oficiales (con CORS abierto):
 * este repositorio no redistribuye el corpus (bases del reto, sección 8). Replica la lógica de
 * la capa gold del lakehouse: orden registrado, grupos contiguos, subsidiarias y ausente ≠ 0.
 */
import type { CordRow, FichaPayload } from './types'

const OPEN_QUIPU = 'https://raw.githubusercontent.com/open-quipu/quipus/00f56d77fd021ead55177dd046c34340638c2609'
const CORPUS_CSV = `${OPEN_QUIPU}/medium/cords.csv`
const REFERENCE_CSV = 'https://hackatonquipu.com/recursos/huanuco/cords.csv'
export const REFERENCE_ID = 'QU1001#1'

interface RawCord {
  cord_id: string
  quipu_id: string
  record_index: string
  recorded_order: string
  total_value: string
  color_pattern: string
  value_status: string
  okr_level: string
  parent_cord_id: string
  okr_group_id: string
  group_spacing_cm: string
}

function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
    } else field += ch
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  const [header, ...body] = rows
  return body.map((r) => Object.fromEntries(header.map((h, j) => [h, r[j] ?? ''])))
}

const seq = (id: string) => {
  const m = id.match(/([0-9]+(\.[0-9]+)?)$/)
  return m ? Number(m[1]) : Number.POSITIVE_INFINITY
}

function buildFichas(raw: RawCord[], refGroups?: [number, number][]): Map<string, CordRow[]> {
  const subs = new Map<string, number>()
  for (const c of raw) if (c.okr_level === '2' && c.parent_cord_id) subs.set(c.parent_cord_id, (subs.get(c.parent_cord_id) ?? 0) + 1)
  const byFicha = new Map<string, RawCord[]>()
  for (const c of raw) {
    if (c.okr_level !== '1') continue
    const key = `${c.quipu_id}#${c.record_index}`
    if (!byFicha.has(key)) byFicha.set(key, [])
    byFicha.get(key)!.push(c)
  }
  const out = new Map<string, CordRow[]>()
  for (const [key, cords] of byFicha) {
    cords.sort((a, b) =>
      Number(a.recorded_order) - Number(b.recorded_order) || seq(a.cord_id) - seq(b.cord_id) || (a.cord_id < b.cord_id ? -1 : a.cord_id > b.cord_id ? 1 : 0))
    let group = -1
    let prev: string | null = null
    out.set(key, cords.map((c, pos) => {
      let gk = c.okr_group_id
      if (!gk && refGroups) {
        const ro = Number(c.recorded_order)
        gk = String(refGroups.findIndex(([a, b]) => ro >= a && ro <= b))
      }
      if (pos === 0 || gk !== prev) group++
      prev = gk
      const known = c.value_status === 'available' && c.total_value !== '' && Number.isFinite(Number(c.total_value))
      return {
        pos,
        cord_id: c.cord_id,
        value: known ? Number(c.total_value) : null,
        known,
        color: c.color_pattern.trim() || null,
        group,
        subsidiaries: subs.get(c.cord_id) ?? 0,
        spacing: c.group_spacing_cm === '' || c.group_spacing_cm === undefined ? null : Number(c.group_spacing_cm),
      }
    }))
  }
  return out
}

let corpusPromise: Promise<Map<string, CordRow[]>> | null = null
let referencePromise: Promise<Map<string, CordRow[]>> | null = null

export function loadCorpusFichas(): Promise<Map<string, CordRow[]>> {
  corpusPromise ??= fetch(CORPUS_CSV)
    .then((r) => { if (!r.ok) throw new Error(`Open Quipu ${r.status}`); return r.text() })
    .then((t) => buildFichas(parseCSV(t) as unknown as RawCord[]))
    .catch((error: unknown) => { corpusPromise = null; throw error })
  return corpusPromise
}

export function loadReferenceFicha(refGroups: [number, number][]): Promise<Map<string, CordRow[]>> {
  referencePromise ??= fetch(REFERENCE_CSV)
    .then((r) => { if (!r.ok) throw new Error(`Ficha de Huánuco ${r.status}`); return r.text() })
    .then((t) => buildFichas(parseCSV(t) as unknown as RawCord[], refGroups))
    .catch((error: unknown) => { referencePromise = null; throw error })
  return referencePromise
}

export async function loadFichaCords(fichaId: string, refGroups: [number, number][]): Promise<FichaPayload> {
  const map = fichaId === REFERENCE_ID ? await loadReferenceFicha(refGroups) : await loadCorpusFichas()
  const cords = map.get(fichaId)
  if (!cords) throw new Error(`Ficha ${fichaId} no encontrada en la fuente oficial`)
  const [quipu_id] = fichaId.split('#')
  return { ficha_id: fichaId, quipu_id, okr_id: null, meta: {}, cords }
}


export interface InventoryEntry { id: string; provenance: string | null; alias: string | null }

let inventoryPromise: Promise<InventoryEntry[]> | null = null

export function loadInventory(): Promise<InventoryEntry[]> {
  inventoryPromise ??= fetch(OPEN_QUIPU + '/medium/quipus.csv')
    .then((r) => { if (!r.ok) throw new Error('Inventario Open Quipu ' + r.status); return r.text() })
    .then((csv) => parseCSV(csv).map((row) => ({ id: row.quipu_id, provenance: row.provenance || null, alias: row.alias || null })))
    .catch((error: unknown) => { inventoryPromise = null; throw error })
  return inventoryPromise
}
