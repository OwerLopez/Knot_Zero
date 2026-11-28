/**
 * QuipuBLAST en el navegador: puerto exacto de `knotzero.core.blast` (orden único, B = 1).
 *
 * La firma (motif) y los parámetros NO están escritos aquí: se leen de `results.json`, que el
 * pipeline genera desde la ficha oficial QU1001. El puerto conserva las mismas reglas de elegibilidad, similitud y completitud.
 */
import type { CordRow, Hit, Results } from './types'

export interface Iv { lo: number; hi: number }
export interface Motif {
  head_share: Iv
  head_equality: Iv
  balance_with_c: Iv
  balance_without_c: Iv
  c_ratio: Iv
  c_equality: Iv
  color_echo: boolean
  b1_has_subsidiaries: boolean
  reference: Record<string, number>
}
export interface Params {
  sigma: number
  c_horizon: number
  w_balance: number
  w_head_share: number
  w_head_equality: number
  w_c_ratio: number
  w_c_equality: number
  w_color_echo: number
  w_subsidiaries: number
  min_completeness: number
  resolution_scale: number
}

export interface Prepared {
  n: number
  values: Float64Array // NaN = desconocido
  known: Uint8Array
  colors: Int32Array // -1 = sin color
  subs: Int32Array
  starts: number[]
  sizes: number[]
}

export interface EngineHit {
  score: number
  rawScore: number
  completeness: number
  resolution: number
  window: number
  groups: number[]
  groupPositions: [number, number][]
  cPositions: [number, number] | null
  sums: { A1: number; B1: number; A2: number; B2: number; C1: number | null; C2: number | null }
  components: Record<string, number>
}

const colorIds = new Map<string, number>()
const colorId = (c: string | null) => (c ? colorIds.get(c) ?? (colorIds.set(c, colorIds.size), colorIds.size - 1) : -1)

export function prepare(cords: CordRow[]): Prepared {
  const n = cords.length
  const values = new Float64Array(n)
  const known = new Uint8Array(n)
  const colors = new Int32Array(n)
  const subs = new Int32Array(n)
  const starts: number[] = []
  const sizes: number[] = []
  cords.forEach((c, i) => {
    values[i] = c.known && c.value !== null ? c.value : NaN
    known[i] = c.known ? 1 : 0
    colors[i] = colorId(c.color)
    subs[i] = c.subsidiaries
    if (i === 0 || c.group !== cords[i - 1].group) { starts.push(i); sizes.push(1) } else sizes[sizes.length - 1]++
  })
  return { n, values, known, colors, subs, starts, sizes }
}

/** Similitud con un intervalo en escala log: 1 dentro; gaussiana de la distancia fuera. */
export function ivSim(x: number, iv: Iv, sigma: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 0
  const lx = Math.log(x)
  const lo = Math.log(iv.lo)
  const hi = Math.log(iv.hi)
  const d = lx < lo ? lo - lx : lx > hi ? lx - hi : 0
  return Math.exp(-(d * d) / (2 * sigma * sigma))
}

const div = (a: number, b: number) => (b > 0 ? a / b : NaN)

/** Mejor ventana elegible del orden dado. Devuelve null si ninguna ventana es elegible. */
export function scoreFicha(p: Prepared, m: Motif, q: Params, order?: Int32Array, exactTotal?: number): EngineHit | null {
  const k = p.starts.length
  if (k < 4) return null
  const n = p.n
  const at = (i: number) => (order ? order[i] : i)
  // sumas por grupo (cota inferior) y cuántas conocidas
  const G = new Float64Array(k)
  const GK = new Float64Array(k)
  const SG = new Float64Array(k)
  for (let g = 0; g < k; g++) {
    for (let i = p.starts[g]; i < p.starts[g] + p.sizes[g]; i++) {
      const j = at(i)
      if (p.known[j]) { G[g] += p.values[j]; GK[g] += 1 }
      SG[g] += p.subs[j]
    }
  }
  const val = (i: number) => { const j = at(i); return p.known[j] ? p.values[j] : NaN }
  const kn = (i: number) => p.known[at(i)]
  const col = (i: number) => p.colors[at(i)]
  let best: EngineHit | null = null
  for (let w = 0; w + 3 < k; w++) {
    const A1 = G[w], B1 = G[w + 1], A2 = G[w + 2], B2 = G[w + 3]
    const X = A1 + B1, Y = A2 + B2
    const winKnown = GK[w] + GK[w + 1] + GK[w + 2] + GK[w + 3]
    const winN = p.sizes[w] + p.sizes[w + 1] + p.sizes[w + 2] + p.sizes[w + 3]
    const headShare = 0.5 * (ivSim(div(A1, X), m.head_share, q.sigma) + ivSim(div(A2, Y), m.head_share, q.sigma))
    const headEq = ivSim(div(A2, A1), m.head_equality, q.sigma)
    const subsC = m.b1_has_subsidiaries ? (SG[w + 1] > 0 ? 1 : 0) : 1
    const core = q.w_head_share * headShare + q.w_head_equality * headEq + q.w_subsidiaries * subsC
    // sin par C
    const bal0 = ivSim(div(Math.min(X, Y), Math.max(X, Y)), m.balance_without_c, q.sigma)
    const compl0 = winKnown / winN
    const res0 = 1 - Math.exp(-(X + Y) / q.resolution_scale)
    const score0 = core + q.w_balance * bal0
    let wBest = exactTotal === undefined && compl0 >= q.min_completeness ? score0 * compl0 * res0 : -Infinity
    let wHit: EngineHit | null = wBest > -Infinity ? mk(score0, compl0, res0, -1, { balance: bal0, c_ratio: 0, c_equality: 0, color_echo: 0 }) : null
    // con par C en el horizonte
    const end = p.starts[w + 3] + p.sizes[w + 3]
    const a1s = p.starts[w]
    const a1b = p.sizes[w] >= 2 ? a1s + 1 : a1s
    const colA = col(a1s)
    const colB = p.sizes[w] >= 2 ? col(a1b) : -2
    for (let h = 0; h < q.c_horizon; h++) {
      const j = end + h
      if (j + 1 >= n) break
      const c1 = val(j), c2 = val(j + 1)
      const k1 = kn(j), k2 = kn(j + 1)
      const cRatio = 0.5 * (ivSim(div(c1, X), m.c_ratio, q.sigma) + ivSim(div(c2, Y), m.c_ratio, q.sigma))
      const cEq = ivSim(div(c2, c1), m.c_equality, q.sigma)
      const t1 = X + (Number.isFinite(c1) ? c1 : 0)
      const t2 = Y + (Number.isFinite(c2) ? c2 : 0)
      if (exactTotal !== undefined && (winKnown + k1 + k2 !== winN + 2 || t1 !== exactTotal || t2 !== exactTotal)) continue
      const balC = ivSim(div(Math.min(t1, t2), Math.max(t1, t2)), m.balance_with_c, q.sigma)
      const echo = m.color_echo ? 0.5 * (col(j) === colA && colA >= 0 ? 1 : 0) + 0.5 * (col(j + 1) === colB && colB >= 0 ? 1 : 0) : 1
      const scoreC = core + q.w_balance * balC + q.w_c_ratio * cRatio + q.w_c_equality * cEq + q.w_color_echo * echo
      const complC = (winKnown + k1 + k2) / (winN + 2)
      const resC = 1 - Math.exp(-(t1 + t2) / q.resolution_scale)
      const rank = complC >= q.min_completeness ? scoreC * complC * resC : -Infinity
      if (rank > wBest) {
        wBest = rank
        wHit = mk(scoreC, complC, resC, j, { balance: balC, c_ratio: cRatio, c_equality: cEq, color_echo: echo })
      }
    }
    if (wHit && (!best || wHit.score > best.score)) best = wHit

    function mk(raw: number, compl: number, res: number, cj: number, extra: Record<string, number>): EngineHit {
      return {
        score: raw * compl * res, rawScore: raw, completeness: compl, resolution: res, window: w,
        groups: [w, w + 1, w + 2, w + 3],
        groupPositions: [0, 1, 2, 3].map((d) => [p.starts[w + d], p.starts[w + d] + p.sizes[w + d] - 1]) as [number, number][],
        cPositions: cj >= 0 ? [cj, cj + 1] : null,
        sums: { A1, B1, A2, B2, C1: cj >= 0 ? (Number.isFinite(val(cj)) ? val(cj) : null) : null, C2: cj >= 0 ? (Number.isFinite(val(cj + 1)) ? val(cj + 1) : null) : null },
        components: { head_share: headShare, head_equality: headEq, subsidiaries: subsC, ...extra },
      }
    }
  }
  return best
}

/** Generador reproducible (mulberry32) para que una demo pueda repetirse exactamente. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Mezcla de cuerdas (Fisher–Yates): cada cuerda conserva valor, color y subsidiarias. */
export function shuffledOrder(n: number, rand: () => number): Int32Array {
  const o = new Int32Array(n)
  for (let i = 0; i < n; i++) o[i] = i
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const t = o[i]; o[i] = o[j]; o[j] = t
  }
  return o
}


export type Role = keyof Hit['known_sums']
export const ROLES: Role[] = ['A1', 'B1', 'C1', 'A2', 'B2', 'C2']
const GROUP_ROLES = ['A1', 'B1', 'A2', 'B2'] as const

export interface Rule { motif: Motif; params: Params; exactTotal?: number }

export function ruleFromResults(results: Results): Rule {
  const motif = results.motif as unknown as Motif
  const params = results.meta.config.params as Params | undefined
  if (!params || !(params.sigma > 0) || !(params.c_horizon > 0) || !(params.resolution_scale > 0)) {
    throw new Error('La corrida publicada no contiene parámetros de QuipuBLAST válidos.')
  }
  return { motif, params }
}

export function rolePositions(hit: Hit, role: Role): [number, number] | null {
  if (role === 'C1' || role === 'C2') {
    if (!hit.c_positions) return null
    const position = hit.c_positions[role === 'C1' ? 0 : 1]
    return [position, position]
  }
  return hit.group_positions[GROUP_ROLES.indexOf(role)]
}
