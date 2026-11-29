// Paridad del gemelo medido: la función serverless (TypeScript + sql.js) devuelve exactamente lo
// mismo que el pipeline en Python (`knotzero.data.measured.load_measured`) para fichas reales.
// Requiere la edición Large ingerida: LARGE_SQLITE_PATH=../data/raw/open_quipu/large/quipus.sqlite
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { openLarge } from '../api/_lib/large.js'
import { loadMeasured } from '../api/_lib/measured.js'

const ids = ['QU0477#1', 'QU0226#1', 'QU0161#1', 'QU0240#1', 'QU0078#1', 'QU1001#1', 'QU9999#1']
const py = process.env.PYTHON ?? (process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')
const expected = JSON.parse(execFileSync(py, ['-c', `
import json
from knotzero.data.measured import load_measured
print(json.dumps({i: load_measured(i) for i in ${JSON.stringify(ids)}}))`], { cwd: '..', maxBuffer: 1 << 28, encoding: 'utf8' }))
const db = await openLarge()
let cords = 0
for (const id of ids) {
  const got = JSON.parse(JSON.stringify(loadMeasured(db, id)))
  assert.deepEqual(got, expected[id], `${id} difiere entre Python y la función`)
  cords += got.cords?.length ?? 0
}
console.log(`gemelo medido: ${ids.length} fichas idénticas a Python (${cords} cuerdas con nudos y medidas)`)
