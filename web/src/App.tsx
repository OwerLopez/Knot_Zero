import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
const QuipuScene = lazy(() => import('./components/QuipuScene'))
const Galaxy = lazy(() => import('./components/Galaxy'))
import ChatDock, { KhipuMark } from './components/ChatDock'
import ErrorBoundary from './components/ErrorBoundary'
import Home from './components/Home'
import QuipuDiagram from './components/QuipuDiagram'
// los gráficos (recharts, ~400 kB) se descargan sólo en las vistas que los usan
const CorpusNullChart = lazy(() => import('./components/Charts').then((m) => ({ default: m.CorpusNullChart })))
const ComponentBars = lazy(() => import('./components/Charts').then((m) => ({ default: m.ComponentBars })))
const NullHistogram = lazy(() => import('./components/Charts').then((m) => ({ default: m.NullHistogram })))
const PowerGrid = lazy(() => import('./components/Charts').then((m) => ({ default: m.PowerGrid })))
import { buildColorMap, ROLE_COLORS, type ColorMap } from './lib/colors'
import { loadColors, loadNulls, loadResults } from './lib/data'
import { loadFichaCords, REFERENCE_ID } from './lib/corpus'
import type { Candidate, FichaPayload, Hit, NullSummary, Results, Status } from './lib/types'

import Alignment from './components/Alignment'
import ZeroReading from './components/ZeroReading'
import { ROJAS_ANSWERS } from './lib/history'
import InfoTip from './components/InfoTip'
import { dec, pct, ruleText, runRules } from './lib/rules'
import { webGLAvailable } from './lib/webgl'
import { ruleFromResults, rolePositions, type Role } from './lib/engine'
import './research.css'

const Measured = lazy(() => import('./components/Measured'))
const ShuffleLab = lazy(() => import('./components/ShuffleLab'))
const Reading = lazy(() => import('./components/Reading'))
const Hypothesis = lazy(() => import('./components/Hypothesis'))
const StructureLab = lazy(() => import('./components/StructureLab'))
import type { LabSeed } from './components/StructureLab'
const Tawantinsuyu = lazy(() => import('./components/Tawantinsuyu'))
const CorpusWall = lazy(() => import('./components/CorpusWall'))
const Story = lazy(() => import('./components/Story'))
const PrintableEvidence = lazy(() => import('./components/PrintableEvidence'))
const Sources = lazy(() => import('./components/Sources'))

const REF = REFERENCE_ID
const views = {
  inicio: 'Inicio', explorar: 'Explorar fichas', ranking: 'Los mejores candidatos', validacion: '¿Es casualidad?',
  historia: 'Recorrido 1549', mapa: 'Mapa', muro: 'Muro del corpus', laboratorio: 'Laboratorio de estructuras', hipotesis: 'Ajustar la regla',
  galaxia: 'Galaxia IA', metodo: 'Método', fuentes: 'Fuentes y cotejo',
} as const
type View = keyof typeof views | 'evidencia'
type ViewId = keyof typeof views
/** La navegación es un quipu: cada grupo es una cuerda colgante y sus vistas, subsidiarias. */
const NAV: { label: string; views: ViewId[]; color: string }[] = [
  { label: 'Inicio', views: ['inicio'], color: '#cbb58f' },
  { label: 'Explorar', views: ['explorar'], color: '#d9a441' },
  { label: 'Resultados', views: ['ranking', 'validacion', 'laboratorio', 'galaxia'], color: '#5d9fd6' },
  { label: 'Historia', views: ['historia', 'mapa', 'muro', 'fuentes'], color: '#c98a5a' },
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
  const [labSeed, setLabSeed] = useState<LabSeed | null>(null)
  useEffect(() => { window.scrollTo({ top: 0 }) }, [view])

  useEffect(() => {
    Promise.all([loadResults(), loadColors()])
      .then(([r, c]) => {
        setResults(r)
        // la app cargó bien: si un trozo vuelve a faltar en el futuro, se permite otra recarga
        setTimeout(() => sessionStorage.removeItem('knotzero.chunk-reload'), 8000)
        setColorMap(buildColorMap(c))
      })
      .catch((e: Error) => setError(e.message))
    // los nulos (300 kB) no bloquean la primera pantalla: llegan en segundo plano
    loadNulls().then(setNulls).catch(() => undefined)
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
      <main><ErrorBoundary resetKey={view + selected}><Suspense fallback={<div className="center" role="status">Abriendo la vista…</div>}>
        {view === 'inicio' && <Home results={results} colorMap={colorMap} onExplore={select} onGo={navigate} />}
        {view === 'explorar' && (
          <Explorer key={selected} results={results} nulls={nulls} colorMap={colorMap} selected={selected} onSelect={select} onPrint={() => navigate('evidencia', selected)}
            onFindSimilar={(seed) => { setLabSeed(seed); navigate('laboratorio') }} />
        )}
        {view === 'ranking' && <Ranking results={results} onSelect={select} />}
        {view === 'validacion' && <Validation results={results} nulls={nulls} onSelect={select} />}
        {view === 'galaxia' && <Galaxy onSelect={select} />}
        {view === 'metodo' && <Method results={results} onGo={navigate} />}
        {(view === 'laboratorio' || view === 'hipotesis') && (
          <LabPage key={labSeed ? labSeed.fichaId + labSeed.start : 'lab'} tab={view === 'hipotesis' ? 'regla' : 'libre'} onTab={(t) => navigate(t === 'regla' ? 'hipotesis' : 'laboratorio')}>
            {view === 'hipotesis' ? <Hypothesis results={results} onSelect={select} /> : <StructureLab results={results} seed={labSeed} onSelect={select} />}
          </LabPage>
        )}
        {view === 'mapa' && <Tawantinsuyu results={results} onSelect={select} />}
        {view === 'muro' && <CorpusWall results={results} colors={colorMap} onSelect={select} />}
        {view === 'historia' && <Story results={results} colors={colorMap} onSelect={select} />}
        {view === 'fuentes' && <Sources results={results} />}
        {view === 'evidencia' && (selectedCandidate
          ? <PrintableEvidence key={selected} candidate={selectedCandidate} results={results} nulls={nulls[selected]} onBack={() => select(selected)} />
          : <p role="alert">La ficha carece de un resultado evaluable.</p>)}
      </Suspense></ErrorBoundary></main>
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

/** Límite de carga para gráficos diferidos: reserva su alto y no desmonta la vista entera. */
function Deferred({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="chart-skel" aria-hidden="true" />}>{children}</Suspense>
}

function LabPage({ tab, onTab, children }: { tab: 'libre' | 'regla'; onTab: (t: 'libre' | 'regla') => void; children: ReactNode }) {
  return (
    <>
      <div className="lab-tabs seg-toggle" role="tablist" aria-label="Modo del laboratorio">
        <button role="tab" aria-selected={tab === 'libre'} className={tab === 'libre' ? 'on' : ''} onClick={() => onTab('libre')}>Patrón libre o por ejemplo</button>
        <button role="tab" aria-selected={tab === 'regla'} className={tab === 'regla' ? 'on' : ''} onClick={() => onTab('regla')}>Ajustar la regla de Huánuco</button>
      </div>
      {children}
    </>
  )
}

function Explorer({
  results, nulls, colorMap, selected, onSelect, onPrint, onFindSimilar,
}: {
  results: Results
  nulls: Record<string, { cords: NullSummary; groups: NullSummary }>
  colorMap: ColorMap
  selected: string
  onSelect: (id: string) => void
  onPrint: () => void
  onFindSimilar: (seed: LabSeed) => void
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
  const [listOpen, setListOpen] = useState(true)
  const [panel, setPanel] = useState<PanelTab>('evidencia')
  const [panelOpen, setPanelOpen] = useState(true)
  const [wide, setWide] = useState(false)
  const label = cand ? `${cand.quipu_id} · ${cand.okr_id ?? ''}` : 'Huánuco QU1001'
  const tabs: { id: PanelTab; label: string; show: boolean; wide: boolean }[] = [
    { id: 'evidencia', label: 'Evidencia', show: !!hit, wide: false },
    { id: 'bloques', label: 'Bloques y categorías', show: !!cand, wide: true },
    { id: 'medido', label: 'Gemelo medido', show: selected !== REF, wide: true },
    { id: 'barajar', label: 'Barajar', show: !!(ficha && hit), wide: true },
    { id: 'lectura', label: 'Lectura y PDF', show: !!cand, wide: false },
  ]
  const visible = tabs.filter((t) => t.show)
  const active = visible.find((t) => t.id === panel) ?? visible[0]
  const openTab = (t: PanelTab) => {
    const w = tabs.find((x) => x.id === t)?.wide ?? false
    setPanel(t); setPanelOpen(true); setWide(w)
    if (w) setListOpen(false)
  }

  return (
    <div className={`explorer drawers ${listOpen ? '' : 'list-closed'} ${panelOpen ? (wide ? 'panel-wide' : '') : 'panel-closed'}`}>
      <aside className="drawer drawer-left" aria-label="Fichas">
        <div className="drawer-head">
          {listOpen && <h2>Fichas</h2>}
          <button className="drawer-toggle" onClick={() => setListOpen((o) => !o)} aria-expanded={listOpen}
            title={listOpen ? 'Plegar la lista' : 'Mostrar la lista de fichas'}>{listOpen ? '‹' : '›'}</button>
        </div>
        {listOpen ? (
          <div className="list">
            <button className={`item ref ${selected === REF ? 'sel' : ''}`} onClick={() => onSelect(REF)}>
              <b>{results.controls.positive_reference.ficha_id.split('#')[0]}</b> Huánuco (referencia)
              <small>control positivo · puntaje {results.controls.positive_reference.hit.score.toFixed(2)}</small>
            </button>
            {list.map((c) => (
              <button key={c.ficha_id} className={`item ${selected === c.ficha_id ? 'sel' : ''}`} onClick={() => onSelect(c.ficha_id)}>
                <span className="rank">#{c.rank}</span>
                <b>{c.quipu_id}</b> {c.okr_id}
                <small>
                  <i className={`dot ${c.status}`} /> {c.score.toFixed(2)} · {STATUS_LABEL[c.status].toLowerCase()} · {c.provenance ?? 'procedencia desconocida'}
                </small>
              </button>
            ))}
          </div>
        ) : (
          <button className="drawer-rail" onClick={() => setListOpen(true)}>Fichas · {selected.replace('#1', '')}</button>
        )}
      </aside>
      <section className="stage">
        {ficha && view && (
          <div className="stage-bar">
            <div className="seg-toggle" role="group" aria-label="Tipo de vista">
              {canRender && <button className={mode === '3d' ? 'on' : ''} aria-pressed={mode === '3d'} onClick={() => setMode('3d')}>Esquema 3D</button>}
              <button className={mode === '2d' ? 'on' : ''} aria-pressed={mode === '2d'} onClick={() => setMode('2d')}>Diagrama de ficha</button>
            </div>
            <span className="muted small">
              {view.focused ? `Cuerdas ${view.offset + 1}–${view.offset + view.cords.length} de ${ficha.cords.length}, alrededor de la coincidencia` : `${ficha.cords.length} cuerdas`}
            </span>
            {(view.focused || full) && (
              <button className="stage-link" onClick={() => setFull((f) => !f)}>
                {full ? 'Enfocar la coincidencia' : 'Ver ficha completa'}
              </button>
            )}
            {(() => {
              const groups = new Set(ficha.cords.map((c) => c.group)).size
              if (groups < 2) return null
              const start = hit ? ficha.cords[hit.group_positions[0][0]]?.group ?? 0 : 0
              const k = Math.min(4, groups - start)
              return <button className="stage-link" onClick={() => onFindSimilar({ fichaId: selected, start, k })}
                title="Copia las sumas de estos grupos al Laboratorio de estructuras y las busca en el corpus">Buscar quipus con esta estructura</button>
            })()}
          </div>
        )}
        {ficha && view ? (
          mode === '3d' ? (
            <Suspense fallback={<QuipuDiagram cords={view.cords} colorMap={colorMap} hit={hit} offset={view.offset} />}>
              <QuipuScene cords={view.cords} colorMap={colorMap} hit={hit} offset={view.offset} />
            </Suspense>
          ) : (
            <QuipuDiagram cords={view.cords} colorMap={colorMap} hit={hit} offset={view.offset} />
          )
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
      <aside className="drawer drawer-right" aria-label="Análisis de la ficha">
        <div className="drawer-head">
          <button className="drawer-toggle" onClick={() => setPanelOpen((o) => !o)} aria-expanded={panelOpen}
            title={panelOpen ? 'Plegar el panel' : 'Mostrar el panel de análisis'}>{panelOpen ? '›' : '‹'}</button>
          {panelOpen && (
            <>
              <h2>{label}</h2>
              <button className="drawer-toggle" onClick={() => setWide((w) => !w)} aria-pressed={wide} title={wide ? 'Reducir el panel' : 'Ampliar el panel'}>{wide ? '⇥' : '⇤'}</button>
            </>
          )}
        </div>
        {panelOpen ? (
          <>
            <div className="drawer-tabs" role="tablist" aria-label="Secciones del análisis">
              {visible.map((t) => (
                <button key={t.id} role="tab" aria-selected={active?.id === t.id} onClick={() => openTab(t.id)}>{t.label}</button>
              ))}
            </div>
            <div className="drawer-body" role="tabpanel">
              {active?.id === 'evidencia' && hit && (
                <>
                  <HitPanel hit={hit} cand={cand} nulls={nulls[selected]} />
                  <button className="ask-here" onClick={() => window.dispatchEvent(new CustomEvent('knotzero:ask', { detail: '' }))}>
                    <KhipuMark size={24} />
                    <span>Pregúntale al quipu sobre esta ficha<br /><small className="muted">Respuestas con citas y cifras comprobadas</small></span>
                  </button>
                </>
              )}
              {active?.id === 'bloques' && cand && (
                <Alignment reference={results.controls.positive_reference.hit} candidate={cand.hit} label={label}
                  candidateCords={ficha?.cords} refGroups={results.reference_groups} colors={colorMap} />
              )}
              {active?.id === 'medido' && <Measured fichaId={selected} colors={colorMap} />}
              {active?.id === 'barajar' && ficha && hit && <ShuffleLab cords={ficha.cords} rule={rule} colors={colorMap} officialMixes={runRules(results).nPerm} />}
              {active?.id === 'lectura' && cand && <Reading candidate={cand} onPrint={onPrint} />}
            </div>
          </>
        ) : (
          <div className="drawer-rail-tabs">
            {visible.map((t) => <button key={t.id} className="drawer-rail" onClick={() => openTab(t.id)}>{t.label}</button>)}
          </div>
        )}
      </aside>
    </div>
  )
}

type PanelTab = 'evidencia' | 'bloques' | 'medido' | 'barajar' | 'lectura'

function HitPanel({
  hit, cand, nulls,
}: {
  hit: Hit
  cand?: Candidate
  nulls?: { cords: NullSummary; groups: NullSummary }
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
      <h3>Evidencia de la ventana <InfoTip label="Cómo leer la evidencia">
        <p>La ventana alineada muestra las sumas conocidas de cada bloque. La completitud indica cuánto de la ventana tiene valor registrado.</p>
        {hit.missing_positions.length > 0 && <p>
          {hit.missing_positions.length} cuerda(s) sin valor en la ventana (posiciones{' '}
          {hit.missing_positions.map((p) => p + 1).join(', ')}). Las sumas afectadas son cotas inferiores.
        </p>}
      </InfoTip></h3>
      <p className="lead-line">Sumas conocidas y puntajes de la ventana comparada.</p>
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
      <Deferred><ComponentBars components={hit.components} /></Deferred>
      {cand?.color_structure && (
        <div className="evidence">
          <h4>Estructura de color <InfoTip label="Qué se compara en el color">
            <p>El patrón cromático se compara sin asignar significado a cada color.</p>
          </InfoTip></h4>
          <p className="lead-line">Cambios de color entre grupos y series dentro de ellos.</p>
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
        <p className="lead-line warn">{hit.missing_positions.length} cuerda(s) sin valor en la ventana.</p>
      )}
      {nulls && <Deferred><NullHistogram summary={nulls.cords} title="Orden real vs. mezclas de cuerdas" /></Deferred>}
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
  const rule = ruleText(runRules(results))
  return (
    <div className="page">
      <h2>Ranking de candidatos <InfoTip label="Cómo se ordena y qué significa cada estado" wide>
        <p>Orden por estado, puntaje y p de cuerdas.</p>
        <p><b>Compatible:</b> {rule.compatible}. El azar rara vez explica el orden de sus cuerdas ni el orden mayor de sus grupos.</p>
        <p><b>Compatible fuerte:</b> {rule.strong} del corpus.</p>
        <p>Umbrales leídos de la corrida publicada.</p>
      </InfoTip></h2>
      <p className="lead-line">{results.candidates.length} fichas evaluables. Toca una fila para abrirla.</p>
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
  const rules = runRules(results)
  const pCutoff = dec(rules.diagnosticAlpha)
  const qCutoff = dec(rules.q)
  const expectedCords = dec(Math.round(results.candidates.length * rules.diagnosticAlpha * 10) / 10)
  const observedCords = results.candidates.filter((candidate) => candidate.p_cords <= rules.diagnosticAlpha).length
  const significantCords = results.candidates.filter((candidate) => candidate.q_cords <= rules.q).length
  const top = useMemo(() => results.candidates.slice(0, 5), [results])
  return (
    <div className="page">
      <h2>¿Regularidad o coincidencia? <InfoTip label="Qué responde esta página" wide>
        <p>Nivel 3 del reto: si la estructura de Huánuco aparece en el corpus más de lo que daría el azar.</p>
        <p>Cada ficha se compara con miles de versiones de sí misma con las cuerdas barajadas. Si el orden real casi nunca es superado,
          el parecido difícilmente es casualidad. Un p pequeño no demuestra nada: sólo dice que el azar rara vez produce lo mismo.</p>
      </InfoTip></h2>
      <p className="lead-line">Con p ≤ {pCutoff}, se esperaban {expectedCords} fichas por azar y se observaron {observedCords}.</p>
      <div className="kpis wide">
        <div><span>Fichas evaluadas</span><b>{c.fichas_evaluables}</b></div>
        <div><span>No evaluables</span><b>{c.fichas_no_evaluables}</b></div>
        <div><span>Escaneadas</span><b>{c.fichas_escaneadas ?? c.fichas_evaluables}</b></div>
        <div><span>p ≤ {pCutoff} esperadas por azar</span><b>{expectedCords}</b></div>
        <div><span>p ≤ {pCutoff} observadas</span><b>{observedCords}</b></div>
        <div><span>Significativas (q ≤ {qCutoff})</span><b>{significantCords}</b></div>
        <div><span>Falsos positivos (control)</span><b>{Math.round(pa.false_positive_rate * 100)} %</b></div>
      </div>
      {results.corpus_null && (
        <>
          <h3>Corpus real frente a corpus barajado <InfoTip label="Cómo se lee este gráfico">
            Se aplica la misma regla (puntaje ≥ umbral) al corpus real y a {Object.values(results.corpus_null)[0]?.n_perm} versiones del corpus
            con las cuerdas de cada ficha barajadas. La barra del corpus real frente a la distribución barajada muestra si sobran coincidencias.
          </InfoTip></h3>
          <div className="grid2">
            {Object.values(results.corpus_null).map((cn) => <Deferred key={cn.threshold}><CorpusNullChart data={cn} /></Deferred>)}
          </div>
        </>
      )}
      <h3>Control positivo: QU1001 frente a sus propias mezclas <InfoTip label="Por qué un control positivo">
        Si el método funciona, la propia ficha de Huánuco debe destacar con claridad frente a sus mezclas. Es la prueba de que el detector detecta.
      </InfoTip></h3>
      <div className="grid2">
        <Deferred><NullHistogram summary={pr.null_cords} title="Mezcla de cuerdas" /></Deferred>
        <Deferred><NullHistogram summary={pr.null_groups} title="Mezcla de grupos" /></Deferred>
      </div>
      <h3>Potencia: ¿recuperamos un gemelo escondido? <InfoTip label="Cómo se mide la potencia">
        Se inserta Huánuco re-escalado (×0.1–×10) con ruido multiplicativo y valores borrados en {pa.n_hosts} fichas reales.
        Cada celda es el porcentaje recuperado en su lugar con p ≤ {pa.alpha} ({pa.n_perm} mezclas).
      </InfoTip></h3>
      <Deferred><PowerGrid grid={pa.grid} /></Deferred>
      {pa.calibration && (
        <>
          <h3>Calibración: ¿los p dicen la verdad? <InfoTip label="Qué es la calibración">
            En {pa.n_calibration} fichas reales barajadas (sin estructura) la fracción con p ≤ α debería ser ≈ α. Si el método exagerara,
            esta fracción sería mayor.
          </InfoTip></h3>
          <table className="power">
            <thead><tr><th>α</th>{Object.keys(pa.calibration).map((k) => <th key={k}>{k}</th>)}</tr></thead>
            <tbody><tr><th>observado</th>{Object.values(pa.calibration).map((v, i) => <td key={i} style={{ background: 'rgba(93,173,226,.25)' }}>{v.toFixed(3)}</td>)}</tr></tbody>
          </table>
        </>
      )}
      <ZeroReading results={results} onSelect={onSelect} />
      <h3>Top {top.length} de la corrida frente a sus mezclas</h3>
      <div className="grid2">
        {top.map((t) =>
          nulls[t.ficha_id] ? (
            <div key={t.ficha_id} onClick={() => onSelect(t.ficha_id)} className="clickable">
              <Deferred><NullHistogram summary={nulls[t.ficha_id].cords} title={`#${t.rank} ${t.quipu_id} ${t.okr_id ?? ''}`} /></Deferred>
            </div>
          ) : null,
        )}
      </div>
    </div>
  )
}

function Method({ results, onGo }: { results: Results; onGo: (v: View) => void }) {
  const ref = results.motif.reference
  const cfg = results.meta.config as { n_perm?: number; n_perm_groups?: number; p_groups_threshold?: number; params?: Record<string, number> }
  const w = cfg.params ?? {}
  const rules = runRules(results)
  const rule = ruleText(rules)
  return (
    <div className="page prose method">
      <h2>Método <InfoTip label="Qué es QuipuBLAST">
        QuipuBLAST traslada a los quipus la búsqueda local de la bioinformática: la consulta es la firma de Huánuco, derivada de la
        ficha oficial QU1001, y la base de datos son las fichas del corpus Open Quipu. Responde la pregunta principal del reto (nivel 2)
        y también los niveles 1 y 3.
      </InfoTip></h2>
      <p className="lead-line">Cinco pasos, con los valores exactos de la corrida publicada.</p>
      <div className="method-steps">
        <section><h3>1. La firma <InfoTip label="Por qué en proporciones">
          Un quipu de otra provincia podía contar decenas o miles: por eso se compara en proporciones. Los intervalos incluyen el plan
          ({ref.block_state} / {ref.block_state}) y la ejecución registrada ({ref.block_state} / {ref.block_local}).
        </InfoTip></h3>
          <p>Estatal ({ref.A1} + {ref.B1}) + {ref.C1} = {ref.block_state} · local ({ref.A2} + {ref.B2}) + {ref.C2} = {ref.block_local}</p></section>
        <section><h3>2. La búsqueda <InfoTip label="Los componentes del puntaje" wide>
          <ul>
            <li>Ventanas de cuatro grupos contiguos A₁ B₁ A₂ B₂ (macrocategorías). El grupo manda sobre el color.</li>
            <li>Par de cierre C₁ C₂ en las {rules.horizon} posiciones siguientes; sin él, la ventana se evalúa igual (un fragmento cuenta).</li>
            <li>Pesos: balance {pct(w.w_balance)}, A/(A+B) {pct(w.w_head_share)}, A₂ = A₁ {pct(w.w_head_equality)}, cierre {pct(w.w_c_ratio)},
              C₂ = C₁ {pct(w.w_c_equality)}, eco de color {pct(w.w_color_echo)}, subsidiarias {pct(w.w_subsidiaries)}. El color pesa poco por ser local.</li>
            <li>Puntaje × completitud × resolución: un ausente nunca es cero; las sumas pequeñas pesan menos.</li>
            <li>Las series de color dentro de cada bloque forman las categorías (diagnóstico).</li>
          </ul>
        </InfoTip></h3>
          <p>Ventanas de {results.controls.positive_reference.hit.group_positions.length} grupos más el cierre C, con {Object.keys(results.controls.positive_reference.hit.components).length} componentes de puntaje.</p></section>
        <section><h3>3. La prueba de azar <InfoTip label="Cómo se decide el estado" wide>
          Cada ficha se baraja {rules.nPerm} veces por cuerdas y {rules.nPermGroups} por grupos, y se aplica la misma regla al orden real y a
          cada mezcla. <b>Compatible:</b> {rule.compatible}. <b>Fuerte:</b> {rule.strong}.
        </InfoTip></h3>
          <p>{rules.nPerm} mezclas de cuerdas y {rules.nPermGroups} de grupos por ficha; q de Benjamini–Hochberg.</p></section>
        <section><h3>4. Controles <InfoTip label="Qué controles se corren">
          Control positivo con QU1001, gemelos sintéticos escondidos (potencia), alarmas en fichas barajadas (calibración), estabilidad con
          pesos perturbados, el corpus completo barajado y la lectura alternativa «sin nudos = 0».
        </InfoTip></h3>
          <p>Positivo, potencia, calibración, estabilidad, corpus barajado y «sin nudos = 0».</p></section>
      </div>
      <h3>5. Respuestas del autor del modelo</h3>
      <ul>
        {ROJAS_ANSWERS.slice(0, 7).map((a) => <li key={a.topic}><b>{a.topic}.</b> {a.answer} <span className="muted">{a.applied}</span></li>)}
      </ul>
      <p><button className="linkish" onClick={() => onGo('fuentes')}>Ver todas las respuestas, el cotejo de la ficha y las fuentes</button></p>
      <p className="muted">
        Una coincidencia es evidencia de una estructura compatible, no una traducción del quipu ni una prueba de que registraba lo mismo.
      </p>
    </div>
  )
}
