import {
  Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import type { Components, CorpusNull, NullSummary, PowerCell } from '../lib/types'

const AXIS = { stroke: '#8c8174', fontSize: 11 }

export function NullHistogram({ summary, title }: { summary: NullSummary; title: string }) {
  const data = summary.hist.map((count, i) => ({
    bin: (summary.edges[i] + summary.edges[i + 1]) / 2,
    count,
  }))
  return (
    <div className="chart">
      <div className="chart-title">
        {title}
        <span className="pill">p = {summary.p_value < 0.001 ? '<0.001' : summary.p_value.toFixed(3)}</span>
      </div>
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={data} margin={{ top: 8, right: 10, bottom: 4, left: -18 }}>
          <CartesianGrid stroke="#2a2420" vertical={false} />
          <XAxis dataKey="bin" type="number" domain={[0, 1]} tickCount={6} {...AXIS} />
          <YAxis {...AXIS} />
          <Tooltip
            contentStyle={{ background: '#1c1815', border: '1px solid #3a322b', fontSize: 12 }}
            formatter={(v: number) => [v, 'mezclas']}
            labelFormatter={(l: number) => `puntaje ≈ ${l.toFixed(2)}`}
          />
          <Bar dataKey="count" fill="#6b5d4f" isAnimationActive={false} />
          <ReferenceLine x={summary.observed} stroke="#f4d03f" strokeWidth={2} />
        </BarChart>
      </ResponsiveContainer>
      <div className="chart-foot">
        <span style={{ color: '#f4d03f' }}>━ orden real</span> · {summary.n_perm.toLocaleString('es-PE')} mezclas · media nula{' '}
        {summary.null_mean?.toFixed(2)} · q99 {summary.null_q99?.toFixed(2)}
      </div>
    </div>
  )
}

const LABELS: Record<keyof Components, string> = {
  balance: 'Balance de bloques',
  head_share: 'Proporción A/(A+B)',
  head_equality: 'A₂ = A₁',
  c_ratio: 'Proporción de C',
  c_equality: 'C₂ = C₁',
  color_echo: 'Eco de color',
  subsidiaries: 'Subsidiarias en B₁',
}

export function ComponentBars({ components }: { components: Components }) {
  return (
    <div className="components">
      {(Object.keys(LABELS) as (keyof Components)[]).map((k) => (
        <div key={k} className="comp-row">
          <span>{LABELS[k]}</span>
          <div className="bar"><div style={{ width: `${Math.round(components[k] * 100)}%` }} /></div>
          <b>{components[k].toFixed(2)}</b>
        </div>
      ))}
    </div>
  )
}

export function PowerGrid({ grid }: { grid: PowerCell[] }) {
  const noises = [...new Set(grid.map((g) => g.noise))]
  const missings = [...new Set(grid.map((g) => g.missing))]
  const cell = (n: number, m: number) => grid.find((g) => g.noise === n && g.missing === m)
  return (
    <table className="power">
      <thead>
        <tr>
          <th>ruido ↓ / faltantes →</th>
          {missings.map((m) => <th key={m}>{Math.round(m * 100)} %</th>)}
        </tr>
      </thead>
      <tbody>
        {noises.map((n) => (
          <tr key={n}>
            <th>{Math.round(n * 100)} %</th>
            {missings.map((m) => {
              const c = cell(n, m)
              const r = c?.recall ?? 0
              return (
                <td key={m} style={{ background: `rgba(72, 201, 176, ${0.1 + r * 0.7})` }}>
                  {Math.round(r * 100)} %
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function CorpusNullChart({ data }: { data: CorpusNull }) {
  const rows = data.null_counts_hist.map((n, k) => ({ k, n }))
  const maxK = Math.max(data.real + 2, rows.length)
  for (let k = rows.length; k < maxK; k++) rows.push({ k, n: 0 })
  return (
    <div className="chart">
      <div className="chart-title">
        Regla: puntaje ≥ {data.threshold.toFixed(2)}
        <span className="pill">p = {data.p_value < 0.001 ? '<0.001' : data.p_value.toFixed(3)}</span>
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={rows} margin={{ top: 8, right: 10, bottom: 4, left: -18 }}>
          <CartesianGrid stroke="#2a2420" vertical={false} />
          <XAxis dataKey="k" {...AXIS} />
          <YAxis {...AXIS} />
          <Tooltip contentStyle={{ background: '#1c1815', border: '1px solid #3a322b', fontSize: 12 }}
            formatter={(v: number) => [v, 'corpus barajados']} labelFormatter={(l: number) => `${l} fichas cumplen la regla`} />
          <Bar dataKey="n" fill="#6b5d4f" isAnimationActive={false} />
          <ReferenceLine x={data.real} stroke="#f4d03f" strokeWidth={2} />
        </BarChart>
      </ResponsiveContainer>
      <div className="chart-foot">
        <span style={{ color: '#f4d03f' }}>━ corpus real: {data.real} fichas</span> · barajado: media {data.null_mean}, máx {data.null_max}
      </div>
    </div>
  )
}
