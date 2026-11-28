import type { AscherColor, NullSummary, Results } from './types'

const base = `${import.meta.env.BASE_URL}data`

async function getJSON<T>(path: string): Promise<T> {
  // revalida con el servidor (ETag): nunca mostrar resultados de una corrida anterior
  const res = await fetch(`${base}/${path}`, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`No se pudo cargar ${path} (${res.status})`)
  return res.json() as Promise<T>
}

const cache = new Map<string, Promise<unknown>>()
function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) cache.set(key, fn())
  return cache.get(key) as Promise<T>
}

export const loadResults = () => cached('results', () => getJSON<Results>('results.json'))
export const loadNulls = () =>
  cached('nulls', () => getJSON<Record<string, { cords: NullSummary; groups: NullSummary }>>('nulls.json'))
export const loadColors = () => cached('colors', () => getJSON<AscherColor[]>('colors.json').catch(() => []))
