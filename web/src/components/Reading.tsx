import { useEffect, useRef, useState } from 'react'
import { apiJSON } from '../lib/api'
import InfoTip from './InfoTip'
import type { Candidate } from '../lib/types'

interface Section { text: string; sources: string[] }
interface ReadingData {
  interpretation: Section; limits: Section; model: string
  citations: { id: string; author: string; locator: string; url: string }[]
}

/** Lecturas pre-generadas por el pipeline (mismo contrato de citas que el endpoint en vivo). */
let published: Promise<Record<string, ReadingData & { run?: string }>> | null = null
function loadPublished() {
  published ??= fetch('/data/readings.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : { readings: {} }))
    .then((d: { readings?: Record<string, ReadingData> }) => d.readings ?? {})
    .catch(() => ({}))
  return published
}

export default function Reading({ candidate, onPrint }: { candidate: Candidate; onPrint: () => void }) {
  const [reading, setReading] = useState<ReadingData | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const path = 'fichas/' + encodeURIComponent(candidate.ficha_id)
  useEffect(() => {
    let active = true
    setReading(null); setError(''); setBusy(true)
    void loadPublished().then((all) => {
      if (!active) return
      const r = all[candidate.ficha_id]
      if (r) { setReading(r); setBusy(false) } else void generate()
    })
    return () => { active = false; controller.current?.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidate.ficha_id])
  const generate = async () => {
    const abort = new AbortController()
    controller.current = abort
    setBusy(true)
    setError('')
    try { setReading(await apiJSON<ReadingData>(path + '/reading', { method: 'POST', signal: abort.signal })) }
    catch (e) { if (e instanceof Error && e.name !== 'AbortError') setError('Esta ficha todavía no tiene una lectura publicada.') }
    finally { if (!abort.signal.aborted) setBusy(false) }
  }
  const download = () => { sessionStorage.setItem('knotzero.autoprint', candidate.ficha_id); onPrint() }
  const summarize = (s: Section) => <p>{s.text} {s.sources.map((id) => {
    const citation = reading?.citations.find((item) => item.id === id)
    return citation ? <a key={id} href={citation.url} target="_blank" rel="noreferrer">[{citation.author.split(' ').slice(-1)[0]}, {citation.locator}] </a> : null
  })}</p>
  return <section className="research-card reading-card">
    <h2>Lectura etnohistórica <InfoTip label="Cómo se genera la lectura">
      Un modelo de lenguaje redacta una pregunta de investigación a partir de la ficha estructural y de páginas citadas de Rojas y Murra. Cada
      lectura pasa un contrato automático: sin cifras, una sola pregunta, una cita de Rojas y otra de Murra; si falla, se descarta.
      Las lecturas se generan una vez por corrida y se publican con la web. No es una traducción del quipu.
    </InfoTip></h2>
    <p className="lead-line">Puntaje {candidate.score.toLocaleString('es-PE', { maximumFractionDigits: 3 })} · {candidate.provenance ?? 'procedencia sin dato'} · {candidate.museum ?? 'colección sin dato'}</p>
    {busy && <p role="status" className="muted">Cargando la lectura citada…</p>}
    {error && <p role="alert">{error}</p>}
    {reading && <div aria-live="polite"><h3>Hipótesis a contrastar</h3>{summarize(reading.interpretation)}
      <h3>Límites y evidencia pendiente</h3>{summarize(reading.limits)}<p className="muted small">Generada con {reading.model}; requiere revisión experta.</p></div>}
    <div className="research-actions">
      <button onClick={download}>Descargar PDF</button>
      <button onClick={onPrint}>Ver ficha de evidencia</button>
    </div>
  </section>
}
