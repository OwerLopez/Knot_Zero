import InfoTip from './InfoTip'
import { useEffect, useMemo, useRef, useState } from 'react'
import { loadFichaCords } from '../lib/corpus'
import { ruleFromResults } from '../lib/engine'
import { runRules } from '../lib/rules'
import { patternColors, type ColorMap } from '../lib/colors'
import type { CordRow, Results } from '../lib/types'
import Alignment from './Alignment'
import CorpusWall from './CorpusWall'
import ShuffleLab from './ShuffleLab'

const chapters = [
  { start: 0, title: 'La visita de 1549' },
  { start: 20, title: 'De la visita a la réplica' },
  { start: 42, title: 'La búsqueda en el corpus' },
  { start: 69, title: 'La prueba de azar' },
]
const duration = 90
const ROJAS = 'https://hackatonquipu.com/recursos/huanuco/presentation.pdf'
const VISITA = 'https://worldhistorycommons.org/report-general-inspection-chupaychu'

function Weave({ cords, progress, colors }: { cords: CordRow[]; progress: number; colors: ColorMap }) {
  const rows = useMemo(() => cords.map((c) => {
    const digits = c.value === null ? [] : Array.from(String(Math.trunc(c.value)), Number).reverse()
    return { c, knots: digits.flatMap((amount, place) => Array.from({ length: amount }, (_, index) => ({ place, index }))) }
  }), [cords])
  const revealed = Math.round(progress * rows.reduce((n, r) => n + 1 + r.knots.length, 0))
  let step = 0
  return <svg className="story-weave" viewBox="0 0 730 150" role="img" aria-label="Trama esquemática decimal de la réplica oficial">
    <path d="M15 20H715" stroke="#ceb894" strokeWidth="7" strokeLinecap="round" />
    {rows.map(({ c, knots }, j) => {
      const x = 27 + j * 676 / Math.max(1, rows.length - 1)
      const visible = step++ < revealed
      return <g key={c.cord_id}>
        <path d={`M${x} 21v113`} stroke={patternColors(c.color, colors)[0]} strokeWidth="3" opacity={visible ? 1 : 0.1} />
        {knots.map(({ place, index }) => {
          const visibleKnot = step++ < revealed
          return visibleKnot ? <ellipse key={`${place}:${index}`} cx={x} cy={115 - place * 24 + index * 2} rx="3.9" ry="2" fill="#e4bc76" /> : null
        })}
      </g>
    })}
  </svg>
}

export default function Story({ results, colors, onSelect }: { results: Results; colors: ColorMap; onSelect: (id: string) => void }) {
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [chapter, setChapter] = useState(0)
  const [reference, setReference] = useState<CordRow[]>([])
  const [topCords, setTopCords] = useState<CordRow[]>([])
  const [error, setError] = useState('')
  const blocks = useRef<(HTMLElement | null)[]>([])
  const timer = useRef(0)
  const top = results.candidates[0]
  const rule = useMemo(() => ruleFromResults(results), [results])
  const rules = runRules(results)
  const ref = results.controls.positive_reference

  useEffect(() => {
    const state = { active: true }
    void Promise.all([loadFichaCords(ref.ficha_id, results.reference_groups), loadFichaCords(top.ficha_id, results.reference_groups)])
      .then(([left, right]) => { if (state.active) { setReference(left.cords); setTopCords(right.cords) } })
      .catch((e: Error) => { if (state.active) setError(e.message) })
    return () => { state.active = false }
  }, [ref.ficha_id, results.reference_groups, top.ficha_id])
  useEffect(() => {
    if (playing) return
    const observer = new IntersectionObserver((entries) => {
      const hit = entries.filter((entry) => entry.isIntersecting)[0]
      if (hit) setChapter(blocks.current.indexOf(hit.target as HTMLElement))
    }, { rootMargin: '-24% 0px -38% 0px' })
    for (const el of blocks.current) if (el) observer.observe(el)
    return () => observer.disconnect()
  }, [playing])
  useEffect(() => {
    if (!playing) return
    const start = performance.now() - timer.current * 1000
    let frame = 0
    let previous = -1
    const render = (time: number) => {
      const sec = Math.min(duration, (time - start) / 1000)
      timer.current = sec
      setElapsed(sec)
      const index = chapters.findIndex((entry, i) => entry.start <= sec && (chapters[i + 1]?.start ?? Infinity) > sec)
      if (index !== previous) {
        setChapter(index)
        blocks.current[index]?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
        previous = index
      }
      if (sec >= duration) setPlaying(false)
      else frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    return () => cancelAnimationFrame(frame)
  }, [playing])
  const jump = (i: number) => {
    setPlaying(false)
    setChapter(i)
    setElapsed(chapters[i].start)
    timer.current = chapters[i].start
    blocks.current[i]?.scrollIntoView({ block: 'start' })
  }
  const corpusNull = results.corpus_null?.[rules.compatible.toFixed(2)]
  return <div className="page research-page story">
    <h2>Del archivo colonial al corpus <InfoTip label="Cómo recorrer la historia">
      <p>Recorrido de {duration} segundos. También puedes explorar los capítulos a tu ritmo.</p>
    </InfoTip></h2>
    <p className="lead-line">Reproduce la historia o elige un capítulo.</p>
    <div className="research-card story-controls">
      <div className="research-actions">
        <button onClick={() => { if (timer.current >= duration) { timer.current = 0; setElapsed(0) }; setPlaying(!playing) }}>
          {playing ? 'Pausar historia' : elapsed > 0 && elapsed < duration ? 'Continuar historia' : 'Reproducir historia'}
        </button>
        <progress value={elapsed} max={duration} aria-label="Progreso en segundos" />
        <span>{Math.floor(elapsed)} / {duration} s</span>
      </div>
      <nav aria-label="Capítulos">{chapters.map((c, i) => <button key={c.title} aria-current={chapter === i ? 'step' : undefined} onClick={() => jump(i)}>{c.title}</button>)}</nav>
    </div>
    {error && <p role="alert">{error}</p>}
    <section ref={(el) => { blocks.current[0] = el }} className="story-chapter">
      <p className="story-year">1549</p>
      <h3>Los servicios que registró la visita <InfoTip label="Qué conserva el testimonio">
        <p>Los testimonios de los chupaychos distinguen servicios prestados fuera de su territorio, como construir y sembrar en Cuzco, de los servicios locales. El texto conserva una lectura colonial del registro.</p>
      </InfoTip></h3>
      <p className="lead-line">La visita distingue los servicios fuera del territorio de los locales.</p>
      <a href={VISITA}>Consultar la transcripción de la visita</a>
    </section>
    <section ref={(el) => { blocks.current[1] = el }} className="story-chapter">
      <h3>Rojas propone dos bloques <InfoTip label="Cómo se lee la réplica">
        <p>En la ficha de la réplica QU1001, las sumas son {results.motif.reference.block_state.toLocaleString('es-PE')} y {results.motif.reference.block_local.toLocaleString('es-PE')}. Las marcas animadas representan el valor decimal registrado mediante un esquema visual.</p>
      </InfoTip></h3>
      <p className="lead-line">El tejido animado muestra los valores de la réplica.</p>
      {!!reference.length && <Weave cords={reference} progress={playing ? Math.min(1, Math.max(0, (elapsed - chapters[1].start) / (chapters[2].start - chapters[1].start))) : 1} colors={colors} />}
      <a href={ROJAS + '#page=7'}>Ver el modelo de Rojas</a>
    </section>
    <section ref={(el) => { blocks.current[2] = el }} className="story-chapter">
      <h3>El orden de las cuerdas deja una señal</h3>
      <CorpusWall key={playing && chapter === 2 ? 'active' : 'manual'} results={results} colors={colors} onSelect={onSelect} auto={playing && chapter === 2} />
      <div className={chapter === 2 ? 'story-finding active' : 'story-finding'}>
        <h4>{top.quipu_id} · {top.okr_id} · {top.provenance ?? 'procedencia sin registrar'} <InfoTip label="Posición en la corrida">
          <p>Primer candidato de la corrida. Puntaje {top.score.toLocaleString('es-PE', { maximumFractionDigits: 3 })}.</p>
        </InfoTip></h4>
        <p className="lead-line">Puntaje {top.score.toLocaleString('es-PE', { maximumFractionDigits: 3 })}.</p>
        <button onClick={() => onSelect(top.ficha_id)}>Examinar la evidencia</button>
      </div>
      <Alignment reference={ref.hit} candidate={top.hit} label={top.quipu_id} />
    </section>
    <section ref={(el) => { blocks.current[3] = el }} className="story-chapter">
      <h3>¿Qué pasa cuando se destruye el orden? {corpusNull && <InfoTip label="Qué mide la mezcla">
        <p>Con la misma regla, el corpus publicado tiene {corpusNull.real} coincidencias y las permutaciones promedian {corpusNull.null_mean.toLocaleString('es-PE')}. La prueba mide similitud estructural bajo el nulo de cuerdas.</p>
      </InfoTip>}</h3>
      <p className="lead-line">Baraja las cuerdas y observa cómo cambia el puntaje.</p>
      {!!topCords.length && <ShuffleLab cords={topCords} rule={rule} colors={colors} officialMixes={rules.nPerm} auto={playing && chapter === 3} />}
    </section>
  </div>
}
