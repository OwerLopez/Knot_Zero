import type { Results, Status } from '../lib/types'
import { ruleText, runRules } from '../lib/rules'
import InfoTip from './InfoTip'

const STATUS: Record<Status, string> = {
  compatible_fuerte: 'Compatible fuerte', compatible: 'Compatible', parecido_no_significativo: 'Parecido, no significativo',
  no_compatible: 'No compatible', no_evaluable: 'No evaluable',
}
const fmtP = (p: number) => (p < 0.001 ? '<0.001' : p.toFixed(3))
const n = (x: number) => x.toLocaleString('es-PE')

/**
 * Sensibilidad a la regla «sin nudos = 0» (A. Rojas) frente a «un campo vacío no es cero» (bases).
 * Todo número viene de results.zero_reading, calculado por el mismo motor con el mismo presupuesto
 * de mezclas que la lectura oficial.
 */
export default function ZeroReading({ results, onSelect }: { results: Results; onSelect: (id: string) => void }) {
  const z = results.zero_reading
  if (!z) return null
  const c = z.counts
  const rules = runRules(results)
  return (
    <section className="zero-reading" aria-labelledby="zr-title">
      <h3 id="zr-title">¿Y si una cuerda sin nudos vale cero? <InfoTip label="Cuándo se registra un cero" wide>
        <p>Las bases piden no contar como cero un campo vacío. Alejo Rojas respondió a los equipos que una cuerda sin nudos vale cero.
          Las dos reglas se concilian con la edición Large, que registra cómo termina cada cuerda: sin nudos y con el extremo intacto
          es un cero. En una cuerda rota, cortada o deshilachada los nudos pudieron perderse y el valor sigue siendo desconocido.</p>
        <p>Esta lectura usa el mismo motor y la misma regla de compatibilidad: {ruleText(rules).compatible}.
          Se hicieron {n(z.n_perm)} mezclas de cuerdas por ficha{z.n_perm === rules.nPerm ? ', igual que en la corrida oficial' : ''}.</p>
      </InfoTip></h3>
      <p className="lead-line">Prueba con ceros para las cuerdas sin nudos cuyo extremo se conserva intacto.</p>
      <div className="kpis wide">
        <div><span>Colgantes sin nudos (fichas escaneadas)</span><b>{n(c.knotless_total)}</b></div>
        <div><span>Extremo intacto: cuentan como 0</span><b>{n(c.intact_zero)}</b></div>
        <div><span>Rotos o deshilachados: desconocidos</span><b>{n(c.damaged_unknown)}</b></div>
        <div><span>Sin dato de terminación: desconocidos</span><b>{n(c.no_termination_unknown)}</b></div>
        <div><span>Fichas evaluables</span><b>{z.evaluable_official} → {z.evaluable_zero}</b></div>
        <div><span>Top {z.official_top5.length} que se mantiene</span><b>{z.top5_overlap} de {z.official_top5.length}</b></div>
      </div>
      <div className="grid2">
        <div>
          <h4>El top {z.official_top5.length} oficial bajo esta lectura</h4>
          <table className="rank">
            <thead><tr><th>Ficha</th><th>Puesto oficial</th><th>Puesto con ceros</th><th>Puntaje con ceros</th></tr></thead>
            <tbody>
              {z.official_top5.map((r) => (
                <tr key={r.ficha_id} onClick={() => onSelect(r.ficha_id)}>
                  <td>{r.quipu_id}</td><td>#{r.official_rank}</td><td>{r.zero_rank ? `#${r.zero_rank}` : 'no evaluable'}</td>
                  <td>{r.zero_score === null ? '—' : r.zero_score.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h4>Las primeras {z.top10.length} fichas con ceros <InfoTip label="Cómo leer el ranking con ceros">
            <p>Entre paréntesis, el puesto oficial. «Ceros» indica cuántas cuerdas de la ficha pasan de desconocidas a cero.
              Sin prueba de motivos señuelo en esta lectura, el estado máximo es «compatible». El ranking oficial sigue la regla de las bases.</p>
          </InfoTip></h4>
          <p className="lead-line">El puesto oficial se indica entre paréntesis.</p>
          <table className="rank">
            <thead><tr><th>#</th><th>Ficha</th><th>Estado</th><th>Puntaje</th><th>q cuerdas</th><th>p grupos</th><th>Ceros</th></tr></thead>
            <tbody>
              {z.top10.map((r) => (
                <tr key={r.ficha_id} onClick={() => onSelect(r.ficha_id)}>
                  <td>{r.rank}</td><td>{r.quipu_id}{r.official_rank ? <small className="muted"> (#{r.official_rank})</small> : null}</td>
                  <td><i className={`dot ${r.status}`} /> {STATUS[r.status]}</td>
                  <td>{r.score.toFixed(3)}</td><td>{fmtP(r.q_cords)}</td><td>{fmtP(r.p_groups)}</td><td>{r.converted_cords}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
