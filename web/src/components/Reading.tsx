import { useEffect, useRef, useState } from 'react'
import { apiJSON, apiURL } from '../lib/api'
import type { Candidate } from '../lib/types'

interface Section { text: string; sources: string[] }
interface ReadingData {
  interpretation: Section; limits: Section; model: string
  citations: { id: string; author: string; locator: string; url: string }[]
}

export default function Reading({ candidate, onPrint }: { candidate: Candidate; onPrint: () => void }) {
  const [reading, setReading] = useState<ReadingData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [downloadError, setDownloadError] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const path = 'fichas/' + encodeURIComponent(candidate.ficha_id)
  const generate = async () => {
    const abort = new AbortController()
    controller.current = abort
    setBusy(true)
    setError('')
    try { setReading(await apiJSON<ReadingData>(path + '/reading', { method: 'POST', signal: abort.signal })) }
    catch (e) { if (e instanceof Error && e.name !== 'AbortError') setError(e.message) }
    finally { if (!abort.signal.aborted) setBusy(false) }
  }
  const download = async () => {
    setDownloadError('')
    try {
      const response = await fetch(apiURL(path + '/evidence.pdf'))
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error()
      const url = URL.createObjectURL(await response.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = 'knotzero-' + candidate.ficha_id.replace('#', '-') + '.pdf'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch { setDownloadError('El servidor PDF no está disponible. Puedes guardar la ficha desde la vista de impresión.') }
  }
  const summarize = (s: Section) => <p>{s.text} {s.sources.map((id) => {
    const citation = reading?.citations.find((item) => item.id === id)
    return citation ? <a key={id} href={citation.url}>[{citation.author.split(' ').slice(-1)[0]}, {citation.locator}] </a> : null
  })}</p>
  return <section className="research-card reading-card">
    <h2>Lectura etnohistórica</h2>
    <p><b>Estructura observada.</b> Puntaje {candidate.score.toLocaleString('es-PE', { maximumFractionDigits: 3 })}.
      Procedencia registrada {candidate.provenance ?? 'sin dato'}. Colección {candidate.museum ?? 'sin dato'}.</p>
    <div className="research-actions">
      <button onClick={() => void generate()} disabled={busy}>{busy ? 'Consultando Rojas y Murra…' : 'Generar lectura con fuentes'}</button>
      <button onClick={() => void download()}>Descargar PDF</button>
      <button onClick={onPrint}>Ver ficha imprimible</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {downloadError && <p role="alert">{downloadError}</p>}
    {reading && <div aria-live="polite"><h3>Hipótesis etnohistórica a contrastar</h3>{summarize(reading.interpretation)}
      <h3>Límites y evidencia pendiente</h3>{summarize(reading.limits)}<p className="muted">Lectura generada con {reading.model}.</p></div>}
    <p className="muted">La compatibilidad estructural permite proponer comparaciones. La lectura requiere revisión experta y no constituye una traducción.</p>
  </section>
}
