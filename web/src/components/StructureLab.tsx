import { useEffect, useMemo, useRef, useState } from 'react'
import { loadCorpusFichas, loadInventory } from '../lib/corpus'
import { K_MAX, K_MIN, patternError, patternFromFicha, type Pattern, type Scale } from '../lib/structure'
import type { StructEntry, StructEvent, StructRequest } from '../lib/structure.worker'
import type { CordRow, Results } from '../lib/types'
import { dec, runRules } from '../lib/rules'
import InfoTip from './InfoTip'

const num = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 })
const fmtP = (p: number | null) => (p === null ? '…' : p < 0.001 ? '<0.001' : p.toFixed(3))
/** Tintes andinos documentados (cochinilla, añil, molle, algodón natural) para distinguir grupos en el boceto. */
const DYES = ['#c13a52', '#5d9fd6', '#d9a441', '#4fb39a', '#c98a5a', '#9d7fc4', '#e0c58f', '#7fa36b']

export interface LabSeed { fichaId: string; start: number; k: number }

interface Preset { label: string; detail: string; targets: number[]; totalCord?: boolean }

export default function StructureLab({ results, seed, onSelect }: { results: Results; seed?: LabSeed | null; onSelect: (id: string) => void }) {
  const ref = results.motif.reference
  const rules = runRules(results)
  const pCutoff = rules.diagnosticAlpha
  const presets: Preset[] = useMemo(() => [
    { label: 'Huánuco: cuatro bloques', detail: 'A₁ B₁ A₂ B₂ de la ficha QU1001', targets: [ref.A1, ref.B1, ref.A2, ref.B2] },
    { label: 'Huánuco: tramo local por categorías', detail: 'A₂ = 360 | 440 y B₂ = 240 | 180 | 40 | 120 (A. Rojas)', targets: [360, 440, 240, 180, 40, 120] },
    { label: 'Dos mitades iguales con su total', detail: 'Hipótesis de dualidad: dos grupos iguales y una cuerda con la suma', targets: [100, 100], totalCord: true },
  ], [ref])

  const [targets, setTargets] = useState<number[]>(presets[0].targets)
  const [scale, setScale] = useState<Scale>('proportion')
  const [sigma, setSigma] = useState(0.15)
  const [minCompleteness, setMinCompleteness] = useState(0.8)
  const [totalCord, setTotalCord] = useState(false)
  const [horizon, setHorizon] = useState(3)
  const [nPerm, setNPerm] = useState(999)
  const [origin, setOrigin] = useState<{ id: string; start: number; partial: boolean } | null>(null)

  const [corpus, setCorpus] = useState<Map<string, CordRow[]> | null>(null)
  const [provenance, setProvenance] = useState<Map<string, string | null>>(new Map())
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    let active = true
    loadCorpusFichas().then((c) => { if (active) setCorpus(c) }).catch((e: Error) => { if (active) setLoadError(e.message) })
    loadInventory().then((inv) => { if (active) setProvenance(new Map(inv.map((r) => [r.id, r.provenance]))) }).catch(() => undefined)
    return () => { active = false }
  }, [])

  // consulta por ejemplo: copia k grupos contiguos de una ficha del corpus
  const [copyId, setCopyId] = useState(seed?.fichaId ?? results.candidates[0]?.ficha_id ?? '')
  const [copyStart, setCopyStart] = useState(seed ? seed.start + 1 : 1)
  const [copyK, setCopyK] = useState(seed?.k ?? 4)
  const [copyMsg, setCopyMsg] = useState('')
  const copyFrom = (id: string, start1: number, k: number) => {
    const cords = corpus?.get(id)
    if (!cords) { setCopyMsg(`No existe la ficha ${id} en el corpus Medium.`); return }
    try {
      const { targets: t, partial } = patternFromFicha(cords, start1 - 1, k)
      if (t.some((x) => !(x > 0))) { setCopyMsg('Algún grupo no tiene valores conocidos: elige otra posición.'); return }
      setTargets(t); setOrigin({ id, start: start1, partial }); setTotalCord(false)
      setCopyMsg(partial ? 'Copiado. Algún grupo tiene cuerdas sin valor: sus sumas son cotas inferiores.' : 'Copiado.')
    } catch (e) { setCopyMsg((e as Error).message) }
  }
  const seeded = useRef(false)
  useEffect(() => {
    if (seed && corpus && !seeded.current) { seeded.current = true; copyFrom(seed.fichaId, seed.start + 1, seed.k) }
  })

  const pattern: Pattern = { targets, scale, sigma, minCompleteness, totalCord, horizon }
  const invalid = patternError(pattern)

  const worker = useRef<Worker | null>(null)
  const [state, setState] = useState<{ entries: StructEntry[]; examined: number; progress: [number, number] | null; final: Extract<StructEvent, { kind: 'final' }> | null; error: string } | null>(null)
  const [show, setShow] = useState(25)
  useEffect(() => () => worker.current?.terminate(), [])
  const run = () => {
    if (!corpus || invalid) return
    worker.current?.terminate()
    const w = new Worker(new URL('../lib/structure.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    setShow(25)
    setState({ entries: [], examined: 0, progress: [0, 1], final: null, error: '' })
    w.onmessage = ({ data }: MessageEvent<StructEvent>) => {
      if (data.kind === 'ranked') setState((s) => s && { ...s, entries: data.entries, examined: data.examined })
      else if (data.kind === 'progress') setState((s) => s && { ...s, progress: [data.done, data.total] })
      else if (data.kind === 'final') setState((s) => s && { ...s, entries: data.entries, progress: null, final: data })
      else setState((s) => s && { ...s, progress: null, error: data.message })
    }
    w.onerror = () => setState((s) => s && { ...s, progress: null, error: 'El motor del navegador no pudo completar la búsqueda.' })
    const fichas = Array.from(corpus).filter(([id]) => id !== origin?.id)
    const req: StructRequest = { fichas, pattern, nPerm, seed: rules.seed, pCutoff, qCutoff: rules.q }
    w.postMessage(req)
  }
  const dirty = () => { if (state) setState(null) }
  const official = useMemo(() => new Map(results.candidates.map((c) => [c.ficha_id, c])), [results])

  const setTarget = (i: number, v: number) => { dirty(); setOrigin(null); setTargets((t) => t.map((x, j) => (j === i ? v : x))) }
  const final = state?.final
  const excess = final ? final.observed - final.expected : 0

  return (
    <div className="page lab-page">
      <div className="lab-head">
        <h2>Laboratorio de estructuras <InfoTip label="Qué busca el laboratorio" wide>
          <p>QuipuBLAST busca la estructura de Huánuco. Aquí puedes definir otro patrón de grupos o copiar el de otro quipu. El
            motor lo busca en las {results.corpus.fichas_total} fichas oficiales: un valor ausente no es cero, la lectura va de izquierda
            a derecha y cada búsqueda trae su propia prueba contra el azar.</p>
        </InfoTip></h2>
        <p className="lead-line">Arma o copia un patrón y ponlo a prueba en el corpus.</p>
      </div>

      <div className="lab-grid">
        <section className="lab-panel" aria-labelledby="lab-pattern">
          <h3 id="lab-pattern">Arma el patrón</h3>
          <div className="lab-presets">
            {presets.map((p) => (
              <button key={p.label} className={sameTargets(targets, p.targets) && !origin ? 'on' : ''}
                onClick={() => { dirty(); setOrigin(null); setTargets(p.targets); setTotalCord(!!p.totalCord) }}>
                <b>{p.label}</b><small>{p.detail}</small>
              </button>
            ))}
          </div>

          <PatternSketch targets={targets} totalCord={totalCord} />

          <div className="lab-groups" role="group" aria-label="Sumas de cada grupo, de izquierda a derecha">
            {targets.map((t, i) => (
              <label key={i} style={{ ['--dye' as string]: DYES[i % DYES.length] }}>
                <span>Grupo {i + 1}</span>
                <input type="number" min={1} step={1} value={Number.isFinite(t) ? t : ''} onChange={(e) => setTarget(i, e.target.valueAsNumber)} />
                {targets.length > K_MIN && (
                  <button className="lab-x" aria-label={`Quitar el grupo ${i + 1}`} onClick={() => { dirty(); setOrigin(null); setTargets((x) => x.filter((_, j) => j !== i)) }}>×</button>
                )}
              </label>
            ))}
            {targets.length < K_MAX && (
              <button className="lab-add" onClick={() => { dirty(); setOrigin(null); setTargets((x) => [...x, x[x.length - 1] || 100]) }}>Añadir grupo</button>
            )}
          </div>

          <details className="lab-copy" open={!!seed}>
            <summary>Copiar el patrón de una ficha del corpus</summary>
            <div className="lab-copy-row">
              <label>Ficha <input list="lab-fichas" value={copyId} onChange={(e) => setCopyId(e.target.value.trim())} placeholder={results.candidates[0]?.ficha_id} /></label>
              <label>Desde el grupo <input type="number" min={1} value={copyStart} onChange={(e) => setCopyStart(e.target.valueAsNumber)} /></label>
              <label>Grupos <input type="number" min={K_MIN} max={K_MAX} value={copyK} onChange={(e) => setCopyK(e.target.valueAsNumber)} /></label>
              <button disabled={!corpus} onClick={() => { dirty(); copyFrom(copyId, copyStart, copyK) }}>Copiar sumas</button>
            </div>
            <datalist id="lab-fichas">{corpus && Array.from(corpus.keys()).map((id) => <option key={id} value={id} />)}</datalist>
            {copyMsg && <p className="small muted" role="status">{copyMsg}</p>}
            {origin && <p className="small">Patrón de <b>{origin.id}</b>, grupos {origin.start}–{origin.start + targets.length - 1}. Esa ficha se excluye de la búsqueda.</p>}
          </details>
        </section>

        <section className="lab-panel" aria-labelledby="lab-rules">
          <h3 id="lab-rules">Elige cómo comparar <InfoTip label="Proporciones y valores exactos">
            <p>Proporciones compara cuánto pesa cada grupo dentro de la ventana: 400 | 400 se parece a 40 | 40.</p>
            <p>Valores exactos compara las sumas tal cual: 400 sólo se parece a valores cercanos a 400.</p>
          </InfoTip></h3>
          <p className="lead-line">Elige si deben coincidir las proporciones o las sumas.</p>
          <div className="seg-toggle" role="radiogroup" aria-label="Escala">
            <button role="radio" aria-checked={scale === 'proportion'} className={scale === 'proportion' ? 'on' : ''} onClick={() => { dirty(); setScale('proportion') }}>Proporciones</button>
            <button role="radio" aria-checked={scale === 'absolute'} className={scale === 'absolute' ? 'on' : ''} onClick={() => { dirty(); setScale('absolute') }}>Valores exactos</button>
          </div>
          <label className="lab-slider">Tolerancia <b>±{Math.round((Math.exp(sigma) - 1) * 100)} %</b>
            <input type="range" min={0.03} max={0.5} step={0.01} value={sigma} onChange={(e) => { dirty(); setSigma(+e.target.value) }} />
          </label>
          <label className="lab-slider">Completitud mínima de la ventana <b>{Math.round(minCompleteness * 100)} %</b>
            <input type="range" min={0.3} max={1} step={0.05} value={minCompleteness} onChange={(e) => { dirty(); setMinCompleteness(+e.target.value) }} />
          </label>
          <label className="lab-check"><input type="checkbox" checked={totalCord} onChange={(e) => { dirty(); setTotalCord(e.target.checked) }} />
            Exigir una cuerda que registre la suma de la ventana
          </label>
          {totalCord && (
            <label className="lab-slider">Buscarla en las siguientes <b>{horizon}</b> cuerdas
              <input type="range" min={1} max={8} step={1} value={horizon} onChange={(e) => { dirty(); setHorizon(+e.target.value) }} />
            </label>
          )}
          <label className="lab-select">Mezclas por ficha para el nulo
            <select value={nPerm} onChange={(e) => { dirty(); setNPerm(+e.target.value) }}>
              <option value={199}>{199} (rápido)</option><option value={999}>{999} (recomendado)</option>
              {rules.nPerm !== 199 && rules.nPerm !== 999 && <option value={rules.nPerm}>{rules.nPerm} (como la corrida oficial)</option>}
            </select>
          </label>
          <button className="lab-run" disabled={!corpus || !!invalid || !!state?.progress} onClick={run}>
            {!corpus ? (loadError ? 'No se pudo descargar el corpus' : 'Descargando las cuerdas oficiales…') : state?.progress ? 'Buscando…' : `Buscar en el corpus`}
          </button>
          {invalid && <p className="small" role="alert">{invalid}</p>}
          {loadError && <p className="small" role="alert">Open Quipu no respondió: {loadError}</p>}
        </section>
      </div>

      {state && (
        <section className="lab-results" aria-live="polite">
          <h3>Resultados del patrón <InfoTip label="Cómo interpretar el puntaje y las mezclas" wide>
            <p>Puntaje = similitud media de cada grupo con el patrón (log-gaussiana, tolerancia elegida) × completitud de la ventana.
              «≥» indica una cota inferior porque el grupo tiene cuerdas sin valor. p = (1 + mezclas con puntaje ≥ observado) / (1 + {nPerm}).
              q es la corrección de Benjamini–Hochberg sobre todas las fichas elegibles.</p>
            <p>Un p bajo indica que el orden de las cuerdas de esa ficha reproduce el patrón mejor que el azar, sin implicar que el quipu
              siga el modelo de Huánuco. El ranking oficial sigue siendo el de QuipuBLAST. Datos de Open Quipu Medium descargados en el navegador.</p>
          </InfoTip></h3>
          <p className="lead-line">Similitud con el patrón y resultados de las mezclas.</p>
          {state.error && <p role="alert">{state.error}</p>}
          {state.progress && (
            <div className="lab-progress" role="progressbar" aria-valuemin={0} aria-valuemax={state.progress[1]} aria-valuenow={state.progress[0]}>
              <span style={{ width: `${(100 * state.progress[0]) / Math.max(1, state.progress[1])}%` }} />
              <small>Barajando las cuerdas de cada ficha ({state.progress[0]} de {state.progress[1]})</small>
            </div>
          )}
          {final && (
            <div className="kpis wide">
              <div><span>Fichas con una ventana elegible</span><b>{final.entries.length} de {final.examined}</b></div>
              <div><span>Con p ≤ {dec(pCutoff)}</span><b>{final.observed}</b></div>
              <div><span>Esperadas por azar</span><b>{num.format(final.expected)}</b></div>
              <div><span>Sobreviven BH (q ≤ {dec(rules.q)})</span><b>{final.significant}</b></div>
            </div>
          )}
          {final && (
            <p className="lab-verdict">
              {final.significant > 0
                ? `${final.significant} ficha${final.significant === 1 ? ' sostiene' : 's sostienen'} este patrón después de corregir por comparaciones múltiples.`
                : excess > Math.max(2, final.expected * 0.5)
                  ? `Aparecen más fichas con p ≤ ${dec(pCutoff)} que las esperadas por azar (${final.observed} frente a ${num.format(final.expected)}), pero ninguna supera la corrección por comparaciones múltiples.`
                  : `Con este patrón no aparecen más fichas parecidas que las que daría el azar (${final.observed} frente a ${num.format(final.expected)} esperadas).`}
            </p>
          )}
          {!!state.entries.length && (
            <div className="research-scroll">
              <table className="rank lab-table">
                <thead><tr><th>#</th><th>Ficha</th><th>Procedencia</th><th>Puntaje</th><th>Sumas de la ventana</th>{totalCord && <th>Total</th>}<th>Completitud</th><th>p</th><th>q</th><th>QuipuBLAST</th></tr></thead>
                <tbody>
                  {state.entries.slice(0, show).map((e, i) => {
                    const off = official.get(e.id)
                    return (
                      <tr key={e.id}>
                        <td>{i + 1}</td>
                        <td><button className="linkish" onClick={() => onSelect(e.id)}>{e.id}</button></td>
                        <td>{provenance.get(e.id.split('#')[0]) || <span className="muted">sin dato</span>}</td>
                        <td>{e.hit.score.toFixed(3)}</td>
                        <td className="mono-sums">{e.hit.sums.map((s, j) => (e.hit.partial[j] ? '≥' : '') + num.format(s)).join(' | ')}</td>
                        {totalCord && <td>{e.hit.total ? `${num.format(e.hit.total.value)} (cuerda ${e.hit.total.pos + 1})` : '—'}</td>}
                        <td>{Math.round(e.hit.completeness * 100)} %</td>
                        <td>{fmtP(e.p)}</td><td>{fmtP(e.q)}</td>
                        <td>{off ? `#${off.rank}` : 'no evaluable'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {show < state.entries.length && <button className="lab-more" onClick={() => setShow((n) => n + 50)}>Ver más fichas</button>}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

const sameTargets = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => x === b[i])

/**
 * Boceto del patrón como un quipu: cada grupo es una colgante con sus nudos en notación decimal
 * (Ascher y Ascher 1981): centenas arriba, decenas al medio, unidades abajo; un lugar vacío es un cero.
 */
function PatternSketch({ targets, totalCord }: { targets: number[]; totalCord: boolean }) {
  const ints = targets.map((t) => (Number.isFinite(t) && t > 0 ? Math.round(t) : 0))
  const all = totalCord ? [...ints, ints.reduce((a, b) => a + b, 0)] : ints
  const places = Math.max(1, ...all.map((v) => String(v).length))
  const step = 64
  const W = 40 + all.length * step
  const placeY = (p: number) => 46 + (places - 1 - p) * 50
  const H = placeY(0) + 46
  return (
    <svg className="lab-sketch" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Boceto: ${all.map((v) => v).join(', ')}${totalCord ? ' (la última es la cuerda total)' : ''}`}>
      <path d={`M8 18 Q ${W / 2} 26 ${W - 8} 18`} className="lab-primary" />
      {all.map((v, i) => {
        const x = 36 + i * step
        const isTotal = totalCord && i === all.length - 1
        const color = isTotal ? 'var(--text)' : DYES[i % DYES.length]
        const digits = String(v).padStart(places, '0').split('').reverse().map(Number)
        return (
          <g key={i}>
            <path d={`M${x} 21 L${x} ${H - 14}`} stroke={color} strokeWidth={isTotal ? 3 : 2.4} strokeDasharray={isTotal ? '5 3' : undefined} />
            {digits.map((d, p) => Array.from({ length: d }, (_, j) => (
              <ellipse key={`${p}-${j}`} cx={x} cy={placeY(p) - (d - 1) * 2.2 + j * 4.4} rx={4.2} ry={2} fill={color} stroke="#15171f" strokeWidth=".6" />
            )))}
            <text x={x} y={H - 2} textAnchor="middle" className="lab-sketch-num">{v.toLocaleString('es-PE')}</text>
          </g>
        )
      })}
    </svg>
  )
}
