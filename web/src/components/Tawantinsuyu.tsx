import InfoTip from './InfoTip'
import { useEffect, useMemo, useState } from 'react'
import type { Results } from '../lib/types'

type Point = [number, number]
type Geometry = { type: 'Point'; coordinates: Point } | { type: 'LineString'; coordinates: Point[] }
  | { type: 'MultiLineString' | 'Polygon'; coordinates: Point[][] } | { type: 'MultiPolygon'; coordinates: Point[][][] }
type Feature = { geometry: Geometry; properties: { OBJECTID?: number; nodnomb?: string; noddep?: string; romnam?: string } }
type Geo = { features: Feature[] }
const pqn = 'https://services1.arcgis.com/vxEmTitxY64cukvu/arcgis/rest/services/Nodos_Tramos/FeatureServer'
const locations = new Map<number, { aliases: string[]; context: string }>([
  [120, { aliases: ['incahuasi', 'inkawasi'], context: 'Centro administrativo de Cañete' }],
  [188, { aliases: ['leymebamba', 'leimebamba'], context: 'Referencia regional de procedencia' }],
  [62, { aliases: ['ocucaje'], context: 'Referencia regional de procedencia' }],
  [1, { aliases: ['pachacamac'], context: 'Santuario y centro administrativo' }],
  [245, { aliases: [], context: 'Centro administrativo citado por Murra' }],
  [158, { aliases: ['huanuco'], context: 'Referencia regional del modelo de Huánuco' }],
  [14, { aliases: ['cusco', 'cuzco'], context: 'Capital inca citada en la visita' }],
  [54, { aliases: ['ica'], context: 'Referencia regional de procedencia' }],
  [57, { aliases: ['santa'], context: 'Referencia regional de procedencia' }],
])
const mapLabels = new Map<number, [string, number, number]>([
  [120, ['Incahuasi', 8, 9]], [188, ['Leymebamba', 8, -4]], [62, ['Ocucaje', 8, 9]],
  [1, ['Pachacámac', -65, 0]], [245, ['Huánuco Pampa', 8, -5]], [14, ['Cusco', 8, 8]],
])
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const query = (service: string, params: Record<string, string>) =>
  service + '/query?' + new URLSearchParams({ f: 'geojson', outSR: '4326', ...params }).toString()
const nodesURL = query(pqn + '/0', {
  objectIds: Array.from(locations.keys()).join(','), outFields: 'OBJECTID,nodnomb,noddep,nodprov,noddist',
})
const routesURL = query(pqn + '/1', {
  where: '1=1', outFields: 'OBJECTID,tramnomb,stranomb', maxAllowableOffset: '0.005',
})
const landURL = query('https://gis.unocha.org/server/rest/services/Hosted/World/FeatureServer/0', {
  where: "iso3cd IN ('PER','ECU','COL','BOL','CHL','ARG')", outFields: 'iso3cd,romnam', maxAllowableOffset: '0.03',
})
const paracasURL = query('https://geo.serfor.gob.pe/geoservicios/rest/services/Visor/Limites_Politicos_Administrativos/MapServer/2', {
  where: "IDDIST='110505'", outFields: 'OBJECTID,IDDIST,NOMBDIST,FUENTE',
})
type MapData = { nodes: Feature[]; routes: Feature[]; land: Feature[]; paracas: Feature[] }
async function fetchGeo(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('El geoservicio respondió con HTTP ' + response.status)
  const data = await response.json() as Geo
  if (!Array.isArray(data.features)) throw new Error('El geoservicio no devolvió una colección de geometrías.')
  return data.features
}

const mapBox = { west: -82, east: -60, north: 4, south: -31, width: 490, height: 660 }
const xy = ([lon, lat]: Point): Point => [
  (lon - mapBox.west) * mapBox.width / (mapBox.east - mapBox.west),
  (mapBox.north - lat) * mapBox.height / (mapBox.north - mapBox.south),
]
const line = (coordinates: Point[], close = false) =>
  coordinates.map((p, i) => (i ? 'L' : 'M') + xy(p).map((n) => n.toFixed(2)).join(',')).join('') + (close ? 'Z' : '')
function path(g: Geometry) {
  if (g.type === 'LineString') return line(g.coordinates)
  if (g.type === 'MultiLineString') return g.coordinates.map((p) => line(p)).join('')
  if (g.type === 'Polygon') return g.coordinates.map((p) => line(p, true)).join('')
  if (g.type === 'MultiPolygon') return g.coordinates.flatMap((poly) => poly.map((p) => line(p, true))).join('')
  return ''
}

export default function Tawantinsuyu({ results, onSelect }: { results: Results; onSelect: (id: string) => void }) {
  const [data, setData] = useState<MapData | null>(null)
  const [error, setError] = useState('')
  const [active, setActive] = useState<number | 'paracas' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const candidates = results.candidates
  const links = useMemo(() => {
    const bySite = new Map<number | 'paracas', typeof candidates>()
    for (const candidate of candidates) {
      if (!candidate.provenance) continue
      const key = normalize(candidate.provenance)
      const site = key === 'paracas' ? 'paracas' : Array.from(locations).find(([, loc]) => loc.aliases.includes(key))?.[0]
      if (site === undefined) continue
      bySite.set(site, [...(bySite.get(site) ?? []), candidate])
    }
    return bySite
  }, [candidates])
  useEffect(() => {
    const controller = new AbortController()
    const request = (url: string) => fetchGeo(url, controller.signal)
    void Promise.all([request(nodesURL), request(routesURL), Promise.allSettled([request(landURL), request(paracasURL)])])
      .then(([nodes, routes, [land, paracas]]) => {
        if (!controller.signal.aborted) setData({
          nodes, routes, land: land.status === 'fulfilled' ? land.value : [],
          paracas: paracas.status === 'fulfilled' ? paracas.value : [],
        })
      })
      .catch((e: Error) => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [attempt])
  const node = data?.nodes.find((n) => n.properties.OBJECTID === active)
  const current = active === 'paracas' ? 'Paracas' : node?.properties.nodnomb
  return <div className="page research-page">
    <h2>Mapa del Tawantinsuyu <InfoTip label="Qué representa el mapa">
      <p>Tramos cartografiados del Qhapaq Ñan y referencias de procedencia. Los puntos de catálogo pueden representar una región. Huánuco Pampa aporta contexto histórico a la réplica moderna. Los bordes de fondo, cuando están disponibles, son actuales.</p>
    </InfoTip></h2>
    <p className="lead-line">Explora el Qhapaq Ñan y las referencias de procedencia.</p>
    {error && <p role="alert">{error} <button onClick={() => { setError(''); setAttempt((n) => n + 1) }}>Reintentar</button></p>}
    {!error && !data && <p role="status">Cargando el geoservicio del Ministerio de Cultura…</p>}
    {data && <div className="research-map">
      <svg viewBox={`0 0 ${mapBox.width} ${mapBox.height}`} aria-label="Qhapaq Ñan y nodos de procedencia oficial">
        <g className="map-land">{data.land.map((f, i) => <path key={i} d={path(f.geometry)} />)}</g>
        <g className="map-routes">{data.routes.map((f, i) => <path key={f.properties.OBJECTID ?? i} d={path(f.geometry)} />)}</g>
        {data.paracas.map((f, i) => <path key={i} className="map-area" d={path(f.geometry)} />)}
        {data.nodes.map(({ geometry, properties }) => {
          if (geometry?.type !== 'Point' || properties.OBJECTID === undefined) return null
          const [x, y] = xy(geometry.coordinates)
          const id = properties.OBJECTID
          const label = mapLabels.get(id)
          return <g key={id}><circle className={active === id ? 'map-pin selected' : 'map-pin'} cx={x} cy={y} r={active === id ? 7 : 4.8}
            role="button" tabIndex={0} aria-label={properties.nodnomb}
            onClick={() => setActive(id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActive(id) } }}>
            <title>{properties.nodnomb}</title>
          </circle>
            {label && <text x={x + label[1]} y={y + label[2]} className="map-label" aria-hidden="true">{label[0]}</text>}
          </g>
        })}
      </svg>
      <section className="research-card">
        <label>Nodo o zona <select value={active ?? ''} onChange={(e) => setActive(e.target.value === 'paracas' ? 'paracas' : e.target.value ? +e.target.value : null)}>
          <option value="">Elige un lugar</option>
          {data.nodes.map((f) => <option key={f.properties.OBJECTID} value={f.properties.OBJECTID}>{f.properties.nodnomb}</option>)}
          {data.paracas.length > 0 && <option value="paracas">Paracas · zona</option>}
        </select></label>
        <p>{data.routes.length} tramos y subtramos cartografiados</p>
        {active !== null && <><h3>{current}</h3><p>{active === 'paracas' ? 'Distrito actual como referencia regional' : locations.get(active)?.context}</p>
          {active === 158 && <button onClick={() => onSelect(results.controls.positive_reference.ficha_id)}>Abrir ficha de Huánuco</button>}
          <ul>{(links.get(active) ?? []).slice(0, 15).map((c) => <li key={c.ficha_id}><button onClick={() => onSelect(c.ficha_id)}>{c.quipu_id} · {c.okr_id} · rango {c.rank}</button></li>)}</ul>
        </>}
      </section>
    </div>}
    <p className="muted"><a href="https://www.arcgis.com/home/item.html?id=1876015332a5453b976b3a847ed453c8">Qhapaq Ñan · Ministerio de Cultura</a> · <a href={landURL}>Fronteras actuales · OCHA</a> · <a href={paracasURL}>Paracas · INEI/SERFOR</a></p>
  </div>
}
