import { prepare, rng, scoreFicha, shuffledOrder, type EngineHit, type Rule } from './engine'
import type { CordRow } from './types'

type ShuffleRequest = { kind: 'shuffle'; cords: CordRow[]; rule: Rule; samples: number; seed: number }
type RankRequest = { kind: 'rank'; rule: Rule; fichas: [string, CordRow[]][] }
export type EngineRequest = ShuffleRequest | RankRequest
export type EngineEvent =
  | { kind: 'shuffle'; observed: number; bins: number[]; done: number; samples: number; exceed: number; eligible: number; order: number[]; latest: number | null }
  | { kind: 'rank'; entries: { id: string; hit: EngineHit }[]; examined: number }
  | { kind: 'error'; message: string }

const send = (reply: EngineEvent) => self.postMessage(reply)

async function shuffle({ cords, rule, samples, seed }: ShuffleRequest) {
  const prepared = prepare(cords)
  const original = scoreFicha(prepared, rule.motif, rule.params, undefined, rule.exactTotal)
  if (!original) throw new Error('La ficha no tiene una ventana elegible con esta regla.')
  const random = rng(seed)
  const bins = Array<number>(20).fill(0)
  let exceed = 0
  let eligible = 0
  let latest: number | null = null
  const batch = Math.max(1, Math.ceil(samples / 20))
  for (let i = 1; i <= samples; i++) {
    const order = shuffledOrder(cords.length, random)
    latest = scoreFicha(prepared, rule.motif, rule.params, order, rule.exactTotal)?.score ?? null
    if (latest !== null) {
      eligible++
      bins[Math.min(bins.length - 1, Math.floor(latest * bins.length))]++
      if (latest >= original.score - 1e-12) exceed++
    }
    if (i % batch === 0 || i === samples) {
      send({ kind: 'shuffle', observed: original.score, bins, done: i, samples, exceed, eligible, order: Array.from(order), latest })
      if (i < samples) await new Promise((resolve) => setTimeout(resolve, 95))
    }
  }
}

self.addEventListener('message', (event: MessageEvent<EngineRequest>) => {
  const data = event.data
  if (data.kind === 'rank') {
    try {
      const entries = data.fichas.flatMap(([id, cords]) => {
        const hit = scoreFicha(prepare(cords), data.rule.motif, data.rule.params, undefined, data.rule.exactTotal)
        return hit ? [{ id, hit }] : []
      }).sort((a, b) => b.hit.score - a.hit.score || a.id.localeCompare(b.id))
      send({ kind: 'rank', entries, examined: data.fichas.length })
    } catch (error) { send({ kind: 'error', message: String(error) }) }
  } else {
    void shuffle(data).catch((error: unknown) => send({ kind: 'error', message: String(error) }))
  }
})
