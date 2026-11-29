import {
  benjaminiHochberg, patternError, permutationP, prepareCords, scoreStructure, seedFor,
  type Pattern, type StructHit,
} from './structure'
import type { CordRow } from './types'

export interface StructRequest { fichas: [string, CordRow[]][]; pattern: Pattern; nPerm: number; seed: number; pCutoff: number; qCutoff: number }
export interface StructEntry { id: string; hit: StructHit; p: number | null; q: number | null }
export type StructEvent =
  | { kind: 'ranked'; entries: StructEntry[]; examined: number }
  | { kind: 'progress'; done: number; total: number }
  | { kind: 'final'; entries: StructEntry[]; examined: number; nPerm: number; observed: number; expected: number; significant: number }
  | { kind: 'error'; message: string }

const send = (e: StructEvent) => self.postMessage(e)

self.addEventListener('message', (event: MessageEvent<StructRequest>) => {
  const { fichas, pattern, nPerm, seed, pCutoff, qCutoff } = event.data
  void (async () => {
    const err = patternError(pattern)
    if (err) throw new Error(err)
    const scored = fichas.flatMap(([id, cords]) => {
      const prepared = prepareCords(cords)
      const hit = scoreStructure(prepared, pattern)
      return hit ? [{ id, hit, prepared }] : []
    }).sort((a, b) => b.hit.score - a.hit.score || a.id.localeCompare(b.id))
    send({ kind: 'ranked', entries: scored.map(({ id, hit }) => ({ id, hit, p: null, q: null })), examined: fichas.length })
    const ps: number[] = []
    const step = Math.max(1, Math.floor(scored.length / 40))
    for (let i = 0; i < scored.length; i++) {
      const s = scored[i]
      ps.push(permutationP(s.prepared, pattern, s.hit.score, nPerm, seedFor(s.id, seed)))
      if (i % step === 0) { send({ kind: 'progress', done: i + 1, total: scored.length }); await new Promise((r) => setTimeout(r, 0)) }
    }
    const qs = benjaminiHochberg(ps)
    const entries = scored.map(({ id, hit }, i) => ({ id, hit, p: ps[i], q: qs[i] }))
    send({
      kind: 'final', entries, examined: fichas.length, nPerm,
      observed: ps.filter((p) => p <= pCutoff).length,
      expected: Math.round(pCutoff * ps.length * 10) / 10,
      significant: qs.filter((q) => q <= qCutoff).length,
    })
  })().catch((error: unknown) => send({ kind: 'error', message: error instanceof Error ? error.message : String(error) }))
})
