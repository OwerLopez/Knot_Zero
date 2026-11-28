import { CONCORDANCE, SOURCES, TIMELINE } from '../lib/history'
import { ROLE_COLORS } from '../lib/colors'
import type { Results } from '../lib/types'

/** Huellas SHA-256 de los archivos oficiales usados (comprobadas con `sha256sum`). */
const FILES = [
  { file: 'Open Quipu Medium · quipus.sqlite', sha: '68e521b04b7e2b97e17e0615b3e3f497d7a3ba9e4dbf9a83e755535ba4128404',
    url: 'https://raw.githubusercontent.com/open-quipu/quipus/00f56d77fd021ead55177dd046c34340638c2609/medium/quipus.sqlite' },
  { file: 'Open Quipu Large · quipus.sqlite', sha: '9db036c342c78f7edd6f63f40a511fa1ee5be9e8a141b5377fc4b6aa71e2df7f',
    url: 'https://raw.githubusercontent.com/open-quipu/quipus/00f56d77fd021ead55177dd046c34340638c2609/large/quipus.sqlite' },
  { file: 'Huánuco QU1001 · cords.csv', sha: 'e0a7a42cceabc3d26a0ecbd70c0acad1cdc03cea098cfadfcbd61377bb38d3f2',
    url: 'https://hackatonquipu.com/recursos/huanuco/cords.csv' },
  { file: 'Huánuco QU1001 · quipus.sqlite', sha: '82cb5dd139af633f6d0dabca54ab7802842e1b4c6acc7e6c2ac841d2dbe75e89',
    url: 'https://hackatonquipu.com/recursos/huanuco/quipus.sqlite' },
  { file: 'Rojas · presentation.pdf', sha: 'dd1dc5f0597624cdd861ab3427d03d6cbd66b9a604d98a4390a5a8f748d3a3e3',
    url: 'https://hackatonquipu.com/recursos/huanuco/presentation.pdf' },
  { file: "Murra (1983) · La_mit'a_al_Tawaitinsuyu.pdf", sha: 'cf5a392c29aae79bb556112e5e4cdf013758e6c0b34d374d991aed8625fdd131',
    url: SOURCES.murra.url },
]

const GROUP_COLOR: Record<string, string> = { ...ROLE_COLORS, C1: ROLE_COLORS.C, C2: ROLE_COLORS.C, otros: '#8e8778' }

export default function Sources({ results }: { results: Results }) {
  const ref = results.motif.reference
  const sum = (g: string, key: 'ficha' | 'rojas') => CONCORDANCE.filter((r) => r.group === g).reduce((a, r) => a + (r[key] ?? 0), 0)
  const diffs = CONCORDANCE.filter((r) => r.rojas !== r.ficha)
  return (
    <div className="page">
      <h2>Fuentes y cotejo</h2>
      <p className="lead muted">
        Todo lo que muestra KnotZero se puede comprobar. Aquí están las fuentes históricas con su página, la ficha oficial
        de Huánuco cotejada cuerda por cuerda con Rojas y con Murra, y la huella digital de cada archivo descargado.
      </p>

      <section className="timeline" aria-labelledby="tl">
        <h3 id="tl" className="section-title">Del testimonio de 1549 al modelo</h3>
        <ol>
          {TIMELINE.map((e, i) => (
            <li key={i}>
              <span className="year">{e.year}</span>
              <span className="ttl">{e.title}</span>
              <p>{e.fact.text}</p>
              <cite>{SOURCES[e.fact.source].label}, {e.fact.locator}</cite>
            </li>
          ))}
        </ol>
      </section>

      <h3 className="section-title" style={{ marginTop: 46 }}>La ficha de Huánuco, cuerda por cuerda</h3>
      <p className="lead muted">
        La ficha QU1001 del reto ordena 26 colgantes y dos subsidiarias. Murra (1983) numera el testimonio de otra forma: pone los
        10 y 20 yanaconas como cuerdas propias y trata la minería aparte. Las sumas de los bloques coinciden.
      </p>
      {diffs.length > 0 && (
        <div className="callout">
          <b>Una discrepancia, sin efecto en la búsqueda.</b>{' '}
          {diffs.map((r) => `La cuerda ${r.cord} (${r.service.toLowerCase()}) vale ${r.ficha} en la ficha oficial, pero ${r.rojas} en la presentación de Rojas y ${r.murra.value} en Murra.`).join(' ')}{' '}
          Pertenece al grupo «otros» (cuerdas 22 a 24), que no entra en la firma (A + B) + C. Usamos el valor de la ficha oficial, como piden las bases.
        </div>
      )}
      <div className="research-scroll">
        <table className="sources-table">
          <thead>
            <tr><th>Cuerda</th><th>Bloque</th><th>Servicio (testimonio de 1549)</th><th>Ficha QU1001</th><th>Rojas</th><th>Murra</th><th>Nota</th></tr>
          </thead>
          <tbody>
            {CONCORDANCE.map((r) => {
              const diff = r.rojas !== r.ficha
              return (
                <tr key={r.cord} className={diff ? 'diff' : ''}>
                  <td>#{r.cord}</td>
                  <td><span className="grp" style={{ background: GROUP_COLOR[r.group] }}>{r.group}</span></td>
                  <td>{r.service}</td>
                  <td className={`num ${diff ? 'bad' : ''}`}>{r.ficha}</td>
                  <td className="num">{r.rojas ?? '—'}</td>
                  <td className="num">{r.murra.value ?? '—'}{r.murra.n !== null && r.murra.n !== r.cord ? <small> (c. {r.murra.n})</small> : null}</td>
                  <td><small>{r.murra.note ?? ''}</small></td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr><td colSpan={7}>
              <div className="callout ok">
                Sumas según la ficha: A₁ = {sum('A1', 'ficha')}, B₁ = {sum('B1', 'ficha')}, C₁ = {sum('C1', 'ficha')} · A₂ = {sum('A2', 'ficha')}, B₂ = {sum('B2', 'ficha')}, C₂ = {sum('C2', 'ficha')}.
                El motor deriva la misma firma de la ficha: ({ref.A1} + {ref.B1}) + {ref.C1} = {ref.block_state} y ({ref.A2} + {ref.B2}) + {ref.C2} = {ref.block_local}.
              </div>
            </td></tr>
          </tfoot>
        </table>
      </div>

      <h3 className="section-title" style={{ marginTop: 46 }}>Archivos oficiales y su huella SHA-256</h3>
      <p className="lead muted">
        Si descargas cualquiera de estos archivos y calculas su SHA-256, debe dar exactamente este valor. El corpus no se copia en
        este repositorio (bases, sección 8): la web lo lee en vivo desde la fuente fijada.
      </p>
      <table className="sources-table">
        <thead><tr><th>Archivo</th><th>SHA-256</th></tr></thead>
        <tbody>
          {FILES.map((f) => (
            <tr key={f.file}><td><a href={f.url} target="_blank" rel="noreferrer">{f.file}</a></td><td className="hash">{f.sha}</td></tr>
          ))}
        </tbody>
      </table>

      <h3 className="section-title" style={{ marginTop: 46 }}>Bibliografía</h3>
      <ul className="prose">
        {Object.values(SOURCES).map((s) => (
          <li key={s.label}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a> : s.label}</li>
        ))}
      </ul>
    </div>
  )
}
