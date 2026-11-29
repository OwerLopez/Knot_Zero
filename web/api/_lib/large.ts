/**
 * Edición Large de Open Quipu en una función serverless, sin redistribuirla.
 *
 * La base no se versiona en el repositorio (bases del reto, sección 8): se descarga en el
 * arranque en frío desde el commit inmutable que usa el pipeline, se verifica su SHA-256 contra el
 * manifiesto de ingesta y se abre en memoria con SQLite compilado a WebAssembly (sql.js). Las
 * invocaciones siguientes de la misma instancia reutilizan la base ya abierta.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import initSqlJs, { type Database, type SqlValue } from 'sql.js'

export const OPEN_QUIPU_COMMIT = '00f56d77fd021ead55177dd046c34340638c2609'
export const LARGE_URL = `https://raw.githubusercontent.com/open-quipu/quipus/${OPEN_QUIPU_COMMIT}/large/quipus.sqlite`
export const LARGE_SHA256 = '9db036c342c78f7edd6f63f40a511fa1ee5be9e8a141b5377fc4b6aa71e2df7f'
const CACHE = '/tmp/open-quipu-large.sqlite'

let db: Promise<Database> | null = null

async function bytes(): Promise<Uint8Array> {
  const local = process.env.LARGE_SQLITE_PATH // pruebas locales contra el archivo ya ingerido
  if (local) return new Uint8Array(readFileSync(local))
  if (existsSync(CACHE)) return new Uint8Array(readFileSync(CACHE))
  const res = await fetch(LARGE_URL)
  if (!res.ok) throw new Error(`Open Quipu respondió ${res.status}`)
  const buf = new Uint8Array(await res.arrayBuffer())
  const sha = createHash('sha256').update(buf).digest('hex')
  if (sha !== LARGE_SHA256) throw new Error(`SHA-256 inesperado de la edición Large: ${sha}`)
  try { writeFileSync(CACHE, buf) } catch { /* /tmp lleno o de sólo lectura: seguimos en memoria */ }
  return buf
}

export function openLarge(): Promise<Database> {
  db ??= (async () => {
    const require = createRequire(import.meta.url)
    const wasm = require.resolve('sql.js/dist/sql-wasm.wasm')
    const SQL = await initSqlJs({ locateFile: () => wasm })
    return new SQL.Database(await bytes())
  })().catch((error: unknown) => { db = null; throw error })
  return db
}

export type Row = Record<string, SqlValue>

export function all(database: Database, sql: string, params: SqlValue[] = []): Row[] {
  const stmt = database.prepare(sql)
  try {
    stmt.bind(params)
    const out: Row[] = []
    while (stmt.step()) out.push(stmt.getAsObject() as Row)
    return out
  } finally { stmt.free() }
}
