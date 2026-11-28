import { useEffect, useState } from 'react'
import { patternColors, type ColorMap } from '../lib/colors'

interface VisionData {
  detected_strands: number
  record_strands: number
  source: string
  comparison: {
    method?: string
    orientation: string
    matched: number
    compared: number
    accuracy: number
    predicted: string[]
    record: string[]
    pairs?: [number, number][]
  }
}

function Strip({ codes, colorMap, label }: { codes: string[]; colorMap: ColorMap; label: string }) {
  return (
    <div className="strip">
      <span>{label}</span>
      <div>
        {codes.map((c, i) => {
          const cols = patternColors(c, colorMap)
          const bg = cols.length > 1 ? `repeating-linear-gradient(0deg, ${cols[0]} 0 6px, ${cols[1]} 6px 12px)` : cols[0]
          return <i key={i} title={`${i + 1}: ${c}`} style={{ background: bg }} />
        })}
      </div>
    </div>
  )
}

export default function Vision({ colorMap }: { colorMap: ColorMap }) {
  const [data, setData] = useState<VisionData | null>(null)
  const [img, setImg] = useState(true)
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/vision.json`).then((r) => r.json()).then(setData).catch(() => setData(null))
  }, [])
  if (!data) return <div className="center">Sin lectura de visión (ejecuta knotzero vision).</div>
  const c = data.comparison
  return (
    <div className="page">
      <h2>Quipu Vision · de la foto al registro</h2>
      <p className="muted">
        Prototipo de visión por computadora sobre la foto oficial de la réplica del Quipu de Huánuco ({data.source}). Líneas de
        barrido detectan cada cuerda; su color se clasifica en CIELAB y la secuencia se alinea (Needleman–Wunsch) con el registro
        digital QU1001.
      </p>
      <div className="kpis wide">
        <div><span>Cuerdas detectadas</span><b>{data.detected_strands}</b></div>
        <div><span>Cuerdas en el registro</span><b>{data.record_strands}</b></div>
        <div><span>Colores coincidentes</span><b>{c.matched}/{c.compared}</b></div>
        <div><span>Exactitud de color</span><b>{Math.round(c.accuracy * 100)} %</b></div>
      </div>
      {img && (
        <img className="vision-img" src={`${import.meta.env.BASE_URL}vision/huanuco_annotated.jpg`} alt="Lectura anotada de la réplica"
          onError={() => setImg(false)} />
      )}
      <Strip codes={c.predicted} colorMap={colorMap} label="Leído de la foto" />
      <Strip codes={c.record} colorMap={colorMap} label="Registro QU1001" />
      <p className="muted small">
        Límites: la iluminación cambia el color absoluto y un torzal (W:KB) puede leerse blanco o marrón según dónde se cruce;
        aún no se leen nudos. Sirve para acelerar el registro, no para reemplazar la lectura experta.
      </p>
    </div>
  )
}
