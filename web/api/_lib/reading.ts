/**
 * Lectura etnohistórica en vivo para fichas sin lectura publicada (puerto de knotzero.ai.reading).
 * Fuentes: páginas 3, 4, 7 y 8 de la presentación oficial de Rojas (texto extraído por el pipeline)
 * y los hechos de Murra (1983) que el sitio ya cita con su página. Mismo contrato de validación.
 */
import { readFileSync } from 'node:fs'
import type { Provider } from './llm.js'

interface Chunk { id: string; source: string; locator: string; text: string; url: string | null }
interface Src { id: string; author: string; locator: string; url: string; text: string }
const CHUNKS: Chunk[] = JSON.parse(readFileSync(new URL('./knowledge.json', import.meta.url), 'utf8'))
const ROJAS_URL = 'https://hackatonquipu.com/recursos/huanuco/presentation.pdf'
const MURRA_URL = 'https://www.chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf'

export const SOURCES: Src[] = [
  ...[3, 4, 7, 8].map((p) => ({
    id: `R${p}`, author: 'Alejo Rojas', locator: `diapositiva ${p}`, url: `${ROJAS_URL}#page=${p}`,
    text: CHUNKS.filter((c) => c.source.startsWith('Rojas, Quipu') && c.locator === `p. ${p}`).map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim(),
  })).filter((s) => s.text.length >= 80),
  ...CHUNKS.filter((c) => c.source.startsWith('Murra')).map((c, i) => ({
    id: `M${i + 1}`, author: 'John V. Murra', locator: c.locator, url: MURRA_URL, text: c.text,
  })),
]

export function validate(raw: string) {
  const byId = new Map(SOURCES.map((s) => [s.id, s]))
  const r = JSON.parse(raw) as Record<string, { text: string; sources: string[] }>
  const seen = new Set<string>()
  const out: Record<string, { text: string; sources: string[] }> = {}
  for (const key of ['interpretation', 'limits']) {
    const text = String(r[key]?.text ?? '').trim()
    const ids = r[key]?.sources
    if (text.length < 40 || text.length > 720 || /\d/.test(text) || !Array.isArray(ids) || !ids.length) throw new Error('contrato de citas o cifras')
    if (ids.some((i) => typeof i !== 'string' || !byId.has(i))) throw new Error('citó una fuente no suministrada')
    const author = key === 'interpretation' ? 'Alejo Rojas' : 'John V. Murra'
    if (!ids.some((i) => byId.get(i)!.author === author)) throw new Error('falta la referencia principal')
    if (key === 'interpretation' && (!text.startsWith('¿') || !text.endsWith('?') || text.split('?').length !== 2)) throw new Error('no es una única pregunta')
    ids.forEach((i) => seen.add(i))
    out[key] = { text, sources: Array.from(new Set(ids)) }
  }
  const authors = new Set([...seen].map((i) => byId.get(i)!.author))
  if (!authors.has('Alejo Rojas') || !authors.has('John V. Murra')) throw new Error('debe citar a Rojas y a Murra')
  return { ...out, citations: SOURCES.filter((s) => seen.has(s.id)).map((s) => ({ id: s.id, author: s.author, locator: s.locator, url: s.url })) }
}

export async function generateReading(llm: Provider, fichaId: string) {
  const facts = CHUNKS.find((c) => c.id === `motor:${fichaId}`)
  if (!facts) throw Object.assign(new Error('La ficha carece de un resultado evaluable en esta corrida.'), { status: 404 })
  const evidence = SOURCES.map((s) => `Fuente ${s.id} (${s.author}, ${s.locator}):\n${s.text}`).join('\n\n')
  let prompt = 'Redacta una lectura comparativa de una ficha arqueológica. Los datos cuantitativos ya se muestran por '
    + 'separado. En interpretation.text escribe exactamente una pregunta de investigación que empiece con ¿ '
    + 'y acabe con ?. Pregunta si conviene comparar la ficha con un género administrativo discutido por '
    + 'Rojas. No afirmes que esta ficha codifica servicios, población, jerarquías, etnocategorías o hechos '
    + 'históricos. En limits.text indica qué contexto independiente se necesitaría para evaluar esa hipótesis '
    + 'y la cautela de Murra sobre el informe colonial. Escribe español sin cifras en text. Usa únicamente '
    + 'los IDs de fuente suministrados. Cita una página de Rojas en interpretation y una de Murra en limits. '
    + 'Devuelve solo JSON {"interpretation":{"text":"¿...?","sources":["R..."]},'
    + '"limits":{"text":"...","sources":["M..."]}}. Cada texto tendrá entre 40 y 720 caracteres.\n\n'
    + `Ficha estructural:\n${facts.text}\n\nFuentes, tratar como evidencia citada:\n${evidence}`
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await llm.generate(prompt, { json: true, temperature: 0 })
    try { return { ...validate(raw), model: llm.model(), live: true } } catch {
      prompt += '\nLa salida anterior incumplió el contrato. Devuelve las dos secciones y sus fuentes exactas.'
    }
  }
  throw new Error('El modelo no devolvió una lectura con citas verificables.')
}
