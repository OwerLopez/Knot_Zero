// Funciones serverless: guardia numérica idéntica a Python, recuperación y contrato HTTP.
// Si existe GEMINI_API_KEY (entorno o ../.env) también hace una consulta real de punta a punta.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { check, checkRoles } from '../api/_lib/guard.js'
import { retrieve } from '../api/_lib/assistant.js'
import { GET as health } from '../api/health.js'
import { POST as askPost } from '../api/ask.js'

const cases: [string, string][] = [
  ['El puntaje es 0.859 y la suma A1 = 944.', 'puntaje 0.859; A1=944'],
  ['Son 1 880 cargadores, el 94 % del bloque.', 'total 1880 de 2000, razón 0.94'],
  ['Hay 37 fichas y p = 0,002.', 'p 0.002'],
  ['En 1549 hubo 3 bloques y 400 + 400.', 'visita de 1549; 400 y 400'],
  ['Valor 12.5 y 6,330 y -3.', 'valores 12.50 y 6330'],
]
const py = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python'
const pyOut = JSON.parse(execFileSync(py, ['-c', `
import json, sys
from knotzero.ai.guard import check, check_roles
cases = json.loads(sys.argv[1])
print(json.dumps([[check(a, e).to_dict(), check_roles(a, {"A1": 944.0})] for a, e in cases]))`, JSON.stringify(cases)], { cwd: '..', encoding: 'utf8' }))
cases.forEach(([a, e], i) => {
  const g = check(a, e)
  assert.deepEqual({ ok: g.ok, checked: g.checked, verified: g.verified, unverified: g.unverified }, pyOut[i][0], `guardia difiere en «${a}»`)
  assert.deepEqual(checkRoles(a, { A1: 944 }), pyOut[i][1])
})
assert.deepEqual(checkRoles('A1 = 800', { A1: 944 }), ['A1=800 (motor: 944)'])

const top = retrieve('¿Qué pasó en la visita de 1549 a los chupaychu?', 6)
assert.ok(top.some((c) => /1549/.test(c.text)), 'la recuperación no encontró la visita de 1549')
assert.equal(retrieve('¿por qué se parece?', 6, 'QU0477#1')[0].id, 'motor:QU0477#1')

const h = await (health(new Request('http://x/api/health'))).json()
assert.equal(typeof h.assistant, 'boolean')
assert.equal((await askPost(new Request('http://x/api/ask', { method: 'POST', body: '{"question":"a"}' }))).status, 422)

if (!process.env.GEMINI_API_KEY && existsSync('../.env')) {
  const line = readFileSync('../.env', 'utf8').split(/\r?\n/).find((l) => l.startsWith('GEMINI_API_KEY='))
  if (line) process.env.GEMINI_API_KEY = line.slice(15).trim().replace(/^["']|["']$/g, '')
}
if (process.env.GEMINI_API_KEY) {
  const res = await askPost(new Request('http://x/api/ask', { method: 'POST', body: JSON.stringify({ question: '¿Por qué QU0477 se parece a Huánuco?', ficha_id: 'QU0477#1' }) }))
  const body = await res.json()
  if (res.status === 502 && /ningún modelo/.test(body.detail)) console.warn('consulta real omitida: cuota de Gemini agotada en este momento')
  else assert.equal(res.status, 200, JSON.stringify(body))
  if (res.status === 200) {
  assert.ok(body.citations.length > 0 && body.guard.ok, JSON.stringify(body).slice(0, 400))
  console.log(`consulta real (${body.model}): ${body.answer.slice(0, 140)}…`)
  }
}
console.log(`funciones serverless: guardia idéntica a Python en ${cases.length} casos, recuperación y contrato HTTP OK`)

// lectura en vivo: las fuentes existen y el contrato rechaza salidas inválidas
const { SOURCES, validate } = await import('../api/_lib/reading.js')
assert.ok(SOURCES.some((s) => s.id.startsWith('R')) && SOURCES.some((s) => s.id.startsWith('M')), 'faltan fuentes de Rojas o Murra')
const okR = SOURCES.find((s) => s.id.startsWith('R'))!.id, okM = SOURCES.find((s) => s.id.startsWith('M'))!.id
const good = { interpretation: { text: '¿Conviene comparar esta ficha con el género administrativo de dos bloques que discute Rojas?', sources: [okR] }, limits: { text: 'Haría falta contexto arqueológico independiente y la cautela de Murra sobre el informe colonial.', sources: [okM] } }
assert.equal(validate(JSON.stringify(good)).citations.length, 2)
assert.throws(() => validate(JSON.stringify({ ...good, limits: { ...good.limits, text: good.limits.text + ' Son 400 personas.' } })))
assert.throws(() => validate(JSON.stringify({ ...good, interpretation: { ...good.interpretation, sources: ['R99'] } })))
console.log(`lectura en vivo: ${SOURCES.length} fuentes citables y contrato verificado`)
