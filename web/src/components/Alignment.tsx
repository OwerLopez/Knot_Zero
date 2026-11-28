import { ROLES, rolePositions, type Role } from '../lib/engine'
import { ROLE_COLORS } from '../lib/colors'
import type { Hit } from '../lib/types'

const names: Record<Role, string> = { A1: 'A₁', B1: 'B₁', C1: 'C₁', A2: 'A₂', B2: 'B₂', C2: 'C₂' }
const number = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })

function measure(hit: Hit, role: Role) {
  const positions = rolePositions(hit, role)
  const value = hit.known_sums[role]
  return { positions, value, incomplete: positions ? hit.missing_positions.some((i) => i >= positions[0] && i <= positions[1]) : false }
}

export default function Alignment({ reference, candidate, label }: { reference: Hit; candidate: Hit; label: string }) {
  const max = Math.max(1, ...ROLES.flatMap((r) => [reference.known_sums[r] ?? 0, candidate.known_sums[r] ?? 0]))
  const row = (hit: Hit, name: string) => <div className="align-record">
    <h3>{name}</h3>
    <div className="align-columns">
      {ROLES.map((role) => {
        const { value, incomplete, positions } = measure(hit, role)
        return <div key={role} className="align-cell" style={{ borderColor: ROLE_COLORS[role === 'C1' || role === 'C2' ? 'C' : role] }}>
          <span>{names[role]}</span>
          <b>{value === null ? 'Sin dato' : (incomplete ? '≥ ' : '') + number.format(value)}</b>
          <div className="align-track" aria-hidden="true"><i style={{ width: ((value ?? 0) / max * 100) + '%', background: ROLE_COLORS[role === 'C1' || role === 'C2' ? 'C' : role] }} /></div>
          {positions && <small title="Posiciones internas, desde uno">{positions[0] === positions[1] ? positions[0] + 1 : `${positions[0] + 1}–${positions[1] + 1}`}</small>}
        </div>
      })}
    </div>
  </div>

  return <section className="research-card alignment">
    <h2>Alineamiento de la coincidencia</h2>
    <p className="muted">Cada barra usa la misma escala. Las posiciones indican qué cuerdas forman cada bloque.</p>
    {row(reference, 'Huánuco · QU1001')}
    <svg className="align-bridges" viewBox="0 0 600 32" preserveAspectRatio="none" aria-hidden="true">
      {ROLES.map((role, i) => <line key={role} x1={50 + i * 100} x2={50 + i * 100} y1="0" y2="32" stroke={ROLE_COLORS[role === 'C1' || role === 'C2' ? 'C' : role]} />)}
    </svg>
    {row(candidate, label)}
  </section>
}
