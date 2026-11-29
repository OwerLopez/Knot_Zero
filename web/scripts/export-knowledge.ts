// Une la base exportada por Python con los hechos citados del sitio (history.ts) en
// api/_lib/knowledge.json, que lee la función /api/ask.  Uso: npm run knowledge
import { readFileSync, writeFileSync } from 'node:fs'
import { KEY_FACTS, ROJAS_ANSWERS, SOURCES, TIMELINE } from '../src/lib/history.ts'

type Chunk = { id: string; source: string; locator: string; text: string; url: string | null }
const base: Chunk[] = JSON.parse(readFileSync('api/_lib/knowledge.base.json', 'utf8'))
const src = (k: keyof typeof SOURCES) => SOURCES[k] as { label: string; url: string | null }
const extra: Chunk[] = [
  ...TIMELINE.map((e, i) => ({ id: `historia:${i}`, source: src(e.fact.source).label, locator: e.fact.locator, text: `${e.year}. ${e.title}. ${e.fact.text}`, url: src(e.fact.source).url })),
  ...KEY_FACTS.map((f, i) => ({ id: `hecho:${i}`, source: src(f.source).label, locator: f.locator, text: f.text, url: src(f.source).url })),
  ...ROJAS_ANSWERS.map((r, i) => ({ id: `rojas-qa:${i}`, source: src('rojasQA').label, locator: r.topic, text: `${r.topic}: ${r.answer} Cómo lo aplica KnotZero: ${r.applied}`, url: src('rojasQA').url })),
]
writeFileSync('api/_lib/knowledge.json', JSON.stringify([...base, ...extra]))
// sumas por rol de cada candidato, para la guardia de roles (A1, B1, … asignados al bloque correcto)
const results = JSON.parse(readFileSync('public/data/results.json', 'utf8'))
const facts = Object.fromEntries(results.candidates.map((c: { ficha_id: string; hit: { known_sums: object } }) => [c.ficha_id, c.hit.known_sums]))
writeFileSync('api/_lib/facts.json', JSON.stringify({ run: results.meta.generated_at, facts }))
console.log(`${base.length + extra.length} fragmentos en api/_lib/knowledge.json`)
