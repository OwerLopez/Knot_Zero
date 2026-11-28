import { useEffect, useMemo, useState } from 'react'
import QuipuScene from './components/QuipuScene'
import Galaxy from './components/Galaxy'
import AskPanel from './components/AskPanel'
import Vision from './components/Vision'
import Home from './components/Home'
import QuipuDiagram from './components/QuipuDiagram'
import { CorpusNullChart } from './components/Charts'
import { ComponentBars, NullHistogram, PowerGrid } from './components/Charts'
import { buildColorMap, ROLE_COLORS, type ColorMap } from './lib/colors'
import { loadColors, loadNulls, loadResults } from './lib/data'
import { loadFichaCords } from './lib/corpus'
import type { Candidate, FichaPayload, Hit, NullSummary, Results, Status } from './lib/types'

const REF = 'QU1001#1'
type View = 'inicio' | 'explorar' | 'ranking' | 'validacion' | 'galaxia' | 'vision' | 'metodo'

const STATUS_LABEL: Record<Status, string> = {
  compatible_fuerte: 'Compatible fuerte',
  compatible: 'Compatible',
  parecido_no_significativo: 'Parecido, no significativo',
  no_compatible: 'No compatible',
  no_evaluable: 'No evaluable',
}

const fmtP = (p: number) => (p < 0.001 ? '<0.001' : p.toFixed(3))

export default function App() {
  const [results, setResults] = useState<Results | null>(null)
  const [nulls, setNulls] = useState<Record<string, { cords: NullSummary; groups: NullSummary }>>({})
  const [colorMap, setColorMap] = useState<ColorMap>(new Map())
  const [view, setView] = useState<View>('inicio')
  const [selected, setSelected] = useState<string>(REF)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([loadResults(), loadNulls(), loadColors()])
      .then(([r, n, c]) => {
        setResults(r)
        setNulls(n)
        setColorMap(buildColorMap(c))
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  if (error) return <div className="center">Error: {error}</div>
  if (!results) return <div className="center">Cargando resultados…</div>

  const select = (id: string) => {
    setSelected(id)
    setView('explorar')
  }

  return (
    <div className="app">
      <header>
        <div className="brand">
          <span className="logo">◉</span>
          <div>
            <h1>KnotZero</h1>
            <p>QuipuBLAST · buscando la firma de Huánuco en {results.corpus.fichas_total} fichas</p>
          </div>
        </div>
        <nav>
          {(['inicio', 'explorar', 'ranking', 'validacion', 'galaxia', 'vision', 'metodo'] as View[]).map((v) => (
            <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
              {{ inicio: 'Inicio', explorar: 'Gemelo 3D', ranking: 'Ranking', validacion: 'Validación', galaxia: 'Galaxia IA', vision: 'Visión', metodo: 'Método' }[v]}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {view === 'inicio' && <Home results={results} colorMap={colorMap} onExplore={select} onGo={setView} />}
        {view === 'explorar' && (
          <Explorer results={results} nulls={nulls} colorMap={colorMap} selected={selected} onSelect={setSelected} />
        )}
        {view === 'ranking' && <Ranking results={results} onSelect={select} />}
        {view === 'validacion' && <Validation results={results} nulls={nulls} onSelect={select} />}
        {view === 'galaxia' && <Galaxy onSelect={select} />}
        {view === 'vision' && <Vision colorMap={colorMap} />}
        {view === 'metodo' && <Method results={results} />}
      </main>
      <footer>
        Datos: Open Quipu (MIT) basado en Open Khipu Repository 2.1.0 · Modelo etnohistórico: A. Rojas ·
        Una coincidencia es evidencia de estructura compatible, no una traducción.
      </footer>
    </div>
  )
}

function Explorer({
  results, nulls, colorMap, selected, onSelect,
}: {
  results: Results
  nulls: Record<string, { cords: NullSummary; groups: NullSummary }>
  colorMap: ColorMap
  selected: string
  onSelect: (id: string) => void
}) {
  const [ficha, setFicha] = useState<FichaPayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  useEffect(() => {
    setFicha(null)
    setLoadError(null)
    loadFichaCords(selected, results.reference_groups)
      .then(setFicha)
      .catch((e: Error) => setLoadError(e.message))
  }, [selected, results.reference_groups])

  const cand = results.candidates.find((c) => c.ficha_id === selected)
  const hit: Hit | null = selected === REF ? results.controls.positive_reference.hit : cand?.hit ?? null
  const [full, setFull] = useState(false)
  const [mode, setMode] = useState<'3d' | '2d'>('3d')
  const view = useMemo(() => {
    if (!ficha) return null
    const n = ficha.cords.length
    if (full || !hit || n <= 60) return { cords: ficha.cords, offset: 0, focused: false }
    const first = hit.group_positions[0][0]
    const last = Math.max(hit.group_positions[3][1], hit.c_positions?.[1] ?? 0)
    const a = Math.max(0, first - 6)
    const b = Math.min(n - 1, last + 6)
    return { cords: ficha.cords.slice(a, b + 1), offset: a, focused: true }
  }, [ficha, hit, full])
  const list = results.candidates.slice(0, 25)

  return (
    <div className="explorer">
      <aside className="list">
        <button className={`item ref ${selected === REF ? 'sel' : ''}`} onClick={() => onSelect(REF)}>
          <b>QU1001</b> Huánuco (referencia)
          <small>control positivo · puntaje 1.00</small>
        </button>
        {list.map((c) => (
          <button key={c.ficha_id} className={`item ${selected === c.ficha_id ? 'sel' : ''}`} onClick={() => onSelect(c.ficha_id)}>
            <span className="rank">#{c.rank}</span>
            <b>{c.quipu_id}</b> {c.okr_id}
            <small>
              <i className={`dot ${c.status}`} /> {c.score.toFixed(2)} · E {c.e_value.toFixed(2)} · {c.provenance ?? 'procedencia desconocida'}
            </small>
          </button>
        ))}
      </aside>
      <section className="stage">
        {ficha && view ? (
          <>
            {mode === '3d' ? (
              <QuipuScene cords={view.cords} colorMap={colorMap} hit={hit} offset={view.offset} />
            ) : (
              <QuipuDiagram cords={view.cords} colorMap={colorMap} hit={hit} offset={view.offset} />
            )}
            <div className="mode-toggle">
              <button className={mode === '3d' ? 'on' : ''} onClick={() => setMode('3d')}>3D realista</button>
              <button className={mode === '2d' ? 'on' : ''} onClick={() => setMode('2d')}>Diagrama de ficha</button>
            </div>
            {(view.focused || full) && (
              <button className="focus-toggle" onClick={() => setFull((f) => !f)}>
                {full ? 'Enfocar la coincidencia' : `Ver ficha completa (${ficha.cords.length} cuerdas)`}
              </button>
            )}
          </>
        ) : (
          <div className="scene center">
            {loadError ? `No se pudo leer la fuente oficial: ${loadError}` : 'Leyendo cuerdas desde Open Quipu…'}
          </div>
        )}
        <div className="legend">
          {(Object.keys(ROLE_COLORS) as (keyof typeof ROLE_COLORS)[]).map((r) => (
            <span key={r}><i style={{ background: ROLE_COLORS[r] }} />{r}</span>
          ))}
          <span><i className="ghost" />valor ausente</span>
          <span><i style={{ background: '#5f8fb4' }} />subsidiaria</span>
        </div>
      </section>
      <aside className="panel">
        {hit && <HitPanel hit={hit} cand={cand} nulls={nulls[selected]} isRef={selected === REF} />}
        <AskPanel fichaId={selected} />
      </aside>
    </div>
  )
}

function HitPanel({
  hit, cand, nulls, isRef,
}: {
  hit: Hit
  cand?: Candidate
  nulls?: { cords: NullSummary; groups: NullSummary }
  isRef: boolean
}) {
  const s = hit.known_sums
  const lb = (v: number | null) => (v === null ? '?' : `${hit.sums_are_lower_bounds ? '≥' : ''}${v}`)
  const t1 = (s.A1 ?? 0) + (s.B1 ?? 0) + (s.C1 ?? 0)
  const t2 = (s.A2 ?? 0) + (s.B2 ?? 0) + (s.C2 ?? 0)
  return (
    <div>
      <h2>{isRef ? 'Huánuco QU1001' : `${cand?.quipu_id} · ${cand?.okr_id ?? ''}`}</h2>
      {cand && (
        <div className={`status ${cand.status}`}>{STATUS_LABEL[cand.status]}</div>
      )}
      <div className="blocks">
        <div>
          <span>Bloque 1</span>
          <b>({lb(s.A1)} + {lb(s.B1)}) + {lb(s.C1)}</b>
          <em>= {t1}</em>
        </div>
        <div>
          <span>Bloque 2</span>
          <b>({lb(s.A2)} + {lb(s.B2)}) + {lb(s.C2)}</b>
          <em>= {t2}</em>
        </div>
        <div className="ref-line">Huánuco: (800 + 700) + 500 = 2000 · (800 + 580) + 500 = 1880</div>
      </div>
      <div className="kpis">
        <div><span>Puntaje</span><b>{hit.score.toFixed(3)}</b></div>
        <div><span>Completitud</span><b>{Math.round(hit.completeness * 100)} %</b></div>
        {cand && <div><span>E-value</span><b>{cand.e_value.toFixed(2)}</b></div>}
        {cand && <div><span>q (BH)</span><b>{fmtP(cand.q_cords)}</b></div>}
        {cand && <div><span>p grupos</span><b>{fmtP(cand.p_groups)}</b></div>}
        {cand && <div><span>Estabilidad top-5</span><b>{Math.round(cand.stability_top5 * 100)} %</b></div>}
      </div>
      <ComponentBars components={hit.components} />
      {cand?.color_structure && (
        <div className="evidence">
          <h4>Estructura de color <small>(comparada sin asignar significado a cada color)</small></h4>
          <div className="ev-row"><span>Similitud del patrón cromático con Huánuco</span><b>{Math.round(cand.color_structure.pattern_similarity * 100)} %</b></div>
          <div className="ev-row"><span>Contraste entre grupos (cambia el color dominante)</span>
            <b>{cand.color_structure.group_contrast.map((x) => (x ? '≠' : '=')).join(' ')} <i className="muted">vs Huánuco {cand.color_structure.reference_group_contrast.map((x) => (x ? '≠' : '=')).join(' ')}</i></b></div>
          <div className="ev-row"><span>Series de tres colores iguales</span><b>{cand.color_structure.series_of_three.length ? cand.color_structure.series_of_three.map((s) => `#${s.start + 1}–#${s.start + 3}`).join(', ') : 'ninguna'}</b></div>
        </div>
      )}
      {cand?.order_quality && (
        <div className="evidence">
          <h4>Calidad del orden registrado</h4>
          <div className="ev-row"><span>Repeticiones / saltos en recorded_order</span><b>{cand.order_quality.repeats} / {cand.order_quality.gaps}</b></div>
          <div className="ev-row"><span>Grupos con espaciado registrado</span><b>{cand.groups_with_spacing ?? 0} de {cand.n_groups}</b></div>
          {cand.knot_verification && (
            <div className="ev-row"><span>Valores verificados por sus nudos (edición Large)</span>
              <b>{cand.knot_verification.verificado} de {cand.knot_verification.cords}{cand.knot_verification.discrepancia ? ` · ${cand.knot_verification.discrepancia} discrepancias` : ''}</b></div>
          )}
        </div>
      )}
      {hit.missing_positions.length > 0 && (
        <p className="warn">
          {hit.missing_positions.length} cuerda(s) sin valor en la ventana (posiciones{' '}
          {hit.missing_positions.map((p) => p + 1).join(', ')}): las sumas son cotas inferiores.
        </p>
      )}
      {nulls && <NullHistogram summary={nulls.cords} title="Orden real vs. mezclas de cuerdas" />}
      {cand?.provenance || cand?.museum ? (
        <p className="muted small">{[cand?.provenance, cand?.museum].filter(Boolean).join(' · ')}</p>
      ) : null}
    </div>
  )
}

function Ranking({ results, onSelect }: { results: Results; onSelect: (id: string) => void }) {
  const rows = results.candidates.filter((c) => c.status !== 'no_evaluable').slice(0, 40)
  const [c5, c6] = [results.candidates[4], results.candidates[5]]
  return (
    <div className="page">
      <h2>Ranking de candidatos</h2>
      <p className="muted">
        Orden: estado (significancia frente a los dos modelos nulos) → puntaje ajustado por completitud y resolución →
        p-valor. Los valores ausentes nunca se cuentan como cero.
      </p>
      {c5 && c6 && (
        <div className="compare">
          <h3>¿Por qué el 5.º y no el 6.º?</h3>
          <div className="cmp-grid">
            {[c5, c6].map((c) => (
              <div key={c.ficha_id} onClick={() => onSelect(c.ficha_id)}>
                <b>#{c.rank} {c.quipu_id} {c.okr_id}</b>
                <span>{STATUS_LABEL[c.status]}</span>
                <span>puntaje {c.score.toFixed(3)} · q {fmtP(c.q_cords)} · p grupos {fmtP(c.p_groups)}</span>
                <span>estabilidad top-5 {Math.round(c.stability_top5 * 100)} %</span>
              </div>
            ))}
          </div>
          <p className="muted small">{explainSwap(c5, c6)}</p>
        </div>
      )}
      <table className="rank">
        <thead>
          <tr>
            <th>#</th><th>Quipu</th><th>KH</th><th>Procedencia</th><th>Estado</th><th>Puntaje</th>
            <th>Compl.</th><th>p cuerdas</th><th>q</th><th>E</th><th>p grupos</th><th>Estab.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.ficha_id} onClick={() => onSelect(c.ficha_id)}>
              <td>{c.rank}</td><td>{c.quipu_id}</td><td>{c.okr_id}</td><td>{c.provenance ?? '—'}</td>
              <td><i className={`dot ${c.status}`} /> {STATUS_LABEL[c.status]}</td>
              <td>{c.score.toFixed(3)}</td><td>{Math.round(c.window_completeness * 100)} %</td>
              <td>{fmtP(c.p_cords)}</td><td>{fmtP(c.q_cords)}</td><td>{c.e_value.toFixed(2)}</td>
              <td>{fmtP(c.p_groups)}</td><td>{Math.round(c.stability_top5 * 100)} %</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function explainSwap(a: Candidate, b: Candidate): string {
  const reasons: string[] = []
  if (a.status !== b.status) reasons.push(`el 5.º es «${STATUS_LABEL[a.status]}» y el 6.º «${STATUS_LABEL[b.status]}»`)
  if (a.p_groups <= 0.05 && b.p_groups > 0.05) reasons.push('sólo el 5.º supera la mezcla de grupos')
  if (a.score > b.score) reasons.push(`mayor puntaje ajustado (${a.score.toFixed(3)} vs ${b.score.toFixed(3)})`)
  if (b.window_completeness < a.window_completeness) reasons.push('el 6.º tiene más valores ausentes')
  return reasons.length ? `Cambia el orden: ${reasons.join('; ')}.` : 'Ambos están empatados en estado; decide el puntaje ajustado.'
}

function Validation({
  results, nulls, onSelect,
}: {
  results: Results
  nulls: Record<string, { cords: NullSummary; groups: NullSummary }>
  onSelect: (id: string) => void
}) {
  const c = results.corpus
  const pr = results.controls.positive_reference
  const pa = results.controls.power_analysis
  const top = useMemo(() => results.candidates.slice(0, 5), [results])
  return (
    <div className="page">
      <h2>¿Regularidad o coincidencia?</h2>
      <div className="kpis wide">
        <div><span>Fichas evaluadas</span><b>{c.fichas_evaluables}</b></div>
        <div><span>No evaluables (&lt; 4 grupos)</span><b>{c.fichas_no_evaluables}</b></div>
        <div><span>p ≤ 0.05 esperadas por azar</span><b>{c.expected_by_chance_p05}</b></div>
        <div><span>p ≤ 0.05 observadas</span><b>{c.observed_p05}</b></div>
        <div><span>Significativas (q ≤ 0.10)</span><b>{c.significant_cords_q10}</b></div>
        <div><span>Falsos positivos (control)</span><b>{Math.round(pa.false_positive_rate * 100)} %</b></div>
      </div>
      {results.corpus_null && (
        <>
          <h3>¿Cuántas coincidencias aparecen con el orden original y cuántas al mezclar?</h3>
          <p className="muted small">
            Se aplica la misma regla (puntaje ≥ umbral) al corpus real y a {results.corpus_null['0.75']?.n_perm} versiones del corpus
            con las cuerdas de cada ficha barajadas.
          </p>
          <div className="grid2">
            {Object.values(results.corpus_null).map((cn) => <CorpusNullChart key={cn.threshold} data={cn} />)}
          </div>
        </>
      )}
      <h3>Control positivo: QU1001 frente a sus propias mezclas</h3>
      <div className="grid2">
        <NullHistogram summary={pr.null_cords} title="Mezcla de cuerdas" />
        <NullHistogram summary={pr.null_groups} title="Mezcla de grupos" />
      </div>
      <h3>Potencia: ¿recuperamos un gemelo de Huánuco escondido en fichas reales?</h3>
      <p className="muted small">
        Se inserta Huánuco re-escalado (×0.1–×10) con ruido multiplicativo y valores borrados en {pa.n_hosts} fichas reales;
        celda = % recuperado en su lugar con p ≤ {pa.alpha} ({pa.n_perm} mezclas).
      </p>
      <PowerGrid grid={pa.grid} />
      {pa.calibration && (
        <>
          <h3>Calibración: ¿los p-valores dicen la verdad?</h3>
          <p className="muted small">
            En {pa.n_calibration} fichas reales barajadas (sin estructura) la fracción con p ≤ α debería ser ≈ α. Si el método
            exagerara, esta fracción sería mayor.
          </p>
          <table className="power">
            <thead><tr><th>α</th>{Object.keys(pa.calibration).map((k) => <th key={k}>{k}</th>)}</tr></thead>
            <tbody><tr><th>observado</th>{Object.values(pa.calibration).map((v, i) => <td key={i} style={{ background: 'rgba(93,173,226,.25)' }}>{v.toFixed(3)}</td>)}</tr></tbody>
          </table>
        </>
      )}
      <h3>Top 5: orden real vs. mezclas</h3>
      <div className="grid2">
        {top.map((t) =>
          nulls[t.ficha_id] ? (
            <div key={t.ficha_id} onClick={() => onSelect(t.ficha_id)} className="clickable">
              <NullHistogram summary={nulls[t.ficha_id].cords} title={`#${t.rank} ${t.quipu_id} ${t.okr_id ?? ''}`} />
            </div>
          ) : null,
        )}
      </div>
    </div>
  )
}

function Method({ results }: { results: Results }) {
  const ref = results.motif.reference
  return (
    <div className="page prose">
      <h2>Método</h2>
      <p>
        <b>QuipuBLAST</b> traslada a los quipus la lógica de búsqueda local de la bioinformática: la consulta es la firma
        de Huánuco, derivada automáticamente de la ficha QU1001, y la base de datos son las fichas del corpus Open Quipu.
      </p>
      <p>
        Firma de referencia: bloque estatal ({ref.A1} + {ref.B1}) + {ref.C1} = {ref.block_state}; bloque local ({ref.A2} +{' '}
        {ref.B2}) + {ref.C2} = {ref.block_local}. Se compara en proporciones (invariante a escala), con intervalos que
        incluyen la hipótesis (2000/2000) y el registro real (2000/1880).
      </p>
      <ol>
        <li>Ventanas de 4 grupos contiguos A₁ B₁ A₂ B₂ + par de cuerdas C₁ C₂ en las 16 posiciones siguientes.</li>
        <li>Siete componentes ponderados: balance, proporción A/(A+B), A₂=A₁, proporción de C, C₂=C₁, eco de color y subsidiarias.</li>
        <li>Puntaje × completitud × resolución: los vacíos nunca son ceros y las sumas pequeñas pesan menos.</li>
        <li>Dos modelos nulos (mezcla de cuerdas y mezcla de grupos, 999 permutaciones), q-valores BH y E-values.</li>
        <li>Controles: positivo (QU1001), gemelos sintéticos (potencia), falsos positivos y estabilidad del ranking.</li>
      </ol>
      <p className="muted">
        Una coincidencia es evidencia de una estructura compatible, no una traducción del quipu ni una prueba de que
        registraba lo mismo. Código, datos derivados y referencias en el repositorio.
      </p>
    </div>
  )
}
