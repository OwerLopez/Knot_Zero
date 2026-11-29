import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, Environment, Html, Lightformer, OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { EffectComposer, N8AO, Vignette, Bloom, SMAA } from '@react-three/postprocessing'
import RealisticPendants from './RealisticPendants'
import { feltTexture, fiberTexture } from '../lib/fiber'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
  cords, layout, colorMap, hit, offset, onHover,
}: {
  cords: CordRow[]
  layout: Layout
  colorMap: ColorMap
  hit: Hit | null
  offset: number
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
      {hit && <Highlights cords={cords} layout={layout} hit={hit} offset={offset} />}
    </group>
  )
}

function Highlights({ cords, layout, hit, offset, planes = true }: { cords: CordRow[]; layout: Layout; hit: Hit; offset: number; planes?: boolean }) {
  const blocks: { role: Role; a: number; b: number; sum: number | null }[] = (['A1', 'B1', 'A2', 'B2'] as Role[]).map(
    (role, i) => ({
      role, a: hit.group_positions[i][0], b: hit.group_positions[i][1],
      sum: hit.known_sums[role as 'A1'],
    }),
  )
  const cLabel = hit.c_positions
    ? `${hit.known_sums.C1 ?? '?'} · ${hit.known_sums.C2 ?? '?'}`
    : null
  if (hit.c_positions) {
    const [p1, p2] = hit.c_positions
    blocks.push({ role: 'C', a: p1, b: p2, sum: null })
  }
  return (
    <group>
      {blocks.map((bl, i) => {
        const a = bl.a - offset
        const b = bl.b - offset
        if (a < 0 || b >= cords.length) return null
        const x0 = layout.x[a] - 0.45
        const x1 = layout.x[b] + 0.45
        const cx = (x0 + x1) / 2
        const w = x1 - x0
        const missing = cords.slice(a, b + 1).some((c) => !c.known)
        return (
          <group key={i}>
            {planes && <mesh position={[cx, -CORD_LEN / 2, -0.7]}>
              <planeGeometry args={[w, CORD_LEN + 0.6]} />
              <meshBasicMaterial color={ROLE_COLORS[bl.role]} transparent opacity={0.07} depthWrite={false} />
            </mesh>}
            <mesh position={[cx, 1.1, 0]}>
              <boxGeometry args={[w, 0.1, 0.1]} />
              <meshBasicMaterial color={ROLE_COLORS[bl.role]} toneMapped={false} />
            </mesh>
            <Html position={[cx, 2.1, 0]} center zIndexRange={[2, 0]} style={{ pointerEvents: 'none' }}>
              <div className="tag3d" style={{ borderColor: ROLE_COLORS[bl.role] }}>
                <b style={{ color: ROLE_COLORS[bl.role] }}>{bl.role}</b>
                <span>{bl.role === 'C' ? cLabel : bl.sum === null ? '?' : `${missing ? '≥' : ''}${bl.sum}`}</span>
              </div>
            </Html>
          </group>
        )
      })}
    </group>
  )
}


/** Teléfonos, equipos con pocos núcleos o «reducir movimiento»: sin sombras ni posproceso, dpr 1. */
function isLowPower(): boolean {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  return Boolean(coarse || reduced || (navigator.hardwareConcurrency ?? 8) <= 4)
}

type View = 'fit' | 'front' | 'angle' | 'side' | 'in' | 'out'
export interface RigHandle { go: (v: View) => void }

/**
 * Encuadre propio: calcula la distancia que hace caber el quipu completo (ancho y alto) en el
 * campo de visión de la cámara y anima hacia vistas predefinidas. Reemplaza a <Bounds>, que
 * re-encuadraba por su cuenta y peleaba con OrbitControls al rotar o hacer zoom.
 */
const CameraRig = forwardRef<RigHandle, { width: number; height: number; fitKey: string; autoRotate: boolean }>(
  function CameraRig({ width, height, fitKey, autoRotate }, ref) {
    const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
    const size = useThree((s) => s.size)
    const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
    const invalidate = useThree((s) => s.invalidate)
    const anim = useRef<number>(0)
    const fitDistance = useCallback(() => {
      const v = THREE.MathUtils.degToRad(camera.fov) / 2
      const aspect = size.width / Math.max(1, size.height)
      const byH = (height / 2) / Math.tan(v)
      const byW = (width / 2) / (Math.tan(v) * aspect)
      return Math.max(byH, byW) * 1.15 + 1.5
    }, [camera.fov, size.width, size.height, width, height])

    const fly = useCallback((pos: THREE.Vector3, target = new THREE.Vector3(0, -0.5, 0)) => {
      cancelAnimationFrame(anim.current)
      const from = camera.position.clone()
      const fromT = controls ? controls.target.clone() : new THREE.Vector3()
      const t0 = performance.now()
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / 650)
        const e = 1 - Math.pow(1 - k, 3)
        camera.position.lerpVectors(from, pos, e)
        if (controls) { controls.target.lerpVectors(fromT, target, e); controls.update() } else camera.lookAt(target)
        invalidate()
        if (k < 1) anim.current = requestAnimationFrame(step)
      }
      anim.current = requestAnimationFrame(step)
    }, [camera, controls, invalidate])

    const go = useCallback((v: View) => {
      const d = fitDistance()
      const target = controls ? controls.target.clone() : new THREE.Vector3(0, -0.5, 0)
      if (v === 'fit' || v === 'front') return fly(new THREE.Vector3(0, -0.5, d))
      if (v === 'angle') return fly(new THREE.Vector3(-d * 0.42, d * 0.22, d * 0.88))
      if (v === 'side') return fly(new THREE.Vector3(d * 0.92, 0.8, d * 0.38))
      const dir = camera.position.clone().sub(target)
      const len = THREE.MathUtils.clamp(dir.length() * (v === 'in' ? 0.7 : 1.4), 3, d * 3)
      fly(target.clone().add(dir.setLength(len)), target)
    }, [fitDistance, fly, camera, controls])

    useImperativeHandle(ref, () => ({ go }), [go])
    useEffect(() => {
      // encuadre inicial inmediato (sin animación) y cada vez que cambia el contenido
      const d = fitDistance()
      camera.position.set(0, -0.5, d)
      camera.near = 0.1
      camera.far = d * 10
      camera.updateProjectionMatrix()
      if (controls) {
        controls.target.set(0, -0.5, 0)
        controls.minDistance = 3
        controls.maxDistance = d * 3
        controls.update()
      }
      invalidate()
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fitKey, controls])
    useEffect(() => { if (controls) controls.autoRotate = autoRotate }, [controls, autoRotate])
    useEffect(() => () => cancelAnimationFrame(anim.current), [])
    return null
  },
)

export default function QuipuScene({
  cords, colorMap, hit, offset = 0,
}: {
  cords: CordRow[]
  colorMap: ColorMap
  hit: Hit | null
  /** posición del primer colgante mostrado (vista enfocada en la coincidencia) */
  offset?: number
}) {
  const layout = useMemo(() => layoutCords(cords), [cords])
  const [hovered, setHovered] = useState<CordRow | null>(null)
  const realistic = cords.length <= 240
  const felt = useMemo(() => feltTexture(), [])
  const primary = useMemo(() => {
    const w = layout.width + 2.5
    const pts = [-1.25, w * 0.25, w * 0.5, w * 0.75, w - 1.25].map(
      (x, i) => new THREE.Vector3(x, 0.15 + Math.sin(i * 1.7) * 0.06, 0),
    )
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, 0.24, 12, false)
  }, [layout.width])
  const primaryTex = useMemo(() => fiberTexture(['#d8c7a8', '#b9a27f'], 'Z'), [])
  const rig = useRef<RigHandle>(null)
  const [spin, setSpin] = useState(false)
  const [active, setActive] = useState<View>('fit')
  const fitKey = `${offset}:${cords.length}:${hit?.window ?? -1}`
  const press = (v: View) => { rig.current?.go(v); if (v !== 'in' && v !== 'out') setActive(v) }
  // fluidez: se dibuja sólo cuando algo cambia (arrastre, zoom, vuelo de cámara, giro) y nunca fuera de pantalla
  const [lowPower] = useState(isLowPower)
  const [interacting, setInteracting] = useState(false)
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const box = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '120px' })
    io.observe(el)
    return () => { io.disconnect(); clearTimeout(idle.current) }
  }, [])
  const frameloop = !visible ? 'never' : spin || interacting ? 'always' : 'demand'
  return (
    <div className="scene" ref={box}>
      <Canvas frameloop={frameloop} shadows={!lowPower} camera={{ position: [0, -0.5, 40], fov: 35 }} dpr={lowPower ? 1 : [1, 1.5]} gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        onDoubleClick={() => press('fit')}>
        <color attach="background" args={['#141312']} />
        <ambientLight intensity={0.25} />
        <directionalLight
          position={[-14, 22, 30]} intensity={2.4} castShadow
          shadow-mapSize={[2048, 2048]} shadow-camera-left={-60} shadow-camera-right={60}
          shadow-camera-top={30} shadow-camera-bottom={-30} shadow-bias={-0.0004}
        />
        <directionalLight position={[20, -6, 12]} intensity={0.55} color="#ffd9a8" />
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.2} position={[0, 6, 10]} scale={[30, 6, 1]} />
          <Lightformer form="rect" intensity={0.8} color="#ffcf9a" position={[-12, 0, 6]} scale={[6, 20, 1]} />
          <Lightformer form="circle" intensity={1.2} position={[10, 4, 8]} scale={4} />
        </Environment>
        <CameraRig ref={rig} width={layout.width + 4} height={CORD_LEN + 4.5} fitKey={fitKey} autoRotate={spin} />
        <fog attach="fog" args={['#141312', 60, 220]} />
          <group position={[-layout.width / 2, CORD_LEN / 2, 0]}>
            <mesh geometry={primary} castShadow receiveShadow>
              <meshPhysicalMaterial map={primaryTex.map} bumpMap={primaryTex.bump} bumpScale={2.5} roughness={0.9}
                sheen={1} sheenRoughness={0.7} map-repeat={[1, 40]} bumpMap-repeat={[1, 40]} />
            </mesh>
            {realistic ? (
              <RealisticPendants cords={cords} xs={layout.x} colorMap={colorMap} hit={hit}
                roleOf={(p) => roleOf(p, hit)} onHover={setHovered} />
            ) : (
              <Pendants cords={cords} layout={layout} colorMap={colorMap} hit={hit} offset={offset} onHover={setHovered} />
            )}
            {realistic && hit && <Highlights cords={cords} layout={layout} hit={hit} offset={offset} planes={false} />}
          </group>
        {/* fondo de fieltro como en la foto de la réplica */}
        <mesh position={[0, -2, -1.6]} receiveShadow>
          <planeGeometry args={[400, 200]} />
          <meshStandardMaterial map={felt} roughness={1} color="#8a8a8e" />
        </mesh>
        <ContactShadows frames={1} position={[0, -CORD_LEN / 2 - 1.2, 0]} opacity={0.5} scale={120} blur={2.6} far={10} />
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} zoomToCursor screenSpacePanning
          onStart={() => { clearTimeout(idle.current); setInteracting(true) }}
          onEnd={() => { idle.current = setTimeout(() => setInteracting(false), 900) }}
          minPolarAngle={0.15} maxPolarAngle={Math.PI - 0.15} autoRotateSpeed={0.8} rotateSpeed={0.55} zoomSpeed={0.9} />
        {!lowPower && (
          <EffectComposer multisampling={0}>
            <N8AO aoRadius={0.6} intensity={2.2} distanceFalloff={0.6} halfRes />
            <Bloom intensity={0.35} luminanceThreshold={0.9} mipmapBlur />
            <SMAA />
            <Vignette offset={0.25} darkness={0.6} />
          </EffectComposer>
        )}
      </Canvas>
      <div className="scene-tools" role="toolbar" aria-label="Controles de la cámara 3D">
        <button className={active === 'fit' ? 'on' : ''} onClick={() => press('fit')} title="Encuadrar todo (doble clic)">Encuadrar</button>
        <button className={active === 'angle' ? 'on' : ''} onClick={() => press('angle')} title="Vista en perspectiva">Perspectiva</button>
        <button className={active === 'side' ? 'on' : ''} onClick={() => press('side')} title="Vista lateral">Lateral</button>
        <span className="sep" />
        <button onClick={() => press('in')} aria-label="Acercar" title="Acercar">＋</button>
        <button onClick={() => press('out')} aria-label="Alejar" title="Alejar">－</button>
        <button className={spin ? 'on' : ''} onClick={() => setSpin((x) => !x)} aria-pressed={spin} title="Girar automáticamente">Girar</button>
      </div>
      <div className="scene-badge">{realistic ? 'Render realista · fibra torcida y nudos decimales' : 'Modo rápido (ficha extensa)'}</div>
      <div className="scene-hud">
        {hovered ? (
          <>
            <b>Cuerda {hovered.pos + 1}</b> · grupo {hovered.group + 1} · color {hovered.color ?? '—'} ·{' '}
            {hovered.known ? <>valor <b>{hovered.value}</b></> : <i>valor ausente (no es cero)</i>}
            {hovered.subsidiaries > 0 && <> · {hovered.subsidiaries} subsidiaria(s)</>}
            {hit && roleOf(hovered.pos, hit) && <> · rol <b>{roleOf(hovered.pos, hit)}</b></>}
          </>
        ) : (
          <span className="muted">Arrastra para girar · rueda para acercar donde apunta el cursor · clic derecho para desplazar · doble clic para encuadrar · pasa el cursor sobre una cuerda</span>
        )}
      </div>
    </div>
  )
}
