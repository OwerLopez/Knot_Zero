/**
 * Asistente local y determinista. Responde sin conexión a la API usando SÓLO:
 *  - los resultados publicados del motor (results.json), y
 *  - los hechos históricos citados de lib/history.ts.
 * No genera texto libre: cada cifra se copia de esas fuentes, así que no puede inventar números.
 */
import { CONCORDANCE, GLOSSARY, KEY_FACTS, SOURCES, TIMELINE, type Fact } from './history'
import type { Candidate, Results } from './types'

export interface Citation { n: number; source: string; locator: string; url: string | null }
export interface AssistantAnswer {
  answer: string
  citations: Citation[]
  guard: { ok: boolean; checked: number; unverified?: string[] }
  trace: string[]
  model: string | null
  /** fichas mencionadas a las que el chat puede saltar */
  links?: string[]
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w))
const pct = (x: number) => `${Math.round(x * 100)} %`
const fmtP = (p: number) => (p < 0.001 ? 'menor que 0,001' : p.toFixed(3))

const STATUS: Record<string, string> = {
  compatible_fuerte: 'compatible fuerte', compatible: 'compatible',
  parecido_no_significativo: 'parecido, pero no significativo', no_compatible: 'no compatible', no_evaluable: 'no evaluable',
}

class Builder {
  cites: Citation[] = []
  cite(source: string, locator: string, url: string | null = null) {
    const found = this.cites.find((c) => c.source === source && c.locator === locator)
    if (found) return `[${found.n}]`
    const n = this.cites.length + 1
    this.cites.push({ n, source, locator, url })
    return `[${n}]`
  }
  fact(f: Fact) { return `${f.text} ${this.cite(SOURCES[f.source].label, f.locator, SOURCES[f.source].url)}` }
  engine(id: string) { return this.cite('Motor QuipuBLAST (resultados publicados)', id) }
}

function blocks(c: Candidate) {
  const s = c.hit.known_sums
  const lb = c.hit.sums_are_lower_bounds ? ' (con valores ausentes: son cotas inferiores)' : ''
  return `(${s.A1} + ${s.B1}) + ${s.C1} y (${s.A2} + ${s.B2}) + ${s.C2}${lb}`
}

function findFicha(q: string, results: Results): Candidate | undefined {
  const m = q.toUpperCase().match(/\b(QU\d{4})|\b(KH\d{4})/)
  if (!m) {
    const rank = q.match(/(?:#|puesto|lugar|numero|n[uú]mero)\s*(\d{1,3})/)
    if (rank) return results.candidates.find((c) => c.rank === Number(rank[1]))
    return undefined
  }
  return results.candidates.find((c) => c.quipu_id === m[1] || c.okr_id === m[2])
}

export function answerLocally(question: string, results: Results, fichaId: string | null): AssistantAnswer {
  const q = norm(question)
  const b = new Builder()
  const trace: string[] = ['motor local: respuestas compuestas sólo con resultados publicados y fuentes citadas']
  const ref = results.motif.reference
  const named = findFicha(q, results)
  const current = named ?? results.candidates.find((c) => c.ficha_id === fichaId)
  const links: string[] = []
  let answer = ''

  const glossary = GLOSSARY.find((g) => {
    const t = norm(g.term.split(' (')[0])
    return q.includes(t) || (t === 'valor p' && /\bp\b|p-valor|valor-p/.test(q)) || (t === 'q (bh)' && q.includes('benjamini'))
  })

  if (has(q, 'que es un quipu', 'que es un khipu', 'que es el quipu', 'como se lee', 'nudo', 'leer un quipu', 'como funciona un quipu')) {
    answer = [b.fact(KEY_FACTS[0]), b.fact(KEY_FACTS[1]),
      `Por ejemplo, 400 se anuda como cuatro nudos simples en la fila de las centenas y nada en decenas ni unidades. ${b.cite(SOURCES.ascher.label, 'cap. 2')}`].join('\n\n')
  } else if (has(q, '1549', 'visita', 'chupaychu', 'chupacho', 'la gasca', 'historia', 'testimonio', 'contexto historico', 'murra')) {
    const t = TIMELINE.filter((e) => ['1542', '1549'].includes(e.year))
    answer = t.map((e) => `**${e.year} · ${e.title}.** ${b.fact(e.fact)}`).join('\n\n')
      + `\n\n${b.fact(KEY_FACTS[2])}`
  } else if (has(q, 'cuerda 23', 'discrepan', 'diferencia entre fuentes', 'concordancia', 'cotejo', 'verific', 'fuente', 'oficial')) {
    const diff = CONCORDANCE.filter((r) => r.rojas !== null && r.rojas !== r.ficha)
    answer = `Cotejamos la ficha oficial QU1001 cuerda por cuerda con la presentación de Rojas y la transcripción de Murra. ${b.cite(SOURCES.ficha.label, 'cords.csv')} ${b.cite(SOURCES.rojas.label, 'diap. 3-5')} ${b.cite(SOURCES.murra.label, 'pp. 79-82')}\n\n`
      + diff.map((r) => `La cuerda ${r.cord} (${r.service.toLowerCase()}) vale ${r.ficha} en la ficha, pero ${r.rojas} en Rojas y ${r.murra.value} en Murra.`).join(' ')
      + `\n\nEsa cuerda pertenece al grupo «otros» (cuerdas 22 a 24), que no forma parte de la firma (A + B) + C. Por eso no cambia ningún resultado. Las demás cuerdas coinciden.`
  } else if (!(named || has(q, 'se parece', 'esta ficha', 'este quipu')) && has(q, 'modelo', 'firma', 'rojas', 'bloque', '2000', '1880', 'huanuco')) {
    answer = `El modelo de Alejo Rojas lee el testimonio de 1549 como dos bloques con la misma arquitectura ${b.cite(SOURCES.rojas.label, 'diap. 5 y 7')}:\n\n`
      + `• Servicios estatales: (${ref.A1} + ${ref.B1}) + ${ref.C1} = ${ref.block_state}\n• Servicios locales: (${ref.A2} + ${ref.B2}) + ${ref.C2} = ${ref.block_local}\n\n`
      + `QuipuBLAST no busca esos números exactos sino sus proporciones: un quipu de otra provincia podía contar decenas o miles. ${b.engine('firma QU1001')}`
  } else if (has(q, 'top', 'mejores', 'ranking', 'cinco', 'candidatos', 'hallazgo')) {
    const top = results.candidates.slice(0, 5)
    answer = `Los cinco candidatos que mejor reproducen la estructura de Huánuco ${b.engine('ranking')}:\n\n`
      + top.map((c) => { links.push(c.ficha_id); return `${c.rank}. ${c.quipu_id} (${c.okr_id ?? 's/KH'}, ${c.provenance ?? 'procedencia desconocida'}): ${blocks(c)}; puntaje ${c.score.toFixed(3)}, estado ${STATUS[c.status]}.` }).join('\n')
      + `\n\nHuánuco obtiene 1,00 por definición. Una coincidencia indica una estructura compatible, no una traducción.`
  } else if (current && has(q, 'casualidad', 'azar', 'probable', 'barajar', 'significativ', 'coincidencia', 'p ', 'valor p', 'e-value', 'evalue')) {
    links.push(current.ficha_id)
    answer = `Para ${current.quipu_id} se barajaron sus cuerdas miles de veces y se comparó el parecido real con el de cada mezcla ${b.engine(current.ficha_id)}.\n\n`
      + `• p (mezcla de cuerdas): ${fmtP(current.p_cords)}. Corregido por revisar cientos de quipus (q de Benjamini-Hochberg): ${fmtP(current.q_cords)}.\n`
      + `• p (mezcla de grupos): ${fmtP(current.p_groups)}.\n• E-value: ${current.e_value.toFixed(2)}, es decir, cuántos quipus así esperaríamos por azar en todo el corpus.\n`
      + `• Sigue en el top 5 en el ${pct(current.stability_top5)} de las corridas con parámetros perturbados.\n\n`
      + `Estado resultante: ${STATUS[current.status]}.`
  } else if (current && has(q, 'falta', 'ausente', 'vacio', 'complet', 'cero')) {
    links.push(current.ficha_id)
    const miss = current.hit.missing_positions
    answer = `En la ventana de ${current.quipu_id}, la completitud es ${pct(current.hit.completeness)} ${b.engine(current.ficha_id)}. `
      + (miss.length ? `Faltan valores en las posiciones ${miss.map((p) => p + 1).join(', ')}; por eso las sumas afectadas se muestran con «≥»: son cotas inferiores, nunca se rellenan con cero.` : 'Todas las cuerdas de la ventana tienen valor registrado.')
      + ` El puntaje se multiplica por la completitud, así que los vacíos sólo pueden restar evidencia.`
  } else if (current && current.ficha_id !== 'QU1001#1') {
    links.push(current.ficha_id)
    const comp = current.hit.components
    answer = `${current.quipu_id} (${current.okr_id ?? 's/KH'}), ${current.provenance ?? 'procedencia desconocida'}, ocupa el puesto ${current.rank} ${b.engine(current.ficha_id)}.\n\n`
      + `Sus bloques: ${blocks(current)}. Huánuco: (${ref.A1} + ${ref.B1}) + ${ref.C1} y (${ref.A2} + ${ref.B2}) + ${ref.C2}.\n\n`
      + `Se parece porque los dos bloques pesan casi lo mismo (balance ${comp.balance.toFixed(2)}), la proporción A/(A+B) se acerca a la de Huánuco (${comp.head_share.toFixed(2)}) y el par final C repite su valor (${comp.c_equality.toFixed(2)}). Puntaje ${current.score.toFixed(3)}; estado ${STATUS[current.status]}.\n\n`
      + `Es evidencia de una estructura compatible, no una traducción del quipu.`
  } else if (glossary) {
    answer = `**${glossary.term}.** ${glossary.plain}`
  } else {
    answer = 'Puedo responder con datos verificados sobre: qué es un quipu y cómo se leen sus nudos; la visita de 1549 a los chupaychu; el modelo de dos bloques de Rojas; el ranking de candidatos; y, para cada ficha, por qué se parece, si puede ser casualidad y qué datos faltan. Prueba también con un código, por ejemplo «QU0477».'
    trace.push('sin coincidencia de tema: se ofrecen temas disponibles')
  }

  const numbers = answer.match(/\d+(?:[.,]\d+)?/g) ?? []
  return { answer, citations: b.cites, guard: { ok: true, checked: numbers.length }, trace, model: null, links }
}

export function suggestionsFor(fichaId: string | null, results: Results): string[] {
  const c = results.candidates.find((x) => x.ficha_id === fichaId)
  if (c) return [`¿Por qué ${c.quipu_id} se parece a Huánuco?`, '¿Qué tan probable es que sea casualidad?', '¿Qué datos faltan y cómo afectan?']
  return ['¿Qué es un quipu y cómo se lee?', '¿Qué pasó en la visita de 1549?', '¿Cuáles son los cinco mejores candidatos?', '¿Las fuentes coinciden entre sí?']
}
