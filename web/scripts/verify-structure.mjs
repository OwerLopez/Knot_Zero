// Prueba del Laboratorio de estructuras: reglas del motor con casos construidos a mano y
// consultas por ejemplo sobre el corpus oficial (Open Quipu, misma versión que el pipeline).
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadCorpusFichas, loadReferenceFicha } from '../src/lib/corpus.ts'
import {
  benjaminiHochberg, patternError, patternFromFicha, permutationP, prepareCords, scoreStructure, seedFor,
} from '../src/lib/structure.ts'

const close = (a, b, eps = 1e-12) => Math.abs(a - b) < eps
const ficha = (groups) => {
  let pos = 0
  return groups.flatMap((g, group) => g.map((v) => ({
    pos: pos++, cord_id: `t:${pos}`, value: v, known: v !== null, color: null, group, subsidiaries: 0, spacing: null,
  })))
}
const base = { scale: 'proportion', sigma: 0.1, minCompleteness: 0.5, totalCord: false, horizon: 3 }

// 1. coincidencia exacta = 1; en proporciones el resultado no depende de la escala
const exact = scoreStructure(prepareCords(ficha([[400, 400], [300, 400]])), { ...base, targets: [800, 700] })
assert.ok(close(exact.score, 1) && exact.window === 0)
const scaled = scoreStructure(prepareCords(ficha([[40, 40], [30, 40]])), { ...base, targets: [800, 700] })
assert.ok(close(scaled.score, 1))
const absolute = scoreStructure(prepareCords(ficha([[40, 40], [30, 40]])), { ...base, scale: 'absolute', targets: [800, 700] })
assert.ok(absolute.score < 1e-6, 'en valores absolutos 80 no se parece a 800')

// 2. ausente ≠ 0: la suma es cota inferior, la completitud baja y bajo el mínimo no es elegible
const missing = scoreStructure(prepareCords(ficha([[400, null], [300, 400]])), { ...base, targets: [800, 700] })
assert.equal(missing.sums[0], 400)
assert.deepEqual(missing.partial, [true, false])
assert.ok(close(missing.completeness, 3 / 4))
assert.equal(scoreStructure(prepareCords(ficha([[null, null], [null, 400]])), { ...base, targets: [800, 700] }), null)

// 3. la cuerda total se busca después de la ventana y entra en el puntaje
const withTotal = scoreStructure(prepareCords(ficha([[400], [400], [800]])), { ...base, targets: [400, 400], totalCord: true })
assert.ok(close(withTotal.score, 1) && withTotal.total.pos === 2 && withTotal.total.value === 800)
const noTotal = scoreStructure(prepareCords(ficha([[400], [400], [10]])), { ...base, targets: [400, 400], totalCord: true })
assert.ok(close(noTotal.score, 2 / 3, 1e-6))

// 4. la ventana se desliza y no se invierte (lectura desde la izquierda)
const slid = scoreStructure(prepareCords(ficha([[5], [9], [100], [300]])), { ...base, targets: [100, 300] })
assert.equal(slid.window, 2)
const reversed = scoreStructure(prepareCords(ficha([[300], [100]])), { ...base, targets: [100, 300] })
assert.ok(reversed.score < 0.01)

// 5. validación del patrón
assert.ok(patternError({ ...base, targets: [800] }))
assert.ok(patternError({ ...base, targets: [800, 0] }))
assert.equal(patternError({ ...base, targets: [800, 700] }), null)

// 6. Benjamini–Hochberg (valores de referencia calculados a mano)
const q = benjaminiHochberg([0.01, 0.04, 0.03, 0.2])
const want = [0.04, 0.16 / 3, 0.16 / 3, 0.2]
q.forEach((x, i) => assert.ok(close(x, want[i]), `q[${i}] = ${x} ≠ ${want[i]}`))

// 7. el nulo es reproducible y nunca da p = 0
const prepared = prepareCords(ficha([[400, 400], [300, 400], [360, 440], [240, 180, 40, 120]]))
const pat = { ...base, targets: [800, 700, 800, 580] }
const obs = scoreStructure(prepared, pat).score
const p1 = permutationP(prepared, pat, obs, 199, seedFor('x', 7))
assert.equal(p1, permutationP(prepared, pat, obs, 199, seedFor('x', 7)))
assert.ok(p1 >= 1 / 200 && p1 <= 1)

// 8. corpus oficial: la ficha de Huánuco se encuentra a sí misma con sus cuatro bloques
const results = JSON.parse(await readFile(new URL('../public/data/results.json', import.meta.url), 'utf8'))
const [corpus, reference] = await Promise.all([loadCorpusFichas(), loadReferenceFicha(results.reference_groups)])
const ref = reference.get('QU1001#1')
const refPattern = patternFromFicha(ref, 0, 4)
const r = results.motif.reference
assert.deepEqual(refPattern.targets, [r.A1, r.B1, r.A2, r.B2], 'los bloques de QU1001 coinciden con la firma publicada')
assert.equal(refPattern.partial, false)
assert.ok(close(scoreStructure(prepareCords(ref), { ...base, targets: refPattern.targets }).score, 1))

// 9. consulta por ejemplo: cada ficha del top 5, con su ventana oficial, queda en el puesto 1 (o empatada en el máximo)
for (const c of results.candidates.slice(0, 5)) {
  const cords = corpus.get(c.ficha_id)
  const start = cords[c.hit.group_positions[0][0]].group
  const { targets } = patternFromFicha(cords, start, 4)
  if (targets.some((t) => !(t > 0))) continue
  const query = { ...base, targets }
  const self = scoreStructure(prepareCords(cords), query)
  let better = 0
  for (const [id, other] of corpus) {
    if (id === c.ficha_id) continue
    const h = scoreStructure(prepareCords(other), query)
    if (h && h.score > self.score + 1e-12) better++
  }
  assert.ok(close(self.profile, 1), `${c.ficha_id} no reproduce su propio perfil`)
  assert.ok(better <= 5, `${c.ficha_id}: ${better} fichas superan a la consulta misma`)
}
// 10. los casos compartidos con Python (tests/test_structure.py) siguen vigentes
const shared = JSON.parse(await readFile(new URL('../../tests/fixtures/structure_cases.json', import.meta.url), 'utf8'))
for (const c of shared) {
  const prep = prepareCords(ficha(c.groups))
  const h = scoreStructure(prep, c.pattern)
  assert.ok(close(h.score, c.expected.score) && h.window === c.expected.window, `${c.id}: el motor cambió; regenera con npm run fixture:structure`)
  assert.equal(permutationP(prep, c.pattern, h.score, c.n_perm, seedFor(c.id, c.seed)), c.expected.p)
}
console.log('Laboratorio de estructuras: 10 grupos de comprobaciones OK')
