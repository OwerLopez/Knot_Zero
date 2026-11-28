import { useEffect, useState } from 'react'

interface Citation { n: number; source: string; locator: string; url: string | null }
interface AskResponse {
  answer: string
  citations: Citation[]
  guard: { ok: boolean; checked: number; unverified?: string[] }
  trace: string[]
  model: string | null
}

const API = import.meta.env.VITE_API_URL ?? ''

const SUGGESTIONS = [
  '¿Por qué este quipu se parece al de Huánuco?',
  '¿Qué tan probable es que sea casualidad?',
  '¿Qué datos faltan y cómo afectan la conclusión?',
]

export default function AskPanel({ fichaId }: { fichaId: string }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState<AskResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [offline, setOffline] = useState<Record<string, AskResponse> | null>(null)

  useEffect(() => {
    setRes(null)
    setErr(null)
  }, [fichaId])

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/explanations.json`).then((r) => (r.ok ? r.json() : {})).then(setOffline).catch(() => setOffline({}))
  }, [])

  const ask = async (question: string) => {
    setBusy(true)
    setErr(null)
    try {
      const r = await fetch(`${API}/api/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, ficha_id: fichaId }),
      })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail ?? `HTTP ${r.status}`)
      setRes(await r.json())
    } catch (e) {
      const pre = offline?.[fichaId]
      if (pre) {
        setRes(pre)
        setErr('Sin conexión con la API: se muestra la explicación precalculada y verificada.')
      } else setErr(`Asistente no disponible (${(e as Error).message}).`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ask">
      <h3>Pregúntale al quipu</h3>
      <p className="muted small">Gemini con RAG correctivo: sólo responde con evidencia citada y cada cifra se verifica contra el motor.</p>
      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button key={s} disabled={busy} onClick={() => { setQ(s); void ask(s) }}>{s}</button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 2) void ask(q.trim()) }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribe tu pregunta…" maxLength={600} />
        <button type="submit" disabled={busy}>{busy ? '…' : 'Preguntar'}</button>
      </form>
      {err && <p className="warn">{err}</p>}
      {res && (
        <div className="answer">
          <div className={`guard ${res.guard.ok ? 'ok' : 'bad'}`}>
            {res.guard.ok ? `✓ ${res.guard.checked} cifras verificadas contra la evidencia` : `⚠ cifras no verificadas: ${res.guard.unverified?.join(', ')}`}
          </div>
          <p>{res.answer}</p>
          <ol className="cites">
            {res.citations.map((c) => (
              <li key={c.n}>
                {c.url ? <a href={c.url} target="_blank" rel="noreferrer">{c.source}</a> : c.source} · {c.locator}
              </li>
            ))}
          </ol>
          {res.trace.length > 0 && (
            <details>
              <summary>Traza CRAG</summary>
              <ul>{res.trace.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </div>
  )
}
