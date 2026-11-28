import Alignment from './Alignment'
import type { Candidate, NullSummary, Results } from '../lib/types'

const fmt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 5 })
export default function PrintableEvidence({ candidate: c, results, nulls, onBack }: {
  candidate: Candidate; results: Results; nulls?: { cords: NullSummary; groups: NullSummary }; onBack: () => void
}) {
  return <article className="page research-page print-evidence">
    <div className="research-actions print-hide"><button onClick={onBack}>Volver a la ficha</button><button onClick={() => window.print()}>Imprimir o guardar como PDF</button></div>
    <h2>Ficha de evidencia · {c.quipu_id} · {c.okr_id ?? 'KH sin registrar'}</h2>
    <p>Procedencia {c.provenance ?? 'sin dato'} · museo o colección {c.museum ?? 'sin dato'} · rango {c.rank}.</p>
    <Alignment candidate={c.hit} reference={results.controls.positive_reference.hit} label={c.quipu_id} />
    <h3>Pruebas de azar</h3>
    <table className="rank"><thead><tr><th>Modelo</th><th>Mezclas</th><th>p</th><th>q BH</th></tr></thead>
      <tbody><tr><td>Cuerdas</td><td>{nulls?.cords.n_perm ?? 'Sin dato'}</td><td>{fmt.format(c.p_cords)}</td><td>{fmt.format(c.q_cords)}</td></tr>
        <tr><td>Grupos</td><td>{nulls?.groups.n_perm ?? 'Sin dato'}</td><td>{fmt.format(c.p_groups)}</td><td>{fmt.format(c.q_groups)}</td></tr></tbody></table>
    <p>Puntaje {fmt.format(c.score)} · completitud {fmt.format(c.window_completeness * 100)} % · E-value {fmt.format(c.e_value)}.</p>
    {c.knot_verification && <><h3>Cotejo con los nudos aceptados</h3><p>{c.knot_verification.verificado} de {c.knot_verification.cords} cuerdas verificadas.
      Discrepancias {c.knot_verification.discrepancia}, sin valor {c.knot_verification.sin_valor} y sin nudos aceptados {c.knot_verification.sin_nudos_aceptados}.</p></>}
    <h3>Fuentes y alcance</h3>
    <p>Corrida {results.meta.generated_at}. La coincidencia cuantifica la similitud estructural con la réplica oficial.</p>
    <p><a href="https://github.com/open-quipu/quipus">Open Quipu Large</a> · <a href="https://doi.org/10.5281/zenodo.18025748">Open Khipu Repository</a> · <a href="https://hackatonquipu.com/recursos/huanuco/presentation.pdf">Rojas</a> · <a href="https://www.chungara.cl/Vols/1983/Vol10/La_mit%27a_al_Tawaitinsuyu.pdf">Murra</a>.</p>
  </article>
}
