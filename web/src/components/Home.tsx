import InfoTip from './InfoTip'
import { lazy, Suspense, useEffect, useState } from 'react'
const QuipuScene = lazy(() => import('./QuipuScene'))
import QuipuDiagram from './QuipuDiagram'
import { webGLAvailable } from '../lib/webgl'
import KnotReader from './KnotReader'
import { GLOSSARY, SOURCES, TIMELINE } from '../lib/history'
import type { ColorMap } from '../lib/colors'
import { loadFichaCords, REFERENCE_ID } from '../lib/corpus'
import { pct, runRules } from '../lib/rules'
import type { FichaPayload, Results } from '../lib/types'

function SignatureDiagram({ model }: { model: Record<string, number> }) {
  const fmt = (role: string) => model[role].toLocaleString('es-PE')
  // (A + B) + C en dos bloques, como en el modelo de Huánuco
  const block = (x: number, label: string, a: string, b: string, c: string, total: string, color: string) => (
    <g transform={`translate(${x},0)`}>
      <text x="0" y="16" className="dg-title" fill={color}>{label}</text>
      <rect x="0" y="28" width="92" height="44" rx="8" className="dg-box" />
      <text x="46" y="56" textAnchor="middle" className="dg-num">{a}</text>
      <text x="104" y="56" textAnchor="middle" className="dg-op">+</text>
      <rect x="116" y="28" width="92" height="44" rx="8" className="dg-box" />
      <text x="162" y="56" textAnchor="middle" className="dg-num">{b}</text>
      <text x="222" y="56" textAnchor="middle" className="dg-op">+</text>
      <rect x="236" y="28" width="72" height="44" rx="8" className="dg-box c" />
      <text x="272" y="56" textAnchor="middle" className="dg-num">{c}</text>
      <text x="330" y="56" className="dg-total" fill={color}>= {total}</text>
    </g>
  )
  return (
    <svg viewBox="0 0 430 170" className="diagram" role="img" aria-label="Firma de Huánuco: dos bloques (A + B) + C">
      {block(0, 'Servicios estatales', fmt('A1'), fmt('B1'), fmt('C1'), fmt('block_state'), '#f5b041')}
      <g transform="translate(0,88)">{block(0, 'Servicios locales', fmt('A2'), fmt('B2'), fmt('C2'), fmt('block_local'), '#5dade2')}</g>
    </svg>
  )
}

export default function Home({
  results, colorMap, onExplore, onGo,
}: {
  results: Results
  colorMap: ColorMap
  onExplore: (fichaId: string) => void
  onGo: (view: 'ranking' | 'validacion' | 'metodo' | 'historia' | 'fuentes' | 'laboratorio') => void
}) {
  const [gl] = useState(webGLAvailable)
  // el 3D (Three.js, ~1,2 MB) se carga cuando el navegador queda libre y sólo en equipos de escritorio;
  // en teléfonos se muestra el diagrama y el 3D queda a un toque
  const [want3d, setWant3d] = useState(false)
  useEffect(() => {
    if (!gl || window.matchMedia?.('(pointer: coarse)').matches) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(() => setWant3d(true), { timeout: 2500 }); return () => w.cancelIdleCallback?.(id) }
    const t = setTimeout(() => setWant3d(true), 1200)
    return () => clearTimeout(t)
  }, [gl])
  const [ref, setRef] = useState<FichaPayload | null>(null)
  useEffect(() => {
    loadFichaCords(REFERENCE_ID, results.reference_groups).then(setRef).catch(() => setRef(null))
  }, [results.reference_groups])
  const top = results.candidates[0]
  const c = results.corpus
  const pa = results.controls.power_analysis
  const best = pa.grid.filter((g) => g.missing === 0).reduce((a, g) => (g.noise >= a.noise && g.recall >= 0.9 ? g : a), pa.grid[0])
  const corpusNull = results.corpus_null?.[runRules(results).compatible.toFixed(2)]
  const reference = results.controls.positive_reference

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-text">
          <span className="hero-kicker">Hackatón Global del Quipu 2026, Cusco</span>
          <h2>En 1549, los chupaychu respondieron con un quipu. ¿Quedan otros quipus con la misma estructura? <InfoTip label="Qué busca KnotZero" wide>
            <p>Ante los inspectores de la visita de 1549, los señores chupaychu y sus khipu-kamayuq detallaron cuánta gente
              daban al Inca. Alejo Rojas propone que ese registro tenía dos bloques gemelos. KnotZero busca esa
              arquitectura en {c.fichas_total} fichas de quipus arqueológicos y mide, barajando las cuerdas miles de veces,
              si lo encontrado puede ser casualidad.</p>
          </InfoTip></h2>
          <p className="lead-line">Buscamos la estructura de Huánuco en {c.fichas_total} fichas arqueológicas.</p>
          <div className="cta">
            <button className="primary" onClick={() => onExplore(top.ficha_id)}>Ver el hallazgo principal</button>
            <button onClick={() => onGo('historia')}>Ver el recorrido de 1549</button>
            <button onClick={() => onGo('metodo')}>Cómo funciona</button>
          </div>
        </div>
        <div className="hero-3d">
          {ref ? (
            gl && want3d ? (
              <Suspense fallback={<QuipuDiagram cords={ref.cords} colorMap={colorMap} hit={results.controls.positive_reference.hit} offset={0} />}>
                <QuipuScene cords={ref.cords} colorMap={colorMap} hit={results.controls.positive_reference.hit} />
              </Suspense>
            ) : (
              <div className="hero-2d">
                <QuipuDiagram cords={ref.cords} colorMap={colorMap} hit={results.controls.positive_reference.hit} offset={0} />
                {gl && <button className="hero-3d-btn" onClick={() => setWant3d(true)}>Ver en 3D</button>}
              </div>
            )
          ) : (
            <div className="scene center">Tejiendo el Quipu de Huánuco…</div>
          )}
          <span className="caption">Esquema de la réplica de Huánuco (QU1001) basado en la ficha oficial</span>
        </div>
      </section>

      <KnotReader />

      <section className="steps">
        <article>
          <span className="step">1</span>
          <h3>El modelo <InfoTip label="El modelo de Huánuco">
            <p>
            En 1549 los chupachos declararon cuánta gente daban al Inca. El modelo de Alejo Rojas propone que ese registro
            se ordenó en dos bloques con la misma arquitectura.
            </p>
          </InfoTip></h3>
          <p className="lead-line">Dos bloques de servicios con la misma arquitectura.</p>
          <SignatureDiagram model={results.motif.reference} />
        </article>
        <article>
          <span className="step">2</span>
          <h3>La búsqueda <InfoTip label="Qué compara QuipuBLAST">
            <p>
            <b>QuipuBLAST</b> recorre cada ficha del corpus y busca cuatro grupos seguidos más un par de cuerdas que repitan
            esas <b>proporciones</b> (no los números exactos: un quipu puede contar decenas o miles). Los valores que faltan
            nunca se cuentan como cero.
            </p>
          </InfoTip></h3>
          <p className="lead-line">QuipuBLAST compara las proporciones de las cuerdas agrupadas.</p>
          <ul className="facts">
            <li><b>{c.fichas_total}</b> fichas leídas</li>
            <li><b>{c.fichas_evaluables}</b> con estructura suficiente</li>
            <li><b>{c.inventory_entries ?? c.fichas_total}</b> entradas en el inventario oficial</li>
          </ul>
        </article>
        <article>
          <span className="step">3</span>
          <h3>La prueba <InfoTip label="Qué se compara al barajar">
            <p>Para cada quipu barajamos sus cuerdas miles de veces. Comparamos el puntaje registrado con los obtenidos tras cada barajado.</p>
          </InfoTip></h3>
          <p className="lead-line">El puntaje real compite con el de las mezclas.</p>
          <ul className="facts">
            <li><b>{Math.round(best.recall * 100)} %</b> de Huánucos escondidos recuperados con {Math.round(best.noise * 100)} % de ruido</li>
            <li><b>{pct(pa.false_positive_rate)}</b> de alarmas en {pa.n_calibration ?? pa.n_hosts} quipus barajados (lo esperado por diseño: {pct(pa.alpha)})</li>
            {corpusNull ? (
              <li><b>{corpusNull.real}</b> quipus cumplen la regla en el corpus real vs <b>{corpusNull.null_mean}</b> en promedio (máx. {corpusNull.null_max}) al barajarlo</li>
            ) : (
              <li><b>{c.observed_p05}</b> señales vs <b>{c.expected_by_chance_p05}</b> esperadas por azar</li>
            )}
          </ul>
        </article>
      </section>

      <section className="finding">
        <div>
          <span className="eyebrow">Hallazgo principal</span>
          <h3>{top.quipu_id} · {top.okr_id} — {top.provenance} <InfoTip label="Cómo revisar el hallazgo">
            <p>Primer candidato de la corrida publicada. Su ventana permite comparar proporciones, orden y valores con el modelo
              de Huánuco y revisar los resultados frente a los dos modelos nulos.</p>
            <p>Una coincidencia aporta evidencia de compatibilidad estructural. Traducir el quipu o determinar qué registraba requiere
              evidencia independiente. El código, los datos derivados y las referencias son abiertos.</p>
          </InfoTip></h3>
          <p className="lead-line">Compara la primera ficha del ranking con el modelo de Huánuco.</p>
          <div className="compare-rows">
            <div><span>Huánuco (1549)</span><b>({results.motif.reference.A1} + {results.motif.reference.B1}) + {results.motif.reference.C1}</b><b>({results.motif.reference.A2} + {results.motif.reference.B2}) + {results.motif.reference.C2}</b></div>
            <div className="hl"><span>{top.quipu_id}</span>
              <b>({top.hit.known_sums.A1} + {top.hit.known_sums.B1}) + {top.hit.known_sums.C1}</b>
              <b>({top.hit.known_sums.A2} + {top.hit.known_sums.B2}) + {top.hit.known_sums.C2}</b></div>
          </div>
          <div className="cta">
            <button className="primary" onClick={() => onExplore(top.ficha_id)}>Examinar la ficha</button>
            <button onClick={() => onGo('ranking')}>Ver el ranking</button>
            <button onClick={() => onGo('validacion')}>Ver las pruebas de azar</button>
          </div>
        </div>
        <ul className="badges">
          <li><span>Puntaje</span><b>{top.score.toFixed(2)}</b><small>Huánuco = {reference.hit.score.toFixed(2)}</small></li>
          <li><span>E-value</span><b>{top.e_value.toFixed(2)}</b><small>quipus así esperados por azar</small></li>
          <li><span>Estabilidad</span><b>{Math.round(top.stability_top5 * 100)} %</b><small>sigue en el top 5 al cambiar parámetros</small></li>
        </ul>
      </section>

      <section className="lab-teaser" aria-labelledby="home-lab">
        <div>
          <h3 id="home-lab">No sólo Huánuco: busca cualquier estructura <InfoTip label="Qué puedes buscar">
            <p>
            Arma un patrón de grupos (por ejemplo, las categorías locales 360 | 440 | 240 | 180 | 40 | 120) o copia el de cualquier
            quipu, y el laboratorio lo busca en las {results.corpus.fichas_total} fichas con su propia prueba contra el azar. El navegador
            y el pipeline en Python dan los mismos números.
            </p>
          </InfoTip></h3>
          <p className="lead-line">Define un patrón o copia el de una ficha del corpus.</p>
        </div>
        <button className="primary" onClick={() => onGo('laboratorio')}>Abrir el laboratorio</button>
      </section>

      <section className="timeline" aria-labelledby="home-tl">
        <h3 id="home-tl">Del testimonio de 1549 al modelo</h3>
        <p className="lead-line">Consulta cada hito junto a su fuente.</p>
        <ol>
          {TIMELINE.map((e, i) => (
            <li key={i}>
              <span className="year">{e.year}</span>
              <span className="ttl">{e.title} <InfoTip label={e.title}><p>{e.fact.text}</p></InfoTip></span>
              <p className="lead-line">{e.lead}</p>
              <cite>{SOURCES[e.fact.source].label}, {e.fact.locator}</cite>
            </li>
          ))}
        </ol>
        <div className="cta"><button onClick={() => onGo('fuentes')}>Cotejar la ficha con Rojas y Murra</button></div>
      </section>

      <section className="glossary" aria-labelledby="gl">
        <h3 id="gl" className="section-title">Palabras que verás en KnotZero</h3>
        <p className="lead-line">Consulta los términos del quipu y de la búsqueda.</p>
        <dl>
          {GLOSSARY.map((g) => <div key={g.term}><dt>{g.term} <InfoTip label={g.term}><p>{g.plain}</p></InfoTip></dt><dd className="lead-line">{g.lead}</dd></div>)}
        </dl>
      </section>

      <p className="lead-line disclaimer">La coincidencia mide similitud estructural.</p>
    </div>
  )
}
