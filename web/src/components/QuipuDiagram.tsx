import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { patternColors, ROLE_COLORS, type ColorMap } from '../lib/colors'
import type { CordRow, Hit } from '../lib/types'

/**
 * Diagrama 2D con la gramática de la ficha oficial (guía «Cómo reconstruir un quipu»): cuerda
 * principal, colgantes por orden registrado (#n), valor en negrita, código de color Ascher,
 * subsidiarias y espaciado entre grupos (group_spacing_cm, una vez por grupo). Además dibuja los
 * nudos según el sistema decimal (Ascher y Ascher 1981): nudos simples en millares, centenas y
 * decenas; nudo largo (o en ocho si es 1) en las unidades. Un valor ausente nunca se dibuja como cero.
 */
const STEP = 34
const LEFT = 92
const BAND = 58 // franja superior de bloques
const TOP = BAND + 44 // cuerda principal
const CORD = 228
const ROW_Y = [TOP + 34, TOP + 84, TOP + 134, TOP + 190] // millares, centenas, decenas, unidades
const ROW_NAME = ['millares', 'centenas', 'decenas', 'unidades']
const GAP_UNIT = 9
const DEFAULT_GAP = 18

type Role = 'A1' | 'B1' | 'A2' | 'B2' | 'C'
const SUB = '₁₂'

function digitsOf(v: number) {
  const s = String(Math.trunc(Math.abs(v))).padStart(4, '0').slice(-4)
  return [...s].map(Number)
}

function Knots({ x, value, color }: { x: number; value: number; color: string }) {
  const d = digitsOf(value)
  const out: ReactNode[] = []
  d.forEach((n, row) => {
    if (!n) return
    const y = ROW_Y[row]
    if (row === 3) {
      if (n === 1) {
        out.push(<path key="u" d={`M${x} ${y - 9} c 7 -1 7 7 0 8 c -7 1 -7 8 0 9 c 7 -1 7 -16 0 -17 z`} fill={color} stroke="#2b2118" strokeWidth=".9" />)
      } else {
        const h = 6 + n * 4.4
        out.push(<g key="u"><rect x={x - 5} y={y - h / 2} width="10" height={h} rx="4.5" fill={color} stroke="#2b2118" strokeWidth=".9" />
          {Array.from({ length: n - 1 }, (_, i) => <line key={i} x1={x - 4.5} x2={x + 4.5} y1={y - h / 2 + (i + 1) * (h / n)} y2={y - h / 2 + (i + 1) * (h / n) + 1.4} stroke="#2b2118" strokeWidth=".7" />)}
        </g>)
      }
      return
    }
    for (let k = 0; k < n; k++) {
      out.push(<ellipse key={`${row}-${k}`} cx={x} cy={y - ((n - 1) * 5) / 2 + k * 5} rx="4.6" ry="2.5" fill={color} stroke="#2b2118" strokeWidth=".8" />)
    }
  })
  return <g>{out}</g>
}

export default function QuipuDiagram({
  cords, colorMap, hit, offset = 0,
}: { cords: CordRow[]; colorMap: ColorMap; hit: Hit | null; offset?: number }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [showKnots, setShowKnots] = useState(true)
  const [box, setBox] = useState(900)
  const [boxH, setBoxH] = useState(420)
  const [tip, setTip] = useState<{ c: CordRow; x: number; y: number; role: Role | null } | null>(null)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => { setBox(e.contentRect.width); setBoxH(e.contentRect.height) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { xs, gaps, width } = useMemo(() => {
    const xs: number[] = []
    const gaps: { x: number; cm: number | null }[] = []
    let x = LEFT
    cords.forEach((c, i) => {
      if (i > 0) {
        if (c.group !== cords[i - 1].group) {
          const cm = cords[i - 1].spacing ?? null
          const g = cm !== null ? Math.max(14, Math.min(80, cm * GAP_UNIT)) : DEFAULT_GAP
          gaps.push({ x: x + (STEP + g) / 2, cm })
          x += STEP + g
        } else x += STEP
      }
      xs.push(x)
    })
    return { xs, gaps, width: x + 40 }
  }, [cords])

  const roleAt = useMemo(() => {
    const m = new Map<number, Role>()
    if (!hit) return m
    ;(['A1', 'B1', 'A2', 'B2'] as Role[]).forEach((r, i) => {
      const [a, b] = hit.group_positions[i]
      for (let p = a; p <= b; p++) m.set(p - offset, r)
    })
    hit.c_positions?.forEach((p) => m.set(p - offset, 'C'))
    return m
  }, [hit, offset])

  const blocks = useMemo(() => {
    if (!hit) return []
    const missing = new Set(hit.missing_positions)
    const out: { role: Role; a: number; b: number; label: string; note: string }[] = []
    ;(['A1', 'B1', 'A2', 'B2'] as Role[]).forEach((r, i) => {
      const [a, b] = hit.group_positions[i]
      let lower = false
      for (let p = a; p <= b; p++) if (missing.has(p)) lower = true
      const v = hit.known_sums[r as 'A1']
      out.push({ role: r, a: a - offset, b: b - offset, label: `${r[0]}${SUB[Number(r[1]) - 1]} = ${v === null ? '?' : (lower ? '≥' : '') + v}`, note: r.endsWith('1') ? 'bloque 1' : 'bloque 2' })
    })
    if (hit.c_positions) {
      hit.c_positions.forEach((p, i) => out.push({ role: 'C', a: p - offset, b: p - offset, label: `C${SUB[i]} = ${hit.known_sums[i ? 'C2' : 'C1'] ?? '?'}`, note: 'cierre' }))
    }
    return out
  }, [hit, offset])

  const height = TOP + CORD + 82
  const scale = fit ? Math.min(1.8, Math.max(0.35, Math.min((box - 4) / width, (boxH - 6) / height))) : zoom
  return (
    <div className="diagram-wrap">
      <div className="diagram-bar" role="toolbar" aria-label="Controles del diagrama">
        <button className={fit ? 'on' : ''} onClick={() => setFit(true)}>Ajustar al ancho</button>
        <button className={!fit ? 'on' : ''} onClick={() => { setFit(false); setZoom(1) }}>Tamaño real</button>
        <label>Zoom <input type="range" min={0.4} max={2.5} step={0.05} value={scale} onChange={(e) => { setFit(false); setZoom(Number(e.target.value)) }} /></label>
        <label><input type="checkbox" checked={showKnots} onChange={(e) => setShowKnots(e.target.checked)} /> Dibujar nudos</label>
        <span>{cords.length} cuerdas{offset ? ` (desde la #${offset + 1})` : ''}</span>
      </div>
      <div className="diagram-scroll" ref={wrap}>
        <svg width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} className="qdiagram" role="img"
          aria-label={`Diagrama de ${cords.length} cuerdas${hit ? ' con los bloques del modelo marcados' : ''}`} onMouseLeave={() => setTip(null)}>
          <rect x="0" y="0" width={width} height={height} fill="#f6efe2" />
          {/* franjas de bloque detrás de las cuerdas */}
          {blocks.map((r, i) => (r.a < 0 || r.b >= xs.length) ? null : (
            <g key={`b${i}`}>
              <rect x={xs[r.a] - 14} y={BAND - 2} width={xs[r.b] - xs[r.a] + 28} height={TOP + CORD - BAND + 10} rx="10" fill={ROLE_COLORS[r.role]} opacity=".13" />
              <rect x={xs[r.a] - 14} y={BAND - 2} width={xs[r.b] - xs[r.a] + 28} height="5" rx="2.5" fill={ROLE_COLORS[r.role]} />
              <text x={(xs[r.a] + xs[r.b]) / 2} y={BAND - 26} textAnchor="middle" fontSize="15" fontWeight="800" fill="#2b2118">{r.label}</text>
              <text x={(xs[r.a] + xs[r.b]) / 2} y={BAND - 11} textAnchor="middle" fontSize="11.5" fill="#7b6a58">{r.note}</text>
            </g>
          ))}
          {/* guías de posición decimal */}
          {showKnots && ROW_Y.map((y, i) => (
            <g key={`r${i}`}>
              <line x1={LEFT - 24} x2={width - 20} y1={y} y2={y} stroke="#c9b89e" strokeDasharray="2 6" />
              <text x={LEFT - 30} y={y + 4} textAnchor="end" fontSize="11.5" fill="#8a7a6a">{ROW_NAME[i]}</text>
            </g>
          ))}
          {/* cuerda principal */}
          <line x1="16" x2={width - 16} y1={TOP} y2={TOP} stroke="#b99f78" strokeWidth="9" strokeLinecap="round" />
          <line x1="16" x2={width - 16} y1={TOP} y2={TOP} stroke="#7d6648" strokeWidth="9" strokeDasharray="3 4" strokeLinecap="round" opacity=".55" />
          <text x="16" y={TOP - 12} fontSize="11.5" fill="#8a7a6a">cuerda principal</text>
          {gaps.map((g, i) => (
            <g key={`g${i}`}>
              <line x1={g.x - 9} x2={g.x + 9} y1={TOP + CORD + 58} y2={TOP + CORD + 58} stroke="#8a7a6a" />
              <text x={g.x} y={TOP + CORD + 72} textAnchor="middle" fontSize="10.5" fill="#7b6a58">{g.cm !== null ? `${g.cm} cm` : 's/d'}</text>
            </g>
          ))}
          {cords.map((c, i) => {
            const cols = patternColors(c.color, colorMap)
            const cx = xs[i]
            const role = roleAt.get(i) ?? null
            const hover = tip?.c.pos === c.pos
            return (
              <g key={c.cord_id} onMouseEnter={() => setTip({ c, x: cx * scale, y: (TOP + 40) * scale, role })} style={{ cursor: 'help' }}>
                <rect x={cx - STEP / 2} y={TOP} width={STEP} height={CORD + 50} fill="transparent" />
                <text x={cx} y={TOP - 4 - (i % 2 ? 0 : 0)} textAnchor="middle" fontSize="10" fill="#8a7a6a" transform={`translate(0 -14)`}>#{c.pos + 1}</text>
                {c.known ? (
                  <>
                    <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke="#5a4634" strokeWidth={hover ? 9 : 7.5} strokeLinecap="round" />
                    <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke={cols[0]} strokeWidth="5.5" strokeLinecap="round" />
                    {cols.length > 1 && <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke={cols[1]} strokeWidth="5.5" strokeDasharray="5 5" />}
                    {showKnots && c.value !== null && c.value > 0 && <Knots x={cx} value={c.value} color="#e9d3a6" />}
                  </>
                ) : (
                  <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke="#a59888" strokeWidth="2.5" strokeDasharray="3 5" />
                )}
                {c.subsidiaries > 0 && (
                  <g>
                    <path d={`M ${cx} ${TOP + 70} q 12 6 12 26 v ${CORD - 120}`} fill="none" stroke="#6f8fb0" strokeWidth="3" />
                    <text x={cx + 12} y={TOP + 70} fontSize="9.5" fill="#4f6f90" textAnchor="start">+{c.subsidiaries}</text>
                  </g>
                )}
                <text x={cx} y={TOP + CORD + 20} textAnchor="middle" fontSize="13.5" fontWeight="800" fill={c.known ? '#2b2118' : '#a59888'}>{c.known ? c.value : '—'}</text>
                <text x={cx} y={TOP + CORD + 35} textAnchor="middle" fontSize="9.5" fill="#7b6a58" fontFamily="ui-monospace, Consolas, monospace">{c.color ?? '?'}</text>
                {role && <circle cx={cx} cy={TOP + CORD + 45} r="3.5" fill={ROLE_COLORS[role]} />}
              </g>
            )
          })}
        </svg>
        {tip && (
          <div className="qd-tip" style={{ left: Math.min(tip.x + 14, box - 270), top: tip.y }}>
            <b>Cuerda #{tip.c.pos + 1}</b> · grupo {tip.c.group + 1}<br />
            {tip.c.known ? <>Valor <b>{tip.c.value}</b> = {digitsOf(tip.c.value ?? 0).map((d, i) => d ? `${d} ${ROW_NAME[i]}` : null).filter(Boolean).join(' + ') || '0'}</> : <>Valor ausente: <b>no es cero</b></>}<br />
            Color Ascher {tip.c.color ?? 'sin dato'}{tip.c.color && colorMap.get(tip.c.color.split(/[:\-/]/)[0]) ? ` (${colorMap.get(tip.c.color.split(/[:\-/]/)[0])?.description})` : ''}
            {tip.c.subsidiaries > 0 && <><br />{tip.c.subsidiaries} subsidiaria(s)</>}
            {tip.role && <><br />Rol en el modelo: <b>{tip.role}</b></>}
          </div>
        )}
      </div>
      <p className="qd-legend">
        Arriba: los bloques del modelo con sus sumas (≥ = incluye valores ausentes, es una cota inferior). # = orden registrado ·
        número en negrita = valor de la cuerda · letras = color Ascher · línea gris punteada y «—» = valor ausente, no es cero ·
        espacios entre grupos = <code>group_spacing_cm</code> registrado (s/d = sin dato).
      </p>
    </div>
  )
}
