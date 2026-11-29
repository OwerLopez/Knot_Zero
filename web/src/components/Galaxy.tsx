import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { Html, Line, OrbitControls } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { pct } from '../lib/rules'
import InfoTip from './InfoTip'

export interface GalaxyPoint {
  ficha_id: string
  quipu_id: string
  okr_id: string | null
  provenance: string | null
  x: number
  y: number
  z: number
  sim_ref: number
  n: number
  status: string
  score: number | null
  rank: number | null
}

interface Evaluation {
  heldout_fichas: number; masked_values: number; masked_colors: number
  value_mae: number; value_mae_baseline_median: number; color_acc: number; color_acc_baseline_majority: number
}
export interface GalaxyData {
  meta: {
    model: string; final: { loss: number; value_mae: number; color_acc: number }; train_seconds: number; device: string
    config?: { mask_prob?: number }
    evaluation?: Evaluation
    agreement_with_quipublast?: { spearman_sim_vs_score: number; spearman_p: number; n: number; top25_overlap: number } | null
  }
  points: GalaxyPoint[]
  neighbors_of_reference: { ficha_id: string; sim: number; rank: number | null }[]
}

const STATUS: Record<string, { color: string; label: string }> = {
  referencia: { color: '#f2c14e', label: 'Huánuco (referencia)' },
  compatible_fuerte: { color: '#4fb39a', label: 'Compatible fuerte' },
  compatible: { color: '#5d9fd6', label: 'Compatible' },
  parecido_no_significativo: { color: '#e08a4a', label: 'Parecido, no significativo' },
  no_compatible: { color: '#8c8478', label: 'No compatible' },
  no_evaluable: { color: '#4f4b47', label: 'No evaluable' },
}
const N_NEIGHBORS = 12

function Points({ data, hidden, onHover, onPick, center, hovered }: {
  data: GalaxyData; hidden: Set<string>; center: [number, number, number]; hovered: GalaxyPoint | null
  onHover: (p: GalaxyPoint | null) => void; onPick: (p: GalaxyPoint) => void
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    data.points.forEach((p, i) => {
      const isRef = p.status === 'referencia'
      const off = hidden.has(p.status)
      // tamaño ∝ raíz del número de cuerdas (área ∝ cuerdas)
      let s = isRef ? 0.34 : 0.06 + Math.sqrt(Math.min(p.n, 600)) * 0.009
      if (p === hovered) s *= 1.8
      if (off) s = 0.0001
      m.compose(new THREE.Vector3(p.x - center[0], p.y - center[1], p.z - center[2]), q, new THREE.Vector3(s, s, s))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new THREE.Color(STATUS[p.status]?.color ?? '#6b5d4f'))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [data, center, hidden, hovered])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, data.points.length]}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined && !hidden.has(data.points[e.instanceId].status)) onHover(data.points[e.instanceId]) }}
      onPointerOut={() => onHover(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined) onPick(data.points[e.instanceId]) }}>
      <sphereGeometry args={[1, 18, 14]} />
      <meshStandardMaterial roughness={0.35} metalness={0.05} emissiveIntensity={0.25} />
    </instancedMesh>
  )
}

export default function Galaxy({ onSelect }: { onSelect: (fichaId: string) => void }) {
  const [data, setData] = useState<GalaxyData | null>(null)
  const [error, setError] = useState(false)
  const [hover, setHover] = useState<GalaxyPoint | null>(null)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [links, setLinks] = useState(true)
  const [spin, setSpin] = useState(true)
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/galaxy.json`, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(); return r.json() }).then(setData).catch(() => setError(true))
  }, [])
  const center = useMemo<[number, number, number]>(() => {
    if (!data) return [0, 0, 0]
    const n = data.points.length
    return data.points.reduce<[number, number, number]>((a, p) => [a[0] + p.x / n, a[1] + p.y / n, a[2] + p.z / n], [0, 0, 0])
  }, [data])
  const byId = useMemo(() => new Map(data?.points.map((p) => [p.ficha_id, p]) ?? []), [data])
  const refPoint = data?.points.find((p) => p.status === 'referencia')
  const pos = (p: GalaxyPoint): [number, number, number] => [p.x - center[0], p.y - center[1], p.z - center[2]]
  const top5 = useMemo(() => data?.points.filter((p) => p.rank !== null && p.rank <= 5).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)) ?? [], [data])
  const neighbors = useMemo(() => data?.neighbors_of_reference.slice(0, N_NEIGHBORS).map((n) => byId.get(n.ficha_id)).filter((p): p is GalaxyPoint => !!p) ?? [], [data, byId])
  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    data?.points.forEach((p) => { c[p.status] = (c[p.status] ?? 0) + 1 })
    return c
  }, [data])

  if (error) return <div className="center" role="alert">No se encontró galaxy.json. Ejecuta «knotzero embed» para generarlo.</div>
  if (!data) return <div className="center" role="status">Cargando la galaxia Quipu2Vec…</div>
  const ev = data.meta.evaluation
  const ag = data.meta.agreement_with_quipublast
  const mask = data.meta.config?.mask_prob
  const toggle = (k: string) => setHidden((h) => { const n = new Set(h); if (n.has(k)) n.delete(k); else n.add(k); return n })
  return (
    <div className="galaxy">
      <div className="scene">
        <Canvas frameloop={spin ? "always" : "demand"} camera={{ position: [0, 0, 14], fov: 50 }} dpr={[1, 1.5]}>
          <color attach="background" args={['#101219']} />
          <fog attach="fog" args={['#101219', 16, 34]} />
          <ambientLight intensity={1.0} />
          <pointLight position={[10, 10, 10]} intensity={70} />
          <pointLight position={[-10, -6, 4]} intensity={25} color="#c13a52" />
          <Points data={data} hidden={hidden} center={center} hovered={hover} onHover={(p) => { setHover(p); if (p) setSpin(false) }}
            onPick={(p) => (p.rank || p.status === 'referencia') && onSelect(p.ficha_id)} />
          {links && refPoint && neighbors.map((p) => (
            <Line key={p.ficha_id} points={[pos(refPoint), pos(p)]} color="#f2c14e" lineWidth={1} transparent opacity={0.45} dashed dashSize={0.15} gapSize={0.1} />
          ))}
          {refPoint && (
            <Html position={pos(refPoint)} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none', transform: 'translateY(-24px)' }}>
              <div className="galaxy-label ref">Huánuco 1549</div>
            </Html>
          )}
          {top5.filter((p) => !hidden.has(p.status)).map((p) => (
            <Html key={p.ficha_id} position={pos(p)} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none', transform: 'translateY(-18px)' }}>
              <div className="galaxy-label top">#{p.rank} {p.quipu_id}</div>
            </Html>
          ))}
          <OrbitControls makeDefault enableDamping autoRotate={spin} autoRotateSpeed={0.35} minDistance={4} maxDistance={30} zoomToCursor />
        </Canvas>
        <div className="scene-tools" role="toolbar" aria-label="Controles de la galaxia">
          <button className={links ? 'on' : ''} aria-pressed={links} onClick={() => setLinks((x) => !x)}>Vecinos de Huánuco</button>
          <button className={spin ? 'on' : ''} aria-pressed={spin} onClick={() => setSpin((x) => !x)}>Girar</button>
        </div>
        <div className="scene-hud">
          {hover ? (
            <>
              <b>{hover.quipu_id}</b> {hover.okr_id} · {hover.provenance ?? 'procedencia desconocida'} · {hover.n} cuerdas ·
              parecido según la IA <b>{hover.sim_ref.toFixed(2)}</b> ·{' '}
              {hover.rank ? <>QuipuBLAST: puesto <b>#{hover.rank}</b>, {STATUS[hover.status]?.label.toLowerCase()}</> : STATUS[hover.status]?.label}
              {(hover.rank || hover.status === 'referencia') && <> · clic para abrirla</>}
            </>
          ) : (
            <span className="muted">Cada esfera es un quipu. Pasa el cursor para ver cuál es; arrastra para girar, rueda para acercar.</span>
          )}
        </div>
      </div>
      <aside className="panel">
        <h2>Galaxia de quipus <InfoTip label="Cómo leer la galaxia" wide>
          <p><b>Cada esfera es una ficha</b> del corpus ({data.points.length} en total). Su tamaño crece con el número de cuerdas.</p>
          <p><b>La distancia es parecido.</b> Una red neuronal (Quipu2Vec) leyó sólo la secuencia de valores, colores y grupos de cada quipu, sin saber nada de Huánuco, y acercó los que tienen estructura parecida. Los ejes no tienen unidades.</p>
          <p><b>El color es el veredicto de QuipuBLAST</b>, el método estadístico. Así se ve si la IA y la estadística coinciden.</p>
          <p><b>Las líneas doradas</b> unen a Huánuco con sus {N_NEIGHBORS} vecinos más cercanos según la IA.</p>
        </InfoTip></h2>
        <p className="lead-line">La cercanía entre esferas muestra el parecido según Quipu2Vec.</p>
        <div className="filter-chips" role="group" aria-label="Mostrar u ocultar por veredicto">
          {Object.entries(STATUS).map(([k, s]) => (
            <button key={k} className={hidden.has(k) ? 'off' : ''} aria-pressed={!hidden.has(k)} onClick={() => toggle(k)}>
              <i style={{ background: s.color }} />{s.label} <span className="muted">{counts[k] ?? 0}</span>
            </button>
          ))}
        </div>

        <h3>¿Qué tan bien aprendió la IA? <InfoTip label="Cómo se evaluó Quipu2Vec" wide>
          {ev ? <>
            <p>Se ocultó {mask === undefined ? 'parte de las cuerdas' : `el ${pct(mask)} de las cuerdas`} de {ev.heldout_fichas} fichas que la red nunca vio al entrenar, y se le pidió reconstruirlas.</p>
            <p>Las líneas base son adivinar siempre el valor mediano y el color más común. La IA es una señal secundaria: el ranking
              oficial lo decide QuipuBLAST con sus pruebas de azar.</p>
          </> : <p>Ejecuta «knotzero embed» para obtener la evaluación con fichas reservadas.</p>}
        </InfoTip></h3>
        {ev ? (
          <>
            <p className="lead-line">Reconstrucción de valores y colores en fichas reservadas.</p>
            <div className="kpis">
              <div><span>Error de valor (log)</span><b>{ev.value_mae.toFixed(2)}</b><small className="muted"> vs {ev.value_mae_baseline_median.toFixed(2)} al azar</small></div>
              <div><span>Acierto de color</span><b>{Math.round(ev.color_acc * 100)} %</b><small className="muted"> vs {Math.round(ev.color_acc_baseline_majority * 100)} %</small></div>
              {ag && <div><span>Acuerdo con QuipuBLAST</span><b>ρ {ag.spearman_sim_vs_score.toFixed(2)}</b><small className="muted"> {ag.top25_overlap}/25 vecinos en el top 25</small></div>}
            </div>
          </>
        ) : (
          <p className="lead-line">
            Métricas de entrenamiento: error de valor {data.meta.final.value_mae.toFixed(2)}, acierto de color {Math.round(data.meta.final.color_acc * 100)} %.
          </p>
        )}

        <h3>Vecinos de Huánuco según la IA</h3>
        <table className="rank">
          <thead><tr><th>Ficha</th><th>Parecido IA</th><th>Puesto QuipuBLAST</th></tr></thead>
          <tbody>
            {data.neighbors_of_reference.slice(0, N_NEIGHBORS).map((n) => (
              <tr key={n.ficha_id} onClick={() => n.rank && onSelect(n.ficha_id)} onMouseEnter={() => setHover(byId.get(n.ficha_id) ?? null)} onMouseLeave={() => setHover(null)}>
                <td>{n.ficha_id.replace('#1', '')}</td><td>{n.sim.toFixed(3)}</td><td>{n.rank ? `#${n.rank}` : 'no evaluable'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </aside>
    </div>
  )
}
