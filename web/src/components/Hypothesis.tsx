import InfoTip from './InfoTip'
import { useEffect, useMemo, useState } from 'react'
import { loadCorpusFichas } from '../lib/corpus'
import { ruleFromResults } from '../lib/engine'
import type { EngineEvent, EngineRequest } from '../lib/engine.worker'
import type { CordRow, Results } from '../lib/types'

const fmt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 4 })

export default function Hypothesis({ results, onSelect }: { results: Results; onSelect: (id: string) => void }) {
  const base = useMemo(() => ruleFromResults(results), [results])
  const [sigma, setSigma] = useState(base.params.sigma)
  const [minimum, setMinimum] = useState(base.params.min_completeness)
  const [exact, setExact] = useState(false)
  const [total, setTotal] = useState(results.motif.reference.block_state)
  const [fichas, setFichas] = useState<[string, CordRow[]][] | null>(null)
  const [data, setData] = useState<Extract<EngineEvent, { kind: 'rank' }> | null>(null)
  const [error, setError] = useState('')
  const [show, setShow] = useState(20)
  const published = useMemo(() => new Map(results.candidates.map((c) => [c.ficha_id, c])), [results])

  useEffect(() => {
    let active = true
    void loadCorpusFichas().then((rows) => { if (active) setFichas(Array.from(rows)) })
      .catch((e: Error) => { if (active) setError(e.message) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!fichas || (exact && (!Number.isInteger(total) || total <= 0))) return
    const worker = new Worker(new URL('../lib/engine.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<EngineEvent>) => {
      if (data.kind === 'rank') setData(data)
      if (data.kind === 'error') setError(data.message)
    }
    worker.onerror = () => setError('El motor del navegador no pudo completar el cálculo.')
    const timer = setTimeout(() => {
      const req: EngineRequest = { kind: 'rank', fichas, rule: {
        ...base, params: { ...base.params, sigma, min_completeness: minimum }, exactTotal: exact ? total : undefined,
      } }
      worker.postMessage(req)
    }, 160)
    return () => { clearTimeout(timer); worker.terminate() }
  }, [base, fichas, sigma, minimum, exact, total])

  const update = (action: () => void) => { setData(null); setError(''); action() }
  return <div className="page research-page">
    <h2>Diseña tu hipótesis <InfoTip label="Qué recalcula el navegador">
      <p>Recalcula el puntaje de cada ficha en este navegador. El orden de este experimento se basa en similitud. Los p y q de la corrida oficial requieren recalcular sus propios nulos.</p>
    </InfoTip></h2>
    <p className="lead-line">Compara las fichas con tu hipótesis de proporciones o cantidades.</p>
    <div className="research-card hypothesis-controls">
      <label>Tolerancia logarítmica <strong>{fmt.format(sigma)}</strong>
        <input type="range" min={0.01} max={0.5} step={0.01} value={sigma} onChange={(e) => update(() => setSigma(+e.target.value))} />
      </label>
      <label>Completitud mínima <strong>{Math.round(minimum * 100)} %</strong>
        <input type="range" min={0.1} max={1} step={0.05} value={minimum} onChange={(e) => update(() => setMinimum(+e.target.value))} />
      </label>
      <label><input type="checkbox" checked={exact} onChange={(e) => update(() => setExact(e.target.checked))} /> Exigir dos bloques completos, con C y suma exacta</label>
      {exact && <label>Total por bloque <input type="number" min={1} step={1} value={total || ''} onChange={(e) => update(() => setTotal(+e.target.value))} /></label>}
    </div>
    {error && <p role="alert">{error}</p>}
    {!error && <p role="status">{exact && total <= 0 ? 'Ingresa un entero positivo.' : data ? `${data.entries.length} de ${data.examined} fichas tienen una ventana elegible.` : fichas ? 'Recalculando el corpus…' : 'Descargando las cuerdas oficiales…'}</p>}
    {data && !!data.entries.length && <div className="research-card research-scroll">
      <table className="rank"><thead><tr><th>Posición</th><th>Ficha</th><th>Puntaje</th><th>Completitud</th><th>Rango oficial</th></tr></thead>
        <tbody>{data.entries.slice(0, show).map(({ id, hit }, i) => <tr key={id}>
          <td>{i + 1}</td><td><button onClick={() => onSelect(id)}>{id}</button></td>
          <td>{fmt.format(hit.score)}</td><td>{Math.round(hit.completeness * 100)} %</td><td>{published.get(id)?.rank ?? '—'}</td>
        </tr>)}</tbody>
      </table>
      {show < data.entries.length && <button onClick={() => setShow((n) => n + 40)}>Ver más fichas</button>}
    </div>}
  </div>
}
