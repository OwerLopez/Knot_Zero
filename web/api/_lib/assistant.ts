/**
 * Puerto serverless de `knotzero.ai.assistant` (RAG correctivo + guardia numérica).
 * Recuperación TF-IDF (unigramas y bigramas, tf sublineal, idf suavizado, norma L2: misma
 * configuración que el TfidfVectorizer del pipeline) sobre la base exportada; luego el modelo
 * califica, se corrige la consulta si nada es relevante, se genera con citas y la guardia
 * revisa cada cifra y cada suma atribuida a un rol.
 */
import { readFileSync } from 'node:fs'
import { check, checkRoles } from './guard.js'
import type { Provider } from './llm.js'

interface Chunk { id: string; source: string; locator: string; text: string; url: string | null }
const here = (f: string) => new URL(f, import.meta.url)
const CHUNKS: Chunk[] = JSON.parse(readFileSync(here('./knowledge.json'), 'utf8'))
const FACTS: { facts: Record<string, Record<string, number | null>> } = JSON.parse(readFileSync(here('./facts.json'), 'utf8'))

const strip = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
function terms(text: string): string[] {
  const words = strip(text).match(/[\p{L}\p{N}_]{2,}/gu) ?? []
  const out = [...words]
  for (let i = 0; i + 1 < words.length; i++) out.push(words[i] + ' ' + words[i + 1])
  return out
}
function counts(ts: string[]) { const m = new Map<string, number>(); for (const t of ts) m.set(t, (m.get(t) ?? 0) + 1); return m }

const docs = CHUNKS.map((c) => counts(terms(c.text)))
const df = new Map<string, number>()
for (const d of docs) for (const t of d.keys()) df.set(t, (df.get(t) ?? 0) + 1)
const N = docs.length
const idf = (t: string) => Math.log((1 + N) / (1 + (df.get(t) ?? 0))) + 1
function vector(c: Map<string, number>, known = true) {
  const v = new Map<string, number>()
  let norm = 0
  for (const [t, n] of c) { if (known && !df.has(t)) continue; const w = (1 + Math.log(n)) * idf(t); v.set(t, w); norm += w * w }
  norm = Math.sqrt(norm) || 1
  for (const [t, w] of v) v.set(t, w / norm)
  return v
}
const vecs = docs.map((d) => vector(d))

export function retrieve(query: string, k = 6, fichaId?: string | null): Chunk[] {
  const q = vector(counts(terms(query)))
  const scored = vecs.map((v, i) => { let s = 0; for (const [t, w] of q) s += w * (v.get(t) ?? 0); return [s, i] as const })
  scored.sort((a, b) => b[0] - a[0] || a[1] - b[1])
  const picked = scored.slice(0, k).map(([, i]) => CHUNKS[i])
  if (fichaId) {
    const fact = CHUNKS.find((c) => c.id === `motor:${fichaId}`)
    if (fact && !picked.includes(fact)) picked.unshift(fact)
  }
  return picked
}

type Grade = 'relevante' | 'ambiguo' | 'irrelevante'
async function grade(llm: Provider, question: string, chunks: Chunk[]): Promise<Grade[]> {
  const listing = chunks.map((c, i) => `[${i}] ${c.text.slice(0, 600)}`).join('\n')
  const raw = await llm.generate('Califica la relevancia de cada fragmento para responder la pregunta. Devuelve JSON '
    + '{"grades": ["relevante"|"ambiguo"|"irrelevante", ...]} en el mismo orden.\n'
    + `Pregunta: ${question}\n${listing}`, { json: true, temperature: 0 })
  try {
    const g = (JSON.parse(raw) as { grades: string[] }).grades
    return chunks.map((_, i) => (['relevante', 'ambiguo', 'irrelevante'].includes(g[i]) ? g[i] : 'ambiguo') as Grade)
  } catch { return chunks.map(() => 'ambiguo') }
}

export interface Turn { role: 'user' | 'assistant'; content: string }

export async function ask(llm: Provider, question: string, fichaId: string | null, history: Turn[]) {
  const trace: string[] = [`proveedor: ${llm.name}`]
  const turns = history.filter((t) => (t.role === 'user' || t.role === 'assistant') && t.content).slice(-6)
  const convo = turns.map((t) => `${t.role === 'user' ? 'Usuario' : 'Asistente'}: ${t.content.slice(0, 700)}`).join('\n')
  const lastUser = [...turns].reverse().find((t) => t.role === 'user')?.content ?? ''
  const searchQ = lastUser ? `${lastUser.slice(0, 200)} ${question}`.trim() : question
  const chunks = retrieve(searchQ, 6, fichaId)
  const grades = await grade(llm, question, chunks)
  trace.push('evaluación: ' + grades.join(', '))
  let keep = chunks.filter((_, i) => grades[i] !== 'irrelevante')
  if (!grades.includes('relevante')) {
    const rewritten = (await llm.generate(`Reescribe esta pregunta como consulta de búsqueda concisa: ${question}`, { temperature: 0 })).trim().slice(0, 200)
    trace.push(`corrección: consulta reescrita -> '${rewritten}'`)
    const extra = retrieve(rewritten, 6, fichaId)
    const g2 = await grade(llm, question, extra)
    keep = extra.filter((_, i) => g2[i] !== 'irrelevante')
    trace.push('re-evaluación: ' + g2.join(', '))
  }
  if (!keep.length) {
    return { question, answer: 'No encontré evidencia suficiente en las fuentes para responder.', citations: [], guard: { ok: true, checked: 0, verified: [], unverified: [] }, trace, model: llm.model() }
  }
  const evidence = keep.map((c, i) => `[${i + 1}] (${c.source}, ${c.locator}) ${c.text}`).join('\n\n')
  const context = convo ? `Conversación previa (sólo para entender a qué se refiere la pregunta; no es evidencia):\n${convo}\n\n` : ''
  const prompt = `${context}Evidencia:\n${evidence}\n\nPregunta: ${question}`
  let answer = await llm.generate(prompt)
  let rep = check(answer, evidence + ' ' + question)
  if (!rep.ok) {
    trace.push(`guardia: cifras no verificadas ${JSON.stringify(rep.unverified)}; regenerando`)
    answer = await llm.generate(prompt + `\n\nTu respuesta anterior usó cifras que NO están en la evidencia: ${rep.unverified.join(', ')}. Reescribe sin ellas.`)
    rep = check(answer, evidence + ' ' + question)
    for (const bad of rep.unverified) answer = answer.split(bad).join('[cifra no verificada]')
  }
  const facts = fichaId ? FACTS.facts[fichaId] : undefined
  let wrong = facts ? checkRoles(answer, facts) : []
  if (wrong.length && facts) {
    trace.push(`guardia de roles: cifras asignadas al bloque equivocado ${JSON.stringify(wrong)}; regenerando`)
    answer = await llm.generate(prompt + `\n\nAsignaste cifras al bloque equivocado: ${wrong.join(', ')}. Usa exactamente los valores del motor.`)
    wrong = checkRoles(answer, facts)
    for (const w of wrong) answer += `\n[Advertencia de la guardia: ${w}]`
  }
  rep.unverified.push(...wrong)
  rep.ok = rep.unverified.length === 0
  trace.push(`guardia: ${rep.checked} cifras revisadas, ${rep.unverified.length} sin verificar`)
  return {
    question, answer: answer.trim(), guard: rep, trace, model: llm.model(),
    citations: keep.map((c, i) => ({ n: i + 1, source: c.source, locator: c.locator, url: c.url })),
  }
}
