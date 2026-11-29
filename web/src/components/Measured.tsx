import InfoTip from './InfoTip'
import { useEffect, useMemo, useState } from 'react'
import { Bounds, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { webGLAvailable } from '../lib/webgl'
import { apiJSON } from '../lib/api'
import { patternColors, type ColorMap } from '../lib/colors'

interface Knot { id: number; type: string | null; label: string | null; turns: number | null; direction: string | null; orientation: string | null; value: number | null }
interface KnotGroup { id: number | null; position: number | null; end_raw: number | null; knots: Knot[] }
interface Cord {
  id: string; parent: string | null; ordinal: number; level: number; classification: string | null
  color: string | null; length: number | null; thickness: number | null; primary_id: number | null
  attach: number | null; group_id: number | null; fiber: string | null; fiber_code: string | null
  twist: string | null; twist_angle: number | null; knot_groups: KnotGroup[]
}
interface MainCord { id: number; length: number | null; fiber: string | null; twist: string | null; attached_to: number | null }
interface Span { id: number; host_id: number | null; start: number | null; end: number | null }
interface MeasuredRecord {
  available: boolean; reason: string | null; okr_id: string; commit: string; source_url: string
  cords: Cord[]; primaries: MainCord[]; spans: Span[]
}
interface Placement { cord: Cord; x: number; y: number; z: number; sign: number; connection: 'posición' | 'intervalo'; span?: Span }
const numeric = (n: number | null | undefined): n is number => n != null && Number.isFinite(n)
const positive = (n: number | null | undefined): n is number => numeric(n) && n > 0
const format = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })
const display = (n: number | null, unit = '') => numeric(n) ? format.format(n) + unit : 'Sin dato'

function positions(record: MeasuredRecord, root: MainCord) {
  const groups = new Map(record.spans.map((s) => [s.id, s]))
  const placed = new Map<string, Placement>()
  const siblings = new Map<number, number>()
  const unresolved = new Set<Cord>()
  for (const cord of record.cords) {
    if (cord.level === 1 && cord.primary_id === root.id && !cord.parent) {
      if (positive(cord.attach)) {
        placed.set(cord.id, { cord, x: cord.attach, y: 0, z: 0, sign: cord.classification === 'T' ? 1 : -1, connection: 'posición' })
        continue
      }
      const span = cord.group_id === null ? undefined : groups.get(cord.group_id)
      if (span && span.host_id === root.id && numeric(span.start) && numeric(span.end) && span.end >= span.start) {
        const index = siblings.get(span.id) ?? 0
        siblings.set(span.id, index + 1)
        placed.set(cord.id, {
          cord, x: (span.start + span.end) / 2, y: 0, z: index * 0.65,
          sign: cord.classification === 'T' ? 1 : -1, connection: 'intervalo', span,
        })
      } else unresolved.add(cord)
    } else if (cord.parent) {
      const parent = placed.get(cord.parent)
      if (parent && numeric(cord.attach) && cord.attach >= 0) {
        placed.set(cord.id, {
          cord, x: parent.x, y: parent.y + parent.sign * cord.attach, z: parent.z + 0.7,
          sign: parent.sign, connection: 'posición',
        })
      }
    }
  }
  return { placed, unresolved: unresolved.size }
}

export default function Measured({ fichaId, colors }: { fichaId: string; colors: ColorMap }) {
  const [record, setRecord] = useState<MeasuredRecord | null>(null)
  const [error, setError] = useState('')
  const [rootId, setRootId] = useState<number | null>(null)
  const [cordId, setCordId] = useState('')
  const [hasGL] = useState(webGLAvailable)
  const [mode, setMode] = useState<'2d' | '3d'>(hasGL ? '3d' : '2d')
  useEffect(() => {
    const controller = new AbortController()
    void apiJSON<MeasuredRecord>('fichas/' + encodeURIComponent(fichaId) + '/measured', { signal: controller.signal })
      .then(setRecord).catch((e: Error) => { if (e.name !== 'AbortError') setError(e.message) })
    return () => controller.abort()
  }, [fichaId])
  const root = record?.primaries?.find((p) => p.id === rootId) ?? record?.primaries?.[0]
  const geometry = useMemo(() => record && root ? positions(record, root) : null, [record, root])
  if (error) return <section className="research-card"><h2>Medidas de la ficha</h2><p role="alert">{error}</p></section>
  if (!record) return <section className="research-card"><h2>Medidas de la ficha</h2><p role="status">Consultando la edición Large…</p></section>
  if (!record.available) return <section className="research-card"><h2>Medidas de la ficha</h2>
    <p>{record.reason === 'reference_has_no_measurements'
      ? 'La réplica moderna QU1001 tiene espaciado ilustrativo y carece de longitudes y posiciones de nudos publicadas. Consulta su diagrama de ficha.'
      : 'La edición Large carece de un registro físico enlazable para esta ficha.'}</p>
  </section>

  const placed = Array.from(geometry?.placed.values() ?? [])
  const selected = record.cords.find((c) => c.id === cordId)
  const spanInConflict = root && positive(root.length) && record.spans.some((s) => s.host_id === root.id && numeric(s.end) && s.end > root.length!)
  const measuredLengths = record.cords.filter((c) => positive(c.length)).length
  const positionedGroups = record.cords.reduce((n, c) => n + c.knot_groups.filter((g) => numeric(g.position)).length, 0)
  const end = Math.max(1, root?.length ?? 0, ...placed.map((p) => p.span?.end ?? p.x))
  const yHigh = Math.max(0, ...placed.map((p) => p.y + (p.sign === 1 ? p.cord.length ?? 0 : 0)))
  const yLow = Math.min(0, ...placed.map((p) => p.y - (p.sign === -1 ? p.cord.length ?? 0 : 0)))
  return <section className="research-card">
    <h2>Gemelo basado en mediciones · {record.okr_id} <InfoTip label="Cómo interpretar las medidas" wide>
      <p>Centímetros de la ficha arqueológica. Cuando solo existe un intervalo de anclaje se marca su tramo en ámbar. La separación en profundidad y la forma de los marcadores facilitan la lectura. Las cuerdas sin datos de ubicación quedan en el inventario.</p>
    </InfoTip></h2>
    <p className="lead-line">{measuredLengths}/{record.cords.length} cuerdas con longitud positiva · {positionedGroups} grupos de nudos con posición registrada</p>
    <div className="research-actions">
      {record.primaries.length > 1 && <label>Cordón principal <select value={root?.id} onChange={(e) => setRootId(+e.target.value)}>
        {record.primaries.map((r) => <option key={r.id} value={r.id}>{r.id}</option>)}
      </select></label>}
      {placed.length > 0 && <><button type="button" aria-pressed={mode === '2d'} onClick={() => setMode('2d')}>Plano en cm</button>
        {hasGL ? <button type="button" aria-pressed={mode === '3d'} onClick={() => setMode('3d')}>Vista 3D</button> : null}</>}
    </div>
    {root && <p>Largo del primario <b>{positive(root.length) ? display(root.length, ' cm') : 'Sin dato'}</b> · fibra {root.fiber || 'sin dato'} · torsión {root.twist?.trim() || 'sin dato'}</p>}
    {spanInConflict && <p role="note" className="warn">Un intervalo registrado sobrepasa el largo del cordón principal. Se conservan ambos datos en su escala original.</p>}
    {!placed.length && <p>No hay geometría de anclaje resoluble para este cordón principal.</p>}
    {placed.length > 0 && mode === '3d' && <div className="measured-canvas"><Canvas camera={{ position: [0, 0, 150], fov: 38 }} dpr={1} fallback={<p>Selecciona el plano en cm.</p>}>
      <color attach="background" args={['#181513']} />
      <ambientLight intensity={1.6} /><directionalLight position={[15, 40, 50]} intensity={2} />
      <Bounds fit clip observe margin={1.17} key={root?.id}>
        <group>
          {root && positive(root.length) && <mesh position={[root.length / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.35, 0.35, root.length, 8]} /><meshStandardMaterial color="#e2c69e" />
          </mesh>}
          {record.spans.filter((s) => s.host_id === root?.id && numeric(s.start) && numeric(s.end) && s.end > s.start).map((s) => <mesh key={s.id} position={[(s.start! + s.end!) / 2, 0, -0.5]}>
            <boxGeometry args={[s.end! - s.start!, 0.5, 0.35]} /><meshStandardMaterial color="#d39142" />
          </mesh>)}
          {placed.map(({ cord, x, y, z, sign }) => <group key={cord.id} position={[x, y, z]} onClick={(e) => { e.stopPropagation(); setCordId(cord.id) }}>
            {positive(cord.length) && <mesh position={[0, sign * cord.length / 2, 0]}>
              <cylinderGeometry args={[0.15, 0.15, cord.length, 6]} /><meshStandardMaterial color={cord.id === cordId ? '#f4c362' : patternColors(cord.color, colors)[0]} />
            </mesh>}
            {cord.knot_groups.filter((g) => numeric(g.position) && g.position >= 0).map((g, i) => <mesh key={g.id ?? i} position={[0, sign * g.position!, 0]}>
              <sphereGeometry args={[0.34, 8, 6]} /><meshStandardMaterial color={positive(cord.length) && g.position! > cord.length ? '#d56f5a' : '#e9d8bd'} />
            </mesh>)}
          </group>)}
        </group>
      </Bounds>
      <OrbitControls makeDefault enableDamping />
    </Canvas></div>}
    {placed.length > 0 && mode === '2d' && <div className="research-scroll"><svg className="measured-diagram" viewBox={`-7 ${-yHigh - 6} ${end + 14} ${Math.max(10, yHigh - yLow) + 14}`}
       role="img" aria-label="Posición longitudinal de los grupos y largo de las cuerdas en centímetros">
      {root && positive(root.length) && <line x1={0} x2={root.length} y1={0} y2={0} stroke="#e2c69e" strokeWidth={0.6} />}
      {record.spans.filter((s) => s.host_id === root?.id && numeric(s.start) && numeric(s.end)).map((s) => <line key={s.id} x1={s.start!} x2={s.end!} y1={-0.4} y2={-0.4} stroke="#d39142" strokeWidth={0.8} />)}
      {placed.map(({ cord, x, y, sign }) => <g key={cord.id}>
        {positive(cord.length) && <line x1={x} x2={x} y1={-y} y2={-(y + sign * cord.length)} stroke={cord.id === cordId ? '#f4c362' : patternColors(cord.color, colors)[0]} strokeWidth={0.36} />}
        {cord.knot_groups.filter((g) => numeric(g.position) && g.position >= 0).map((g, i) => <circle key={g.id ?? i} cx={x} cy={-(y + sign * g.position!)} r={0.4} fill="#e9d8bd" />)}
      </g>)}
      <text x="0" y={-yHigh - 1} fontSize="2.6" fill="currentColor">0 cm</text>
      <text x={end} y={-yHigh - 1} textAnchor="end" fontSize="2.6" fill="currentColor">{format.format(end)} cm</text>
    </svg></div>}
    <label className="research-actions">Inspeccionar cuerda <select value={cordId} onChange={(e) => setCordId(e.target.value)}>
      <option value="">Elige una cuerda</option>
      {record.cords.map((c) => <option key={c.id} value={c.id}>Nivel {c.level} · {c.ordinal} · {c.id}</option>)}
    </select></label>
    {selected && <div className="measured-details">
      <p><b>{selected.id}</b> · largo {positive(selected.length) ? display(selected.length, ' cm') : 'sin dato'} · fibra {selected.fiber || selected.fiber_code || 'sin dato'} · torsión {selected.twist?.trim() || 'sin dato'} · ángulo {display(selected.twist_angle, '°')}.</p>
      <p>{geometry?.placed.get(selected.id)?.connection === 'intervalo'
        ? `Anclaje por intervalo ${display(geometry.placed.get(selected.id)?.span?.start ?? null)}–${display(geometry.placed.get(selected.id)?.span?.end ?? null, ' cm')}.`
        : geometry?.placed.has(selected.id) ? `Anclaje registrado ${display(selected.attach, ' cm')}.` : 'Sin posición resoluble en este visor.'}</p>
      {selected.knot_groups.length ? <div className="research-scroll"><table className="rank">
        <thead><tr><th>Posición</th><th>Tipo de nudo</th><th>Vueltas</th><th>Dirección</th><th>Valor</th></tr></thead>
        <tbody>{selected.knot_groups.flatMap((g) => g.knots.map((k) => <tr key={k.id}>
          <td>{display(g.position, ' cm')}</td><td>{k.label || k.type || 'Sin dato'}</td>
          <td>{positive(k.turns) ? k.turns : 'Sin dato'}</td><td>{k.direction?.trim() || k.orientation?.trim() || 'Sin dato'}</td><td>{display(k.value)}</td>
        </tr>))}</tbody>
      </table></div> : <p>Sin nudos aceptados para esta cuerda.</p>}
    </div>}
    <p className="muted">{placed.length} cuerdas ubicadas en la vista actual. <a href={record.source_url}>Open Quipu Large · revisión {record.commit.slice(0, 8)}</a></p>
  </section>
}
