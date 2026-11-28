import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { Bounds, Html, OrbitControls } from '@react-three/drei'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { patternColors, ROLE_COLORS, type ColorMap } from '../lib/colors'
import type { CordRow, Hit } from '../lib/types'

const CORD_LEN = 12
const SEG = 0.6
const KNOT_R = 0.17
const GROUP_GAP = 1.6

type Role = keyof typeof ROLE_COLORS
interface Layout {
  x: number[]
  width: number
}

function layoutCords(cords: CordRow[]): Layout {
  const x: number[] = []
  let cur = 0
  cords.forEach((c, i) => {
    if (i > 0) cur += c.group !== cords[i - 1].group ? 1 + GROUP_GAP : 1
    x.push(cur)
  })
  return { x, width: cur }
}

/** Nudos según el sistema decimal posicional del quipu: unidades abajo, potencias de 10 hacia arriba. */
function knotPositions(value: number): { y: number; long: boolean; turns: number }[] {
  const out: { y: number; long: boolean; turns: number }[] = []
  const digits = String(Math.trunc(value)).split('').reverse().map(Number)
  digits.forEach((d, level) => {
    if (d === 0) return
    const centerY = -CORD_LEN + 1.6 + level * 2.1
    if (level === 0) {
      out.push({ y: centerY, long: true, turns: d })
      return
    }
    for (let k = 0; k < d; k++) out.push({ y: centerY + (k - (d - 1) / 2) * KNOT_R * 2.05, long: false, turns: 1 })
  })
  return out
}

function roleOf(pos: number, hit: Hit | null): Role | null {
  if (!hit) return null
  const roles: Role[] = ['A1', 'B1', 'A2', 'B2']
  for (let i = 0; i < 4; i++) {
    const [a, b] = hit.group_positions[i]
    if (pos >= a && pos <= b) return roles[i]
  }
  if (hit.c_positions && hit.c_positions.includes(pos)) return 'C'
  return null
}

interface Instances {
  matrices: THREE.Matrix4[]
  colors: THREE.Color[]
  owner: number[]
}

function useInstanced(ref: React.RefObject<THREE.InstancedMesh | null>, inst: Instances) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    inst.matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, inst.colors[i])
    })
    mesh.count = inst.matrices.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [ref, inst])
}

function Pendants({
  cords, layout, colorMap, hit, onHover,
}: {
  cords: CordRow[]
  layout: Layout
  colorMap: ColorMap
  hit: Hit | null
  onHover: (c: CordRow | null) => void
}) {
  const segRef = useRef<THREE.InstancedMesh>(null)
  const knotRef = useRef<THREE.InstancedMesh>(null)
  const ghostRef = useRef<THREE.InstancedMesh>(null)

  const { segs, knots, ghosts } = useMemo(() => {
    const segs: Instances = { matrices: [], colors: [], owner: [] }
    const knots: Instances = { matrices: [], colors: [], owner: [] }
    const ghosts: Instances = { matrices: [], colors: [], owner: [] }
    const q = new THREE.Quaternion()
    cords.forEach((c, i) => {
      const x = layout.x[i]
      const cols = patternColors(c.color, colorMap)
      const target = c.known ? segs : ghosts
      const nSeg = Math.ceil(CORD_LEN / SEG)
      for (let s = 0; s < nSeg; s++) {
        const y = -SEG / 2 - s * SEG
        target.matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, 0), q, new THREE.Vector3(1, SEG, 1)))
        target.colors.push(new THREE.Color(cols[s % cols.length]))
        target.owner.push(i)
      }
      if (c.known && c.value) {
        for (const k of knotPositions(c.value)) {
          const sy = k.long ? Math.max(1.2, 0.55 * k.turns) : 1
          knots.matrices.push(new THREE.Matrix4().compose(new THREE.Vector3(x, k.y, 0), q, new THREE.Vector3(1.25, sy, 1.25)))
          knots.colors.push(new THREE.Color(cols[0]).multiplyScalar(0.8))
          knots.owner.push(i)
        }
      }
    })
    return { segs, knots, ghosts }
  }, [cords, layout, colorMap])

  useInstanced(segRef, segs)
  useInstanced(knotRef, knots)
  useInstanced(ghostRef, ghosts)

  const hover = (inst: Instances) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.instanceId !== undefined) onHover(cords[inst.owner[e.instanceId]])
  }

  return (
    <group>
      <instancedMesh ref={segRef} args={[undefined, undefined, Math.max(segs.matrices.length, 1)]}
        onPointerMove={hover(segs)} onPointerOut={() => onHover(null)}>
        <cylinderGeometry args={[0.13, 0.13, 1, 8]} />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={ghostRef} args={[undefined, undefined, Math.max(ghosts.matrices.length, 1)]}
        onPointerMove={hover(ghosts)} onPointerOut={() => onHover(null)}>
        <cylinderGeometry args={[0.13, 0.13, 1, 8]} />
        <meshStandardMaterial transparent opacity={0.18} roughness={1} />
      </instancedMesh>
      <instancedMesh ref={knotRef} args={[undefined, undefined, Math.max(knots.matrices.length, 1)]}
        onPointerMove={hover(knots)} onPointerOut={() => onHover(null)}>
        <sphereGeometry args={[KNOT_R, 10, 8]} />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
      {cords.map((c, i) =>
        c.subsidiaries > 0 ? (
          <mesh key={`s${i}`} position={[layout.x[i] + 0.45, -3.2, 0]} rotation={[0, 0, 0.35]}>
            <cylinderGeometry args={[0.07, 0.07, 3, 6]} />
            <meshStandardMaterial color="#5f8fb4" />
          </mesh>
        ) : null,
      )}
      {hit && <Highlights cords={cords} layout={layout} hit={hit} />}
    </group>
  )
}

function Highlights({ cords, layout, hit }: { cords: CordRow[]; layout: Layout; hit: Hit }) {
  const blocks: { role: Role; a: number; b: number; sum: number | null }[] = (['A1', 'B1', 'A2', 'B2'] as Role[]).map(
    (role, i) => ({
      role, a: hit.group_positions[i][0], b: hit.group_positions[i][1],
      sum: hit.known_sums[role as 'A1'],
    }),
  )
  if (hit.c_positions) {
    hit.c_positions.forEach((p, i) =>
      blocks.push({ role: 'C', a: p, b: p, sum: hit.known_sums[i === 0 ? 'C1' : 'C2'] }),
    )
  }
  return (
    <group>
      {blocks.map((bl, i) => {
        const x0 = layout.x[bl.a] - 0.45
        const x1 = layout.x[bl.b] + 0.45
        const cx = (x0 + x1) / 2
        const w = x1 - x0
        const missing = cords.slice(bl.a, bl.b + 1).some((c) => !c.known)
        return (
          <group key={i}>
            <mesh position={[cx, -CORD_LEN / 2, -0.4]}>
              <planeGeometry args={[w, CORD_LEN + 0.6]} />
              <meshBasicMaterial color={ROLE_COLORS[bl.role]} transparent opacity={0.13} />
            </mesh>
            <mesh position={[cx, 1.1, 0]}>
              <boxGeometry args={[w, 0.12, 0.12]} />
              <meshBasicMaterial color={ROLE_COLORS[bl.role]} />
            </mesh>
            <Html position={[cx, 2.1, 0]} center distanceFactor={18} zIndexRange={[10, 0]}>
              <div className="tag3d" style={{ borderColor: ROLE_COLORS[bl.role] }}>
                <b style={{ color: ROLE_COLORS[bl.role] }}>{bl.role}</b>
                <span>{bl.sum === null ? '?' : `${missing ? '≥' : ''}${bl.sum}`}</span>
              </div>
            </Html>
          </group>
        )
      })}
    </group>
  )
}

export default function QuipuScene({
  cords, colorMap, hit,
}: {
  cords: CordRow[]
  colorMap: ColorMap
  hit: Hit | null
}) {
  const layout = useMemo(() => layoutCords(cords), [cords])
  const [hovered, setHovered] = useState<CordRow | null>(null)
  return (
    <div className="scene">
      <Canvas camera={{ position: [0, -4, 40], fov: 40 }} dpr={[1, 2]}>
        <color attach="background" args={['#0f0d0b']} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[10, 20, 25]} intensity={1.4} />
        <directionalLight position={[-15, -10, 10]} intensity={0.4} />
        <Bounds fit clip observe margin={1.08} key={cords.length + (hit?.window ?? -1)}>
          <group position={[-layout.width / 2, CORD_LEN / 2, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[layout.width / 2, 0.15, 0]}>
              <cylinderGeometry args={[0.24, 0.24, layout.width + 2.5, 12]} />
              <meshStandardMaterial color="#c9b79c" roughness={0.9} />
            </mesh>
            <Pendants cords={cords} layout={layout} colorMap={colorMap} hit={hit} onHover={setHovered} />
          </group>
        </Bounds>
        <OrbitControls makeDefault enableDamping />
      </Canvas>
      <div className="scene-hud">
        {hovered ? (
          <>
            <b>Cuerda {hovered.pos + 1}</b> · grupo {hovered.group + 1} · color {hovered.color ?? '—'} ·{' '}
            {hovered.known ? <>valor <b>{hovered.value}</b></> : <i>valor ausente (no es cero)</i>}
            {hovered.subsidiaries > 0 && <> · {hovered.subsidiaries} subsidiaria(s)</>}
            {hit && roleOf(hovered.pos, hit) && <> · rol <b>{roleOf(hovered.pos, hit)}</b></>}
          </>
        ) : (
          <span className="muted">Arrastra para rotar · rueda para acercar · pasa el cursor sobre una cuerda</span>
        )}
      </div>
    </div>
  )
}
