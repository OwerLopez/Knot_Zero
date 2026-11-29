import InfoTip from './InfoTip'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera } from '@react-three/drei'
import type { Group } from 'three'
import type { CordRow } from '../lib/types'
import type { Rule } from '../lib/engine'
import type { EngineEvent, EngineRequest } from '../lib/engine.worker'
import { patternColors, type ColorMap } from '../lib/colors'

type Sample = Extract<EngineEvent, { kind: 'shuffle' }>
const spanish = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 4 })

function MovingCord({ index, from, extent, color, length }: {
  index: number; from: number; extent: number; color: string; length: number
}) {
  const group = useRef<Group>(null)
  const target = (index / Math.max(1, extent - 1) - 0.5) * 12
  useFrame((_, delta) => {
    if (!group.current) return
    const distance = target - group.current.position.x
    group.current.position.x += distance * (1 - Math.exp(-12 * delta))
    group.current.position.z += (Math.abs(distance) * 0.28 - group.current.position.z) * (1 - Math.exp(-8 * delta))
  })
  return <group ref={group} position={[(from / Math.max(1, extent - 1) - 0.5) * 12, 0.9, 0]}>
    <mesh position={[0, -length / 2, 0]}><cylinderGeometry args={[0.018, 0.018, length, 5]} /><meshBasicMaterial color={color} /></mesh>
  </group>
}

function ShuffleCamera() {
  const size = useThree((state) => state.size)
  return <OrthographicCamera makeDefault position={[0, 0, 10]} zoom={Math.min(size.width / 13, size.height / 3)} />
}

export default function ShuffleLab({ cords, rule, colors, officialMixes, initial = 99, auto = false }: {
  cords: CordRow[]; rule: Rule; colors: ColorMap; officialMixes: number; initial?: number; auto?: boolean
}) {
  const [sample, setSample] = useState<Sample | null>(null)
  const [error, setError] = useState('')
  const [samples, setSamples] = useState(initial)
  const [seed, setSeed] = useState(0)
  const worker = useRef<Worker | null>(null)
  const [loading, setLoading] = useState(false)
  const [gl] = useState(() => {
    try {
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('webgl2')
      context?.getExtension('WEBGL_lose_context')?.loseContext()
      return Boolean(context)
    } catch { return false }
  })
  useEffect(() => () => worker.current?.terminate(), [])
  const cancel = useCallback(() => { worker.current?.terminate(); worker.current = null; setLoading(false) }, [])
  const start = useCallback(() => {
    cancel()
    setError('')
    setSample(null)
    setLoading(true)
    const nextSeed = crypto.getRandomValues(new Uint32Array(1))[0]
    setSeed(nextSeed)
    const w = new Worker(new URL('../lib/engine.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onmessage = ({ data }: MessageEvent<EngineEvent>) => {
      if (data.kind === 'shuffle') {
        setSample(data)
        if (data.done === data.samples) cancel()
      }
      if (data.kind === 'error') { setError(data.message); cancel() }
    }
    w.onerror = () => { setError('El motor del navegador no pudo completar el barajado.'); cancel() }
    const req: EngineRequest = { kind: 'shuffle', cords, rule, samples, seed: nextSeed }
    w.postMessage(req)
  }, [cancel, cords, rule, samples])
  const autoRan = useRef(false)
  useEffect(() => {
    if (auto && !autoRan.current) { autoRan.current = true; start() }
  }, [auto, start])
  const order = sample?.order ?? cords.map((_, i) => i)
  const targets = Array<number>(cords.length)
  order.forEach((id, i) => { targets[id] = i })
  const tallest = Math.max(1, ...cords.map((c) => Math.log1p(c.value ?? 0)))
  const bins = sample?.bins ?? Array<number>(20).fill(0)
  const max = Math.max(1, ...bins)
  return <section className="research-card shuffle-lab">
    <h2>Prueba de azar en vivo <InfoTip label="Qué conserva cada mezcla">
      <p>Los tamaños de grupo quedan fijos. Cada cuerda conserva unidos su valor, color y subsidiarias. El escáner vuelve a buscar la mejor ventana después de cada mezcla.</p>
    </InfoTip></h2>
    <p className="lead-line">Compara el puntaje real con el obtenido al barajar las cuerdas.</p>
    <div className="research-actions">
      <label>Mezclas <select value={samples} disabled={loading} onChange={(e) => setSamples(+e.target.value)}>
        {[...new Set([initial, 99, 499, 999, officialMixes])].sort((a, b) => a - b).map((n) =>
          <option value={n} key={n}>{n.toLocaleString('es-PE')}</option>
        )}
      </select></label>
      <button onClick={start} disabled={loading}>Barajar</button>
      {loading && <button onClick={cancel}>Detener</button>}
    </div>
    {gl ? <div className="shuffle-canvas"><Canvas dpr={1} gl={{ antialias: true }} fallback={<p>La visualización 3D requiere WebGL.</p>}>
      <ShuffleCamera />
      {cords.map((cord, i) => <MovingCord key={cord.cord_id} index={targets[i]} from={i} extent={cords.length}
        length={cord.known ? 0.35 + 1.55 * Math.log1p(cord.value ?? 0) / tallest : 0.28}
        color={patternColors(cord.color, colors)[0]} />)}
    </Canvas></div> : <div className="shuffle-fallback" aria-hidden="true">{order.map((i) => <i key={i} style={{ background: patternColors(cords[i].color, colors)[0] }} />)}</div>}
    <svg className="shuffle-hist" viewBox="0 0 420 98" role="img" aria-label="Histograma de puntajes barajados. El eje horizontal va de cero a uno.">
      {bins.map((n, i) => <rect key={i} x={10 + i * 20} y={75 - n / max * 62} width="17" height={n / max * 62} fill="#7dab9f"><title>{`${i / 20}–${(i + 1) / 20}: ${n}`}</title></rect>)}
      {sample && <line x1={10 + sample.observed * 400} x2={10 + sample.observed * 400} y1="8" y2="78" stroke="#f3cf73" strokeWidth="2"><title>Puntaje original</title></line>}
      <text x="10" y="93" fill="currentColor">0</text><text x="207" y="93" fill="currentColor">0,5</text><text x="403" y="93" fill="currentColor">1</text>
    </svg>
    {error && <p role="alert">{error}</p>}
    <p role="status">{sample ? `${sample.done}/${sample.samples} mezclas · ${sample.eligible} elegibles · ${sample.exceed} igualan o superan el original · semilla ${seed}` : loading ? 'Iniciando simulación…' : 'El histograma se actualiza durante la simulación.'}</p>
    {sample && <p>Original <b>{spanish.format(sample.observed)}</b> · Última mezcla <b>{sample.latest === null ? 'no evaluable' : spanish.format(sample.latest)}</b>
      {sample.done === sample.samples && <> · p Monte Carlo <b>{spanish.format((1 + sample.exceed) / (sample.done + 1))}</b></>}</p>}
  </section>
}
