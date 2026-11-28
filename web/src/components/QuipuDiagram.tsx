import { patternColors, ROLE_COLORS, type ColorMap } from '../lib/colors'
import type { CordRow, Hit } from '../lib/types'

/**
 * Diagrama 2D con la misma gramática visual que la ficha oficial de Huánuco: cuerda principal,
 * colgantes en el orden registrado (#n), valor en negrita, código Ascher, subsidiarias, distancias
 * entre grupos (group_spacing_cm, leído una vez por grupo) y llaves que marcan los bloques.
 * Un valor ausente se dibuja punteado con "—": nunca como cero.
 */
const STEP = 46
const TOP = 70
const CORD = 120
const GAP_UNIT = 16 // px por cm de espaciado registrado
const DEFAULT_GAP = 28

type Role = 'A1' | 'B1' | 'A2' | 'B2' | 'C'

export default function QuipuDiagram({
  cords, colorMap, hit, offset = 0,
}: { cords: CordRow[]; colorMap: ColorMap; hit: Hit | null; offset?: number }) {
  const xs: number[] = []
  const gaps: { x: number; cm: number | null }[] = []
  let x = 30
  cords.forEach((c, i) => {
    if (i > 0) {
      if (c.group !== cords[i - 1].group) {
        const cm = cords[i - 1].spacing ?? null
        const g = cm !== null ? Math.max(22, cm * GAP_UNIT) : DEFAULT_GAP
        gaps.push({ x: x + g / 2 + STEP / 2, cm })
        x += STEP + g
      } else x += STEP
    }
    xs.push(x)
  })
  const width = x + 40
  const roleBlocks: { role: Role; a: number; b: number; label: string }[] = []
  if (hit) {
    const roles: Role[] = ['A1', 'B1', 'A2', 'B2']
    roles.forEach((r, i) => {
      const [a, b] = hit.group_positions[i]
      roleBlocks.push({ role: r, a: a - offset, b: b - offset, label: `${r} = ${hit.known_sums[r as 'A1'] ?? '?'}${hit.sums_are_lower_bounds ? '*' : ''}` })
    })
    if (hit.c_positions) {
      const [a, b] = hit.c_positions
      roleBlocks.push({ role: 'C', a: a - offset, b: b - offset, label: `C = ${hit.known_sums.C1 ?? '?'} · ${hit.known_sums.C2 ?? '?'}` })
    }
  }
  const height = TOP + CORD + 170
  return (
    <div className="diagram-wrap">
      <svg width={width} height={height} className="qdiagram" role="img" aria-label="Diagrama de la ficha">
        <rect x="0" y="0" width={width} height={height} fill="#fbf7f0" />
        <line x1="16" x2={width - 16} y1={TOP} y2={TOP} stroke="#6f5b4b" strokeWidth="7" strokeLinecap="round" />
        {gaps.map((g, i) => (
          <g key={`g${i}`}>
            <line x1={g.x - 30} x2={g.x + 30} y1={TOP + 38} y2={TOP + 38} stroke="#8a7a6a" strokeWidth="1" />
            <line x1={g.x - 30} x2={g.x - 30} y1={TOP + 33} y2={TOP + 43} stroke="#8a7a6a" />
            <line x1={g.x + 30} x2={g.x + 30} y1={TOP + 33} y2={TOP + 43} stroke="#8a7a6a" />
            <text x={g.x} y={TOP + 56} textAnchor="middle" className="qd-gap">{g.cm !== null ? `${g.cm} cm` : 's/d'}</text>
          </g>
        ))}
        {cords.map((c, i) => {
          const cols = patternColors(c.color, colorMap)
          const cx = xs[i]
          return (
            <g key={c.cord_id}>
              <text x={cx} y={TOP - 14} textAnchor="middle" className="qd-ord">#{c.pos + 1}</text>
              {c.known ? (
                <>
                  <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke="#8d7e70" strokeWidth="7" />
                  <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke={cols[0]} strokeWidth="5" />
                  {cols.length > 1 && (
                    <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke={cols[1]} strokeWidth="5" strokeDasharray="4 4" />
                  )}
                  <line x1={cx - 2.5} x2={cx - 2.5} y1={TOP + 4} y2={TOP + CORD} stroke="#00000022" strokeWidth="0.8" />
                </>
              ) : (
                <line x1={cx} x2={cx} y1={TOP + 4} y2={TOP + CORD} stroke="#b7aa9b" strokeWidth="2" strokeDasharray="3 5" />
              )}
              <text x={cx} y={TOP + CORD + 22} textAnchor="middle" className={c.known ? 'qd-val' : 'qd-val missing'}>
                {c.known ? c.value : '—'}
              </text>
              <text x={cx} y={TOP + CORD + 40} textAnchor="middle" className="qd-col">{c.color ?? '?'}</text>
              {c.subsidiaries > 0 && (
                <g>
                  <path d={`M ${cx} ${TOP + 48} h 12 v ${CORD - 28}`} fill="none" stroke="#9fb4c8" strokeWidth="3" />
                  <text x={cx + 12} y={TOP + CORD + 58} textAnchor="middle" className="qd-sub">+{c.subsidiaries} sub</text>
                </g>
              )}
            </g>
          )
        })}
        {roleBlocks.map((r, i) => {
          if (r.a < 0 || r.b >= xs.length) return null
          const x0 = xs[r.a] - 14
          const x1 = xs[r.b] + 14
          const y = TOP + CORD + 82
          return (
            <g key={`r${i}`}>
              <path d={`M ${x0} ${y - 8} v 8 H ${x1} v -8`} fill="none" stroke={ROLE_COLORS[r.role]} strokeWidth="2.5" />
              <text x={(x0 + x1) / 2} y={y + 20} textAnchor="middle" className="qd-role" fill={ROLE_COLORS[r.role]}>{r.label}</text>
              <text x={(x0 + x1) / 2} y={y + 36} textAnchor="middle" className="qd-block">
                {r.role === 'C' ? 'cierre de bloques' : r.role.endsWith('1') ? 'bloque 1' : 'bloque 2'}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="qd-legend">
        # = orden registrado · negrita = valor total · letras = código de color Ascher · punteado gris y "—" = valor ausente
        (no es cero) · las distancias son las registradas en <code>group_spacing_cm</code> (s/d = sin dato)
        {hit?.sums_are_lower_bounds ? ' · * suma con valores ausentes (cota inferior)' : ''}
      </p>
    </div>
  )
}
