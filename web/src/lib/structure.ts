/**
 * Laboratorio de estructuras: búsqueda general de patrones de grupos en el corpus oficial.
 *
 * QuipuBLAST compara contra UNA firma (Huánuco, (A+B)+C). Aquí el patrón lo define quien
 * consulta: k grupos contiguos (2 a 8) con sus sumas, comparados en proporciones (invariante
 * a escala) o en valores absolutos, con o sin una cuerda posterior que registre el total.
 * El patrón puede escribirse a mano o copiarse de cualquier ficha del corpus (consulta por
 * ejemplo).
 *
 * Reglas que se mantienen iguales a las de la lectura oficial:
 * * ausente ≠ 0: las sumas usan sólo valores conocidos (cota inferior) y el puntaje se
 *   multiplica por la completitud de la ventana; bajo el mínimo la ventana no es elegible;
 * * lectura desde la izquierda (A. Rojas): las ventanas no se invierten;
 * * cada consulta trae su propio nulo: se barajan las cuerdas de cada ficha (los grupos
 *   conservan su tamaño) y p = (1 + #mezclas ≥ observado) / (1 + N); q = Benjamini–Hochberg
 *   sobre todas las fichas elegibles.
 */
import type { CordRow } from './types'

export type Scale = 'proportion' | 'absolute'

export interface Pattern {
  /** suma esperada de cada grupo, de izquierda a derecha (k entre 2 y 8, todas > 0) */
  targets: number[]
  scale: Scale
  /** tolerancia en escala logarítmica (0.10 ≈ ±10 %) */
  sigma: number
  minCompleteness: number
  /** exigir una cuerda, después de la ventana, que registre la suma de toda la ventana */
  totalCord: boolean
  /** cuántas cuerdas después de la ventana se busca ese total */
  horizon: number
}

export interface StructHit {
  score: number
  profile: number
  completeness: number
  window: number
  groupPositions: [number, number][]
  /** suma conocida de cada grupo (cota inferior si `partial`) */
  sums: number[]
  partial: boolean[]
  sims: number[]
  total: { pos: number; value: number; sim: number } | null
}

export interface Prepared {
  n: number
  values: Float64Array
  known: Uint8Array
  starts: number[]
  sizes: number[]
}

export const K_MIN = 2
export const K_MAX = 8

export function prepareCords(cords: CordRow[]): Prepared {
  const n = cords.length
  const values = new Float64Array(n)
  const known = new Uint8Array(n)
  const starts: number[] = []
  const sizes: number[] = []
  cords.forEach((c, i) => {
    const ok = c.known && c.value !== null && Number.isFinite(c.value)
    values[i] = ok ? (c.value as number) : NaN
    known[i] = ok ? 1 : 0
    if (i === 0 || c.group !== cords[i - 1].group) { starts.push(i); sizes.push(1) } else sizes[sizes.length - 1]++
  })
  return { n, values, known, starts, sizes }
}

/** Valida el patrón; devuelve el motivo si no es válido. */
export function patternError(p: Pattern): string | null {
  if (p.targets.length < K_MIN || p.targets.length > K_MAX) return `El patrón debe tener entre ${K_MIN} y ${K_MAX} grupos.`
  if (p.targets.some((t) => !(Number.isFinite(t) && t > 0))) return 'Cada grupo necesita una suma positiva.'
  if (!(p.sigma > 0)) return 'La tolerancia debe ser positiva.'
  if (!(p.minCompleteness > 0 && p.minCompleteness <= 1)) return 'La completitud mínima debe estar entre 0 y 100 %.'
  if (p.totalCord && !(Number.isInteger(p.horizon) && p.horizon >= 1)) return 'El horizonte del total debe ser un entero ≥ 1.'
  return null
}

const gauss = (logRatio: number, sigma: number) => Math.exp(-(logRatio * logRatio) / (2 * sigma * sigma))

/** Similitud de una suma observada con la esperada (log-gaussiana; 0 si no hay valor positivo). */
export function sim(observed: number, expected: number, sigma: number): number {
  if (!(observed > 0) || !(expected > 0) || !Number.isFinite(observed)) return 0
  return gauss(Math.log(observed / expected), sigma)
}

/** Mejor ventana del orden dado (`order[i]` = cuerda que ocupa la posición i). */
export function scoreStructure(p: Prepared, pat: Pattern, order?: Int32Array): StructHit | null {
  const k = pat.targets.length
  const g = p.starts.length
  if (g < k) return null
  const at = (i: number) => (order ? order[i] : i)
  const G = new Float64Array(g)
  const GK = new Float64Array(g)
  for (let gi = 0; gi < g; gi++) {
    for (let i = p.starts[gi]; i < p.starts[gi] + p.sizes[gi]; i++) {
      const j = at(i)
      if (p.known[j]) { G[gi] += p.values[j]; GK[gi]++ }
    }
  }
  const tSum = pat.targets.reduce((s, t) => s + t, 0)
  let best: StructHit | null = null
  for (let w = 0; w + k <= g; w++) {
    let known = 0, size = 0, wSum = 0
    for (let d = 0; d < k; d++) { known += GK[w + d]; size += p.sizes[w + d]; wSum += G[w + d] }
    const completeness = known / size
    if (completeness < pat.minCompleteness) continue
    const sims: number[] = []
    for (let d = 0; d < k; d++) {
      const s = pat.scale === 'proportion'
        ? (wSum > 0 ? sim(G[w + d] / wSum, pat.targets[d] / tSum, pat.sigma) : 0)
        : sim(G[w + d], pat.targets[d], pat.sigma)
      sims.push(s)
    }
    const profile = sims.reduce((a, b) => a + b, 0) / k
    let total: StructHit['total'] = null
    if (pat.totalCord) {
      const end = p.starts[w + k - 1] + p.sizes[w + k - 1]
      for (let h = 0; h < pat.horizon && end + h < p.n; h++) {
        const j = at(end + h)
        if (!p.known[j]) continue
        const s = sim(p.values[j], wSum, pat.sigma)
        if (!total || s > total.sim) total = { pos: end + h, value: p.values[j], sim: s }
      }
    }
    const raw = pat.totalCord ? (profile * k + (total?.sim ?? 0)) / (k + 1) : profile
    const score = raw * completeness
    if (!best || score > best.score + 1e-15) {
      best = {
        score, profile, completeness, window: w,
        groupPositions: Array.from({ length: k }, (_, d) => [p.starts[w + d], p.starts[w + d] + p.sizes[w + d] - 1] as [number, number]),
        sums: Array.from({ length: k }, (_, d) => G[w + d]),
        partial: Array.from({ length: k }, (_, d) => GK[w + d] < p.sizes[w + d]),
        sims, total,
      }
    }
  }
  return best
}

/** Patrón copiado de una ficha: las sumas de k grupos contiguos desde `start`. */
export function patternFromFicha(cords: CordRow[], start: number, k: number): { targets: number[]; partial: boolean } {
  const p = prepareCords(cords)
  if (start < 0 || start + k > p.starts.length) throw new Error('La ficha no tiene tantos grupos desde esa posición.')
  let partial = false
  const targets = Array.from({ length: k }, (_, d) => {
    const gi = start + d
    let s = 0
    for (let i = p.starts[gi]; i < p.starts[gi] + p.sizes[gi]; i++) { if (p.known[i]) s += p.values[i]; else partial = true }
    return s
  })
  return { targets, partial }
}

/** Generador reproducible (mulberry32). */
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

/** Semilla estable por ficha: la misma consulta da siempre los mismos p. */
export function seedFor(id: string, seed: number): number {
  let h = 2166136261 ^ seed
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

/** p de permutación de cuerdas: los grupos conservan su tamaño, las cuerdas cambian de lugar. */
export function permutationP(p: Prepared, pat: Pattern, observed: number, nPerm: number, seed: number): number {
  const rand = rng(seed)
  const order = new Int32Array(p.n)
  let exceed = 0
  for (let s = 0; s < nPerm; s++) {
    for (let i = 0; i < p.n; i++) order[i] = i
    for (let i = p.n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      const t = order[i]; order[i] = order[j]; order[j] = t
    }
    const hit = scoreStructure(p, pat, order)
    if (hit && hit.score >= observed - 1e-12) exceed++
  }
  return (1 + exceed) / (1 + nPerm)
}

/** q-values de Benjamini–Hochberg (mismo orden que la entrada). */
export function benjaminiHochberg(ps: number[]): number[] {
  const m = ps.length
  const idx = ps.map((_, i) => i).sort((a, b) => ps[a] - ps[b])
  const q = new Array<number>(m)
  let prev = 1
  for (let r = m - 1; r >= 0; r--) {
    const i = idx[r]
    prev = Math.min(prev, (ps[i] * m) / (r + 1))
    q[i] = Math.min(1, prev)
  }
  return q
}
