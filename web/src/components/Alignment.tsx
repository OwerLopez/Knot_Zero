import { useEffect, useMemo, useState } from 'react'
import { ROLES, rolePositions, type Role } from '../lib/engine'
import { patternColors, ROLE_COLORS, type ColorMap } from '../lib/colors'
import { categoriesOf, categoryAgreement, type BlockCategories } from '../lib/categories'
import { loadFichaCords, REFERENCE_ID } from '../lib/corpus'
import type { CordRow, Hit } from '../lib/types'

const BLOCK_NAME = { A1: 'A₁', B1: 'B₁', A2: 'A₂', B2: 'B₂' } as const

/** Barra anidada: cada macrocategoría (bloque) partida en sus categorías (series de color). */
function CategoryBar({ blocks, colors, label }: { blocks: BlockCategories[]; colors: ColorMap; label: string }) {
  const halves = [blocks.slice(0, 2), blocks.slice(2, 4)]
  return (
    <div className="cat-record">
      <h3>{label}</h3>
      <div className="cat-halves">
        {halves.map((half, h) => {
          const total = Math.max(1, half.reduce((s, b) => s + b.sum, 0))
          return (
            <div key={h} className="cat-half">
              <span className="cat-half-name">{h === 0 ? 'Bloque 1' : 'Bloque 2'}</span>
              <div className="cat-bar">
                {half.map((b) => (
                  <div key={b.block} className="cat-block" style={{ flexGrow: Math.max(b.sum, total * 0.04), borderColor: ROLE_COLORS[b.block] }}>
                    <b style={{ color: ROLE_COLORS[b.block] }}>{BLOCK_NAME[b.block]} {b.incomplete ? '≥' : ''}{b.sum}</b>
                    <div className="cat-segs">
                      {b.categories.map((c, i) => (
                        <i key={i} title={`Cuerdas ${c.start + 1}–${c.end + 1} · color ${c.color ?? 'sin dato'} · suma ${c.incomplete ? '≥' : ''}${c.sum}`}
                          style={{ flexGrow: Math.max(c.sum, b.sum * 0.03 + 0.5), background: patternColors(c.color, colors)[0] }}>
                          <em>{c.incomplete ? '≥' : ''}{c.sum}</em>
                        </i>
                      ))}
                    </div>
                    <small>{b.categories.length} {b.categories.length === 1 ? 'categoría' : 'categorías'}</small>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const names: Record<Role, string> = { A1: 'A₁', B1: 'B₁', C1: 'C₁', A2: 'A₂', B2: 'B₂', C2: 'C₂' }
const number = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })

function measure(hit: Hit, role: Role) {
  const positions = rolePositions(hit, role)
  const value = hit.known_sums[role]
  return { positions, value, incomplete: positions ? hit.missing_positions.some((i) => i >= positions[0] && i <= positions[1]) : false }
}

export default function Alignment({ reference, candidate, label, candidateCords, refGroups, colors }: {
  reference: Hit; candidate: Hit; label: string
  candidateCords?: CordRow[]; refGroups?: [number, number][]; colors?: ColorMap
}) {
  const [refCords, setRefCords] = useState<CordRow[] | null>(null)
  useEffect(() => {
    if (!refGroups) return
    let alive = true
    loadFichaCords(REFERENCE_ID, refGroups).then((r) => { if (alive) setRefCords(r.cords) }).catch(() => setRefCords(null))
    return () => { alive = false }
  }, [refGroups])
  const cats = useMemo(() => (refCords && candidateCords ? { ref: categoriesOf(refCords, reference), cand: categoriesOf(candidateCords, candidate) } : null),
    [refCords, candidateCords, reference, candidate])
  const agreement = cats ? categoryAgreement(cats.ref, cats.cand) : null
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
    {cats && colors && agreement && (
      <div className="cat-compare">
        <h3 className="cat-title">Categorías dentro de cada macrocategoría</h3>
        <p className="muted small">
          Una categoría es una serie de cuerdas contiguas del mismo color dentro de un grupo («el grupo manda sobre el color»). En
          Huánuco reproduce las categorías del modelo: estatal 400 | 400 y 300 | 400; local 360 | 440 y 240 | 180 | 40 | 120.
          Es un diagnóstico y no entra en el puntaje, porque el color es propio de cada localidad.
        </p>
        <CategoryBar blocks={cats.ref} colors={colors} label="Huánuco · QU1001" />
        <CategoryBar blocks={cats.cand} colors={colors} label={label} />
        <p className="cat-verdict">
          Número de categorías por macrocategoría: Huánuco {agreement.ref.join(' · ')}, {label.split(' ')[0]} {agreement.cand.join(' · ')}.
          Coinciden en <b>{agreement.same} de {agreement.total}</b>.
        </p>
      </div>
    )}
  </section>
}
