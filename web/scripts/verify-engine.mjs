import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadCorpusFichas, loadInventory, loadReferenceFicha } from '../src/lib/corpus.ts'
import { prepare, rng, ruleFromResults, scoreFicha, shuffledOrder } from '../src/lib/engine.ts'

const results = JSON.parse(await readFile(new URL('../public/data/results.json', import.meta.url), 'utf8'))
const rule = ruleFromResults(results)
const [corpus, inventory, reference] = await Promise.all([
  loadCorpusFichas(), loadInventory(), loadReferenceFicha(results.reference_groups),
])
const expected = new Map(results.candidates.map((c) => [c.ficha_id, c.hit]))
const excluded = new Set(results.not_evaluable.map((c) => c.ficha_id))
const clean = (n) => Math.abs(n) < 1e-12
assert.equal(inventory.length, results.corpus.inventory_entries)
assert.equal(new Set(inventory.map((entry) => entry.id)).size, inventory.length)
assert.equal(corpus.size, results.corpus.fichas_total)

for (const [id, cords] of corpus) {
  const hit = scoreFicha(prepare(cords), rule.motif, rule.params)
  const published = expected.get(id)
  if (!published) {
    assert(excluded.has(id), id + ' missing from published and excluded lists')
    assert.equal(hit, null, id + ' unexpectedly scored')
    continue
  }
  assert(hit, id + ' unexpectedly excluded')
  assert(clean(hit.score - published.score), id + ' adjusted score')
  assert(clean(hit.rawScore - published.raw_score), id + ' raw score')
  assert.deepEqual(hit.sums, published.known_sums, id + ' known sums')
  assert.deepEqual(hit.cPositions, published.c_positions, id + ' C positions')
  assert.deepEqual(hit.groupPositions, published.group_positions, id + ' group positions')
}
const id = results.controls.positive_reference.ficha_id
const baseline = prepare(reference.get(id))
const referenceHit = scoreFicha(baseline, rule.motif, rule.params)
assert(referenceHit && clean(referenceHit.score - results.controls.positive_reference.hit.score))
const seed = results.meta.config.seed
const first = shuffledOrder(baseline.n, rng(seed))
assert.deepEqual(first, shuffledOrder(baseline.n, rng(seed)))
assert.equal(new Set(first).size, baseline.n)
assert(scoreFicha(baseline, rule.motif, rule.params, first))
assert.equal(scoreFicha(baseline, rule.motif, rule.params, undefined, results.motif.reference.block_state), null,
  'The exact symmetric hypothesis must not change the asymmetric official reconstruction.')

console.log(`${inventory.length} inventory entries · ${corpus.size} official records match Python scores and windows · shuffle and exact rule verified`)
