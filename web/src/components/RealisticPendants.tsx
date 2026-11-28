import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { patternColors, ROLE_COLORS, type ColorMap } from '../lib/colors'
import { fiberTexture } from '../lib/fiber'
import type { CordRow, Hit } from '../lib/types'

/**
 * Render realista de colgantes: cada cuerda es un tubo con caída natural (curva Catmull-Rom),
 * textura de fibra torcida con relieve, nudos como vueltas reales alrededor del hilo
 * (simples para decenas/centenas, largos de N vueltas para las unidades) y extremos deshilachados.
 */

export const CORD_LEN = 12
const R = 0.1

function hash(i: number, k: number) {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return s - Math.floor(s)
}

function cordCurve(x: number, i: number, center: number, len: number) {
  const splay = (x - center) * 0.018
  const sway = (hash(i, 1) - 0.5) * 0.35
  const depth = (hash(i, 2) - 0.5) * 0.6
  const pts = [0, 0.12, 0.3, 0.55, 0.8, 1].map((t) =>
    new THREE.Vector3(
      x + splay * len * t * t + sway * Math.sin(t * Math.PI * 0.9),
      -len * t,
      depth * t * t,
    ),
  )
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal')
}

/** Posiciones (fracción de largo) y vueltas de los nudos según el sistema decimal posicional. */
function knotSpec(value: number) {
  const out: { t: number; turns: number; long: boolean }[] = []
  String(Math.trunc(value)).split('').reverse().map(Number).forEach((d, level) => {
    if (!d) return
    const tCenter = 0.86 - level * 0.17
    if (level === 0) {
      out.push({ t: tCenter, turns: d, long: true })
      return
    }
    for (let k = 0; k < d; k++) out.push({ t: tCenter + (k - (d - 1) / 2) * 0.026, turns: 1, long: false })
  })
  return out.filter((k) => k.t > 0.08 && k.t < 0.97)
}

interface Props {
  cords: CordRow[]
  xs: number[]
  colorMap: ColorMap
  hit: Hit | null
  roleOf: (pos: number) => keyof typeof ROLE_COLORS | null
  onHover: (c: CordRow | null) => void
}

export default function RealisticPendants({ cords, xs, colorMap, roleOf, onHover }: Props) {
  const center = (xs[0] + xs[xs.length - 1]) / 2
  const knotRef = useRef<THREE.InstancedMesh>(null)

  const built = useMemo(() => {
    const items = cords.map((c, i) => {
      const curve = cordCurve(xs[i], c.pos, center, CORD_LEN)
      const geo = new THREE.TubeGeometry(curve, 72, R, 10, false)
      const cols = patternColors(c.color, colorMap)
      const tex = fiberTexture(cols, c.pos % 2 ? 'S' : 'Z')
      return { c, i, curve, geo, tex, cols }
    })
    const knots: { m: THREE.Matrix4; color: THREE.Color }[] = []
    const up = new THREE.Vector3(0, 0, 1)
    for (const it of items) {
      if (!it.c.known || !it.c.value) continue
      for (const k of knotSpec(it.c.value)) {
        const turns = k.long ? Math.max(2, k.turns) : 1
        for (let j = 0; j < turns; j++) {
          const t = Math.min(0.97, k.t + (k.long ? (j - (turns - 1) / 2) * 0.011 : 0))
          const p = it.curve.getPointAt(t)
          const tan = it.curve.getTangentAt(t)
          const q = new THREE.Quaternion().setFromUnitVectors(up, tan)
          const twist = new THREE.Quaternion().setFromAxisAngle(tan, j * 0.6)
          const s = k.long ? 0.95 : 1.12
          knots.push({
            m: new THREE.Matrix4().compose(p, twist.multiply(q), new THREE.Vector3(s, s, k.long ? 1.25 : 1.5)),
            color: new THREE.Color(it.cols[j % it.cols.length]).multiplyScalar(0.92),
          })
        }
      }
    }
    return { items, knots }
  }, [cords, xs, colorMap, center])

  useLayoutEffect(() => {
    const mesh = knotRef.current
    if (!mesh) return
    built.knots.forEach((k, i) => {
      mesh.setMatrixAt(i, k.m)
      mesh.setColorAt(i, k.color)
    })
    mesh.count = built.knots.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [built])

  useLayoutEffect(() => () => built.items.forEach((it) => it.geo.dispose()), [built])

  return (
    <group>
      {built.items.map(({ c, i, geo, tex, curve, cols }) => {
        const role = roleOf(c.pos)
        const end = curve.getPointAt(1)
        return (
          <group key={c.cord_id}>
            <mesh
              geometry={geo}
              castShadow
              receiveShadow
              onPointerOver={(e) => { e.stopPropagation(); onHover(c) }}
              onPointerOut={() => onHover(null)}
            >
              <meshPhysicalMaterial
                map={tex.map}
                bumpMap={tex.bump}
                bumpScale={2.2}
                roughness={0.92}
                sheen={1}
                sheenRoughness={0.75}
                sheenColor={new THREE.Color(cols[0])}
                transparent={!c.known}
                opacity={c.known ? 1 : 0.22}
                depthWrite={c.known}
                map-repeat={[1, CORD_LEN * 1.6]}
                bumpMap-repeat={[1, CORD_LEN * 1.6]}
              />
            </mesh>
            {/* extremo deshilachado */}
            <mesh position={[end.x, end.y - 0.22, end.z]} castShadow>
              <coneGeometry args={[0.16, 0.5, 10, 1, true]} />
              <meshStandardMaterial color={cols[0]} roughness={1} transparent opacity={c.known ? 0.85 : 0.2} side={THREE.DoubleSide} />
            </mesh>
            {/* anillo de rol en el punto de unión */}
            {role && (
              <mesh position={[xs[i], -0.32, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.19, 0.045, 8, 24]} />
                <meshStandardMaterial color={ROLE_COLORS[role]} emissive={ROLE_COLORS[role]} emissiveIntensity={1.6} toneMapped={false} />
              </mesh>
            )}
            {c.subsidiaries > 0 && (
              <Subsidiary from={curve.getPointAt(0.24)} />
            )}
          </group>
        )
      })}
      <instancedMesh ref={knotRef} args={[undefined, undefined, Math.max(built.knots.length, 1)]} castShadow>
        <torusGeometry args={[0.12, 0.07, 10, 20]} />
        <meshPhysicalMaterial roughness={0.85} sheen={0.8} sheenRoughness={0.7} />
      </instancedMesh>
    </group>
  )
}

function Subsidiary({ from }: { from: THREE.Vector3 }) {
  const geo = useMemo(() => {
    const pts = [from, from.clone().add(new THREE.Vector3(0.35, -1.2, 0.25)), from.clone().add(new THREE.Vector3(0.55, -3.4, 0.4))]
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.065, 8, false)
  }, [from])
  const tex = fiberTexture(['#5f8fb4'], 'S')
  return (
    <mesh geometry={geo} castShadow>
      <meshPhysicalMaterial map={tex.map} bumpMap={tex.bump} bumpScale={1.5} roughness={0.9} sheen={1} sheenRoughness={0.8}
        map-repeat={[1, 5]} bumpMap-repeat={[1, 5]} />
    </mesh>
  )
}
