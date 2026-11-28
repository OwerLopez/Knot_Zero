import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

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

export interface GalaxyData {
  meta: { model: string; final: { loss: number; value_mae: number; color_acc: number }; train_seconds: number; device: string }
  points: GalaxyPoint[]
  neighbors_of_reference: { ficha_id: string; sim: number; rank: number | null }[]
}

const STATUS_COLOR: Record<string, string> = {
  referencia: '#f4d03f',
  compatible_fuerte: '#48c9b0',
  compatible: '#5dade2',
  parecido_no_significativo: '#eb984e',
  no_compatible: '#9a8b7a',
  no_evaluable: '#5a5148',
}

function Points({ data, onHover, onPick }: { data: GalaxyData; onHover: (p: GalaxyPoint | null) => void; onPick: (p: GalaxyPoint) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const center = useMemo(() => {
    const n = data.points.length
    const c = data.points.reduce((a, p) => [a[0] + p.x / n, a[1] + p.y / n, a[2] + p.z / n], [0, 0, 0])
    return c
  }, [data])
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    data.points.forEach((p, i) => {
      const isRef = p.status === 'referencia'
      const s = isRef ? 0.32 : 0.05 + Math.min(p.n, 400) / 4000 + (p.status.startsWith('compatible') ? 0.07 : 0)
      m.compose(new THREE.Vector3(p.x - center[0], p.y - center[1], p.z - center[2]), new THREE.Quaternion(), new THREE.Vector3(s, s, s))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, new THREE.Color(STATUS_COLOR[p.status] ?? '#6b5d4f'))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [data, center])
  const refPoint = data.points.find((p) => p.status === 'referencia')
  return (
    <group>
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, data.points.length]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined) onHover(data.points[e.instanceId]) }}
        onPointerOut={() => onHover(null)}
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.instanceId !== undefined) onPick(data.points[e.instanceId]) }}
      >
        <sphereGeometry args={[1, 14, 12]} />
        <meshStandardMaterial roughness={0.35} metalness={0.1} />
      </instancedMesh>
      {refPoint && (
        <Html position={[refPoint.x - center[0], refPoint.y - center[1] + 0.9, refPoint.z - center[2]]} center distanceFactor={10}>
          <div className="tag3d" style={{ borderColor: '#f4d03f' }}><b style={{ color: '#f4d03f' }}>Huánuco</b></div>
        </Html>
      )}
    </group>
  )
}

export default function Galaxy({ onSelect }: { onSelect: (fichaId: string) => void }) {
  const [data, setData] = useState<GalaxyData | null>(null)
  const [hover, setHover] = useState<GalaxyPoint | null>(null)
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/galaxy.json`).then((r) => r.json()).then(setData).catch(() => setData(null))
  }, [])
  if (!data) return <div className="center">Cargando galaxia Quipu2Vec…</div>
  return (
    <div className="galaxy">
      <div className="scene">
        <Canvas camera={{ position: [0, 0, 13], fov: 50 }} dpr={[1, 2]}>
          <color attach="background" args={['#0b0a09']} />
          <ambientLight intensity={1.1} />
          <pointLight position={[10, 10, 10]} intensity={60} />
          <Points data={data} onHover={setHover} onPick={(p) => p.rank && onSelect(p.ficha_id)} />
          <OrbitControls makeDefault enableDamping autoRotate autoRotateSpeed={0.4} />
        </Canvas>
        <div className="scene-hud">
          {hover ? (
            <>
              <b>{hover.quipu_id}</b> {hover.okr_id} · {hover.provenance ?? 'procedencia desconocida'} · similitud con Huánuco{' '}
              <b>{hover.sim_ref.toFixed(3)}</b>
              {hover.rank && <> · QuipuBLAST #{hover.rank} ({hover.score?.toFixed(3)})</>}
            </>
          ) : (
            <span className="muted">Cada punto es una ficha; cercanía = estructura parecida según Quipu2Vec. Clic para abrir su gemelo 3D.</span>
          )}
        </div>
      </div>
      <aside className="panel">
        <h2>Galaxia Quipu2Vec</h2>
        <p className="muted small">
          Transformer autosupervisado (estilo BERT) entrenado en {data.meta.device === 'cuda' ? 'GPU' : 'CPU'} en {data.meta.train_seconds}s:
          aprende a reconstruir valores y colores ocultos. Es una señal <b>secundaria</b>: el ranking oficial lo decide QuipuBLAST
          con sus pruebas de azar.
        </p>
        <div className="legend col">
          {Object.entries(STATUS_COLOR).map(([k, c]) => (
            <span key={k}><i style={{ background: c }} />{k.replace(/_/g, ' ')}</span>
          ))}
        </div>
        <h3>Vecinos de Huánuco</h3>
        <table className="rank">
          <thead><tr><th>Ficha</th><th>Similitud</th><th>QuipuBLAST</th></tr></thead>
          <tbody>
            {data.neighbors_of_reference.slice(0, 12).map((n) => (
              <tr key={n.ficha_id} onClick={() => n.rank && onSelect(n.ficha_id)}>
                <td>{n.ficha_id.replace('#1', '')}</td><td>{n.sim.toFixed(3)}</td><td>{n.rank ? `#${n.rank}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </aside>
    </div>
  )
}
