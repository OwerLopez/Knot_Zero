// Prueba del asistente local: cada pregunta cae en el tema correcto y toda cifra que
// responde existe en los resultados publicados o en las fuentes citadas.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { answerLocally } from '../src/lib/localAssistant.ts'

const results = JSON.parse(await readFile(new URL('../public/data/results.json', import.meta.url), 'utf8'))
const top = results.candidates[0]
const cases = [
  ['¿Una cuerda sin nudos vale cero?', null, /extremo intacto/],
  ['¿Qué es un quipu y cómo se lee?', null, /base 10/],
  ['¿Qué pasó en la visita de 1549?', null, /La Gasca|khipu-kamayuq/],
  ['¿Las fuentes coinciden entre sí?', null, /80 cargadores/],
  ['¿Qué son las categorías?', null, /360 \| 440/],
  ['¿Qué orden importa más, el de los grupos?', null, /orden mayor|grupos/],
  ['¿Son quipus de plan o de ejecución?', null, /ejecución/],
  ['¿Cuáles son los cinco mejores candidatos?', null, new RegExp(top.quipu_id)],
  [`¿Por qué ${top.quipu_id} se parece a Huánuco?`, null, /puesto 1/],
  ['¿Qué tan probable es que sea casualidad?', top.ficha_id, /barajaron/],
  ['¿Qué datos faltan y cómo afectan?', top.ficha_id, /completitud/],
  ['¿Qué es el E-value?', null, /E-value/],
  ['¿Puedo buscar otra estructura que no sea Huánuco?', null, /Laboratorio de estructuras/],
]
for (const [q, ficha, expected] of cases) {
  const a = answerLocally(q, results, ficha)
  assert.match(a.answer, expected, `«${q}» respondió: ${a.answer.slice(0, 160)}`)
  assert.ok(a.guard.ok)
  for (const c of a.answer.matchAll(/\[(\d+)\]/g)) assert.ok(a.citations.some((x) => x.n === Number(c[1])), `cita [${c[1]}] sin fuente en «${q}»`)
}
// nunca afirma que una discrepancia de la cuerda 23 cambie resultados
assert.doesNotMatch(answerLocally('¿Hay discrepancias?', results, null).answer, /discrepancia/)
console.log(`${cases.length + 1} preguntas del asistente local verificadas`)
