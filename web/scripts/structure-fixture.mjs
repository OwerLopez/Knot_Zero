// Genera tests/fixtures/structure_cases.json: casos compartidos entre el motor del navegador
// (fuente) y el puerto en Python (tests/test_structure.py). Uso: npm run fixture:structure
import { writeFile } from 'node:fs/promises'
import { permutationP, prepareCords, scoreStructure, seedFor } from '../src/lib/structure.ts'

const cases = [
  { id: 'QU9001#1', groups: [[400, 400], [300, 400], [360, 440], [240, 180, 40, 120]], pattern: { targets: [800, 700, 800, 580], scale: 'proportion', sigma: 0.15, minCompleteness: 0.8, totalCord: false, horizon: 3 } },
  { id: 'QU9002#1', groups: [[12, null, 7], [30], [5, 5, 5], [9, 1], [14], [3, 3]], pattern: { targets: [20, 30, 15], scale: 'proportion', sigma: 0.2, minCompleteness: 0.6, totalCord: false, horizon: 3 } },
  { id: 'QU9003#1', groups: [[100, 100], [150, 50], [400], [7, 7]], pattern: { targets: [200, 200], scale: 'absolute', sigma: 0.1, minCompleteness: 0.5, totalCord: true, horizon: 3 } },
  { id: 'QU9004#1', groups: [[1, 2, 3], [4, 5], [6], [7, 8, 9, 10], [null, null], [11]], pattern: { targets: [6, 9, 6, 34], scale: 'proportion', sigma: 0.12, minCompleteness: 0.7, totalCord: true, horizon: 4 } },
]
const toCords = (groups) => {
  let pos = 0
  return groups.flatMap((g, group) => g.map((v) => ({ pos: pos++, cord_id: `t:${pos}`, value: v, known: v !== null, color: null, group, subsidiaries: 0, spacing: null })))
}
const out = cases.map((c) => {
  const prepared = prepareCords(toCords(c.groups))
  const hit = scoreStructure(prepared, c.pattern)
  const p = permutationP(prepared, c.pattern, hit.score, 199, seedFor(c.id, 2026))
  return { ...c, n_perm: 199, seed: 2026, expected: { score: hit.score, window: hit.window, sums: hit.sums, partial: hit.partial, total: hit.total, p } }
})
await writeFile(new URL('../../tests/fixtures/structure_cases.json', import.meta.url), JSON.stringify(out, null, 1) + '\n')
console.log(`${out.length} casos escritos`)
