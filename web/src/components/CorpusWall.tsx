import InfoTip from './InfoTip'
import { useEffect, useMemo, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Color } from 'three'
import { OrthographicCamera, OrbitControls } from '@react-three/drei'
import { loadCorpusFichas, loadInventory, type InventoryEntry } from '../lib/corpus'
import { patternColors, type ColorMap } from '../lib/colors'
import type { Candidate, CordRow, Results } from '../lib/types'
import { webGLAvailable } from '../lib/webgl'

type RecordTile = { inventory: InventoryEntry; cords: CordRow[]; candidate?: Candidate; representative?: string }
const col = 25
const width = 2.4
const height = 1.75
const tint = new Color()

function Geometry({ tiles, colors, cursor, minimum }: { tiles: RecordTile[]; colors: ColorMap; cursor: number; minimum: number }) {
  const geom = useMemo(() => {
    const xyz: number[] = [], rgb: number[] = []
    const segment = (a: [number, number, number], b: [number, number, number], shade: string, light: number) => {
      xyz.push(...a, ...b)
      tint.set(shade).multiplyScalar(light)
      rgb.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b)
    }
    for (const [index, tile] of tiles.entries()) {
      const x = index % col * width
      const y = -Math.floor(index / col) * height
      const active = index < cursor && (tile.candidate?.score ?? -1) >= minimum
      const pointer = index === cursor - 1
      const light = active || pointer ? 1.25 : cursor === 0 ? 0.9 : 0.42
      if (!tile.cords.length) {
        segment([x, y - 0.27, 0], [x + 1.9, y - 0.27, 0], '#7a7773', 0.55)
        continue
      }
      segment([x, y, 0], [x + 1.9, y, 0], active || pointer ? '#ffc65c' : '#c2b097', light)
      const tallest = Math.max(1, ...tile.cords.map((c) => Math.log1p(c.value ?? 0)))
      for (const [i, cord] of tile.cords.entries()) {
        const dx = 1.9 * i / Math.max(1, tile.cords.length - 1)
        const len = cord.known ? 0.2 + 0.92 * (Math.log1p(cord.value ?? 0) / tallest) : 0.16
        const depth = (cord.group % 3) * 0.12
        segment([x + dx, y, 0], [x + dx, y - len, depth], patternColors(cord.color, colors)[0], light)
      }
    }
    return [new Float32Array(xyz), new Float32Array(rgb)]
  }, [tiles, colors, cursor, minimum])
  return <lineSegments>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[geom[0], 3]} />
      <bufferAttribute attach="attributes-color" args={[geom[1], 3]} />
    </bufferGeometry>
    <lineBasicMaterial vertexColors />
  </lineSegments>
}

function WallCamera({ count }: { count: number }) {
  const size = useThree((state) => state.size)
  const rows = Math.ceil(count / col)
  const frameWidth = col * width
  const frameHeight = rows * height
  const zoom = 0.93 * Math.min(size.width / frameWidth, size.height / frameHeight)
  const x = (frameWidth - width) / 2 + width * 0.38
  const y = -(frameHeight - height) / 2 - height * 0.35
  return <><OrthographicCamera makeDefault position={[x, y, 60]} zoom={zoom || 1} />
    <OrbitControls makeDefault target={[x, y, 0]} enableZoom={false} enablePan={false}
      minPolarAngle={Math.PI / 3} maxPolarAngle={2 * Math.PI / 3}
      minAzimuthAngle={-Math.PI / 5} maxAzimuthAngle={Math.PI / 5} /></>
}

export default function CorpusWall({ results, colors, onSelect, auto = false }: {
  results: Results; colors: ColorMap; onSelect: (id: string) => void; auto?: boolean
}) {
  const [tiles, setTiles] = useState<RecordTile[]>([])
  const [cursor, setCursor] = useState(0)
  const [running, setRunning] = useState(auto)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const [hasGL] = useState(webGLAvailable)
  const minimum = Number(results.meta.config.compatible_score)
  useEffect(() => {
    let active = true
    void Promise.all([loadInventory(), loadCorpusFichas()]).then(([inventory, fichas]) => {
      if (!active) return
      const byId = new Map(results.candidates.map((c) => [c.ficha_id, c]))
      const records = new Map<string, [string, CordRow[]][]>()
      for (const entry of fichas) {
        const quipu = entry[0].split('#')[0]
        const rows = records.get(quipu) ?? []
        rows.push(entry)
        records.set(quipu, rows)
      }
      setTiles(inventory.map((row) => {
        const entries = records.get(row.id) ?? []
        const candidates = entries.flatMap(([id]) => { const c = byId.get(id); return c ? [c] : [] })
        candidates.sort((a, b) => a.rank - b.rank)
        const c = candidates[0]
        const representative = c?.ficha_id ?? entries[0]?.[0]
        return { inventory: row, cords: representative ? fichas.get(representative) ?? [] : [], candidate: c, representative }
      }))
    }).catch((e: Error) => { if (active) setError(e.message) })
    return () => { active = false }
  }, [results.candidates])
  useEffect(() => {
    if (!running || !tiles.length) return
    const count = tiles.length
    const timer = setInterval(() => {
      setCursor((prev) => Math.min(count, prev + Math.ceil(count / 38)))
    }, 105)
    return () => clearInterval(timer)
  }, [running, tiles.length])
  useEffect(() => { if (tiles.length && cursor >= tiles.length && running) setRunning(false) }, [cursor, running, tiles.length])
  const shown = tiles.find((tile) => tile.inventory.id === selected)
  const hits = tiles.slice(0, cursor).filter((tile) => (tile.candidate?.score ?? -1) >= minimum)
  return <section className={auto ? 'research-card' : 'page research-page'}>
    <h2>Muro del corpus <InfoTip label="Cómo se dibuja el muro">
      <p>Una miniatura esquemática por entrada del inventario. Los trazos usan el orden, color y valores de Medium. Los registros sin colgantes analizables se indican con una raya. El recorrido reproduce la corrida publicada.</p>
    </InfoTip></h2>
    <p className="lead-line">Recorre las fichas en miniatura y abre una para examinarla.</p>
    {error ? <p role="alert">{error}</p> : !tiles.length ? <p role="status">Descargando inventario y cuerdas oficiales…</p> : <>
      <div className="research-actions">
        <button onClick={() => { setCursor(0); setRunning(true) }}>Escanear inventario</button>
        {running && cursor < tiles.length && <button onClick={() => setRunning(false)}>Pausar</button>}
        <span role="status">{cursor}/{tiles.length} entradas · {hits.length} con puntaje ≥ {minimum.toLocaleString('es-PE')}</span>
      </div>
      {hasGL ? <div className="wall-canvas"><Canvas dpr={1} fallback={<p>Usa el selector de inventario.</p>}>
        <color attach="background" args={['#181513']} />
        <WallCamera count={tiles.length} />
        <Geometry tiles={tiles} colors={colors} cursor={cursor} minimum={minimum} />
      </Canvas></div> : <div className="wall-fallback" aria-hidden="true">
        {tiles.map((tile, i) => <span key={tile.inventory.id} className={i < cursor && (tile.candidate?.score ?? -1) >= minimum ? 'wall-lit' : ''} />)}
      </div>}
      <label className="research-actions">Buscar ficha del inventario <select value={selected} onChange={(e) => setSelected(e.target.value)}>
        <option value="">Identificador QU</option>{tiles.map((tile) => <option key={tile.inventory.id} value={tile.inventory.id}>{tile.inventory.id}{tile.inventory.provenance ? ' · ' + tile.inventory.provenance : ''}</option>)}
      </select></label>
      {shown && <p>{shown.inventory.id} · {shown.cords.length} colgantes de la ficha representativa
        {shown.representative && <> · <button onClick={() => onSelect(shown.representative!)}>Abrir ficha</button></>}</p>}
    </>}
  </section>
}
