import { useEffect, useState } from 'react'
import Alignment from './Alignment'
import { apiJSON } from '../lib/api'
import { runRules } from '../lib/rules'
import type { Candidate, NullSummary, Results } from '../lib/types'

interface MeasuredLite {
  available: boolean; reason: string | null; okr_id: string | null; source_url: string
  cords: { length: number | null; level: number; fiber: string | null; knot_groups: unknown[] }[]
  primaries: { length: number | null; fiber: string | null }[]
}
interface ReadingLite { interpretation: { text: string; sources: string[] }; limits: { text: string; sources: string[] }; model: string; citations: { id: string; author: string; locator: string; url: string }[] }

const fmt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 5 })
export default function PrintableEvidence({ candidate: c, results, nulls, onBack }: {
  candidate: Candidate; results: Results; nulls?: { cords: NullSummary; groups: NullSummary }; onBack: () => void
}) {
  const [measured, setMeasured] = useState<MeasuredLite | null | 'error'>(null)
  const [reading, setReading] = useState<ReadingLite | null>()
  const rules = runRules(results)
  useEffect(() => {
    const ctl = new AbortController()
    apiJSON<MeasuredLite>('fichas/' + encodeURIComponent(c.ficha_id) + '/measured', { signal: ctl.signal })
      .then(setMeasured).catch(() => { if (!ctl.signal.aborted) setMeasured('error') })
    fetch('/data/readings.json', { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!ctl.signal.aborted) setReading(d?.readings?.[c.ficha_id] ?? null) })
      .catch(() => { if (!ctl.signal.aborted) setReading(null) })
    return () => ctl.abort()
  }, [c.ficha_id])
  // «Descargar PDF»: se abre esta vista y, cuando sus datos llegaron, el navegador ofrece guardarla como PDF
  useEffect(() => {
    if (measured === null || reading === undefined || sessionStorage.getItem('knotzero.autoprint') !== c.ficha_id) return
    let active = true
    void document.fonts.ready.then(() => {
      if (!active) return
      sessionStorage.removeItem('knotzero.autoprint')
      window.print()
    })
    return () => { active = false }
  }, [measured, reading, c.ficha_id])
  const lengths = measured && measured !== 'error' ? measured.cords.filter((x) => x.level === 1 && x.length != null).map((x) => x.length as number) : []
  const fibers = measured && measured !== 'error' ? Array.from(new Set(measured.cords.map((x) => x.fiber).filter(Boolean))) : []
  return <article className="page research-page print-evidence">
    <div className="research-actions print-hide"><button onClick={onBack}>Volver a la ficha</button><button onClick={() => window.print()}>Imprimir o guardar como PDF</button></div>
    <h2>Ficha de evidencia · {c.quipu_id} · {c.okr_id ?? 'KH sin registrar'}</h2>
    <p>Procedencia {c.provenance ?? 'sin dato'} · museo o colección {c.museum ?? 'sin dato'} · rango {c.rank}.</p>
    <Alignment candidate={c.hit} reference={results.controls.positive_reference.hit} label={c.quipu_id} />
    <h3>Pruebas de azar</h3>
    <table className="rank"><thead><tr><th>Modelo</th><th>Mezclas</th><th>p</th><th>q BH</th></tr></thead>
      <tbody><tr><td>Cuerdas</td><td>{nulls?.cords.n_perm ?? rules.nPerm}</td><td>{fmt.format(c.p_cords)}</td><td>{fmt.format(c.q_cords)}</td></tr>
        <tr><td>Grupos</td><td>{nulls?.groups.n_perm ?? rules.nPermGroups}</td><td>{fmt.format(c.p_groups)}</td><td>{fmt.format(c.q_groups)}</td></tr></tbody></table>
    <p>Puntaje {fmt.format(c.score)} · completitud {fmt.format(c.window_completeness * 100)} % · E-value {fmt.format(c.e_value)}.</p>
    {c.knot_verification && <><h3>Cotejo con los nudos aceptados</h3><p>{c.knot_verification.verificado} de {c.knot_verification.cords} cuerdas verificadas.
      Discrepancias {c.knot_verification.discrepancia}, sin valor {c.knot_verification.sin_valor} y sin nudos aceptados {c.knot_verification.sin_nudos_aceptados}.</p></>}
    <h3>Medidas físicas (Open Quipu Large)</h3>
    {measured === null && <p className="muted">Consultando la edición Large…</p>}
    {measured === 'error' && <p>La edición Large no respondió; el resto de la ficha es válido.</p>}
    {measured && measured !== 'error' && (measured.available
      ? <p>{measured.cords.length} cuerdas registradas en {measured.okr_id ?? 'la ficha'} ({lengths.length} colgantes con longitud medida
          {lengths.length ? `, de ${fmt.format(Math.min(...lengths))} a ${fmt.format(Math.max(...lengths))} cm` : ''}).
          {' '}{measured.cords.filter((x) => x.knot_groups.length).length} cuerdas con nudos aceptados. Fibras: {fibers.join(', ') || 'sin dato'}.</p>
      : <p>Sin medidas físicas para esta ficha ({measured.reason}).</p>)}
    {reading && <>
      <h3>Lectura etnohistórica (generada y validada)</h3>
      <p>{reading.interpretation.text}</p><p>{reading.limits.text}</p>
      <p className="muted">Citas: {reading.citations.map((x) => `${x.author}, ${x.locator}`).join(' · ')}. Generada con {reading.model}; requiere revisión experta.</p>
    </>}
    <h3>Fuentes y alcance</h3>
    <p>Corrida {results.meta.generated_at}. La coincidencia cuantifica la similitud estructural con la réplica oficial.</p>
    <p><a href="https://github.com/open-quipu/quipus">Open Quipu Large</a> · <a href="https://doi.org/10.5281/zenodo.18025748">Open Khipu Repository</a> · <a href="https://hackatonquipu.com/recursos/huanuco/presentation.pdf">Rojas</a> · <a href="https://www.chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf">Murra</a>.</p>
  </article>
}
