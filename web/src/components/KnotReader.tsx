import { lazy, Suspense, useMemo, useState } from 'react'

const KnotVision = lazy(() => import('./KnotVision'))

/**
 * Lector interactivo del sistema decimal de nudos (Ascher y Ascher 1981, cap. 2):
 * millares, centenas y decenas como nudos simples agrupados; en las unidades, un nudo largo
 * de n vueltas (n ≥ 2) o un nudo en forma de ocho (n = 1). El cero es un espacio sin nudos.
 */
const ROWS = [
  { name: 'millares', y: 66 },
  { name: 'centenas', y: 142 },
  { name: 'decenas', y: 218 },
  { name: 'unidades', y: 300 },
] as const
const HUANUCO = [
  { v: 400, label: 'albañiles' }, { v: 150, label: 'yanaconas' }, { v: 240, label: 'pastores' },
  { v: 68, label: 'tambo' }, { v: 500, label: 'guerra' }, { v: 1880, label: 'bloque local' },
]

function Knots({ digit, row }: { digit: number; row: number }) {
  const y = ROWS[row].y
  if (digit === 0) return <text x="166" y={y + 4} className="row-label" textAnchor="start" opacity=".75">sin nudos (0)</text>
  if (row === 3 && digit === 1) {
    return <path key={`e${digit}`} className="knot" style={{ animation: 'knot-in .4s ease-out both' }}
      d={`M150 ${y - 14} c 14 -2 14 12 0 14 c -14 2 -14 12 0 14 c 14 -2 14 -26 0 -28 z`} fill="#e7c98f" stroke="#7a5b2c" strokeWidth="1.5" />
  }
  if (row === 3) {
    const h = 10 + digit * 6.5
    return (
      <g className="knot" style={{ animation: 'knot-in .45s ease-out both' }}>
        <rect x="141" y={y - h / 2} width="18" height={h} rx="8" fill="#e7c98f" stroke="#7a5b2c" strokeWidth="1.5" />
        {Array.from({ length: digit }, (_, i) => (
          <path key={i} d={`M142 ${y - h / 2 + 6 + i * ((h - 12) / Math.max(1, digit - 1))} q 8 4 16 0`} fill="none" stroke="#7a5b2c" strokeWidth="1.2" />
        ))}
      </g>
    )
  }
  const gap = 11
  return (
    <g>
      {Array.from({ length: digit }, (_, i) => (
        <ellipse key={`${row}-${i}-${digit}`} className="knot" cx="150" cy={y - ((digit - 1) * gap) / 2 + i * gap} rx="9" ry="5"
          fill="#e7c98f" stroke="#7a5b2c" strokeWidth="1.5" style={{ animation: `knot-in .35s ease-out ${i * 0.05}s both` }} />
      ))}
    </g>
  )
}

export default function KnotReader() {
  const [value, setValue] = useState(400)
  const [vision, setVision] = useState(false)
  const digits = useMemo(() => {
    const s = String(value).padStart(4, '0')
    return [Number(s[0]), Number(s[1]), Number(s[2]), Number(s[3])]
  }, [value])
  return (
    <section className="read-khipu" aria-labelledby="read-title">
      <div>
        <h3 id="read-title">Lee un quipu en 20 segundos</h3>
        <p>
          Cada cuerda colgante guarda un número en base 10. Cerca de la cuerda principal van los millares; más abajo, las
          centenas y las decenas, con un nudo simple por unidad. Al final van las unidades: un nudo largo con tantas vueltas
          como el dígito, o un nudo en ocho si es 1. Un cero es un espacio sin nudos.
        </p>
        <p className="muted small">Fuente: Ascher y Ascher (1981), <i>Code of the Quipu</i>, cap. 2.</p>
        <div className="number-pick" role="group" aria-label="Valores del testimonio de 1549">
          {HUANUCO.map((h) => (
            <button key={h.v} className={value === h.v ? 'on' : ''} onClick={() => setValue(h.v)} title={h.label}>{h.v}</button>
          ))}
        </div>
        <label className="number-input">
          Prueba otro número
          <input type="range" min={1} max={2999} value={value} onChange={(e) => setValue(Number(e.target.value))} />
          <output aria-live="polite">{value.toLocaleString('es-PE')}</output>
        </label>
        <div className="knot-legend">
          {digits.map((d, i) => <span key={i}><b>{d}</b> {ROWS[i].name}</span>)}
        </div>
        <details className="knot-vision-details" onToggle={(e) => { if (e.currentTarget.open) setVision(true) }}>
          <summary>Lector de nudos con IA experimental</summary>
          {vision && <Suspense fallback={<p role="status">Abriendo el lector…</p>}><KnotVision /></Suspense>}
        </details>
      </div>
      <svg viewBox="-50 0 380 360" className="knot-demo" role="img"
        aria-label={`Cuerda con el valor ${value}: ${digits.map((d, i) => `${d} ${ROWS[i].name}`).join(', ')}`}>
        <path d="M20 22 C 110 14 210 14 300 22" fill="none" stroke="#cbb58f" strokeWidth="9" strokeLinecap="round" />
        <path d="M20 22 C 110 14 210 14 300 22" fill="none" stroke="#9d8763" strokeWidth="9" strokeDasharray="3 4" strokeLinecap="round" opacity=".6" />
        <path d="M150 20 C 152 120 147 230 150 345" fill="none" stroke="#b98d4f" strokeWidth="7" strokeLinecap="round" />
        <path d="M150 20 C 152 120 147 230 150 345" fill="none" stroke="#7a5b2c" strokeWidth="7" strokeDasharray="2 5" opacity=".55" />
        {ROWS.map((r, i) => (
          <g key={r.name}>
            <line x1="40" x2="128" y1={r.y} y2={r.y} className="row-line" />
            <line x1="172" x2="290" y1={r.y} y2={r.y} className="row-line" />
            <text x="36" y={r.y + 4} className="row-label" textAnchor="end">{r.name}</text>
            <text x="312" y={r.y + 6} className="row-count" textAnchor="end">{digits[i]}</text>
          </g>
        ))}
        {digits.map((d, i) => <Knots key={`${i}-${d}`} digit={d} row={i} />)}
      </svg>
    </section>
  )
}
