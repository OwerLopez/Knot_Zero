import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react'
import QuipuScene from './components/QuipuScene'
const Galaxy = lazy(() => import('./components/Galaxy'))
import ChatDock, { KhipuMark } from './components/ChatDock'
const Vision = lazy(() => import('./components/Vision'))
import Home from './components/Home'
import QuipuDiagram from './components/QuipuDiagram'
import { CorpusNullChart } from './components/Charts'
import { ComponentBars, NullHistogram, PowerGrid } from './components/Charts'
import { buildColorMap, ROLE_COLORS, type ColorMap } from './lib/colors'
import { loadColors, loadNulls, loadResults } from './lib/data'
import { loadFichaCords, REFERENCE_ID } from './lib/corpus'
import type { Candidate, FichaPayload, Hit, NullSummary, Results, Status } from './lib/types'

import Alignment from './components/Alignment'
import { webGLAvailable } from './lib/webgl'
import { ruleFromResults, rolePositions, type Role } from './lib/engine'
import './research.css'

const Measured = lazy(() => import('./components/Measured'))
const ShuffleLab = lazy(() => import('./components/ShuffleLab'))
const Reading = lazy(() => import('./components/Reading'))
const Hypothesis = lazy(() => import('./components/Hypothesis'))
const Tawantinsuyu = lazy(() => import('./components/Tawantinsuyu'))
const CorpusWall = lazy(() => import('./components/CorpusWall'))
const Story = lazy(() => import('./components/Story'))
const PrintableEvidence = lazy(() => import('./components/PrintableEvidence'))
const Sources = lazy(() => import('./components/Sources'))

const REF = REFERENCE_ID
const views = {
  inicio: 'Inicio', explorar: 'Explorar fichas', ranking: 'Los mejores candidatos', validacion: '¿Es casualidad?',
  historia: 'Recorrido 1549', mapa: 'Mapa', muro: 'Muro del corpus', hipotesis: 'Diseña tu hipótesis',
  galaxia: 'Galaxia IA', vision: 'Visión', metodo: 'Método', fuentes: 'Fuentes y cotejo',
} as const
type View = keyof typeof views | 'evidencia'
type ViewId = keyof typeof views
/** La navegación es un quipu: cada grupo es una cuerda colgante y sus vistas, subsidiarias. */
const NAV: { label: string; views: ViewId[]; color: string }[] = [
  { label: 'Inicio', views: ['inicio'], color: '#cbb58f' },
  { label: 'Explorar', views: ['explorar'], color: '#d9a441' },
  { label: 'Resultados', views: ['ranking', 'validacion', 'hipotesis'], color: '#5d9fd6' },
  { label: 'Historia', views: ['historia', 'mapa', 'muro', 'fuentes'], color: '#c98a5a' },
  { label: 'IA', views: ['galaxia', 'vision'], color: '#4fb39a' },
  { label: 'Método', views: ['metodo'], color: '#a99674' },
]

function readRoute(): { view: View; id: string } {
  const [path, rawId] = window.location.hash.slice(1).split('/')
  const view = path === 'evidencia' || Object.prototype.hasOwnProperty.call(views, path) ? path as View : 'inicio'
  try {
    const decoded = rawId ? decodeURIComponent(rawId) : REF
    return { view, id: /^QU\d+#\d+$/.test(decoded) ? decoded : REF }
  } catch { return { view, id: REF } }
}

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
  const [route, setRoute] = useState(readRoute)
  const { view, id: selected } = route
  useEffect(() => {
    const sync = () => setRoute(readRoute())
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    return () => { window.removeEventListener('popstate', sync); window.removeEventListener('hashchange', sync) }
  }, [])
  const navigate = (view: View, id = selected) => {
    const hash = '#' + view + (view === 'explorar' || view === 'evidencia' ? '/' + encodeURIComponent(id) : '')
    if (hash !== window.location.hash) window.history.pushState(null, '', hash)
    setRoute({ view, id })
  }
  const [error, setError] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  useEffect(() => { window.scrollTo({ top: 0 }) }, [view])

  useEffect(() => {
    Promise.all([loadResults(), loadNulls(), loadColors()])
      .then(([r, n, c]) => {
        setResults(r)
        setNulls(n)
        setColorMap(buildColorMap(c))
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  if (error) return <div className="center" role="alert">No se pudieron cargar los resultados publicados: {error}. Recarga la página o ejecuta «knotzero all».</div>
  if (!results) return <div className="center loading-knots" role="status"><KhipuMark size={54} /><span>Leyendo las cuerdas…</span></div>

  const select = (id: string) => navigate('explorar', id)
  const activeGroup = NAV.find((g) => g.views.includes(view as ViewId) || (view === 'evidencia' && g.views.includes('explorar')))
  const selectedCandidate = results.candidates.find((c) => c.ficha_id === selected)

  return (
    <div className="app">
      <header className="site-head">
        <button className="site-brand" onClick={() => navigate('inicio')} aria-label="KnotZero, ir al inicio">
          <KhipuMark size={38} />
          <span><strong>KnotZero</strong><small>La estructura del quipu de Huánuco (1549) en {results.corpus.fichas_total} fichas</small></span>
        </button>
        <button className="nav-toggle" aria-expanded={menu} aria-controls="khipu-nav" onClick={() => setMenu((m) => !m)}>Menú</button>
        <nav id="khipu-nav" className={`khipu-nav ${menu ? 'open' : ''}`} aria-label="Secciones">
          {NAV.map((g, i) => {
            const active = g.views.includes(view as ViewId) || (view === 'evidencia' && g.views.includes('explorar'))
            return (
              <div key={g.label} className={`cord-group ${active ? 'active' : ''}`} style={{ '--cord-color': g.color, '--delay': `${i * 0.08}s` } as CSSProperties}>
                <button className="cord-btn" aria-current={active && g.views.length === 1 ? 'page' : undefined}
                  onClick={() => { navigate(g.views.includes(view as ViewId) ? view : g.views[0]); setMenu(false) }}><span>{g.label}</span></button>
              </div>
            )
          })}
          {activeGroup && activeGroup.views.length > 1 && (
            <div className="sub-cords" aria-label={`Vistas de ${activeGroup.label}`}>
              {activeGroup.views.map((v) => (
                <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => { navigate(v); setMenu(false) }}>{views[v]}</button>
              ))}
            </div>
          )}
        </nav>
      </header>
      <main><Suspense fallback={<div className="center" role="status">Abriendo la vista…</div>}>
        {view === 'inicio' && <Home results={results} colorMap={colorMap} onExplore={select} onGo={navigate} />}
        {view === 'explorar' && (
          <Explorer key={selected} results={results} nulls={nulls} colorMap={colorMap} selected={selected} onSelect={select} onPrint={() => navigate('evidencia', selected)} />
        )}
        {view === 'ranking' && <Ranking results={results} onSelect={select} />}
        {view === 'validacion' && <Validation results={results} nulls={nulls} onSelect={select} />}
        {view === 'galaxia' && <Galaxy onSelect={select} />}
        {view === 'vision' && <Vision colorMap={colorMap} />}
        {view === 'metodo' && <Method results={results} />}
        {view === 'hipotesis' && <Hypothesis results={results} onSelect={select} />}
        {view === 'mapa' && <Tawantinsuyu results={results} onSelect={select} />}
        {view === 'muro' && <CorpusWall results={results} colors={colorMap} onSelect={select} />}
        {view === 'historia' && <Story results={results} colors={colorMap} onSelect={select} />}
        {view === 'fuentes' && <Sources results={results} />}
        {view === 'evidencia' && (selectedCandidate
          ? <PrintableEvidence candidate={selectedCandidate} results={results} nulls={nulls[selected]} onBack={() => select(selected)} />
          : <p role="alert">La ficha carece de un resultado evaluable.</p>)}
      </Suspense></main>
      <footer>
        <span>Datos: Open Quipu (MIT), basado en Open Khipu Repository 2.1.0.</span>
        <span>Modelo etnohistórico: Alejo Rojas. Contexto: Murra (1983).</span>
        <span>Una coincidencia es evidencia de estructura compatible, no una traducción.</span>
        <button className="linkish" onClick={() => navigate('fuentes')}>Ver fuentes y cotejo</button>
      </footer>
      <ChatDock results={results} fichaId={view === 'explorar' || view === 'evidencia' ? selected : null} onOpenFicha={select} />
    </div>
  )
}

function Explorer({
  results, nulls, colorMap, selected, onSelect, onPrint,
}: {
  results: Results
  nulls: Record<string, { cords: NullSummary; groups: NullSummary }>
  colorMap: ColorMap
  selected: string
  onSelect: (id: string) => void
  onPrint: () => void
}) {
  const [ficha, setFicha] = useState<FichaPayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  useEffect(() => {
    setFicha(null)
    setLoadError(null)
    let active = true
    void loadFichaCords(selected, results.reference_groups)
      .then((data) => { if (active) setFicha(data) })
      .catch((e: Error) => { if (active) setLoadError(e.message) })
    return () => { active = false }
  }, [selected, results.reference_groups])

  const cand = results.candidates.find((c) => c.ficha_id === selected)
  const hit: Hit | null = selected === REF ? results.controls.positive_reference.hit : cand?.hit ?? null
  const [full, setFull] = useState(false)
  const [mode, setMode] = useState<'3d' | '2d'>('2d')
  const [canRender] = useState(webGLAvailable)
  const rule = useMemo(() => ruleFromResults(results), [results])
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
              {canRender && <button className={mode === '3d' ? 'on' : ''} onClick={() => setMode('3d')}>Esquema 3D</button>}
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
        <button className="ask-here" onClick={() => window.dispatchEvent(new CustomEvent('knotzero:ask', { detail: '' }))}>
          <KhipuMark size={24} />
          <span>Pregúntale al quipu sobre esta ficha<br /><small className="muted">Respuestas con citas y cifras comprobadas</small></span>
        </button>
      </aside>
      <div className="explorer-research">
        {cand && <Alignment reference={results.controls.positive_reference.hit} candidate={cand.hit} label={cand.quipu_id + ' · ' + (cand.okr_id ?? '')} />}
        <Measured fichaId={selected} colors={colorMap} />
        {ficha && hit && <ShuffleLab cords={ficha.cords} rule={rule} colors={colorMap} />}
        {cand && <Reading candidate={cand} onPrint={onPrint} />}
      </div>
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
  const incomplete = (role: Role) => {
    const interval = rolePositions(hit, role)
    return interval !== null && hit.missing_positions.some((i) => i >= interval[0] && i <= interval[1])
  }
  const lb = (role: Role) => s[role] === null ? '—' : (incomplete(role) ? '≥' : '') + s[role]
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
          <b>({lb('A1')} + {lb('B1')}) + {lb('C1')}</b>
          <em>{['A1', 'B1', 'C1'].some((r) => incomplete(r as Role)) ? '≥' : '='} {t1}</em>
        </div>
        <div>
          <span>Bloque 2</span>
          <b>({lb('A2')} + {lb('B2')}) + {lb('C2')}</b>
          <em>{['A2', 'B2', 'C2'].some((r) => incomplete(r as Role)) ? '≥' : '='} {t2}</em>
        </div>
      </div>
      <div className="kpis">
        <div><span>Puntaje</span><b>{hit.score.toFixed(3)}</b></div>
        <div><span>Completitud</span><b>{Math.round(hit.completeness * 100)} %</b></div>
        {cand && <div><span>E-value</span><b>{cand.e_value.toFixed(2)}</b></div>}
        {cand && <div><span>q (BH)</span><b>{fmtP(cand.q_cords)}</b></div>}
        {cand && <div><span>p grupos</span><b>{fmtP(cand.p_groups)}</b></div>}
        {cand && <div><span>q grupos</span><b>{fmtP(cand.q_groups)}</b></div>}
        {cand?.specificity?.specificity != null && <div><span>Motivos señuelo superados ({cand.specificity.decoys})</span><b>{Math.round(cand.specificity.specificity * 100)} %</b></div>}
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
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(40)
  const rows = results.candidates.filter((c) => [c.ficha_id, c.okr_id, c.provenance, c.museum]
    .some((v) => v?.toLowerCase().includes(search.trim().toLowerCase())))
  const [c5, c6] = [results.candidates[4], results.candidates[5]]
  return (
    <div className="page">
      <h2>Ranking de candidatos</h2>
      <p className="muted">
        Orden por estado, puntaje ajustado y p de cuerdas. El estado fuerte usa el nulo de cuerdas y la prueba de especificidad. El nulo de grupos se informa por separado.
      </p>
      <label>Buscar por QU, KH, procedencia o colección <input className="finder" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(40) }} /></label>
      {c5 && c6 && !search && (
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
      <div className="research-scroll"><table className="rank">
        <thead>
          <tr>
            <th>#</th><th>Quipu</th><th>KH</th><th>Procedencia</th><th>Estado</th><th>Puntaje</th>
            <th>Compl.</th><th>p cuerdas</th><th>q</th><th>E</th><th>p grupos</th><th>Estab.</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((c) => (
            <tr key={c.ficha_id} onClick={() => onSelect(c.ficha_id)}>
              <td>{c.rank}</td><td><button onClick={(e) => { e.stopPropagation(); onSelect(c.ficha_id) }}>{c.quipu_id}</button></td><td>{c.okr_id}</td><td>{c.provenance ?? '—'}</td>
              <td><i className={`dot ${c.status}`} /> {STATUS_LABEL[c.status]}</td>
              <td>{c.score.toFixed(3)}</td><td>{Math.round(c.window_completeness * 100)} %</td>
              <td>{fmtP(c.p_cords)}</td><td>{fmtP(c.q_cords)}</td><td>{c.e_value.toFixed(2)}</td>
              <td>{fmtP(c.p_groups)}</td><td>{Math.round(c.stability_top5 * 100)} %</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {limit < rows.length && <button onClick={() => setLimit((n) => n + 40)}>Ver más candidatos</button>}
    </div>
  )
}

function explainSwap(a: Candidate, b: Candidate): string {
  const reasons: string[] = []
  if (a.status !== b.status) reasons.push(`el 5.º es «${STATUS_LABEL[a.status]}» y el 6.º «${STATUS_LABEL[b.status]}»`)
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
        <div><span>No evaluables</span><b>{c.fichas_no_evaluables}</b></div>
        <div><span>Escaneadas</span><b>{c.fichas_escaneadas ?? c.fichas_evaluables}</b></div>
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
        <li>Modelos nulos con {results.corpus.n_perm_cords ?? results.controls.positive_reference.null_cords.n_perm} mezclas de cuerdas y {results.corpus.n_perm_groups ?? results.controls.positive_reference.null_groups.n_perm} mezclas de grupos. Se publican p, q de Benjamini–Hochberg y E-values del corpus.</li>
        <li>Controles: positivo (QU1001), gemelos sintéticos (potencia), falsos positivos y estabilidad del ranking.</li>
      </ol>
      <p className="muted">
        Una coincidencia es evidencia de una estructura compatible, no una traducción del quipu ni una prueba de que
        registraba lo mismo. Código, datos derivados y referencias en el repositorio.
      </p>
    </div>
  )
}
